import { body, handle, success } from "@/lib/api";
import { registerWorkbenchUser } from "@/lib/workbench-auth";
export const runtime = "nodejs";
export async function POST(request: Request) {
  return handle(request, async () => success(await registerWorkbenchUser(request, await body(request, 4096)), 201), { public: true, write: true });
}
