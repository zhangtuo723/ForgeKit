import { handle, success } from "@/lib/api";
import { logoutWorkbenchUser } from "@/lib/workbench-auth";
export const runtime = "nodejs";
export async function POST(request: Request) {
  return handle(request, async () => { await logoutWorkbenchUser(request); return success({ ok: true }); }, { public: true, write: true });
}
