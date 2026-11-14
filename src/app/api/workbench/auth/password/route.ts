import { body, success } from "@/lib/api";
import { changeWorkbenchPassword, handleWorkbench } from "@/lib/workbench-auth";
export const runtime = "nodejs";
export async function POST(request: Request) {
  return handleWorkbench(request, async userId => { await changeWorkbenchPassword(request, userId, await body(request, 4096)); return success({ ok: true }); }, true);
}
