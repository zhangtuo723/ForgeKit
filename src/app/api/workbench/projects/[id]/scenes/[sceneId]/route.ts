import { body } from "@/lib/api";
import { updateWorkbenchScene, workbenchSceneIfChanged } from "@/lib/workbench-db";
import { workbenchSceneEtag, workbenchSceneResponse } from "@/lib/workbench-scene-response";
import { WORKBENCH_SCENE_BODY_LIMIT } from "@/lib/workbench-scene-validation";
import { handleWorkbench } from "@/lib/workbench-visitor";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string; sceneId: string }> };
export async function GET(request: Request, context: Context) {
  return handleWorkbench(request, async userId => {
    const { id, sceneId } = await context.params;
    return workbenchSceneResponse(await workbenchSceneIfChanged(userId, id, sceneId, request.headers.get("if-none-match")));
  });
}
export async function PATCH(request: Request, context: Context) {
  return handleWorkbench(request, async userId => {
    const { id, sceneId } = await context.params;
    const scene = await updateWorkbenchScene(userId, id, sceneId, await body(request, WORKBENCH_SCENE_BODY_LIMIT));
    return workbenchSceneResponse({ scene, etag: workbenchSceneEtag(scene) });
  }, true);
}
