import { defaultProject } from "./demo-data";
import { normalizeEntity } from "./entities";
import type { ProjectConfig, ProviderId } from "./types";

const PROVIDERS = new Set<ProviderId>(["openai", "anthropic", "perplexity", "gemini", "deepseek", "qwen", "doubao", "glm", "kimi"]);

function boundedString(value: unknown, fallback: string, field: string, maxLength: number) {
  if (value === undefined) return fallback;
  if (typeof value !== "string") throw new Error(`${field} must be a string.`);
  const result = value.trim();
  if (!result) throw new Error(`${field} is required.`);
  if (result.length > maxLength) throw new Error(`${field} cannot exceed ${maxLength} characters.`);
  return result;
}

function comparable(value: string) {
  return normalizeEntity(value.replace(/^https?:\/\//, "").replace(/^www\./, "")).replace(/\s+/g, "");
}

export function parseProjectConfig(value: unknown): ProjectConfig {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("The request body must be a JSON object.");
  const input = value as Record<string, unknown>;
  const brand = boundedString(input.brand, defaultProject.brand, "Brand", 120);
  const aliases = input.aliases === undefined ? defaultProject.aliases || [] : input.aliases;
  if (!Array.isArray(aliases) || aliases.some((item) => typeof item !== "string" || !(item as string).trim() || (item as string).length > 120)) throw new Error("Aliases must be an array of non-empty strings up to 120 characters each.");
  const website = boundedString(input.website, defaultProject.website, "Official website", 500);
  const category = boundedString(input.category, defaultProject.category, "Category", 240);
  const market = boundedString(input.market, defaultProject.market, "Market", 160);
  const audience = boundedString(input.audience, defaultProject.audience, "Audience", 300);

  let keywords = defaultProject.keywords;
  if (input.keywords !== undefined) {
    if (!Array.isArray(input.keywords) || input.keywords.some((item) => typeof item !== "string")) throw new Error("Keywords must be an array of strings.");
    keywords = [...new Set(input.keywords.map((item) => (item as string).trim()).filter(Boolean))];
    if (!keywords.length || keywords.length > 8) throw new Error("Provide between 1 and 8 demand themes.");
    if (keywords.some((item) => item.length > 200)) throw new Error("Each demand theme cannot exceed 200 characters.");
  }

  const brandNeedles = [brand, ...(aliases as string[])].map(comparable).filter(Boolean);
  const domainNeedle = comparable(website.replace(/^https?:\/\//, "").split("/")[0].split(".")[0]);
  if (keywords.some((item) => {
    const candidate = comparable(item);
    return Boolean(brandNeedles.some((needle) => candidate.includes(needle)) || (domainNeedle && candidate.includes(domainNeedle)));
  })) throw new Error("Demand themes must be anonymous and cannot contain the target brand or official domain.");

  let models = defaultProject.models;
  if (input.models !== undefined) {
    if (!Array.isArray(input.models) || !input.models.length) throw new Error("Select at least one model provider.");
    if (input.models.some((item) => typeof item !== "string" || !PROVIDERS.has(item as ProviderId))) throw new Error("One or more model providers are not supported.");
    models = [...new Set(input.models as ProviderId[])];
  }

  const mode = input.mode === undefined ? defaultProject.mode : input.mode;
  if (mode !== "demo" && mode !== "live") throw new Error("Mode must be either demo or live.");
  const trackedCompetitors = input.trackedCompetitors === undefined ? defaultProject.trackedCompetitors || [] : input.trackedCompetitors;
  if (!Array.isArray(trackedCompetitors) || trackedCompetitors.some((item) => typeof item !== "string" || !(item as string).trim() || (item as string).length > 120)) throw new Error("Tracked competitors must be an array of non-empty strings up to 120 characters each.");
  const id = input.id === undefined ? undefined : boundedString(input.id, "", "Project ID", 120);
  return { id, brand, aliases: [...new Set((aliases as string[]).map((item) => item.trim()))], website, category, market, audience, keywords, models, trackedCompetitors: [...new Set((trackedCompetitors as string[]).map((item) => item.trim()))], mode };
}
