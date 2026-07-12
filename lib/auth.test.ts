import assert from "node:assert/strict";
import test from "node:test";
import { authEnabled, authMode, createSessionToken, readSession, securityConfiguration, verifyAccessToken, verifySessionToken } from "./auth";

test("accepts a valid access token and rejects mismatches", () => {
  process.env.AUTH_MODE = "token";
  process.env.APP_ACCESS_TOKEN = "enterprise-test-token-with-32-characters";
  assert.equal(authEnabled(), true);
  assert.equal(verifyAccessToken("enterprise-test-token-with-32-characters"), true);
  assert.equal(verifyAccessToken("enterprise-test-token-with-32-characterS"), false);
  assert.equal(verifyAccessToken("short"), false);
});

test("creates a signed session and rejects tampering", async () => {
  process.env.AUTH_MODE = "token";
  process.env.APP_ACCESS_TOKEN = "enterprise-test-token-with-32-characters";
  process.env.SESSION_SECRET = "a-test-secret-that-is-long-enough-for-fixtures";
  process.env.SESSION_TTL_HOURS = "12";
  const token = await createSessionToken();
  assert.equal(await verifySessionToken(token), true);
  assert.deepEqual(await readSession(token), { sub: "enterprise-user", workspace: "default" });
  const replacement = token.endsWith("x") ? "y" : "x";
  assert.equal(await verifySessionToken(`${token.slice(0, -1)}${replacement}`), false);
  assert.equal(await verifySessionToken("malformed"), false);
});

test("production authentication fails closed unless upstream authentication is confirmed", () => {
  const originalNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  delete process.env.AUTH_MODE;
  process.env.APP_ACCESS_TOKEN = "short";
  process.env.SESSION_SECRET = "short";
  assert.equal(authMode(), "token");
  assert.equal(securityConfiguration().ok, false);
  process.env.AUTH_MODE = "none";
  delete process.env.UPSTREAM_AUTH_CONFIRMED;
  assert.equal(securityConfiguration().ok, false);
  process.env.UPSTREAM_AUTH_CONFIRMED = "true";
  assert.equal(securityConfiguration().ok, true);
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
});

test.after(() => {
  delete process.env.AUTH_MODE;
  delete process.env.APP_ACCESS_TOKEN;
  delete process.env.SESSION_SECRET;
  delete process.env.SESSION_TTL_HOURS;
  delete process.env.UPSTREAM_AUTH_CONFIRMED;
});
