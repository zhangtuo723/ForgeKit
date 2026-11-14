import type { Metadata } from "next";
import { WorkbenchAgentKeys } from "@/components/workbench-agent-keys";

export const metadata: Metadata = { title: "Agent Token" };
export default function WorkbenchIntegrationsPage() { return <WorkbenchAgentKeys/>; }
