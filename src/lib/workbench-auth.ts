import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ApiError, handle, text } from "./api";
import { secureCookie } from "./auth";
import { execute, first, transaction, type Connection } from "./db";
import { hashPassword, validatePassword, verifyPassword } from "./password.mjs";

export type WorkbenchUser = { id: string; email: string; name: string; bio: string; createdAt: string; updatedAt: string };
type Account = WorkbenchUser & { passwordHash: string; isActive: number };
export const WORKBENCH_SESSION_COOKIE = "forge_workbench_session";
export const LEGACY_VISITOR_COOKIE = "forge_workbench_visitor";
const userColumns = "id,email,name,bio,createdAt,updatedAt";
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const dummyHash = "scrypt$v1$32768$8$3$64$" + "0".repeat(32) + "$" + "0".repeat(128);
const windowMs = 15 * 60 * 1000;

function publicUser(account: WorkbenchUser): WorkbenchUser {
  const { id, email, name, bio, createdAt, updatedAt } = account;
  return { id, email, name, bio, createdAt, updatedAt };
}
function emailAddress(input: Record<string, unknown>) {
  const email = text(input, "email", "邮箱", 254).toLowerCase();
  if (!/^[\x21-\x7e]+$/.test(email) || !/^[^\s@]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/.test(email)) throw new ApiError(400, "请输入有效的邮箱地址");
  return email;
}
function passwordValue(value: unknown, label = "密码") {
  if (!validatePassword(value)) throw new ApiError(400, `${label}须为 8 到 256 个字符，不能包含换行`);
  return value;
}
async function rateAttempt(kind: "login" | "register" | "password", email: string, max: number) {
  const key = digest(`${kind}:${email}`), now = Date.now(), cutoff = now - windowMs;
  await execute("INSERT INTO workbench_auth_attempts (`key`,count,windowStart) VALUES (?,1,?) ON DUPLICATE KEY UPDATE count=IF(windowStart<?,1,count+1),windowStart=IF(windowStart<?,?,windowStart)", [key, now, cutoff, cutoff, now]);
  const value = await first<{ count: number }>("SELECT count FROM workbench_auth_attempts WHERE `key`=?", [key]);
  await execute("DELETE FROM workbench_auth_attempts WHERE windowStart<? LIMIT 100", [cutoff]);
  if (value && value.count > max) throw new ApiError(429, "尝试次数过多，请 15 分钟后再试");
  return key;
}
async function claimLegacyProjects(userId: string, connection: Connection) {
  const token = (await cookies()).get(LEGACY_VISITOR_COOKIE)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return 0;
  const visitor = await first<{ id: string }>("SELECT id FROM workbench_visitors WHERE tokenHash=? FOR UPDATE", [digest(token)], connection);
  if (!visitor) return 0;
  // Claimed projects lose their legacy identity and cannot be claimed by a later login.
  const result = await execute("UPDATE workbench_projects SET ownerId=?,userId=NULL,updatedAt=?,revision=revision+1 WHERE userId=? AND ownerId IS NULL", [userId, new Date().toISOString(), visitor.id], connection);
  return result.affectedRows;
}
async function insertSession(userId: string, remember: boolean, connection: Connection) {
  const token = randomBytes(32).toString("hex"), maxAge = (remember ? 7 * 24 : 12) * 3600;
  await execute("DELETE FROM workbench_sessions WHERE expiresAt<=?", [Date.now()], connection);
  await execute("INSERT INTO workbench_sessions(tokenHash,userId,expiresAt) VALUES (?,?,?)", [digest(token), userId, Date.now() + maxAge * 1000], connection);
  return { token, maxAge };
}
async function sessionCookie(request: Request, session: { token: string; maxAge: number }) {
  (await cookies()).set(WORKBENCH_SESSION_COOKIE, session.token, { httpOnly: true, secure: secureCookie(request), sameSite: "lax", path: "/", maxAge: session.maxAge });
}

export async function getWorkbenchSession(): Promise<WorkbenchUser | null> {
  const token = (await cookies()).get(WORKBENCH_SESSION_COOKIE)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return await first<WorkbenchUser>(`SELECT ${userColumns.split(",").map(column => `u.${column}`).join(",")} FROM workbench_sessions s JOIN workbench_users u ON u.id=s.userId WHERE s.tokenHash=? AND s.expiresAt>? AND u.isActive=1`, [digest(token), Date.now()]) || null;
}
export async function requireWorkbenchSession(nextPath = "/workbench"): Promise<WorkbenchUser> {
  const user = await getWorkbenchSession();
  const safeNext = /^\/workbench(?:\/[^?#\\]*)?$/.test(nextPath) && !nextPath.includes("//") ? nextPath : "/workbench";
  if (!user) redirect(`/workbench/login?next=${encodeURIComponent(safeNext)}`);
  return user;
}
export function handleWorkbench(request: Request, handler: (userId: string, user: WorkbenchUser) => Promise<Response>, write = false) {
  return handle(request, async () => {
    const user = await getWorkbenchSession();
    if (!user) throw new ApiError(401, "请先登录 3D 工作台");
    return handler(user.id, user);
  }, { public: true, write });
}

export async function registerWorkbenchUser(request: Request, input: Record<string, unknown>) {
  const email = emailAddress(input), password = passwordValue(input.password), name = text(input, "name", "昵称", 80);
  await rateAttempt("register", email, 5);
  if (await first("SELECT id FROM workbench_users WHERE email=?", [email])) throw new ApiError(409, "该邮箱已注册，请直接登录");
  const encoded = await hashPassword(password), now = new Date().toISOString();
  const user: WorkbenchUser = { id: randomUUID(), email, name, bio: "", createdAt: now, updatedAt: now };
  let result;
  try {
    result = await transaction(async connection => {
      await execute("INSERT INTO workbench_users(id,email,passwordHash,name,bio,isActive,createdAt,updatedAt) VALUES (?,?,?,?,?,1,?,?)", [user.id, email, encoded, name, "", now, now], connection);
      const claimedProjects = await claimLegacyProjects(user.id, connection);
      const session = await insertSession(user.id, false, connection);
      return { claimedProjects, session };
    });
  } catch (error) { if ((error as { code?: string }).code === "ER_DUP_ENTRY") throw new ApiError(409, "该邮箱已注册，请直接登录"); throw error; }
  await sessionCookie(request, result.session);
  return { user, claimedProjects: result.claimedProjects };
}
export async function loginWorkbenchUser(request: Request, input: Record<string, unknown>) {
  const email = emailAddress(input), password = passwordValue(input.password);
  if (input.remember !== undefined && typeof input.remember !== "boolean") throw new ApiError(400, "记住登录状态格式不正确");
  const rateKey = await rateAttempt("login", email, 10);
  const account = await first<Account>(`SELECT ${userColumns},passwordHash,isActive FROM workbench_users WHERE email=?`, [email]);
  const valid = await verifyPassword(password, account?.passwordHash || dummyHash);
  if (!account || !account.isActive || !valid) throw new ApiError(401, "邮箱或密码不正确");
  const result = await transaction(async connection => {
    const current = await first<Account>(`SELECT ${userColumns},passwordHash,isActive FROM workbench_users WHERE id=? FOR UPDATE`, [account.id], connection);
    if (!current || !current.isActive || !timingSafeEqual(Buffer.from(digest(current.passwordHash), "hex"), Buffer.from(digest(account.passwordHash), "hex"))) throw new ApiError(401, "账号状态已改变，请重新登录");
    const claimedProjects = await claimLegacyProjects(current.id, connection);
    const session = await insertSession(current.id, input.remember === true, connection);
    await execute("DELETE FROM workbench_auth_attempts WHERE `key`=?", [rateKey], connection);
    return { user: publicUser(current), claimedProjects, session };
  });
  await sessionCookie(request, result.session);
  return { user: result.user, claimedProjects: result.claimedProjects };
}
export async function logoutWorkbenchUser(request: Request) {
  const store = await cookies(), token = store.get(WORKBENCH_SESSION_COOKIE)?.value;
  if (token && /^[a-f0-9]{64}$/.test(token)) await execute("DELETE FROM workbench_sessions WHERE tokenHash=?", [digest(token)]);
  store.set(WORKBENCH_SESSION_COOKIE, "", { httpOnly: true, secure: secureCookie(request), sameSite: "lax", path: "/", maxAge: 0 });
}
export async function updateWorkbenchProfile(userId: string, input: Record<string, unknown>) {
  if (Object.keys(input).some(key => key !== "name" && key !== "bio")) throw new ApiError(400, "个人资料仅支持修改昵称和简介");
  return transaction(async connection => {
    const current = await first<WorkbenchUser>(`SELECT ${userColumns} FROM workbench_users WHERE id=? AND isActive=1 FOR UPDATE`, [userId], connection);
    if (!current) throw new ApiError(401, "登录已失效，请重新登录");
    const data = { ...current, ...input }, name = text(data, "name", "昵称", 80), bio = text(data, "bio", "个人简介", 1000, false), updatedAt = new Date().toISOString();
    await execute("UPDATE workbench_users SET name=?,bio=?,updatedAt=? WHERE id=?", [name, bio, updatedAt, userId], connection);
    return { ...current, name, bio, updatedAt };
  });
}
export async function changeWorkbenchPassword(request: Request, userId: string, input: Record<string, unknown>) {
  const currentPassword = passwordValue(input.currentPassword, "当前密码"), nextPassword = passwordValue(input.newPassword, "新密码");
  const rateKey = await rateAttempt("password", userId, 10);
  const account = await first<Account>(`SELECT ${userColumns},passwordHash,isActive FROM workbench_users WHERE id=?`, [userId]);
  if (!account || !account.isActive || !await verifyPassword(currentPassword, account.passwordHash)) throw new ApiError(400, "当前密码不正确");
  const encoded = await hashPassword(nextPassword);
  const session = await transaction(async connection => {
    const current = await first<Account>("SELECT passwordHash,isActive FROM workbench_users WHERE id=? FOR UPDATE", [userId], connection);
    if (!current || !current.isActive || current.passwordHash !== account.passwordHash) throw new ApiError(409, "密码已在其他页面修改，请重新登录");
    await execute("UPDATE workbench_users SET passwordHash=?,updatedAt=? WHERE id=?", [encoded, new Date().toISOString(), userId], connection);
    await execute("DELETE FROM workbench_sessions WHERE userId=?", [userId], connection);
    await execute("DELETE FROM workbench_auth_attempts WHERE `key`=?", [rateKey], connection);
    return insertSession(userId, false, connection);
  });
  await sessionCookie(request, session);
}
