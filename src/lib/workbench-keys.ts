import { createHash, randomBytes, randomUUID } from "node:crypto";
import { ApiError, text } from "./api";
import { execute, first, rows, transaction } from "./db";

export type WorkbenchAgentKey = { id: string; name: string; prefix: string; permission: "read" | "write"; createdAt: string; lastUsedAt: string | null; expiresAt: string };
const columns = "id,name,prefix,permission,createdAt,lastUsedAt,expiresAt";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export async function listWorkbenchAgentKeys(userId: string) {
  return rows<WorkbenchAgentKey>(`SELECT ${columns} FROM workbench_agent_keys WHERE userId=? ORDER BY createdAt DESC,id`, [userId]);
}
export async function createWorkbenchAgentKey(userId: string, input: Record<string, unknown>) {
  const name = text(input, "name", "Token 名称", 60);
  if (input.permission !== "read" && input.permission !== "write") throw new ApiError(400, "请选择只读或读写权限");
  if (![30, 90, 365].includes(input.expiresInDays as number)) throw new ApiError(400, "有效期仅支持 30、90 或 365 天");
  return transaction(async connection => {
    const user = await first<{ id: string }>("SELECT id FROM workbench_users WHERE id=? AND isActive=1 FOR UPDATE", [userId], connection);
    if (!user) throw new ApiError(401, "登录已失效，请重新登录");
    const now = new Date();
    const count = await first<{ total: number }>("SELECT COUNT(*) total FROM workbench_agent_keys WHERE userId=? AND expiresAt>?", [userId, now.toISOString()], connection);
    if (count!.total >= 20) throw new ApiError(400, "最多保留 20 个有效 Token，请先撤销不用的 Token");
    const token = `fg_workbench_${randomBytes(32).toString("hex")}`;
    const key: WorkbenchAgentKey = { id: randomUUID(), name, prefix: token.slice(0, 24), permission: input.permission as "read" | "write", createdAt: now.toISOString(), lastUsedAt: null, expiresAt: new Date(now.getTime() + Number(input.expiresInDays) * 86400000).toISOString() };
    await execute("INSERT INTO workbench_agent_keys(id,userId,name,prefix,tokenHash,permission,createdAt,lastUsedAt,expiresAt) VALUES (?,?,?,?,?,?,?,NULL,?)", [key.id, userId, key.name, key.prefix, hash(token), key.permission, key.createdAt, key.expiresAt], connection);
    return { token, key };
  });
}
export async function revokeWorkbenchAgentKey(userId: string, id: string) {
  const result = await execute("DELETE FROM workbench_agent_keys WHERE userId=? AND id=?", [userId, id]);
  if (!result.affectedRows) throw new ApiError(404, "Token 不存在或已撤销");
}
export async function authenticateWorkbenchAgent(request: Request, write: boolean) {
  const match = /^Bearer (fg_workbench_[a-f0-9]{64})$/i.exec(request.headers.get("authorization") || "");
  if (!match) throw new ApiError(401, "工作台 Agent Token 无效，请使用当前账户创建的独立 Token");
  const key = await first<{ id: string; userId: string; permission: "read" | "write"; expiresAt: string }>("SELECT k.id,k.userId,k.permission,k.expiresAt FROM workbench_agent_keys k JOIN workbench_users u ON u.id=k.userId WHERE k.tokenHash=? AND u.isActive=1", [hash(match[1])]);
  const expiresAt = key ? Date.parse(key.expiresAt) : NaN;
  if (!key || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) throw new ApiError(401, "工作台 Agent Token 无效、已过期或已撤销");
  if (write && key.permission !== "write") throw new ApiError(403, "此工作台 Token 只有读取权限");
  const updated = await execute("UPDATE workbench_agent_keys SET lastUsedAt=? WHERE id=? AND userId=? AND expiresAt>?", [new Date().toISOString(), key.id, key.userId, new Date().toISOString()]);
  if (!updated.affectedRows) throw new ApiError(401, "工作台 Agent Token 已失效");
  return key.userId;
}
