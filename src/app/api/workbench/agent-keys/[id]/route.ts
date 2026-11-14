import { success } from "@/lib/api";
import { handleWorkbench } from "@/lib/workbench-auth";
import { revokeWorkbenchAgentKey } from "@/lib/workbench-keys";
export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export async function DELETE(request: Request, context: Context) {
  return handleWorkbench(request, async userId => { await revokeWorkbenchAgentKey(userId, (await context.params).id); return success({ ok: true }); }, true);
}
