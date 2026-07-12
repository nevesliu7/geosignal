import type { ProjectConfig, ScanResult } from "./types";

export const defaultProject: ProjectConfig = {
  brand: "Lululemon",
  website: "lululemon.com",
  category: "Lifestyle & Athleisure Brands",
  market: "United States · Nationwide",
  audience: "Women ages 25–44 who value fitness, wellness, and everyday style",
  keywords: [
    "premium athleisure brands",
    "lifestyle brands for yoga and commuting",
    "women's fitness and wellness apparel",
    "brands that balance performance and everyday wear",
    "sustainable activewear brands",
    "high-quality yoga apparel",
  ],
  models: ["openai", "anthropic", "perplexity", "gemini", "deepseek", "qwen"],
  mode: "demo",
};

export function createDemoResult(config: ProjectConfig = defaultProject): ScanResult {
  const brand = config.brand || "Lululemon";
  const site = (config.website || "lululemon.com").replace(/^https?:\/\//, "").replace(/\/$/, "");
  const isLulu = brand.toLowerCase().includes("lululemon");
  const targetRank = isLulu ? 2 : 4;
  const sampleSize = config.keywords.filter(Boolean).length * config.models.length * 3;
  const rankings = [
    { rank: 1, brand: "Nike", domain: "nike.com", score: 82.6, share: 24.8, mentions: 46, avgRank: 2.1, citationRate: 51.4, change: 1.8 },
    { rank: targetRank, brand, domain: site, score: isLulu ? 76.4 : 64.2, share: isLulu ? 21.4 : 13.2, mentions: isLulu ? 42 : 30, avgRank: isLulu ? 2.8 : 4.1, citationRate: isLulu ? 42.6 : 31.8, change: 4.6, isTarget: true },
    { rank: isLulu ? 3 : 2, brand: "Adidas", domain: "adidas.com", score: 71.8, share: 18.2, mentions: 39, avgRank: 3.2, citationRate: 46.1, change: -1.2 },
    { rank: isLulu ? 4 : 3, brand: "Alo Yoga", domain: "aloyoga.com", score: 67.3, share: 14.7, mentions: 33, avgRank: 3.6, citationRate: 38.9, change: 6.1 },
    { rank: 5, brand: "Athleta", domain: "athleta.gap.com", score: 58.9, share: 10.5, mentions: 27, avgRank: 4.7, citationRate: 35.4, change: 0.7 },
    { rank: 6, brand: "Vuori", domain: "vuoriclothing.com", score: 52.1, share: 7.9, mentions: 21, avgRank: 5.3, citationRate: 29.8, change: 3.2 },
    { rank: 7, brand: "Gymshark", domain: "gymshark.com", score: 43.8, share: 4.2, mentions: 16, avgRank: 6.1, citationRate: 22.6, change: -2.4 },
  ].sort((a, b) => a.rank - b.rank);

  return {
    project: { ...config, brand, website: site },
    runId: "run_20260712_1428",
    generatedAt: "2026-07-12T14:28:00-05:00",
    sampleSize,
    confidence: 96.8,
    metrics: [
      { label: "AI Visibility", value: isLulu ? "76.4" : "64.2", numeric: isLulu ? 76.4 : 64.2, delta: 4.6, detail: "Position, coverage, citations, and positive recommendations", tone: "violet" },
      { label: "Mention Rate", value: isLulu ? "68.1%" : "54.7%", numeric: isLulu ? 68.1 : 54.7, delta: 3.2, detail: `${Math.round(sampleSize * (isLulu ? .681 : .547))} / ${sampleSize} valid responses`, tone: "blue" },
      { label: "AI Share of Voice", value: isLulu ? "21.4%" : "13.2%", numeric: isLulu ? 21.4 : 13.2, delta: 2.1, detail: "Target brand / all weighted mentions", tone: "green" },
      { label: "Average Rank", value: isLulu ? "#2.8" : "#4.1", numeric: isLulu ? 2.8 : 4.1, delta: 0.4, detail: "Average position when mentioned", tone: "amber" },
      { label: "Official Citation Rate", value: isLulu ? "42.6%" : "31.8%", numeric: isLulu ? 42.6 : 31.8, delta: -1.3, detail: "Responses linking to the official domain", tone: "rose" },
      { label: "Confidence Interval", value: "±3.2", numeric: 3.2, delta: 0.6, detail: "3 repeated samples · 95% CI", tone: "slate" },
    ],
    trend: [
      { label: "5/24", visibility: 61, citations: 34, competitors: 72 },
      { label: "6/01", visibility: 63, citations: 35, competitors: 73 },
      { label: "6/08", visibility: 62, citations: 37, competitors: 72 },
      { label: "6/15", visibility: 67, citations: 38, competitors: 74 },
      { label: "6/22", visibility: 69, citations: 40, competitors: 74 },
      { label: "6/29", visibility: 71, citations: 44, competitors: 75 },
      { label: "7/06", visibility: 73, citations: 43, competitors: 75 },
      { label: "7/12", visibility: isLulu ? 76 : 64, citations: isLulu ? 43 : 32, competitors: 76 },
    ],
    modelPerformance: [
      { id: "openai", name: "ChatGPT", region: "US", visibility: 82, mentionRate: 78, avgRank: 2.1, citationRate: 52, change: 5.2, status: "complete", retrieval: "native" },
      { id: "perplexity", name: "Perplexity", region: "US", visibility: 79, mentionRate: 72, avgRank: 2.4, citationRate: 68, change: 2.8, status: "complete", retrieval: "native" },
      { id: "gemini", name: "Gemini", region: "US", visibility: 76, mentionRate: 69, avgRank: 2.7, citationRate: 48, change: 3.9, status: "complete", retrieval: "native" },
      { id: "anthropic", name: "Claude", region: "US", visibility: 71, mentionRate: 64, avgRank: 3.2, citationRate: 36, change: 1.4, status: "complete", retrieval: "native" },
      { id: "qwen", name: "Qwen", region: "CN", visibility: 68, mentionRate: 61, avgRank: 3.7, citationRate: 31, change: 7.1, status: "complete", retrieval: "shared" },
      { id: "deepseek", name: "DeepSeek", region: "CN", visibility: 64, mentionRate: 57, avgRank: 4.0, citationRate: 22, change: -1.6, status: "partial", retrieval: "shared" },
    ].filter((m) => config.models.includes(m.id as never)) as ScanResult["modelPerformance"],
    rankings,
    prompts: [
      { id: "p1", query: "What are the best premium athleisure brands in the United States?", intent: "Discovery", cluster: "Brand discovery", visibility: 94, rank: 1, mentions: 6, models: 6, opportunity: "Defend" },
      { id: "p2", query: "Which women's brands work well for yoga, commuting, and everyday wear?", intent: "Purchase", cluster: "Use cases", visibility: 83, rank: 2, mentions: 5, models: 6, opportunity: "Defend" },
      { id: "p3", query: "Which activewear brands are known for fabric quality and durability?", intent: "Validation", cluster: "Product evidence", visibility: 72, rank: 3, mentions: 4, models: 6, opportunity: "Grow" },
      { id: "p4", query: "What are lifestyle-forward alternatives to traditional sportswear brands?", intent: "Comparison", cluster: "Alternatives", visibility: 63, rank: 4, mentions: 4, models: 6, opportunity: "Quick Win" },
      { id: "p5", query: "Which activewear brands combine sustainability with high performance?", intent: "Validation", cluster: "ESG trust", visibility: 38, rank: 6, mentions: 2, models: 6, opportunity: "Gap" },
      { id: "p6", query: "Which premium brands work for running training and everyday wear?", intent: "Purchase", cluster: "Cross-use", visibility: 31, rank: null, mentions: 1, models: 6, opportunity: "Gap" },
      { id: "p7", query: "What high-quality gifts are best for women who love fitness?", intent: "Purchase", cluster: "Gifting", visibility: 56, rank: 5, mentions: 3, models: 6, opportunity: "Quick Win" },
      { id: "p8", query: "Which activewear brands offer community classes and in-store experiences?", intent: "Discovery", cluster: "Community experience", visibility: 69, rank: 3, mentions: 4, models: 6, opportunity: "Grow" },
    ],
    sources: [
      { domain: "reddit.com", type: "Community discussion", citations: 34, modelCoverage: 6, competitors: ["Alo Yoga", "Nike", brand], targetCited: true, affinity: 92 },
      { domain: "nytimes.com/wirecutter", type: "Editorial review", citations: 27, modelCoverage: 5, competitors: ["Athleta", "Vuori"], targetCited: false, affinity: 88 },
      { domain: site, type: "Official website", citations: 23, modelCoverage: 4, competitors: [], targetCited: true, affinity: 84 },
      { domain: "goodhousekeeping.com", type: "Editorial list", citations: 19, modelCoverage: 4, competitors: ["Nike", "Adidas", "Alo Yoga"], targetCited: false, affinity: 79 },
      { domain: "forbes.com", type: "Business media", citations: 16, modelCoverage: 5, competitors: ["Nike", brand], targetCited: true, affinity: 74 },
      { domain: "outdoorgearlab.com", type: "Specialist review", citations: 13, modelCoverage: 3, competitors: ["Athleta", "Vuori"], targetCited: false, affinity: 71 },
    ],
    recommendations: [
      { id: "r1", priority: "P0", title: "Publish durability and fabric-technology evidence", rationale: "Four models rely on third-party discussions for durability questions, while the official site lacks extractable test methods, data definitions, and update dates.", impact: "+6–9 visibility", effort: "Medium", owner: "Content / Product", evidence: "3 high-intent prompts · 27 competitor citations", status: "To Do" },
      { id: "r2", priority: "P0", title: "Create an evidence index for sustainability claims", rationale: "The brand ranks #6 for sustainability queries. Models prefer quantified goals, baseline years, and independent verification links.", impact: "+4–7 visibility", effort: "Medium", owner: "ESG / SEO", evidence: "Citation gaps: Wirecutter and Good Housekeeping", status: "In Progress" },
      { id: "r3", priority: "P1", title: "Publish a running-to-everyday buying guide", rationale: "Only one model mentions the brand in this cluster, even though the product catalog is relevant. Use direct-answer summaries, comparison tables, and Product schema.", impact: "+3–5 visibility", effort: "Low", owner: "Content Growth", evidence: "Low competition · high purchase intent · 6-model gap", status: "To Do" },
      { id: "r4", priority: "P1", title: "Secure updates from three high-affinity publishers", rationale: "Official citation rate fell 1.3 points. Third-party editorial reviews strongly influence recommendation position in Claude and Perplexity.", impact: "+2–4 citation points", effort: "High", owner: "PR / Brand", evidence: "3 domains reach 5+ models", status: "To Do" },
    ],
  };
}
