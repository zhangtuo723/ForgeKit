import { body, success } from "@/lib/api";
import { handleWorkbench, updateWorkbenchProfile } from "@/lib/workbench-auth";
export const runtime = "nodejs";
export async function GET(request: Request) { return handleWorkbench(request, async (_id, user) => success(user)); }
export async function PATCH(request: Request) {
  return handleWorkbench(request, async userId => success(await updateWorkbenchProfile(userId, await body(request, 16384))), true);
}
