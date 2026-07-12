const encoder = new TextEncoder();

function bytesToBase64Url(bytes: Uint8Array) {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToString(value: string) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return atob(base64);
}

function base64UrlToBytes(value: string) {
  const binary = base64UrlToString(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function signingKey() {
  const secret = requireStrongSecret("SESSION_SECRET");
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

async function signature(value: string) {
  return bytesToBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", await signingKey(), encoder.encode(value))));
}

export function authEnabled() {
  return authMode() !== "none";
}

export function authMode(): "none" | "token" | "trusted-header" {
  if (process.env.AUTH_MODE === "none") return "none";
  if (process.env.AUTH_MODE === "trusted-header") return "trusted-header";
  if (process.env.AUTH_MODE === "token") return "token";
  return process.env.NODE_ENV === "production" ? "token" : "none";
}

function requireStrongSecret(name: "APP_ACCESS_TOKEN" | "SESSION_SECRET") {
  const value = process.env[name];
  if (!value || value.length < 32) throw new Error(`${name} must contain at least 32 characters when token authentication is enabled.`);
  return value;
}

export async function createSessionToken() {
  requireStrongSecret("APP_ACCESS_TOKEN");
  requireStrongSecret("SESSION_SECRET");
  const payload = bytesToBase64Url(encoder.encode(JSON.stringify({ sub: "enterprise-user", workspace: process.env.DEFAULT_WORKSPACE_ID || "default", exp: Date.now() + Number(process.env.SESSION_TTL_HOURS || 12) * 60 * 60 * 1000 })));
  return `${payload}.${await signature(payload)}`;
}

export async function verifySessionToken(token?: string | null) {
  if (authMode() === "none") return true;
  if (authMode() !== "token") return false;
  if (!token) return false;
  const [payload, suppliedSignature] = token.split(".");
  if (!payload || !suppliedSignature) return false;
  let validSignature = false;
  try { validSignature = await crypto.subtle.verify("HMAC", await signingKey(), base64UrlToBytes(suppliedSignature), encoder.encode(payload)); }
  catch { return false; }
  if (!validSignature) return false;
  try { return Number(JSON.parse(base64UrlToString(payload)).exp) > Date.now(); }
  catch { return false; }
}

export async function readSession(token?: string | null): Promise<{ sub:string; workspace:string } | null> {
  if (!token || !await verifySessionToken(token)) return null;
  try {
    const [payload] = token.split(".");
    const data = JSON.parse(base64UrlToString(payload));
    return { sub: typeof data.sub === "string" ? data.sub : "enterprise-user", workspace: typeof data.workspace === "string" ? data.workspace : "default" };
  } catch { return null; }
}

export function verifyAccessToken(value?: string | null) {
  if (authMode() === "none") return true;
  if (authMode() !== "token" || !value) return false;
  let expected: string;
  try { expected = requireStrongSecret("APP_ACCESS_TOKEN"); } catch { return false; }
  if (value.length !== expected.length) return false;
  let mismatch = 0;
  for (let index = 0; index < expected.length; index += 1) mismatch |= value.charCodeAt(index) ^ expected.charCodeAt(index);
  return mismatch === 0;
}

export function securityConfiguration() {
  const mode = authMode();
  if (mode === "none") return { mode, ok: process.env.NODE_ENV !== "production" || process.env.UPSTREAM_AUTH_CONFIRMED === "true" };
  if (mode === "trusted-header") return { mode, ok: Boolean(process.env.TRUSTED_AUTH_SECRET && process.env.TRUSTED_AUTH_SECRET.length >= 32) };
  return { mode, ok: Boolean(process.env.APP_ACCESS_TOKEN && process.env.APP_ACCESS_TOKEN.length >= 32 && process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32) };
}
