import { success } from "@/lib/api";
import { handleWorkbench } from "@/lib/workbench-auth";
export const runtime = "nodejs";
export async function GET(request: Request) { return handleWorkbench(request, async (_id, user) => success({ user })); }
