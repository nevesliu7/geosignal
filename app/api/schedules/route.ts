import { NextResponse } from "next/server";
import { deleteSchedule, getProject, listSchedules, upsertSchedule } from "@/lib/db";
import { requestContext } from "@/lib/request-context";

export async function GET(request: Request) {
  return NextResponse.json({ schedules: await listSchedules(requestContext(request).workspace) });
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as { projectId?: string; cadence?: "daily" | "weekly" | "monthly" };
    if (!body.projectId || !body.cadence || !["daily", "weekly", "monthly"].includes(body.cadence)) return NextResponse.json({ error: "Project ID and a supported cadence are required." }, { status: 400 });
    const workspace=requestContext(request).workspace;
    if (!await getProject(body.projectId,workspace)) return NextResponse.json({ error: "Project not found." }, { status: 404 });
    return NextResponse.json({ schedule: await upsertSchedule(body.projectId, body.cadence,workspace) }, { status: 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to create schedule." }, { status: 400 }); }
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Schedule ID is required." }, { status: 400 });
  return await deleteSchedule(id,requestContext(request).workspace) ? new NextResponse(null, { status: 204 }) : NextResponse.json({ error: "Schedule not found." }, { status: 404 });
}
