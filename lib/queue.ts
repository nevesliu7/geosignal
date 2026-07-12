import { Queue, type ConnectionOptions } from "bullmq";
import IORedis from "ioredis";
import type { ProjectConfig } from "./types";

export const RUN_QUEUE_NAME = "signalgeo-runs";
let redis: IORedis | null = null;
let runQueue: Queue | null = null;

export function queueEnabled() {
  return Boolean(process.env.REDIS_URL);
}

export function getRedisConnection() {
  if (!process.env.REDIS_URL) throw new Error("REDIS_URL is not configured.");
  if (!redis) redis = new IORedis(process.env.REDIS_URL, { maxRetriesPerRequest: null, enableReadyCheck: true });
  return redis;
}

export function getBullConnectionOptions(): ConnectionOptions {
  if (!process.env.REDIS_URL) throw new Error("REDIS_URL is not configured.");
  const url = new URL(process.env.REDIS_URL);
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    username: url.username || undefined,
    password: url.password || undefined,
    db: Number(url.pathname.replace("/", "") || 0),
    tls: url.protocol === "rediss:" ? {} : undefined,
    maxRetriesPerRequest: null,
  };
}

export function getRunQueue() {
  if (!runQueue) runQueue = new Queue(RUN_QUEUE_NAME, { connection: getBullConnectionOptions(), defaultJobOptions: { attempts: Number(process.env.RUN_JOB_ATTEMPTS || 2), backoff: { type: "exponential", delay: 5000 }, removeOnComplete: 1000, removeOnFail: 5000 } });
  return runQueue;
}

export async function enqueueRun(id: string, config: ProjectConfig, workspace = process.env.DEFAULT_WORKSPACE_ID || "default", actor = "system") {
  await getRunQueue().add("analyze", { id, config, workspace, actor }, { jobId: id });
}

export async function checkRedis() {
  if (!queueEnabled()) return { enabled: false, ok: false, message: "REDIS_URL is not configured" };
  const started = Date.now();
  try { const response = await getRedisConnection().ping(); return { enabled: true, ok: response === "PONG", latencyMs: Date.now() - started }; }
  catch (error) { return { enabled: true, ok: false, message: error instanceof Error ? error.message : "Redis check failed" }; }
}
