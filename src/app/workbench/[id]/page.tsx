import type { Metadata } from "next";
import { WorkbenchEditor } from "@/components/director/workbench-editor";
import { requireWorkbenchSession } from "@/lib/workbench-auth";

export const metadata: Metadata = { title: "3D 导演台" };
export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireWorkbenchSession(`/workbench/${encodeURIComponent(id)}`);
  return <WorkbenchEditor projectId={id}/>;
}
