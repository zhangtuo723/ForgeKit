import type { Metadata } from "next";
import { requireWorkbenchSession } from "@/lib/workbench-auth";
import { WorkbenchProfile } from "@/components/workbench-profile";

export const metadata: Metadata = { title: "个人资料" };
export default async function WorkbenchProfilePage() {
  const user = await requireWorkbenchSession("/workbench/profile");
  return <WorkbenchProfile initialUser={user}/>;
}
