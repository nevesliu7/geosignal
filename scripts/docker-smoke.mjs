import { writeFile, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const envFile = ".env.smoke";
const project = `signalgeo-smoke-${Date.now()}`;
const port = 18080;
const token = "docker-smoke-access-token-with-32-characters";
const env = { ...process.env, SIGNALGEO_ENV_FILE: envFile, COMPOSE_PROJECT_NAME: project };
const run = (args, allowFailure = false) => {
  const result = spawnSync("docker", ["compose", "--env-file", envFile, ...args], { cwd: process.cwd(), env, stdio: "inherit" });
  if (!allowFailure && result.status !== 0) throw new Error(`docker compose ${args.join(" ")} failed.`);
};

await writeFile(envFile, `AUTH_MODE=token\nAPP_ACCESS_TOKEN=${token}\nSESSION_SECRET=docker-smoke-session-secret-with-32-characters\nPOSTGRES_PASSWORD=docker-smoke-postgres-password\nSIGNALGEO_PORT=${port}\nDATABASE_URL=postgresql://signalgeo:docker-smoke-postgres-password@postgres:5432/signalgeo\nREDIS_URL=redis://redis:6379\nDEFAULT_WORKSPACE_ID=default\nAPP_VERSION=0.4.0\n`, { mode: 0o600 });
try {
  run(["up", "-d", "--build"]);
  let health;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try { const response = await fetch(`http://localhost:${port}/api/health`); if (response.ok) { health = await response.json(); break; } } catch { /* Retry while the stack starts. */ }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  if (!health?.runtime?.database?.ok || !health?.runtime?.redis?.ok) throw new Error("Container health did not become ready.");
  const authHeaders={ Authorization:`Bearer ${token}` };
  const demo = await fetch(`http://localhost:${port}/api/runs`, { method:"POST", headers:{ ...authHeaders, "Content-Type":"application/json" }, body:JSON.stringify({ mode:"demo" }) });
  if (!demo.ok) throw new Error(`Demo run failed with HTTP ${demo.status}.`);
  const completed=await demo.json();
  const history = await fetch(`http://localhost:${port}/api/runs`, { headers:authHeaders });
  const data = await history.json();
  if (!history.ok || !data.runs?.length) throw new Error("Persisted run history was not returned.");
  const projects=await fetch(`http://localhost:${port}/api/projects`,{headers:authHeaders}).then(response=>response.json());
  const projectId=projects.projects?.[0]?.id;
  if(!projectId)throw new Error("Persisted project was not returned.");
  const schedule=await fetch(`http://localhost:${port}/api/schedules`,{method:"POST",headers:{...authHeaders,"Content-Type":"application/json"},body:JSON.stringify({projectId,cadence:"weekly"})});
  if(!schedule.ok)throw new Error(`Schedule creation failed with HTTP ${schedule.status}.`);
  const recommendationId=completed.result?.recommendations?.[0]?.id;
  const action=await fetch(`http://localhost:${port}/api/runs/${completed.id}`,{method:"PATCH",headers:{...authHeaders,"Content-Type":"application/json"},body:JSON.stringify({recommendationId,status:"In Progress"})});
  if(!action.ok)throw new Error(`Action persistence failed with HTTP ${action.status}.`);
  const privateAudit=await fetch(`http://localhost:${port}/api/site-audit`,{method:"POST",headers:{...authHeaders,"Content-Type":"application/json"},body:JSON.stringify({url:"http://127.0.0.1"})});
  if(privateAudit.status!==422)throw new Error(`Private-network audit protection returned HTTP ${privateAudit.status}.`);
  const publicAudit=await fetch(`http://localhost:${port}/api/site-audit`,{method:"POST",headers:{...authHeaders,"Content-Type":"application/json"},body:JSON.stringify({url:"https://example.com"})});
  const publicAuditData=await publicAudit.json();
  if(!publicAudit.ok||!publicAuditData.result?.checks?.length)throw new Error(`Public website audit failed with HTTP ${publicAudit.status}.`);
  console.info("Docker smoke test passed.");
} finally {
  run(["down", "--volumes", "--remove-orphans"], true);
  await rm(envFile, { force:true });
}
