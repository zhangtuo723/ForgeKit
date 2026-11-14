import { randomUUID } from "node:crypto";
import { ApiError, text } from "./api";
import { execute, first, rows, transaction, type Connection } from "./db";
import { containsPattern, listOptions, paginationFor } from "./pagination";
import { WORKBENCH_ASPECT_RATIOS, WORKBENCH_STATUSES, type PrevisDocument, type WorkbenchProject, type WorkbenchProjectDetail, type WorkbenchScene } from "./workbench-types";
import { parseWorkbenchSceneDocument } from "./workbench-scene-validation";
import { sceneEtagMatches, workbenchSceneEtag, type WorkbenchSceneResult } from "./workbench-scene-response";

const columns = "p.id,p.name,p.description,p.status,p.aspectRatio,p.fps,p.revision,p.createdBy,p.createdAt,p.updatedAt";
const counts = "(SELECT COUNT(*) FROM workbench_scenes s WHERE s.projectId=p.id) sceneCount,(SELECT COALESCE(SUM(JSON_LENGTH(s.document,'$.shots')),0) FROM workbench_scenes s WHERE s.projectId=p.id) shotCount";

function choice<T extends string>(value: unknown, choices: readonly T[], label: string): T {
  if (typeof value !== "string" || !choices.includes(value as T)) throw new ApiError(400, `${label}无效`);
  return value as T;
}
function revision(value: unknown) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) throw new ApiError(400, "请提供有效的项目版本号");
  return value;
}
function fields(input: Record<string, unknown>, existing?: WorkbenchProject) {
  const data = { description: "", status: "draft", aspectRatio: "16:9", ...existing, ...input };
  return {
    name: text(data, "name", "项目名称", 120),
    description: text(data, "description", "项目说明", 2000, false),
    status: choice(data.status, WORKBENCH_STATUSES, "项目状态"),
    aspectRatio: choice(data.aspectRatio, WORKBENCH_ASPECT_RATIOS, "默认画幅"),
  };
}

export async function listWorkbenchProjects(userId: string, query: URLSearchParams) {
  // The shared parser's status vocabulary is specific to screenplays.
  const pagingQuery = new URLSearchParams(query); pagingQuery.delete("status");
  const options = listOptions(pagingQuery);
  const status = query.get("status") || "";
  if (status) choice(status, WORKBENCH_STATUSES, "项目状态");
  const where: string[] = ["p.ownerId=?"], values: string[] = [userId];
  if (options.q) { where.push("(p.name LIKE ? ESCAPE '!' OR p.description LIKE ? ESCAPE '!')"); values.push(containsPattern(options.q), containsPattern(options.q)); }
  if (status) { where.push("p.status=?"); values.push(status); }
  const clause = where.length ? ` WHERE ${where.join(" AND ")}` : "";
  return transaction(async connection => {
    const result = await first<{ total: number }>(`SELECT COUNT(*) total FROM workbench_projects p${clause}`, values, connection);
    const pagination = paginationFor(result!.total, options);
    const data = await rows<WorkbenchProject>(`SELECT ${columns},${counts} FROM workbench_projects p${clause} ORDER BY p.updatedAt DESC,p.id DESC LIMIT ${pagination.pageSize} OFFSET ${(pagination.page - 1) * pagination.pageSize}`, values, connection);
    return { data, pagination };
  });
}

async function projectById(userId: string, id: string, connection?: Connection, lock = false) {
  const result = await first<WorkbenchProject>(`SELECT ${columns} FROM workbench_projects p WHERE p.id=? AND p.ownerId=?${lock ? " FOR UPDATE" : ""}`, [id, userId], connection);
  if (!result) throw new ApiError(404, "工作台项目不存在或已被删除");
  return result;
}
export async function workbenchProjectDetail(userId: string, id: string): Promise<WorkbenchProjectDetail> {
  return transaction(async connection => {
    const project = await projectById(userId, id, connection);
    const sceneRows = await rows<Omit<WorkbenchScene, "document"> & { document: string | PrevisDocument }>("SELECT id,projectId,name,document,revision,createdAt,updatedAt FROM workbench_scenes WHERE projectId=? ORDER BY createdAt,id", [id], connection);
    const scenes = sceneRows.map(scene => ({ ...scene, document: typeof scene.document === "string" ? JSON.parse(scene.document) as PrevisDocument : scene.document }));
    return { ...project, scenes, sceneCount: scenes.length, shotCount: scenes.reduce((total, scene) => total + scene.document.shots.length, 0) };
  });
}

function emptyScene(name: string, aspectRatio: WorkbenchProject["aspectRatio"]): PrevisDocument {
  const shotId = randomUUID();
  const position = { x: 0, y: 2.3, z: 7.5 }, target = { x: 0, y: 1, z: 0 };
  return {
    version: 2, fps: 24, name, backgroundColor: "#10131b", groundColor: "#272a31", showGround: true, showGrid: true, elements: [],
    shots: [{ id: shotId, name: "镜头 01", durationSec: 5, aspectRatio, position, target, fov: 45, rollDeg: 0, cameraMove: "static", cameraKeyframes: [{ id: randomUUID(), frame: 0, position, target, fov: 45, interpolation: "smooth" }], actorTracks: [], cameraConstraint: { mode: "free", targetOffset: { x: 0, y: 1.45, z: 0 }, followOffset: { x: 0, y: 1.8, z: -4 } }, locked: false }],
    activeShotId: shotId, updatedAt: Date.now(),
  };
}

export async function createWorkbenchProject(userId: string, input: Record<string, unknown>, actorName = "创作者") {
  const data = fields(input), id = randomUUID(), now = new Date().toISOString();
  await transaction(async connection => {
    await execute("INSERT INTO workbench_projects(id,ownerId,name,description,status,aspectRatio,fps,revision,createdBy,createdAt,updatedAt) VALUES (?,?,?,?,?,?,24,1,?,?,?)", [id, userId, data.name, data.description, data.status, data.aspectRatio, actorName, now, now], connection);
    await execute("INSERT INTO workbench_scenes(id,projectId,name,document,revision,createdAt,updatedAt) VALUES (?,?,?,?,1,?,?)", [randomUUID(), id, "场景 01", JSON.stringify(emptyScene("场景 01", data.aspectRatio)), now, now], connection);
  });
  return workbenchProjectDetail(userId, id);
}
export async function updateWorkbenchProject(userId: string, id: string, input: Record<string, unknown>) {
  const expected = revision(input.revision);
  await transaction(async connection => {
    const existing = await projectById(userId, id, connection, true);
    if (existing.revision !== expected) throw new ApiError(409, "项目已被其他页面修改，请刷新后重试");
    const data = fields(input, existing);
    await execute("UPDATE workbench_projects SET name=?,description=?,status=?,aspectRatio=?,revision=revision+1,updatedAt=? WHERE id=? AND ownerId=?", [data.name, data.description, data.status, data.aspectRatio, new Date().toISOString(), id, userId], connection);
  });
  return workbenchProjectDetail(userId, id);
}
export async function deleteWorkbenchProject(userId: string, id: string, expected: unknown) {
  const version = revision(expected);
  await transaction(async connection => {
    const existing = await projectById(userId, id, connection, true);
    if (existing.revision !== version) throw new ApiError(409, "项目已被其他页面修改，请刷新后重试");
    await execute("DELETE FROM workbench_projects WHERE id=? AND ownerId=?", [id, userId], connection);
  });
}

type SceneRow = Omit<WorkbenchScene, "document"> & { document: string | PrevisDocument };
function sceneRecord(row: SceneRow): WorkbenchScene {
  return { ...row, document: typeof row.document === "string" ? JSON.parse(row.document) as PrevisDocument : row.document };
}
async function sceneById(projectId: string, sceneId: string, connection: Connection, lock = false) {
  const scene = await first<SceneRow>(`SELECT id,projectId,name,document,revision,createdAt,updatedAt FROM workbench_scenes WHERE projectId=? AND id=?${lock ? " FOR UPDATE" : ""}`, [projectId, sceneId], connection);
  if (!scene) throw new ApiError(404, "场景不存在或已被删除");
  return sceneRecord(scene);
}
export async function workbenchSceneDetail(userId: string, projectId: string, sceneId: string) {
  return transaction(async connection => {
    await projectById(userId, projectId, connection);
    return sceneById(projectId, sceneId, connection);
  });
}
export async function workbenchSceneIfChanged(userId: string, projectId: string, sceneId: string, ifNoneMatch: string | null): Promise<WorkbenchSceneResult> {
  return transaction(async connection => {
    await projectById(userId, projectId, connection);
    // Poll only the version first: unchanged scenes do not read the JSON document.
    const version = await first<Pick<WorkbenchScene, "id" | "revision">>("SELECT id,revision FROM workbench_scenes WHERE projectId=? AND id=?", [projectId, sceneId], connection);
    if (!version) throw new ApiError(404, "场景不存在或已被删除");
    const etag = workbenchSceneEtag(version);
    return { etag, scene: sceneEtagMatches(ifNoneMatch, etag) ? null : await sceneById(projectId, sceneId, connection) };
  });
}
export async function updateWorkbenchScene(userId: string, projectId: string, sceneId: string, input: Record<string, unknown>): Promise<WorkbenchScene> {
  const expected = revision(input.revision);
  const document = parseWorkbenchSceneDocument(input.document);
  return transaction(async connection => {
    // All writes lock the owned parent first, consistently with project edits/deletes.
    await projectById(userId, projectId, connection, true);
    const existing = await sceneById(projectId, sceneId, connection, true);
    if (existing.revision !== expected) throw new ApiError(409, "场景已被其他页面修改，请重新加载后再保存");
    const now = new Date().toISOString();
    await execute("UPDATE workbench_scenes SET name=?,document=?,revision=revision+1,updatedAt=? WHERE id=? AND projectId=?", [document.name, JSON.stringify(document), now, sceneId, projectId], connection);
    await execute("UPDATE workbench_projects SET updatedAt=?,revision=revision+1 WHERE id=? AND ownerId=?", [now, projectId, userId], connection);
    return { ...existing, name: document.name, document, revision: existing.revision + 1, updatedAt: now };
  });
}

async function agentProjectById(userId: string, projectId: string, connection: Connection, lock = false) {
  const project = await first<{ id: string }>(`SELECT id FROM workbench_projects WHERE id=? AND ownerId=?${lock ? " FOR UPDATE" : ""}`, [projectId, userId], connection);
  if (!project) throw new ApiError(404, "工作台项目不存在或已被删除");
  return project;
}
async function firstProjectSceneVersion(projectId: string, connection: Connection, lock = false) {
  const scene = await first<Pick<WorkbenchScene, "id" | "revision">>(`SELECT id,revision FROM workbench_scenes WHERE projectId=? ORDER BY createdAt,id LIMIT 1${lock ? " FOR UPDATE" : ""}`, [projectId], connection);
  if (!scene) throw new ApiError(404, "项目中没有可操作的导演场景");
  return scene;
}

/** An account-owned Workbench key controls scenes only within that account. */
export async function workbenchAgentSceneDetail(userId: string, projectId: string, ifNoneMatch: string | null = null): Promise<WorkbenchSceneResult> {
  return transaction(async connection => {
    await agentProjectById(userId, projectId, connection);
    const version = await firstProjectSceneVersion(projectId, connection);
    const etag = workbenchSceneEtag(version);
    return { etag, scene: sceneEtagMatches(ifNoneMatch, etag) ? null : await sceneById(projectId, version.id, connection) };
  });
}
export async function updateWorkbenchAgentScene(userId: string, projectId: string, input: Record<string, unknown>): Promise<WorkbenchScene> {
  if (Object.keys(input).some(key => key !== "revision" && key !== "document")) throw new ApiError(400, "Agent 仅支持保存场景 document 与 revision，不能管理项目资料");
  const expected = revision(input.revision);
  const document = parseWorkbenchSceneDocument(input.document);
  return transaction(async connection => {
    // Keep the same parent -> scene lock order as browser writes and deletes.
    await agentProjectById(userId, projectId, connection, true);
    const target = await firstProjectSceneVersion(projectId, connection, true);
    const existing = await sceneById(projectId, target.id, connection);
    if (existing.revision !== expected) throw new ApiError(409, "场景已被其他页面或 Agent 修改，请重新读取后再保存");
    const now = new Date().toISOString();
    await execute("UPDATE workbench_scenes SET name=?,document=?,revision=revision+1,updatedAt=? WHERE id=? AND projectId=?", [document.name, JSON.stringify(document), now, existing.id, projectId], connection);
    await execute("UPDATE workbench_projects SET updatedAt=?,revision=revision+1 WHERE id=? AND ownerId=?", [now, projectId, userId], connection);
    return { ...existing, name: document.name, document, revision: existing.revision + 1, updatedAt: now };
  });
}
