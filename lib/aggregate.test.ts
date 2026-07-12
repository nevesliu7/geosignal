import assert from "node:assert/strict";
import test from "node:test";
import { aggregateLiveResult } from "./aggregate";
import type { ProbeResult } from "./providers";
import type { ProjectConfig } from "./types";

const config: ProjectConfig = {
  brand: "Acme",
  website: "acme.com",
  category: "Business Software",
  market: "United States",
  audience: "Mid-market companies",
  keywords: ["best workflow software", "secure collaboration"],
  models: ["openai", "perplexity"],
  mode: "live",
};

const probes: ProbeResult[] = [
  { provider: "openai", model: "test", prompt: "prompt one", brands: [{ name: "Acme", domain: "acme.com", recommendation: "positive", sources: [{ url: "https://acme.com/research", title: "Acme" }] }, { name: "Rival", domain: "rival.com", recommendation: "neutral", sources: [] }], citations: [{ url: "https://acme.com/research", title: "Acme" }], rawText: "", latencyMs: 10 },
  { provider: "perplexity", model: "test", prompt: "prompt one", brands: [{ name: "Rival", domain: "rival.com", recommendation: "positive", sources: [] }, { name: "Acme Inc.", domain: "www.acme.com", recommendation: "neutral", sources: [] }], citations: [], rawText: "", latencyMs: 10 },
  { provider: "openai", model: "test", prompt: "prompt two", brands: [{ name: "Rival", domain: "rival.com", recommendation: "positive", sources: [{ url: "https://rival.com", title: "Rival" }] }], citations: [{ url: "https://rival.com", title: "Rival" }], rawText: "", latencyMs: 10 },
  { provider: "perplexity", model: "test", prompt: "prompt two", brands: [{ name: "ACME", domain: "https://acme.com", recommendation: "positive", sources: [{ url: "https://www.acme.com/security", title: "Security" }] }], citations: [{ url: "https://www.acme.com/security", title: "Security" }], rawText: "", latencyMs: 10 },
];

test("aggregates live brand mentions, ranks, share and official citations", () => {
  const result = aggregateLiveResult(config, probes, []);
  assert.equal(result.sampleSize, 4);
  assert.equal(result.metrics.find((m) => m.label === "Mention Rate")?.numeric, 75);
  assert.equal(result.metrics.find((m) => m.label === "Average Rank")?.numeric, 1.3);
  assert.equal(result.metrics.find((m) => m.label === "Official Citation Rate")?.numeric, 66.7);
  assert.equal(result.rankings.find((row) => row.isTarget)?.brand, "Acme");
  assert.equal(result.prompts.length, 2);
  assert.ok(result.sources.some((source) => source.domain === "acme.com"));
});

test("keeps an absent target visible with zero mentions", () => {
  const result = aggregateLiveResult(config, probes.filter((probe) => !probe.brands.some((brand) => brand.name.toLowerCase().includes("acme"))), []);
  assert.equal(result.rankings.find((row) => row.isTarget)?.mentions, 0);
});

test("does not match short brands or lookalike domains by substring", () => {
  const shortConfig = { ...config, brand: "On", website: "on.com", aliases: [] };
  const lookalike: ProbeResult = { provider: "openai", model: "test", prompt: "p", brands: [{ name: "Beyond Yoga", domain: "beyondyoga.com", recommendation: "positive", sources: [{ url: "https://noton.com", title: "Lookalike" }] }], citations: [{ url: "https://noton.com", title: "Lookalike" }], rawText: "", latencyMs: 1 };
  const result = aggregateLiveResult(shortConfig, [lookalike], []);
  assert.equal(result.metrics.find((metric) => metric.label === "Mention Rate")?.numeric, 0);
  assert.equal(result.metrics.find((metric) => metric.label === "Official Citation Rate")?.numeric, 0);
});

test("excludes providers without valid observations from coverage", () => {
  const oneProbe = probes.slice(0, 1);
  const oneModel = aggregateLiveResult({ ...config, models: ["openai"] }, oneProbe, []);
  const selectedUnavailable = aggregateLiveResult({ ...config, models: ["openai", "anthropic"] }, oneProbe, ["anthropic failed"]);
  assert.equal(oneModel.metrics.find((metric) => metric.label === "AI Visibility")?.numeric, selectedUnavailable.metrics.find((metric) => metric.label === "AI Visibility")?.numeric);
  assert.equal(selectedUnavailable.modelPerformance.find((model) => model.id === "anthropic")?.status, "unavailable");
});

test("uses positive recommendation as an independent score component", () => {
  const positive = aggregateLiveResult({ ...config, models: ["openai"] }, probes.slice(0, 1), []);
  const neutralProbe = [{ ...probes[0], brands: probes[0].brands.map((brand) => ({ ...brand, recommendation: "neutral" as const })) }];
  const neutral = aggregateLiveResult({ ...config, models: ["openai"] }, neutralProbe, []);
  assert.ok((positive.metrics[0].numeric || 0) > (neutral.metrics[0].numeric || 0));
});
