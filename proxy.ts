import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { authMode, readSession, verifyAccessToken } from "./lib/auth";

const PUBLIC_PATHS = ["/login", "/api/auth/login", "/api/health"];
const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const safeHeader = (value: string | null, fallback: string) => value && /^[a-zA-Z0-9._:@-]{1,120}$/.test(value) ? value : fallback;

export async function proxy(request: NextRequest) {
  const mode = authMode();
  const path = request.nextUrl.pathname;
  if (PUBLIC_PATHS.some((publicPath) => path === publicPath || path.startsWith(`${publicPath}/`))) return NextResponse.next();
  if (mode === "none") {
    if (process.env.NODE_ENV === "production" && process.env.UPSTREAM_AUTH_CONFIRMED !== "true") return NextResponse.json({ error: "Production authentication is not configured." }, { status: 503 });
    return NextResponse.next();
  }

  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const headers = new Headers(request.headers);
  let authorized = false;
  if (mode === "trusted-header") {
    const supplied = request.headers.get("x-signalgeo-auth-secret");
    authorized = Boolean(process.env.TRUSTED_AUTH_SECRET && supplied === process.env.TRUSTED_AUTH_SECRET);
    if (authorized) {
      headers.set("x-signalgeo-user", safeHeader(request.headers.get(process.env.TRUSTED_USER_HEADER || "x-forwarded-user"), "sso-user"));
      headers.set("x-signalgeo-workspace", safeHeader(request.headers.get(process.env.TRUSTED_WORKSPACE_HEADER || "x-forwarded-workspace"), process.env.DEFAULT_WORKSPACE_ID || "default"));
    }
  } else if (verifyAccessToken(bearer)) {
    authorized = true; headers.set("x-signalgeo-user", "api-token"); headers.set("x-signalgeo-workspace", process.env.DEFAULT_WORKSPACE_ID || "default");
  } else {
    const session = await readSession(request.cookies.get("signalgeo_session")?.value);
    if (session) { authorized = true; headers.set("x-signalgeo-user", session.sub); headers.set("x-signalgeo-workspace", session.workspace); }
    if (authorized && MUTATING.has(request.method)) {
      const origin = request.headers.get("origin");
      const trusted = (process.env.CSRF_TRUSTED_ORIGINS || "").split(",").map((value) => value.trim()).filter(Boolean);
      if (!origin || (origin !== request.nextUrl.origin && !trusted.includes(origin))) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
    }
  }
  if (authorized) return NextResponse.next({ request: { headers } });
  if (path.startsWith("/api/")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const login = new URL("/login", request.url); login.searchParams.set("next", `${path}${request.nextUrl.search}`); return NextResponse.redirect(login);
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"] };
