import type { DirectorProject } from "./director/director.types";

export const WORKBENCH_STATUSES = ["draft", "active", "archived"] as const;
export const WORKBENCH_ASPECT_RATIOS = ["16:9", "9:16", "4:3", "1:1"] as const;
export type WorkbenchStatus = typeof WORKBENCH_STATUSES[number];
export type WorkbenchAspectRatio = typeof WORKBENCH_ASPECT_RATIOS[number];
export const workbenchStatusLabels: Record<WorkbenchStatus, string> = { draft: "草稿", active: "预演中", archived: "已归档" };

export type WorkbenchProject = {
  id: string;
  name: string;
  description: string;
  status: WorkbenchStatus;
  aspectRatio: WorkbenchAspectRatio;
  fps: 24;
  revision: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  sceneCount: number;
  shotCount: number;
};

export type PrevisDocument = DirectorProject;
export type WorkbenchScene = { id: string; projectId: string; name: string; document: PrevisDocument; revision: number; createdAt: string; updatedAt: string };
export type WorkbenchProjectDetail = WorkbenchProject & { scenes: WorkbenchScene[] };
