import { body, success } from "@/lib/api";
import { createWorkbenchProject, listWorkbenchProjects } from "@/lib/workbench-db";
import { handleWorkbench } from "@/lib/workbench-visitor";

export const runtime = "nodejs";
export async function GET(request: Request) {
  return handleWorkbench(request, async userId => Response.json(await listWorkbenchProjects(userId, new URL(request.url).searchParams), { headers: { "Cache-Control": "no-store" } }));
}
export async function POST(request: Request) {
  return handleWorkbench(request, async (userId, user) => success(await createWorkbenchProject(userId, await body(request, 16384), user.name), 201), true);
}
