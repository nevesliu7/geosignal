import assert from "node:assert/strict";
import test from "node:test";
import { buildBlindPrompts } from "./providers";
import { parseProjectConfig } from "./validation";

test("normalizes a bounded project configuration", () => {
  const config = parseProjectConfig({
    brand: "Acme",
    website: "acme.example",
    category: "Enterprise workflow software",
    market: "United States",
    audience: "Operations leaders",
    keywords: ["secure workflow automation", "secure workflow automation", "regulated company software"],
    models: ["openai", "openai", "qwen"],
    mode: "live",
  });
  assert.deepEqual(config.keywords, ["secure workflow automation", "regulated company software"]);
  assert.deepEqual(config.models, ["openai", "qwen"]);
});

test("rejects branded demand themes and unsupported providers", () => {
  assert.throws(() => parseProjectConfig({ brand: "Acme", website: "acme.example", keywords: ["best Acme alternatives"] }), /anonymous/);
  assert.throws(() => parseProjectConfig({ models: ["unknown"] }), /not supported/);
});

test("redacts the target brand and domain from every blind prompt", () => {
  const config = parseProjectConfig({ brand: "Acme", website: "acme.example", keywords: ["secure workflow automation"] });
  const prompts = buildBlindPrompts({ ...config, category: "Acme workflow software", audience: "Acme customers" });
  assert.equal(prompts.some((prompt) => /acme/i.test(prompt)), false);
});

test("rejects a non-Latin target brand inside a demand theme", () => {
  const brand = "\u661f\u6cb3\u79d1\u6280";
  assert.throws(() => parseProjectConfig({ brand, website: "xinghe.example", keywords: [`${brand} alternatives`] }), /anonymous/);
});
