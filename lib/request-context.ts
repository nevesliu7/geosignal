const safe = (value: string | null, fallback: string) => value && /^[a-zA-Z0-9._:@-]{1,120}$/.test(value) ? value : fallback;

export function requestContext(request: Request) {
  return {
    actor: safe(request.headers.get("x-signalgeo-user"), "enterprise-user"),
    workspace: safe(request.headers.get("x-signalgeo-workspace"), process.env.DEFAULT_WORKSPACE_ID || "default"),
  };
}

export function validRequestOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const expected = new URL(request.url).origin;
  const trusted = (process.env.CSRF_TRUSTED_ORIGINS || "").split(",").map((value) => value.trim()).filter(Boolean);
  return origin === expected || trusted.includes(origin);
}
