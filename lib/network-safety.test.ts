import assert from "node:assert/strict";
import test from "node:test";
import { isPrivateAddress, normalizeUrlHostname } from "./network-safety";

test("allows public IPv4 and IPv6 addresses", () => {
  assert.equal(isPrivateAddress("1.15.171.230"), false);
  assert.equal(isPrivateAddress("8.8.8.8"), false);
  assert.equal(isPrivateAddress("2606:4700:4700::1111"), false);
});

test("blocks local, private, reserved, and mapped private addresses", () => {
  for (const address of ["127.0.0.1","10.1.2.3","169.254.169.254","192.168.1.1","::1","fc00::1","::ffff:127.0.0.1","::ffff:7f00:1"]) {
    assert.equal(isPrivateAddress(address), true, address);
  }
  assert.equal(isPrivateAddress("::ffff:8.8.8.8"), false);
});

test("normalizes bracketed IPv6 URL hostnames", () => {
  assert.equal(normalizeUrlHostname("[::1]"), "::1");
});
