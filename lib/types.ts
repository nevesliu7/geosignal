export type ProviderId =
  | "openai"
  | "anthropic"
  | "perplexity"
  | "gemini"
  | "deepseek"
  | "qwen"
  | "doubao"
  | "glm"
  | "kimi";

export type ProjectConfig = {
  id?: string;
  brand: string;
  aliases?: string[];
  website: string;
  category: string;
  market: string;
  audience: string;
  keywords: string[];
  models: ProviderId[];
  trackedCompetitors?: string[];
  mode: "demo" | "live";
};

export type Metric = {
  label: string;
  value: string;
  numeric: number;
  delta: number;
  detail: string;
  tone: "violet" | "blue" | "green" | "amber" | "rose" | "slate";
};

export type ScanResult = {
  project: ProjectConfig;
  runId: string;
  generatedAt: string;
  sampleSize: number;
  confidence: number;
  metrics: Metric[];
  trend: { label: string; visibility: number; citations: number; competitors: number }[];
  modelPerformance: {
    id: ProviderId;
    name: string;
    region: "US" | "CN";
    visibility: number;
    mentionRate: number;
    avgRank: number | null;
    citationRate: number;
    change: number;
    status: "complete" | "partial" | "failed" | "unavailable";
    retrieval: "native" | "shared";
  }[];
  rankings: {
    rank: number;
    brand: string;
    domain: string;
    score: number;
    share: number;
    mentions: number;
    avgRank: number;
    citationRate: number;
    recommendationRate?: number;
    change: number;
    isTarget?: boolean;
  }[];
  prompts: {
    id: string;
    query: string;
    intent: "Discovery" | "Comparison" | "Purchase" | "Validation";
    cluster: string;
    visibility: number;
    rank: number | null;
    mentions: number;
    models: number;
    opportunity: "Defend" | "Quick Win" | "Grow" | "Gap";
  }[];
  sources: {
    domain: string;
    type: string;
    citations: number;
    modelCoverage: number;
    competitors: string[];
    targetCited: boolean;
    affinity: number;
  }[];
  recommendations: {
    id: string;
    priority: "P0" | "P1" | "P2";
    title: string;
    rationale: string;
    impact: string;
    effort: "Low" | "Medium" | "High";
    owner: string;
    evidence: string;
    status: "To Do" | "In Progress" | "Done";
  }[];
  runStats?: {
    successfulObservations: number;
    failedObservations: number;
    successfulProviders: number;
    inputTokens: number;
    outputTokens: number;
    searchCalls: number;
    estimatedCostUsd: number | null;
  };
};
