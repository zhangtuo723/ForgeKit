import { ApiError } from "./api";
import { authenticateWorkbenchAgent } from "./workbench-keys";

/** Workbench account keys are independent of Studio tokens and browser sessions. */
export async function handleWorkbenchAgent(request: Request, handler: (userId: string) => Promise<Response>, write = false) {
  try {
    const userId = await authenticateWorkbenchAgent(request, write);
    return await handler(userId);
  } catch (error) {
    if (error instanceof ApiError) return Response.json({ error: error.message }, { status: error.status, headers: { "Cache-Control": "no-store" } });
    console.error("Workbench Agent API failed:", error instanceof Error ? error.name : "Unknown error");
    return Response.json({ error: "服务器暂时无法处理请求，请稍后重试" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
