import { body, success } from "@/lib/api";
import { deleteWorkbenchProject, updateWorkbenchProject, workbenchProjectDetail } from "@/lib/workbench-db";
import { handleWorkbench } from "@/lib/workbench-visitor";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return handleWorkbench(request, async userId => success(await workbenchProjectDetail(userId, (await context.params).id)));
}
export async function PATCH(request: Request, context: Context) {
  return handleWorkbench(request, async userId => success(await updateWorkbenchProject(userId, (await context.params).id, await body(request, 16384))), true);
}
export async function DELETE(request: Request, context: Context) {
  return handleWorkbench(request, async userId => {
    const input = await body(request, 1024);
    await deleteWorkbenchProject(userId, (await context.params).id, input.revision);
    return success({ ok: true });
  }, true);
}
