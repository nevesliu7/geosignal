import { NextResponse } from "next/server";
import { checkDatabase } from "@/lib/db";
import { providerCatalog } from "@/lib/providers";
import { checkRedis } from "@/lib/queue";
import { securityConfiguration } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const [database, redis] = await Promise.all([checkDatabase(), checkRedis()]);
  const configuredProviders = providerCatalog.filter((provider) => provider.configured).map((provider) => provider.id);
  const readyProviders = providerCatalog.filter((provider) => provider.configured && provider.retrievalReady).map((provider) => provider.id);
  const security = securityConfiguration();
  const productionReady = database.ok && redis.ok && readyProviders.length > 0 && security.ok;
  const safeCheck = (check: typeof database) => ({ enabled: check.enabled, ok: check.ok, ...(check.ok && "latencyMs" in check ? { latencyMs: check.latencyMs } : {}) });
  const body = {
    status: productionReady ? "ready" : "degraded",
    version: process.env.APP_VERSION || "0.4.0",
    timestamp: new Date().toISOString(),
    runtime: {
      database: safeCheck(database),
      redis: safeCheck(redis),
      queueMode: database.ok && redis.ok ? "asynchronous" : "inline",
      configuredProviderCount: configuredProviders.length,
      readyProviderCount: readyProviders.length,
      security,
    },
  };
  return NextResponse.json(body, { status: process.env.REQUIRE_ENTERPRISE_SERVICES === "true" && !productionReady ? 503 : 200 });
}
