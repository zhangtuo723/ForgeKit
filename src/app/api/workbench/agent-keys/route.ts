import { body, success } from "@/lib/api";
import { handleWorkbench } from "@/lib/workbench-auth";
import { createWorkbenchAgentKey, listWorkbenchAgentKeys } from "@/lib/workbench-keys";
export const runtime = "nodejs";
export async function GET(request: Request) { return handleWorkbench(request, async userId => success(await listWorkbenchAgentKeys(userId))); }
export async function POST(request: Request) {
  return handleWorkbench(request, async userId => success(await createWorkbenchAgentKey(userId, await body(request, 4096)), 201), true);
}
