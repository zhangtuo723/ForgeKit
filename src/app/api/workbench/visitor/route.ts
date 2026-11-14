import { body, handle, success } from "@/lib/api";
import { initializeVisitor } from "@/lib/workbench-visitor";

export const runtime = "nodejs";
export async function POST(request: Request) {
  return handle(request, async () => {
    await body(request, 1024);
    return success(await initializeVisitor(request));
  }, { public: true, write: true });
}
