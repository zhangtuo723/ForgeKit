import type { ReactNode } from "react";
import { requireWorkbenchSession } from "@/lib/workbench-auth";
import { WorkbenchShell } from "@/components/workbench-shell";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export default async function WorkbenchAccountLayout({ children }: { children: ReactNode }) {
  const user = await requireWorkbenchSession();
  return <WorkbenchShell user={user}>{children}</WorkbenchShell>;
}
