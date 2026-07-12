import { NextResponse } from "next/server";
import { completeRunRecord, createRunRecord, databaseEnabled, failRunRecord, listRunRecords, saveProbeCheckpoint, upsertProject } from "@/lib/db";
import { createDemoResult } from "@/lib/demo-data";
import { enqueueRun, queueEnabled } from "@/lib/queue";
import { runLiveAnalysis } from "@/lib/run-analysis";
import { parseProjectConfig } from "@/lib/validation";
import { rateLimit } from "@/lib/rate-limit";
import { requestContext } from "@/lib/request-context";

export const maxDuration = 300;

export async function GET(request: Request) {
  const limit = Number(new URL(request.url).searchParams.get("limit") || 20);
  const projectId = new URL(request.url).searchParams.get("projectId") || undefined;
  return NextResponse.json({ runs: await listRunRecords(limit, projectId, requestContext(request).workspace), persistence: databaseEnabled() ? "postgres" : "browser-only" });
}

export async function POST(request: Request) {
  const limited = await rateLimit(request, "runs", 30, 60);
  if (!limited.ok) return NextResponse.json({ error: "Run request rate limit exceeded." }, { status: 429, headers: { "Retry-After": String(limited.retryAfter) } });
  const context = requestContext(request);
  let config;
  try { config = parseProjectConfig(await request.json()); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid request body." }, { status: 400 }); }
  const id = `run_${crypto.randomUUID()}`;
  let recordCreated = false;

  try {
    if (databaseEnabled()) config = await upsertProject(config, context.workspace);
    if (config.mode === "demo") {
      const result = createDemoResult(config);
      result.runId = id;
      result.generatedAt = new Date().toISOString();
      if (databaseEnabled()) {
        await createRunRecord(id, config, "running", config.id, context.workspace, context.actor);
        recordCreated = true;
        await completeRunRecord(id, result, [], [], context.workspace, context.actor);
      }
      return NextResponse.json({ id, status: "completed", progress: 100, result, mode: "demo" });
    }

    if (queueEnabled() && databaseEnabled()) {
      await createRunRecord(id, config, "queued", config.id, context.workspace, context.actor);
      recordCreated = true;
      await enqueueRun(id, config, context.workspace, context.actor);
      return NextResponse.json({ id, status: "queued", progress: 0, mode: "live" }, { status: 202 });
    }

    if (databaseEnabled()) { await createRunRecord(id, config, "running", config.id, context.workspace, context.actor); recordCreated = true; }
    const output = await runLiveAnalysis(config, recordCreated ? { onProbe: (probe) => saveProbeCheckpoint(id, probe) } : {});
    output.result.runId = id;
    if (databaseEnabled()) await completeRunRecord(id, output.result, output.probes, output.failures, context.workspace, context.actor);
    return NextResponse.json({ id, status: "completed", progress: 100, mode: "live", ...output });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Run failed";
    if (recordCreated) { try { await failRunRecord(id, message); } catch { /* Preserve the original run error. */ } }
    return NextResponse.json({ id, status: "failed", error: message }, { status: 502 });
  }
}
