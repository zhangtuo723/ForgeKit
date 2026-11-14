import { body } from "@/lib/api";
import { handleWorkbenchAgent } from "@/lib/workbench-agent";
import { updateWorkbenchAgentScene, workbenchAgentSceneDetail } from "@/lib/workbench-db";
import { workbenchSceneEtag, workbenchSceneResponse } from "@/lib/workbench-scene-response";
import { WORKBENCH_SCENE_BODY_LIMIT } from "@/lib/workbench-scene-validation";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return handleWorkbenchAgent(request, async userId => workbenchSceneResponse(await workbenchAgentSceneDetail(userId, (await context.params).id, request.headers.get("if-none-match"))));
}
export async function PATCH(request: Request, context: Context) {
  return handleWorkbenchAgent(request, async userId => {
    const scene = await updateWorkbenchAgentScene(userId, (await context.params).id, await body(request, WORKBENCH_SCENE_BODY_LIMIT));
    return workbenchSceneResponse({ scene, etag: workbenchSceneEtag(scene) });
  }, true);
}
