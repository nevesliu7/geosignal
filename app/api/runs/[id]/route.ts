import { NextResponse } from "next/server";
import { getRunRecord, updateRecommendationStatus } from "@/lib/db";
import { requestContext } from "@/lib/request-context";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const run = await getRunRecord(id, requestContext(request).workspace);
  if (!run) return NextResponse.json({ error: "Run not found or persistent storage is not configured." }, { status: 404 });
  return NextResponse.json(run);
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { recommendationId, status } = await request.json() as { recommendationId?: string; status?: "To Do" | "In Progress" | "Done" };
  if (!recommendationId || !status || !["To Do", "In Progress", "Done"].includes(status)) return NextResponse.json({ error: "Recommendation ID and a valid status are required." }, { status: 400 });
  const identity = requestContext(request);
  const result = await updateRecommendationStatus((await context.params).id, recommendationId, status, identity.workspace, identity.actor);
  return result ? NextResponse.json({ result }) : NextResponse.json({ error: "Run not found or does not contain a completed result." }, { status: 404 });
}
