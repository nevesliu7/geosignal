import { NextResponse } from "next/server";
import { createDemoResult } from "@/lib/demo-data";
import { providerCatalog } from "@/lib/providers";
import { runLiveAnalysis } from "@/lib/run-analysis";
import { parseProjectConfig } from "@/lib/validation";
import { rateLimit } from "@/lib/rate-limit";

export const maxDuration = 60;

export async function GET() {
  return NextResponse.json({ providers: providerCatalog });
}

export async function POST(request: Request) {
  const limited=await rateLimit(request,"legacy-analyze",10,60);
  if(!limited.ok)return NextResponse.json({error:"Analysis rate limit exceeded.",providers:providerCatalog},{status:429,headers:{"Retry-After":String(limited.retryAfter)}});
  let config;
  try { config = parseProjectConfig(await request.json()); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid request body.", providers: providerCatalog }, { status: 400 }); }

  if (config.mode !== "live") {
    await new Promise((resolve) => setTimeout(resolve, 850));
    return NextResponse.json({ result: createDemoResult(config), mode: "demo", providers: providerCatalog });
  }

  try {
    const output = await runLiveAnalysis(config);
    return NextResponse.json({ ...output, mode: "live", providers: providerCatalog });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Live analysis failed.", providers: providerCatalog }, { status: 502 });
  }
}
