import { Pool, type PoolClient } from "pg";
import type { ProbeResult } from "./providers";
import type { ProjectConfig, ScanResult } from "./types";
import type { SiteAuditResult } from "./site-audit";

let pool: Pool | null = null;

export function databaseEnabled() {
  return Boolean(process.env.DATABASE_URL);
}

const workspaceId = (value?: string) => value || process.env.DEFAULT_WORKSPACE_ID || "default";

export async function ensureWorkspace(id = workspaceId(), name = "Default Workspace") {
  if (!databaseEnabled()) return;
  await getPool().query(`INSERT INTO workspaces (id,name) VALUES ($1,$2) ON CONFLICT (id) DO NOTHING`, [id, name]);
}

export async function upsertProject(config: ProjectConfig, workspace = workspaceId()) {
  if (!databaseEnabled()) return { id: config.id || `project_${crypto.randomUUID()}`, ...config };
  await ensureWorkspace(workspace);
  const id = config.id || `project_${crypto.randomUUID()}`;
  const normalized = { ...config, id };
  const response = await getPool().query(
    `INSERT INTO projects (id,workspace_id,brand,website,category,market,audience,config,aliases,tracked_competitors)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb)
     ON CONFLICT (id) DO UPDATE SET brand=EXCLUDED.brand,website=EXCLUDED.website,category=EXCLUDED.category,market=EXCLUDED.market,audience=EXCLUDED.audience,config=EXCLUDED.config,aliases=EXCLUDED.aliases,tracked_competitors=EXCLUDED.tracked_competitors,updated_at=NOW()
     WHERE projects.workspace_id=EXCLUDED.workspace_id
     RETURNING id`,
    [id, workspace, config.brand, config.website, config.category, config.market, config.audience, JSON.stringify(normalized), JSON.stringify(config.aliases || []), JSON.stringify(config.trackedCompetitors || [])],
  );
  if (!response.rowCount) throw new Error("Project ID is already owned by another workspace.");
  return normalized;
}

export async function listProjects(workspace = workspaceId()) {
  if (!databaseEnabled()) return [];
  const response = await getPool().query(`SELECT id,brand,website,category,market,audience,config,created_at,updated_at FROM projects WHERE workspace_id=$1 ORDER BY updated_at DESC`, [workspace]);
  return response.rows.map((row) => ({ ...row.config, id: row.id, createdAt: row.created_at, updatedAt: row.updated_at }));
}

export async function getProject(id: string, workspace = workspaceId()) {
  if (!databaseEnabled()) return null;
  const response = await getPool().query(`SELECT id,config,created_at,updated_at FROM projects WHERE id=$1 AND workspace_id=$2`, [id, workspace]);
  const row = response.rows[0];
  return row ? { ...row.config, id: row.id, createdAt: row.created_at, updatedAt: row.updated_at } : null;
}

export async function deleteProject(id: string, workspace = workspaceId()) {
  if (!databaseEnabled()) return false;
  const response = await getPool().query(`DELETE FROM projects WHERE id=$1 AND workspace_id=$2`, [id, workspace]);
  return Boolean(response.rowCount);
}

const cadenceMinutes = { daily: 1440, weekly: 10080, monthly: 43200 } as const;
export async function upsertSchedule(projectId: string, cadence: keyof typeof cadenceMinutes, workspace = workspaceId()) {
  if (!databaseEnabled()) throw new Error("Persistent storage is required for scheduled scans.");
  const id = `schedule_${crypto.randomUUID()}`;
  const minutes = cadenceMinutes[cadence];
  const response = await getPool().query(
    `INSERT INTO schedules (id,workspace_id,project_id,cadence,interval_minutes,next_run_at)
     VALUES ($1,$2,$3,$4,$5,NOW()+make_interval(mins=>$5))
     ON CONFLICT (workspace_id,project_id) DO UPDATE SET cadence=EXCLUDED.cadence,interval_minutes=EXCLUDED.interval_minutes,enabled=TRUE,next_run_at=NOW()+make_interval(mins=>EXCLUDED.interval_minutes),updated_at=NOW()
     RETURNING *`, [id, workspace, projectId, cadence, minutes],
  );
  return response.rows[0];
}

export async function listSchedules(workspace = workspaceId()) {
  if (!databaseEnabled()) return [];
  const response = await getPool().query(`SELECT s.*,p.brand,p.category FROM schedules s JOIN projects p ON p.id=s.project_id WHERE s.workspace_id=$1 ORDER BY s.created_at DESC`, [workspace]);
  return response.rows;
}

export async function deleteSchedule(id: string, workspace = workspaceId()) {
  if (!databaseEnabled()) return false;
  const response = await getPool().query(`DELETE FROM schedules WHERE id=$1 AND workspace_id=$2`, [id, workspace]);
  return Boolean(response.rowCount);
}

export async function claimDueSchedules(limit = 10) {
  if (!databaseEnabled()) return [];
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const due = await client.query(`SELECT s.id,s.workspace_id,s.project_id,s.interval_minutes,p.config FROM schedules s JOIN projects p ON p.id=s.project_id WHERE s.enabled=TRUE AND s.next_run_at<=NOW() ORDER BY s.next_run_at FOR UPDATE OF s SKIP LOCKED LIMIT $1`, [limit]);
    for (const row of due.rows) await client.query(`UPDATE schedules SET last_run_at=NOW(),next_run_at=NOW()+make_interval(mins=>$2),updated_at=NOW() WHERE id=$1`, [row.id, row.interval_minutes]);
    await client.query("COMMIT");
    return due.rows;
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

export async function updateRecommendationStatus(runId: string, recommendationId: string, status: "To Do" | "In Progress" | "Done", workspace = workspaceId(), actor = "system") {
  if (!databaseEnabled()) return null;
  const response = await getPool().query(`SELECT result FROM runs WHERE id=$1 AND workspace_id=$2`, [runId, workspace]);
  const result = response.rows[0]?.result as ScanResult | undefined;
  if (!result || !result.recommendations.some((item) => item.id === recommendationId)) return null;
  result.recommendations = result.recommendations.map((item) => item.id === recommendationId ? { ...item, status } : item);
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query(`UPDATE runs SET result=$3::jsonb WHERE id=$1 AND workspace_id=$2`, [runId, workspace, JSON.stringify(result)]);
    await client.query(`INSERT INTO audit_log (workspace_id,actor,action,resource_type,resource_id,metadata) VALUES ($1,$2,'recommendation.status_changed','run',$3,$4::jsonb)`, [workspace, actor, runId, JSON.stringify({ recommendationId, status })]);
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
  return result;
}

function getPool() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not configured.");
  if (!pool) pool = new Pool({ connectionString: process.env.DATABASE_URL, max: Number(process.env.DATABASE_POOL_SIZE || 10), ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined });
  return pool;
}

export async function checkDatabase() {
  if (!databaseEnabled()) return { enabled: false, ok: false, message: "DATABASE_URL is not configured" };
  const started = Date.now();
  try { await getPool().query("SELECT 1"); return { enabled: true, ok: true, latencyMs: Date.now() - started }; }
  catch (error) { return { enabled: true, ok: false, message: error instanceof Error ? error.message : "Database check failed" }; }
}

export async function createRunRecord(id: string, config: ProjectConfig, status: "queued" | "running", projectId?: string, workspace = workspaceId(), actor = "system") {
  if (!databaseEnabled()) return;
  await getPool().query(
    `INSERT INTO runs (id, workspace_id, project_id, status, progress, mode, config, actor, started_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, CASE WHEN $4 = 'running' THEN NOW() ELSE NULL END)`,
    [id, workspace, projectId || config.id || null, status, status === "running" ? 1 : 0, config.mode, JSON.stringify(config), actor],
  );
}

export async function updateRunProgress(id: string, status: "queued" | "running", progress: number) {
  if (!databaseEnabled()) return;
  await getPool().query(`UPDATE runs SET status=$2, progress=$3, started_at=COALESCE(started_at, NOW()) WHERE id=$1`, [id, status, Math.max(0, Math.min(99, Math.round(progress)))]);
}

async function insertObservations(client: PoolClient, runId: string, probes: ProbeResult[]) {
  for (const probe of probes) {
    const observation = await client.query<{ id: string }>(
      `INSERT INTO observations (run_id, provider, model, prompt, brands, raw_text, latency_ms, probe_key, repetition, usage)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10::jsonb)
       ON CONFLICT (run_id, probe_key) DO UPDATE SET model=EXCLUDED.model, brands=EXCLUDED.brands, raw_text=EXCLUDED.raw_text, latency_ms=EXCLUDED.latency_ms, usage=EXCLUDED.usage
       RETURNING id`,
      [runId, probe.provider, probe.model, probe.prompt, JSON.stringify(probe.brands), probe.rawText, probe.latencyMs, probe.probeKey || `${probe.provider}:legacy:${crypto.randomUUID()}`, probe.repetition || 1, JSON.stringify(probe.usage || {})],
    );
    const observationId = observation.rows[0].id;
    for (const citation of probe.citations) {
      let domain = "";
      try { domain = new URL(citation.url).hostname.replace(/^www\./, ""); } catch { domain = ""; }
      await client.query(`INSERT INTO citations (observation_id, url, title, domain) SELECT $1,$2,$3,$4 WHERE NOT EXISTS (SELECT 1 FROM citations WHERE observation_id=$1 AND url=$2)`, [observationId, citation.url, citation.title, domain]);
    }
  }
}

export async function saveProbeCheckpoint(runId: string, probe: ProbeResult) {
  if (!databaseEnabled()) return;
  const client = await getPool().connect();
  try { await client.query("BEGIN"); await insertObservations(client, runId, [probe]); await client.query("COMMIT"); }
  catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

export async function loadProbeCheckpoints(runId: string): Promise<ProbeResult[]> {
  if (!databaseEnabled()) return [];
  const observations = await getPool().query(`SELECT id,provider,model,prompt,brands,raw_text,latency_ms,probe_key,repetition,usage FROM observations WHERE run_id=$1 ORDER BY id`, [runId]);
  const citations = await getPool().query(`SELECT c.observation_id,c.url,c.title FROM citations c JOIN observations o ON o.id=c.observation_id WHERE o.run_id=$1 ORDER BY c.id`, [runId]);
  const byObservation = new Map<string, { url: string; title: string }[]>();
  citations.rows.forEach((row) => byObservation.set(String(row.observation_id), [...(byObservation.get(String(row.observation_id)) || []), { url: row.url, title: row.title }]));
  return observations.rows.map((row) => ({ provider: row.provider, model: row.model, prompt: row.prompt, brands: row.brands, rawText: row.raw_text, latencyMs: row.latency_ms, probeKey: row.probe_key, repetition: row.repetition, usage: row.usage, citations: byObservation.get(String(row.id)) || [] }));
}

export async function completeRunRecord(id: string, result: ScanResult, probes: ProbeResult[], failures: string[], workspace = workspaceId(), actor = "system") {
  if (!databaseEnabled()) return;
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query(`UPDATE runs SET status='completed', progress=100, result=$3::jsonb, failures=$4::jsonb, completed_at=NOW() WHERE id=$1 AND workspace_id=$2`, [id, workspace, JSON.stringify(result), JSON.stringify(failures)]);
    await insertObservations(client, id, probes);
    await client.query(`INSERT INTO audit_log (workspace_id, actor, action, resource_type, resource_id, metadata) VALUES ($1,$2,'run.completed','run',$3,$4::jsonb)`, [workspace, actor, id, JSON.stringify({ observations: probes.length, failures: failures.length })]);
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

export async function failRunRecord(id: string, error: string) {
  if (!databaseEnabled()) return;
  await getPool().query(`UPDATE runs SET status='failed', error=$2, completed_at=NOW() WHERE id=$1`, [id, error.slice(0, 5000)]);
}

export async function getRunRecord(id: string, workspace = workspaceId()) {
  if (!databaseEnabled()) return null;
  const response = await getPool().query(`SELECT id,status,progress,mode,config,result,failures,error,created_at,started_at,completed_at FROM runs WHERE id=$1 AND workspace_id=$2`, [id, workspace]);
  return response.rows[0] || null;
}

export async function listRunRecords(limit = 20, projectId?: string, workspace = workspaceId()) {
  if (!databaseEnabled()) return [];
  const response = await getPool().query(`SELECT id,status,progress,mode,config,result,error,created_at,completed_at FROM runs WHERE workspace_id=$1 AND ($3::text IS NULL OR project_id=$3) ORDER BY created_at DESC LIMIT $2`, [workspace, Math.max(1, Math.min(100, limit)), projectId || null]);
  return response.rows;
}

export async function saveSiteAudit(result: SiteAuditResult, workspace = workspaceId(), actor = "system") {
  if (!databaseEnabled()) return null;
  const id = `audit_${crypto.randomUUID()}`;
  await ensureWorkspace(workspace);
  await getPool().query(`INSERT INTO site_audits (id,workspace_id,url,domain,score,grade,result) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)`, [id, workspace, result.url, result.domain, result.score, result.grade, JSON.stringify(result)]);
  await getPool().query(`INSERT INTO audit_log (workspace_id,actor,action,resource_type,resource_id,metadata) VALUES ($1,$2,'site_audit.completed','site_audit',$3,$4::jsonb)`, [workspace, actor, id, JSON.stringify({ domain: result.domain, score: result.score })]);
  return id;
}
