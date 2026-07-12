import { brandMatches, entityKey, hostnameOf, isSameOrSubdomain } from "./entities";
import type { ProjectConfig, ProviderId, ScanResult } from "./types";
import type { ProbeBrand, ProbeResult } from "./providers";

const providerMeta: Record<ProviderId, { name: string; region: "US" | "CN"; retrieval: "native" | "shared" }> = {
  openai: { name: "ChatGPT", region: "US", retrieval: "native" }, anthropic: { name: "Claude", region: "US", retrieval: "native" },
  perplexity: { name: "Perplexity", region: "US", retrieval: "native" }, gemini: { name: "Gemini", region: "US", retrieval: "native" },
  deepseek: { name: "DeepSeek", region: "CN", retrieval: "shared" }, qwen: { name: "Qwen", region: "CN", retrieval: "shared" },
  doubao: { name: "Doubao", region: "CN", retrieval: "shared" }, glm: { name: "Zhipu GLM", region: "CN", retrieval: "shared" }, kimi: { name: "Kimi", region: "CN", retrieval: "shared" },
};

const round = (value: number, digits = 1) => Number(value.toFixed(digits));
const topBrands = (probe: ProbeResult) => probe.brands.slice(0, 10);
const officialSourceFor = (brand: ProbeBrand, website: string) => (brand.sources || []).some((source) => isSameOrSubdomain(source.url, website));
const positiveFor = (brand: ProbeBrand) => brand.recommendation === "positive";

function estimatedCost(probes: ProbeResult[]) {
  let configured = false;
  const total = probes.reduce((sum, probe) => {
    const prefix = probe.provider.toUpperCase();
    const inputRate = Number(process.env[`${prefix}_INPUT_USD_PER_MILLION`] || 0);
    const outputRate = Number(process.env[`${prefix}_OUTPUT_USD_PER_MILLION`] || 0);
    const searchRate = Number(process.env[`${prefix}_SEARCH_USD_PER_CALL`] || 0);
    configured ||= inputRate > 0 || outputRate > 0 || searchRate > 0;
    return sum + (probe.usage?.inputTokens || 0) / 1_000_000 * inputRate + (probe.usage?.outputTokens || 0) / 1_000_000 * outputRate + (probe.usage?.searchCalls || 0) * searchRate;
  }, 0);
  return configured ? Number(total.toFixed(6)) : null;
}

function clusteredMentionInterval(config: ProjectConfig, probes: ProbeResult[]) {
  const clusters = new Map<string, number[]>();
  probes.forEach((probe) => {
    const key = `${probe.provider}\u0000${probe.prompt}`;
    clusters.set(key, [...(clusters.get(key) || []), topBrands(probe).some((brand) => brandMatches(brand.name, brand.domain, config)) ? 1 : 0]);
  });
  const means = [...clusters.values()].map((values) => values.reduce((sum, value) => sum + value, 0) / values.length);
  if (means.length < 2) return { low: means[0] ? 100 : 0, high: means[0] ? 100 : 0, margin: 0 };
  let seed = probes.reduce((value, probe) => value + probe.prompt.length * 31 + probe.provider.length * 17, 2166136261) >>> 0;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const samples = Array.from({ length: 1200 }, () => {
    let total = 0;
    for (let index = 0; index < means.length; index += 1) total += means[Math.floor(random() * means.length)];
    return total / means.length * 100;
  }).sort((a, b) => a - b);
  const low = samples[Math.floor(samples.length * .025)];
  const high = samples[Math.floor(samples.length * .975)];
  return { low: round(low), high: round(high), margin: round((high - low) / 2) };
}

function opportunity(visibility: number, rank: number | null): "Defend" | "Quick Win" | "Grow" | "Gap" {
  if (visibility >= 75 && rank && rank <= 3) return "Defend";
  if (visibility >= 50) return "Quick Win";
  if (visibility >= 25) return "Grow";
  return "Gap";
}

export function aggregateLiveResult(config: ProjectConfig, probes: ProbeResult[], failures: string[]): ScanResult {
  const total = probes.length;
  const targetDomain = hostnameOf(config.website);
  const successfulProviders = new Set(probes.map((probe) => probe.provider));
  const providerDenominator = Math.max(1, successfulProviders.size);
  const entities = new Map<string, { name: string; domain: string; mentions: number; rankSum: number; weighted: number; providers: Set<ProviderId>; cited: number; positive: number }>();
  let targetMentions = 0, targetRankSum = 0, targetWeighted = 0, targetOfficialCites = 0, targetPositive = 0, totalWeighted = 0;

  for (const probe of probes) {
    const brands = topBrands(probe);
    const targetInProbe = brands.findIndex((brand) => brandMatches(brand.name, brand.domain, config));
    if (targetInProbe >= 0) {
      const targetBrand = brands[targetInProbe];
      targetMentions += 1; targetRankSum += targetInProbe + 1; targetWeighted += 10 - targetInProbe;
      if (officialSourceFor(targetBrand, targetDomain)) targetOfficialCites += 1;
      if (positiveFor(targetBrand)) targetPositive += 1;
    }
    brands.forEach((brand, index) => {
      const target = brandMatches(brand.name, brand.domain, config);
      const key = target ? `target:${targetDomain || config.brand}` : entityKey(brand.name, brand.domain);
      if (!key || key.endsWith(":")) return;
      const weight = 10 - index;
      totalWeighted += weight;
      const existing = entities.get(key) || { name: target ? config.brand : brand.name, domain: target ? targetDomain : hostnameOf(brand.domain), mentions: 0, rankSum: 0, weighted: 0, providers: new Set<ProviderId>(), cited: 0, positive: 0 };
      existing.mentions += 1; existing.rankSum += index + 1; existing.weighted += weight; existing.providers.add(probe.provider);
      if (officialSourceFor(brand, existing.domain)) existing.cited += 1;
      if (positiveFor(brand)) existing.positive += 1;
      entities.set(key, existing);
    });
  }

  const mentionRate = total ? targetMentions / total * 100 : 0;
  const avgRank = targetMentions ? targetRankSum / targetMentions : 0;
  const share = totalWeighted ? targetWeighted / totalWeighted * 100 : 0;
  const citationRate = targetMentions ? targetOfficialCites / targetMentions * 100 : 0;
  const recommendationRate = targetMentions ? targetPositive / targetMentions * 100 : 0;
  const targetProviderCoverage = new Set(probes.filter((probe) => topBrands(probe).some((brand) => brandMatches(brand.name, brand.domain, config))).map((probe) => probe.provider)).size;
  const coverage = targetProviderCoverage / providerDenominator * 100;
  const positionScore = total ? targetWeighted / (total * 10) * 100 : 0;
  const visibility = round(positionScore * .4 + coverage * .25 + citationRate * .2 + recommendationRate * .15);
  const interval = clusteredMentionInterval(config, probes);

  let rankings = [...entities.values()].map((entity) => {
    const entityCoverage = entity.providers.size / providerDenominator * 100;
    const entityCitation = entity.mentions ? entity.cited / entity.mentions * 100 : 0;
    const entityRecommendation = entity.mentions ? entity.positive / entity.mentions * 100 : 0;
    const entityPosition = total ? entity.weighted / (total * 10) * 100 : 0;
    return { rank: 0, brand: entity.name, domain: entity.domain || "—", score: round(entityPosition * .4 + entityCoverage * .25 + entityCitation * .2 + entityRecommendation * .15), share: round(totalWeighted ? entity.weighted / totalWeighted * 100 : 0), mentions: entity.mentions, avgRank: round(entity.rankSum / entity.mentions), citationRate: round(entityCitation), recommendationRate: round(entityRecommendation), change: 0, isTarget: brandMatches(entity.name, entity.domain, config) };
  }).sort((a, b) => b.score - a.score).slice(0, 10).map((row, index) => ({ ...row, rank: index + 1 }));
  if (!rankings.some((row) => row.isTarget)) rankings = [...rankings.slice(0, 9), { rank: Math.min(10, rankings.length + 1), brand: config.brand, domain: targetDomain, score: visibility, share: round(share), mentions: 0, avgRank: 0, citationRate: 0, recommendationRate: 0, change: 0, isTarget: true }];

  const modelPerformance = config.models.map((id) => {
    const modelProbes = probes.filter((probe) => probe.provider === id);
    const targetBrands = modelProbes.map((probe) => topBrands(probe).find((brand) => brandMatches(brand.name, brand.domain, config))).filter((brand): brand is ProbeBrand => Boolean(brand));
    const targetRows = modelProbes.map((probe) => topBrands(probe).findIndex((brand) => brandMatches(brand.name, brand.domain, config))).filter((rank) => rank >= 0);
    const modelMention = modelProbes.length ? targetRows.length / modelProbes.length * 100 : 0;
    const modelCites = targetBrands.length ? targetBrands.filter((brand) => officialSourceFor(brand, targetDomain)).length / targetBrands.length * 100 : 0;
    const modelPositive = targetBrands.length ? targetBrands.filter(positiveFor).length / targetBrands.length * 100 : 0;
    const modelPosition = modelProbes.length ? targetRows.reduce((sum, rank) => sum + 10 - rank, 0) / (modelProbes.length * 10) * 100 : 0;
    const meta = providerMeta[id];
    return { id, name: meta.name, region: meta.region, visibility: round(modelPosition * .4 + (modelProbes.length ? 100 : 0) * .25 + modelCites * .2 + modelPositive * .15), mentionRate: round(modelMention), avgRank: targetRows.length ? round(targetRows.reduce((sum, rank) => sum + rank + 1, 0) / targetRows.length) : null, citationRate: round(modelCites), change: 0, status: modelProbes.length ? "complete" as const : "unavailable" as const, retrieval: meta.retrieval };
  });

  const promptGroups = new Map<string, ProbeResult[]>();
  probes.forEach((probe) => promptGroups.set(probe.prompt, [...(promptGroups.get(probe.prompt) || []), probe]));
  const prompts = [...promptGroups.entries()].map(([query, rows], index) => {
    const ranks = rows.map((probe) => topBrands(probe).findIndex((brand) => brandMatches(brand.name, brand.domain, config))).filter((rank) => rank >= 0);
    const promptVisibility = rows.length ? ranks.length / rows.length * 100 : 0;
    const rank = ranks.length ? Math.round(ranks.reduce((sum, value) => sum + value + 1, 0) / ranks.length) : null;
    const intents = ["Discovery", "Comparison", "Purchase", "Validation"] as const;
    return { id: `live-${index + 1}`, query, intent: intents[index % 4], cluster: config.keywords[index % Math.max(1, config.keywords.length)] || "Category demand", visibility: round(promptVisibility), rank, mentions: ranks.length, models: new Set(rows.map((row) => row.provider)).size, opportunity: opportunity(promptVisibility, rank) };
  });

  const sourceMap = new Map<string, { citations: number; providers: Set<ProviderId>; targetCited: boolean }>();
  probes.forEach((probe) => probe.citations.forEach((citation) => {
    const domain = hostnameOf(citation.url); if (!domain) return;
    const current = sourceMap.get(domain) || { citations: 0, providers: new Set<ProviderId>(), targetCited: false };
    current.citations += 1; current.providers.add(probe.provider); current.targetCited ||= isSameOrSubdomain(domain, targetDomain); sourceMap.set(domain, current);
  }));
  const sources = [...sourceMap.entries()].map(([domain, value]) => ({ domain, type: isSameOrSubdomain(domain, targetDomain) ? "Official website" : "Third-party source", citations: value.citations, modelCoverage: value.providers.size, competitors: [], targetCited: value.targetCited, affinity: Math.min(99, Math.round(value.citations / Math.max(1, probes.length) * 100 + value.providers.size * 8)) })).sort((a, b) => b.citations - a.citations).slice(0, 12);

  const recommendations: ScanResult["recommendations"] = [];
  if (mentionRate < 50) recommendations.push({ id: "live-r1", priority: "P0", title: "Strengthen core category and use-case entity pages", rationale: `The target brand appears in only ${round(mentionRate)}% of valid responses.`, impact: "+8–15 mention points", effort: "Medium", owner: "Content / SEO", evidence: `${total - targetMentions} valid responses did not identify the target brand`, status: "To Do" });
  if (citationRate < 35) recommendations.push({ id: "live-r2", priority: "P0", title: "Build a directly citable evidence center", rationale: `Only ${round(citationRate)}% of target-brand mentions include an attributed official-domain source.`, impact: "+5–10 citation points", effort: "Medium", owner: "Content / PR", evidence: `${targetMentions - targetOfficialCites} target mentions lacked an attributed official citation`, status: "To Do" });
  if (coverage < 70) recommendations.push({ id: "live-r3", priority: "P1", title: "Build third-party consensus for weak models", rationale: `The brand is visible in ${round(coverage)}% of providers with valid observations.`, impact: "+1–2 models covered", effort: "High", owner: "PR / Brand", evidence: `${providerDenominator - targetProviderCoverage} successful providers have insufficient coverage`, status: "To Do" });
  const gapPrompt = prompts.find((prompt) => prompt.opportunity === "Gap");
  if (gapPrompt) recommendations.push({ id: "live-r4", priority: "P1", title: `Create decision content for “${gapPrompt.cluster}”`, rationale: "This demand cluster is a clear gap in valid model responses.", impact: "+3–6 visibility", effort: "Low", owner: "Content Growth", evidence: `${gapPrompt.models} models · current visibility ${gapPrompt.visibility}%`, status: "To Do" });
  if (!recommendations.length) recommendations.push({ id: "live-r5", priority: "P2", title: "Expand high-intent prompt coverage and monitor", rationale: "This valid sample is healthy. Expand the fixed prompt set without mixing provider failures with absent mentions.", impact: "Improve estimate stability", effort: "Low", owner: "Growth Team", evidence: `${total} successful observations · ${failures.length} failures`, status: "To Do" });

  const inputTokens = probes.reduce((sum, probe) => sum + (probe.usage?.inputTokens || 0), 0);
  const outputTokens = probes.reduce((sum, probe) => sum + (probe.usage?.outputTokens || 0), 0);
  const searchCalls = probes.reduce((sum, probe) => sum + (probe.usage?.searchCalls || 0), 0);
  return {
    project: config, runId: `run_live_${Date.now()}`, generatedAt: new Date().toISOString(), sampleSize: total,
    confidence: round(total / Math.max(1, total + failures.length) * 100),
    metrics: [
      { label: "AI Visibility", value: visibility.toFixed(1), numeric: visibility, delta: 0, detail: "Position, valid-provider coverage, attributed citations, and positive recommendations", tone: "violet" },
      { label: "Mention Rate", value: `${round(mentionRate)}%`, numeric: round(mentionRate), delta: 0, detail: `${targetMentions} / ${total} valid responses`, tone: "blue" },
      { label: "AI Share of Voice", value: `${round(share)}%`, numeric: round(share), delta: 0, detail: "Target brand / all position-weighted mentions", tone: "green" },
      { label: "Average Rank", value: targetMentions ? `#${round(avgRank)}` : "—", numeric: round(avgRank), delta: 0, detail: "Average position in top-10 valid responses", tone: "amber" },
      { label: "Official Citation Rate", value: `${round(citationRate)}%`, numeric: round(citationRate), delta: 0, detail: `${targetOfficialCites} target mentions included an attributed official source`, tone: "rose" },
      { label: "95% Confidence Interval", value: `${interval.low}–${interval.high}%`, numeric: interval.margin, delta: 0, detail: "Cluster bootstrap across prompt × provider groups", tone: "slate" },
    ],
    trend: [{ label: "Current", visibility, citations: round(citationRate), competitors: rankings[0]?.score || 0 }],
    modelPerformance, rankings, prompts, sources, recommendations,
    runStats: { successfulObservations: total, failedObservations: failures.length, successfulProviders: successfulProviders.size, inputTokens, outputTokens, searchCalls, estimatedCostUsd: estimatedCost(probes) },
  };
}
