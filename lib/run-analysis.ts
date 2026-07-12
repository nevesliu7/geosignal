import { aggregateLiveResult } from "./aggregate";
import { buildBlindPrompts, configuredProviders, fetchSharedEvidence, runProbe, type ProbeResult, type SharedEvidence } from "./providers";
import type { ProjectConfig, ProviderId } from "./types";

export type LiveRunOutput = { result: ReturnType<typeof aggregateLiveResult>; probes: ProbeResult[]; failures: string[] };
type RunOptions = {
  existingProbes?: ProbeResult[];
  onProgress?: (completed: number, total: number) => Promise<void> | void;
  onProbe?: (probe: ProbeResult) => Promise<void> | void;
};

function stableHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function probeKey(provider: ProviderId, prompt: string, repetition: number) {
  return `${provider}:${stableHash(prompt)}:${repetition}`;
}

function retryable(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /request failed|timeout|aborted|\b(408|409|425|429|500|502|503|504)\b/i.test(message);
}

async function runWithRetry(provider: ProviderId, prompt: string, repetition: number, evidence: SharedEvidence[]) {
  const attempts = Math.max(1, Math.min(4, Number(process.env.PROBE_ATTEMPTS || 2)));
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const probe = await runProbe(provider, prompt, evidence);
      return { ...probe, probeKey: probeKey(provider, prompt, repetition), repetition };
    } catch (error) {
      lastError = error;
      if (attempt >= attempts || !retryable(error)) break;
      await new Promise((resolve) => setTimeout(resolve, Math.min(8_000, 750 * 2 ** (attempt - 1))));
    }
  }
  throw lastError;
}

export async function runLiveAnalysis(config: ProjectConfig, options: RunOptions | RunOptions["onProgress"] = {}): Promise<LiveRunOutput> {
  const normalizedOptions: RunOptions = typeof options === "function" ? { onProgress: options } : options;
  const enabled = configuredProviders(config.models);
  if (!enabled.length) throw new Error("No API key was found for the selected providers. Configure provider credentials before starting a live run.");

  const promptLimit = Math.max(1, Math.min(8, Number(process.env.LIVE_PROMPT_LIMIT || 6)));
  const repetitions = Math.max(1, Math.min(5, Number(process.env.LIVE_REPETITIONS || 3)));
  const concurrency = Math.max(1, Math.min(12, Number(process.env.PROVIDER_CONCURRENCY || 4)));
  const prompts = buildBlindPrompts(config).slice(0, promptLimit);
  const sharedProviders = new Set<ProviderId>(["deepseek", "qwen", "doubao", "glm", "kimi"]);
  const evidenceByPrompt = new Map<string, SharedEvidence[]>();
  if (enabled.some((provider) => sharedProviders.has(provider))) {
    const evidenceResults = await Promise.all(prompts.map(async (prompt) => [prompt, await fetchSharedEvidence(prompt)] as const));
    evidenceResults.forEach(([prompt, evidence]) => evidenceByPrompt.set(prompt, evidence));
  }

  const jobs = prompts.flatMap((prompt) => enabled.flatMap((provider) => Array.from({ length: repetitions }, (_, index) => ({ prompt, provider, repetition: index + 1, key: probeKey(provider, prompt, index + 1) }))));
  const probeMap = new Map((normalizedOptions.existingProbes || []).filter((probe) => probe.probeKey).map((probe) => [probe.probeKey!, probe]));
  const pending = jobs.filter((job) => !probeMap.has(job.key));
  const failures: string[] = [];
  let completed = probeMap.size;
  await normalizedOptions.onProgress?.(completed, jobs.length);

  for (let index = 0; index < pending.length; index += concurrency) {
    const batch = pending.slice(index, index + concurrency);
    const settled = await Promise.allSettled(batch.map((job) => runWithRetry(job.provider, job.prompt, job.repetition, evidenceByPrompt.get(job.prompt) || [])));
    for (let offset = 0; offset < settled.length; offset += 1) {
      const item = settled[offset]; const job = batch[offset];
      if (item.status === "fulfilled") { probeMap.set(item.value.probeKey!, item.value); await normalizedOptions.onProbe?.(item.value); }
      else failures.push(`${job.provider} · repetition ${job.repetition} · ${item.reason instanceof Error ? item.reason.message : String(item.reason)}`);
      completed += 1;
      await normalizedOptions.onProgress?.(completed, jobs.length);
    }
  }

  const probes = [...probeMap.values()];
  if (!probes.length) throw new Error(`All provider calls failed. ${failures.slice(0, 3).join(" | ")}`);
  return { result: aggregateLiveResult(config, probes, failures), probes, failures };
}
