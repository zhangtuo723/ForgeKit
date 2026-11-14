import type { Metadata } from "next";
import { WorkbenchProjects } from "@/components/workbench-projects";

export const metadata: Metadata = { title: "我的预演项目" };
export default function WorkbenchProjectsPage() { return <WorkbenchProjects/>; }
