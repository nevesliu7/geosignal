import { NextResponse } from "next/server";
import { databaseEnabled, listProjects, upsertProject } from "@/lib/db";
import { parseProjectConfig } from "@/lib/validation";
import { requestContext } from "@/lib/request-context";

export async function GET(request: Request) {
  return NextResponse.json({ projects: await listProjects(requestContext(request).workspace), persistence: databaseEnabled() ? "postgres" : "browser-only" });
}

export async function POST(request: Request) {
  try {
    const config = parseProjectConfig(await request.json());
    return NextResponse.json({ project: await upsertProject(config, requestContext(request).workspace), persistence: databaseEnabled() ? "postgres" : "browser-only" }, { status: config.id ? 200 : 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid project." }, { status: 400 }); }
}
