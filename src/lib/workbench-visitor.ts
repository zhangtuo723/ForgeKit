import { ApiError } from "./api";
import { getWorkbenchSession, LEGACY_VISITOR_COOKIE } from "./workbench-auth";

// Compatibility for previously deployed clients; anonymous access is no longer granted.
export const VISITOR_COOKIE = LEGACY_VISITOR_COOKIE;
export { handleWorkbench } from "./workbench-auth";
export async function initializeVisitor(_request: Request) {
  const user = await getWorkbenchSession();
  if (!user) throw new ApiError(401, "请先注册或登录 3D 工作台");
  return { userId: user.id };
}
