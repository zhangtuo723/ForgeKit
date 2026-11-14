import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getWorkbenchSession } from "@/lib/workbench-auth";
import { workbenchReturnPath } from "@/lib/workbench-return-path";
import { WorkbenchAuthForm } from "@/components/workbench-auth-form";

export const metadata: Metadata = { title: "登录 3D 工作台" };
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export default async function WorkbenchLoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = workbenchReturnPath((await searchParams).next);
  if (await getWorkbenchSession()) redirect(next);
  return <WorkbenchAuthForm mode="login" next={next}/>;
}
