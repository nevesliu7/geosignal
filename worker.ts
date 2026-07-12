import { Worker } from "bullmq";
import { claimDueSchedules, completeRunRecord, createRunRecord, failRunRecord, loadProbeCheckpoints, saveProbeCheckpoint, updateRunProgress } from "./lib/db";
import { getBullConnectionOptions, RUN_QUEUE_NAME } from "./lib/queue";
import { enqueueRun } from "./lib/queue";
import { runLiveAnalysis } from "./lib/run-analysis";
import type { ProjectConfig } from "./lib/types";

const worker = new Worker<{ id: string; config: ProjectConfig; workspace?: string; actor?: string }>(
  RUN_QUEUE_NAME,
  async (job) => {
    const { id, config, workspace = process.env.DEFAULT_WORKSPACE_ID || "default", actor = "system" } = job.data;
    await updateRunProgress(id, "running", 1);
    try {
      const output = await runLiveAnalysis(config, {
        existingProbes: await loadProbeCheckpoints(id),
        onProbe: (probe) => saveProbeCheckpoint(id, probe),
        onProgress: async (completed, total) => {
          const progress = Math.max(1, Math.min(99, Math.round(completed / total * 100)));
          await Promise.all([job.updateProgress(progress), updateRunProgress(id, "running", progress)]);
        },
      });
      await completeRunRecord(id, output.result, output.probes, output.failures, workspace, actor);
      return { runId: id, observations: output.probes.length, failures: output.failures.length };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Worker analysis failed";
      const attempts = Math.max(1, Number(job.opts.attempts || 1));
      if (job.attemptsMade + 1 >= attempts) await failRunRecord(id, message);
      else await updateRunProgress(id, "queued", 0);
      throw error;
    }
  },
  { connection: getBullConnectionOptions(), concurrency: Math.max(1, Number(process.env.WORKER_CONCURRENCY || 2)) },
);

worker.on("completed", (job) => console.info(JSON.stringify({ event: "run.completed", jobId: job.id })));
worker.on("failed", (job, error) => console.error(JSON.stringify({ event: "run.failed", jobId: job?.id, error: error.message })));
worker.on("error", (error) => console.error(JSON.stringify({ event: "worker.error", error: error.message })));

async function enqueueScheduledRuns() {
  try {
    for (const schedule of await claimDueSchedules()) {
      const id = `run_${crypto.randomUUID()}`;
      const config = { ...schedule.config, id: schedule.project_id, mode: "live" as const };
      await createRunRecord(id, config, "queued", schedule.project_id, schedule.workspace_id, "scheduler");
      await enqueueRun(id, config, schedule.workspace_id, "scheduler");
      console.info(JSON.stringify({ event: "schedule.enqueued", scheduleId: schedule.id, runId: id }));
    }
  } catch (error) { console.error(JSON.stringify({ event: "schedule.error", error: error instanceof Error ? error.message : String(error) })); }
}

void enqueueScheduledRuns();
const scheduleTimer = setInterval(() => void enqueueScheduledRuns(), Math.max(15_000, Number(process.env.SCHEDULE_POLL_MS || 60_000)));

async function shutdown(signal: string) {
  console.info(JSON.stringify({ event: "worker.shutdown", signal }));
  clearInterval(scheduleTimer);
  await worker.close();
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
