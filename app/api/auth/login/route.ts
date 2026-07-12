import { NextResponse } from "next/server";
import { createSessionToken, verifyAccessToken } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { validRequestOrigin } from "@/lib/request-context";

export async function POST(request: Request) {
  if (!validRequestOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const limited = await rateLimit(request, "login", 5, 60);
  if (!limited.ok) return NextResponse.json({ error: "Too many sign-in attempts" }, { status: 429, headers: { "Retry-After": String(limited.retryAfter) } });
  const body = await request.json() as { token?: string };
  if (!verifyAccessToken(body.token)) return NextResponse.json({ error: "Invalid access token" }, { status: 401 });
  const response = NextResponse.json({ ok: true });
  response.cookies.set("signalgeo_session", await createSessionToken(), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: Number(process.env.SESSION_TTL_HOURS || 12) * 60 * 60 });
  return response;
}
