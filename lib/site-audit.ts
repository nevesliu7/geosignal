export type AuditCheck = {
  id: string;
  label: string;
  category: "Discovery" | "Understanding" | "Trust" | "Citation";
  status: "pass" | "warn" | "fail";
  score: number;
  maxScore: number;
  detail: string;
  evidence: string;
  action: string;
};

export type SiteAuditResult = {
  url: string;
  domain: string;
  title: string;
  description: string;
  score: number;
  grade: "A" | "B" | "C" | "D";
  auditedAt: string;
  fetchMs: number;
  pages: { homepage: number; robots: number; sitemap: number; llms: number };
  stats: { schemaBlocks: number; internalLinks: number; headings: number; words: number; evidenceSignals: number };
  checks: AuditCheck[];
  priorities: { title: string; impact: string; effort: "Low" | "Medium" | "High"; reason: string }[];
};
