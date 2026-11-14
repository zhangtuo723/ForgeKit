import { success } from "./api";
import type { WorkbenchScene } from "./workbench-types";

export type WorkbenchSceneResult = { etag: string; scene: WorkbenchScene | null };
export const workbenchSceneEtag = (scene: Pick<WorkbenchScene, "id" | "revision">) => `"scene:${scene.id}:${scene.revision}"`;
export function sceneEtagMatches(header: string | null, etag: string) {
  return !!header && header.split(",").some(value => value.trim() === "*" || value.trim().replace(/^W\//, "") === etag);
}
export function workbenchSceneResponse(result: WorkbenchSceneResult) {
  if (!result.scene) return new Response(null, { status: 304, headers: { ETag: result.etag, "Cache-Control": "no-store" } });
  const response = success(result.scene);
  response.headers.set("ETag", result.etag);
  return response;
}
