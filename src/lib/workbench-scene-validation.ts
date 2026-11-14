import { ApiError } from "./api";
import { directorProjectSchema } from "./director/director-schema";
import { validateDirectorProject } from "./director/director-model";
import type { DirectorProject, DirectorVec3 } from "./director/director.types";

export const WORKBENCH_SCENE_BODY_LIMIT = 2 * 1024 * 1024;

function fail(message: string): never { throw new ApiError(400, message); }
function boundedString(value: string, limit: number, label: string, required = false) {
  if ((required && !value.trim()) || value.length > limit) fail(`${label}${required ? "不能为空，且" : ""}最多 ${limit} 个字符`);
}
function vector(value: DirectorVec3, limit: number, label: string) {
  if (Object.values(value).some(number => Math.abs(number) > limit)) fail(`${label}超出可保存范围`);
}
function unique(values: (string | number)[], label: string) {
  if (new Set(values).size !== values.length) fail(`${label}不能重复`);
}
function rawRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
function rawArray(value: unknown): unknown[] { return Array.isArray(value) ? value : []; }
function preflightCollections(input: unknown) {
  const data = rawRecord(input);
  if (!data) return;
  const elements = rawArray(data.elements), shots = rawArray(data.shots);
  if (elements.length > 500 || shots.length > 200) fail("每个场景最多保存 500 个元素和 200 个镜头");
  let keyframes = 0, tracks = 0, points = 0;
  for (const candidate of shots) {
    const shot = rawRecord(candidate);
    if (!shot) continue;
    const shotKeys = rawArray(shot.cameraKeyframes), shotTracks = rawArray(shot.actorTracks);
    if (shotKeys.length > 2000 || shotTracks.length > 500) fail("单个镜头的关键帧或人物轨迹数量超出限制");
    keyframes += shotKeys.length; tracks += shotTracks.length;
    for (const candidateTrack of shotTracks) {
      const track = rawRecord(candidateTrack);
      const path = rawArray(track?.points);
      if (path.length > 500) fail("单条人物轨迹最多保存 500 个路径点");
      points += path.length;
    }
    if (keyframes > 10000 || tracks > 2000 || points > 20000) fail("场景关键帧或人物轨迹总量超出限制");
  }
}

/** Strict storage validation plus resource bounds for the public browser editor. */
export function parseWorkbenchSceneDocument(input: unknown): DirectorProject {
  // Bound collection sizes before Zod allocates errors for malformed array items.
  preflightCollections(input);
  const parsed = directorProjectSchema.safeParse(input);
  if (!parsed.success) fail(`场景文档格式无效：${parsed.error.issues[0]?.path.join(".").slice(0, 120) || "document"}`);
  const document = parsed.data;
  boundedString(document.name, 120, "场景名称", true);
  if (document.elements.length > 500 || document.shots.length > 200) fail("每个场景最多保存 500 个元素和 200 个镜头");
  for (const color of [document.backgroundColor, document.groundColor, ...document.elements.map(element => element.color)]) {
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) fail("场景颜色必须是六位十六进制颜色");
  }
  let actorInstances = 0, keyframeCount = 0, trackCount = 0, pointCount = 0;
  for (const element of document.elements) {
    boundedString(element.id, 100, "元素 ID", true); boundedString(element.name, 120, "元素名称");
    if (element.referenceNodeId) boundedString(element.referenceNodeId, 128, "参考图 ID");
    vector(element.transform.position, 10000, "元素位置"); vector(element.transform.rotation, 360000, "元素旋转");
    if (Object.values(element.transform.scale).some(number => Math.abs(number) < 0.001 || Math.abs(number) > 1000)) fail("元素尺寸的绝对值须在 0.001 到 1000 之间");
    if (element.heightM !== undefined && (element.heightM < 0.1 || element.heightM > 10)) fail("角色身高须在 0.1 到 10 米之间");
    if (element.spacing !== undefined && (element.spacing < 0.01 || element.spacing > 1000)) fail("群众间距须在 0.01 到 1000 米之间");
    if ((element.rows ?? 1) > 200 || (element.columns ?? 1) > 200) fail("群众行数和列数最多为 200");
    if (element.kind === "crowd") {
      const count = (element.rows ?? 2) * (element.columns ?? 4);
      if (count > 200) fail("每组群众最多为 200 人");
      actorInstances += count;
    } else if (element.kind === "actor") actorInstances++;
  }
  if (actorInstances > 1000) fail("一个场景中演员与群众合计最多为 1000 人");
  for (const shot of document.shots) {
    boundedString(shot.id, 100, "镜头 ID", true); boundedString(shot.name, 120, "镜头名称");
    if (shot.notes !== undefined) boundedString(shot.notes, 5000, "镜头备注");
    if (shot.lastCapturePath !== undefined) boundedString(shot.lastCapturePath, 1024, "截图路径");
    if (shot.durationSec > 600) fail("单个镜头时长最多为 600 秒");
    vector(shot.position, 10000, "相机位置"); vector(shot.target, 10000, "相机目标");
    vector(shot.cameraConstraint.targetOffset, 10000, "相机目标偏移"); vector(shot.cameraConstraint.followOffset, 10000, "相机跟随偏移");
    if (shot.cameraConstraint.targetElementId) boundedString(shot.cameraConstraint.targetElementId, 100, "相机目标 ID");
    if (!shot.cameraKeyframes.some(keyframe => keyframe.frame === 0)) fail("每个镜头必须保留第 0 帧相机关键帧");
    if (shot.cameraKeyframes.length > 2000 || shot.actorTracks.length > 500) fail("单个镜头的关键帧或人物轨迹数量超出限制");
    unique(shot.cameraKeyframes.map(keyframe => keyframe.id), "相机关键帧 ID"); unique(shot.cameraKeyframes.map(keyframe => keyframe.frame), "相机关键帧所在帧");
    unique(shot.actorTracks.map(track => track.id), "人物轨迹 ID");
    keyframeCount += shot.cameraKeyframes.length; trackCount += shot.actorTracks.length;
    for (const keyframe of shot.cameraKeyframes) {
      boundedString(keyframe.id, 100, "相机关键帧 ID", true);
      vector(keyframe.position, 10000, "相机关键帧位置"); vector(keyframe.target, 10000, "相机关键帧目标");
    }
    for (const track of shot.actorTracks) {
      boundedString(track.id, 100, "人物轨迹 ID", true); boundedString(track.elementId, 100, "人物轨迹元素 ID", true);
      if (track.points.length > 500) fail("单条人物轨迹最多保存 500 个路径点");
      pointCount += track.points.length;
      for (const point of track.points) vector(point, 10000, "人物路径点");
    }
  }
  if (keyframeCount > 10000 || trackCount > 2000 || pointCount > 20000) fail("场景关键帧或人物轨迹总量超出限制");
  const issues = validateDirectorProject(document);
  if (issues.length) fail(`场景文档无效：${issues[0].slice(0, 160)}`);
  return { ...document, name: document.name.trim(), updatedAt: Date.now() };
}
