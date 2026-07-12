import { NextResponse } from "next/server";
import { deleteProject, getProject, upsertProject } from "@/lib/db";
import { parseProjectConfig } from "@/lib/validation";
import { requestContext } from "@/lib/request-context";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  const project = await getProject((await context.params).id, requestContext(request).workspace);
  return project ? NextResponse.json({ project }) : NextResponse.json({ error: "Project not found." }, { status: 404 });
}

export async function PATCH(request: Request, context: Context) {
  try {
    const id = (await context.params).id;
    const workspace = requestContext(request).workspace;
    const current = await getProject(id, workspace);
    if (!current) return NextResponse.json({ error: "Project not found." }, { status: 404 });
    const project = await upsertProject(parseProjectConfig({ ...current, ...await request.json(), id }), workspace);
    return NextResponse.json({ project });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid project." }, { status: 400 }); }
}

export async function DELETE(request: Request, context: Context) {
  return await deleteProject((await context.params).id, requestContext(request).workspace) ? new NextResponse(null, { status: 204 }) : NextResponse.json({ error: "Project not found." }, { status: 404 });
}
