import { getRedisConnection, queueEnabled } from "./queue";

const local = new Map<string, { count:number; resetAt:number }>();

function clientId(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || request.headers.get("x-real-ip") || "unknown";
}

export async function rateLimit(request: Request, scope: string, limit: number, windowSeconds: number) {
  const key = `signalgeo:rate:${scope}:${clientId(request)}`;
  if (queueEnabled()) {
    try {
      const redis = getRedisConnection();
      const count = await redis.incr(key);
      if (count === 1) await redis.expire(key, windowSeconds);
      const ttl = Math.max(1, await redis.ttl(key));
      return { ok: count <= limit, retryAfter: ttl };
    } catch { /* Fall through to the per-process limiter. */ }
  }
  const now = Date.now();
  const current = local.get(key);
  if (!current || current.resetAt <= now) { local.set(key, { count:1, resetAt:now+windowSeconds*1000 }); return { ok:true, retryAfter:windowSeconds }; }
  current.count += 1;
  return { ok:current.count<=limit, retryAfter:Math.max(1,Math.ceil((current.resetAt-now)/1000)) };
}
