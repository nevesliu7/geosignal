import { NextResponse } from "next/server";
import { configuredProviders, fetchSharedEvidence, runProbe } from "@/lib/providers";
import type { ProviderId } from "@/lib/types";
import { rateLimit } from "@/lib/rate-limit";

const PROVIDERS = new Set<ProviderId>(["openai", "anthropic", "perplexity", "gemini", "deepseek", "qwen", "doubao", "glm", "kimi"]);
const SHARED = new Set<ProviderId>(["deepseek", "qwen", "doubao", "glm", "kimi"]);

export async function POST(request: Request) {
  const limited=await rateLimit(request,"provider-test",10,60);
  if(!limited.ok)return NextResponse.json({error:"Provider test rate limit exceeded."},{status:429,headers:{"Retry-After":String(limited.retryAfter)}});
  const body = await request.json() as { provider?: ProviderId };
  if (!body.provider || !PROVIDERS.has(body.provider)) return NextResponse.json({ error: "A supported provider is required." }, { status: 400 });
  if (!configuredProviders([body.provider]).length) return NextResponse.json({ error: "The provider credential is not configured." }, { status: 400 });
  const prompt = "In the United States, list up to three well-known workplace collaboration software brands. This is a bounded provider connectivity test.";
  try {
    const evidence = SHARED.has(body.provider) ? await fetchSharedEvidence(prompt) : [];
    const probe = await runProbe(body.provider, prompt, evidence);
    return NextResponse.json({ ok: true, provider: body.provider, model: probe.model, latencyMs: probe.latencyMs, structuredBrands: probe.brands.length, citations: probe.citations.length, usage: probe.usage || null });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Provider test failed." }, { status: 502 }); }
}
