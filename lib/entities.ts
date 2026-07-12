import type { ProjectConfig } from "./types";

const LEGAL_SUFFIXES = new Set(["co", "company", "corp", "corporation", "inc", "incorporated", "llc", "limited", "ltd", "plc"]);

export function hostnameOf(value?: string) {
  if (!value) return "";
  try { return new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, ""); }
  catch { return value.toLowerCase().replace(/^https?:\/\//, "").split("/")[0].replace(/^www\./, "").replace(/\.$/, ""); }
}

export function isSameOrSubdomain(candidate: string, expected: string) {
  const left = hostnameOf(candidate);
  const right = hostnameOf(expected);
  return Boolean(left && right && (left === right || left.endsWith(`.${right}`)));
}

export function normalizeEntity(value: string) {
  return value.normalize("NFKC").toLocaleLowerCase("en-US").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function withoutLegalSuffix(value: string) {
  const tokens = normalizeEntity(value).split(/\s+/).filter(Boolean);
  while (tokens.length > 1 && LEGAL_SUFFIXES.has(tokens[tokens.length - 1])) tokens.pop();
  return tokens.join(" ");
}

export function brandMatches(name: string, domain: string | undefined, config: ProjectConfig) {
  if (domain && isSameOrSubdomain(domain, config.website)) return true;
  const candidate = withoutLegalSuffix(name);
  if (!candidate) return false;
  const accepted = [config.brand, ...(config.aliases || [])].map(withoutLegalSuffix).filter(Boolean);
  return accepted.includes(candidate);
}

export function entityKey(name: string, domain?: string) {
  const host = hostnameOf(domain);
  return host ? `domain:${host}` : `name:${withoutLegalSuffix(name)}`;
}
