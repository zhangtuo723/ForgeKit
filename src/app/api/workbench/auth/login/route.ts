import { body, handle, success } from "@/lib/api";
import { loginWorkbenchUser } from "@/lib/workbench-auth";
export const runtime = "nodejs";
export async function POST(request: Request) {
  return handle(request, async () => success(await loginWorkbenchUser(request, await body(request, 4096))), { public: true, write: true });
}
