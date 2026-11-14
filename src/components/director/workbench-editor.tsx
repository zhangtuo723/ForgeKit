"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/client";
import { directorProjectSchema } from "@/lib/director/director-schema";
import { validateDirectorProject } from "@/lib/director/director-model";
import type { DirectorProject, DirectorShot } from "@/lib/director/director.types";
import type { WorkbenchProjectDetail, WorkbenchScene } from "@/lib/workbench-types";
import type { WorkbenchUser } from "@/lib/workbench-auth";
import "./director-utilities.css";
import "./director.css";

const Stage = dynamic(() => import("./DirectorStageDialog").then(module => module.DirectorStageDialog), {
  ssr: false,
  loading: () => <div className="director-load" role="status">正在准备 3D 编辑器…</div>,
});
type LoadedEditor = { projectName: string; scene: WorkbenchScene; document: DirectorProject; backupKey: string; savedUpdatedAt: number; conflictingBackup?: DirectorProject };
type Backup = { revision: number; document: DirectorProject };

function readBackup(key: string): Backup | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw || raw.length > 2 * 1024 * 1024) return null;
    const value = JSON.parse(raw) as Backup;
    const parsed = directorProjectSchema.safeParse(value.document);
    if (!Number.isSafeInteger(value.revision) || !parsed.success || validateDirectorProject(parsed.data).length) return null;
    return { revision: value.revision, document: parsed.data };
  } catch { return null; }
}
function persistBackup(key: string, value: Backup | null) {
  try { if (value) localStorage.setItem(key, JSON.stringify(value)); else localStorage.removeItem(key); } catch { /* Saving to MySQL continues when browser storage is unavailable. */ }
}
function filename(name: string, extension: string) { return `${name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 100) || "previs"}.${extension}`; }
function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
class EditorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <div className="director-load" role="alert"><h1>3D 场景未能启动</h1><p>请使用支持 WebGL 的浏览器并开启硬件加速，然后重新打开项目。</p><Link href="/workbench">返回项目列表</Link></div> : this.props.children; }
}

export function WorkbenchEditor({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [loaded, setLoaded] = useState<LoadedEditor>(), [error, setError] = useState("");
  const [incomingScene, setIncomingScene] = useState<WorkbenchScene>();
  const sceneRef = useRef<WorkbenchScene | null>(null), latestDraftRef = useRef<DirectorProject | null>(null), lastSavedRef = useRef(0), backupKeyRef = useRef("");
  const incomingRef = useRef<WorkbenchScene | null>(null), savesInFlight = useRef(0), loadGeneration = useRef(0);
  useEffect(() => {
    const controller = new AbortController();
    loadGeneration.current++; savesInFlight.current = 0; sceneRef.current = null; incomingRef.current = null;
    setLoaded(undefined); setIncomingScene(undefined); setError("");
    (async () => {
      const session = await api<{ user: WorkbenchUser }>("/api/workbench/auth/me", { signal: controller.signal });
      const project = await api<WorkbenchProjectDetail>(`/api/workbench/projects/${encodeURIComponent(projectId)}`, { signal: controller.signal });
      if (controller.signal.aborted) return;
      const scene = project.scenes[0];
      if (!scene) throw new Error("项目中没有可编辑的场景");
      const backupKey = `forge_director_draft:${session.user.id}:${projectId}:${scene.id}`;
      let backup = readBackup(backupKey);
      // The API already proved account ownership before looking for an old local draft.
      // A legacy UUID is only a draft-file namespace, never an authorization credential.
      if (!backup) {
        try {
          const oldVisitorId = localStorage.getItem("forge_workbench_user_id");
          if (oldVisitorId && oldVisitorId !== session.user.id) {
            const oldKey = `forge_director_draft:${oldVisitorId}:${projectId}:${scene.id}`;
            backup = readBackup(oldKey);
            if (backup) { persistBackup(backupKey, backup); persistBackup(oldKey, null); }
          }
        } catch { /* Browser storage is optional. */ }
      }
      const restored = backup?.revision === scene.revision
        ? { ...backup.document, updatedAt: Math.max(Date.now(), backup.document.updatedAt, scene.document.updatedAt) + 1 }
        : scene.document;
      sceneRef.current = scene; latestDraftRef.current = restored; lastSavedRef.current = scene.document.updatedAt; backupKeyRef.current = backupKey;
      setLoaded({ projectName: project.name, scene, document: restored, backupKey, savedUpdatedAt: scene.document.updatedAt, ...(backup && backup.revision !== scene.revision ? { conflictingBackup: backup.document } : {}) });
    })().catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "项目加载失败"); });
    return () => controller.abort();
  }, [projectId]);

  const ready = !!loaded && !loaded.conflictingBackup;
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    let requesting = false;
    const poll = async () => {
      const current = sceneRef.current;
      if (!current || requesting || document.visibilityState === "hidden") return;
      requesting = true;
      try {
        const pending = incomingRef.current;
        const knownRevision = pending?.id === current.id ? Math.max(current.revision, pending.revision) : current.revision;
        const response = await fetch(`/api/workbench/projects/${encodeURIComponent(projectId)}/scenes/${current.id}`, {
          headers: { "If-None-Match": `"scene:${current.id}:${knownRevision}"` }, cache: "no-store", signal: controller.signal,
        });
        if (response.status === 304 || !response.ok) return;
        const result = await response.json() as { data: WorkbenchScene };
        if (controller.signal.aborted || !sceneRef.current || result.data.id !== sceneRef.current.id || result.data.revision <= sceneRef.current.revision) return;
        incomingRef.current = result.data; setIncomingScene(result.data);
      } catch { /* Retry after transient connection failures; local drafts remain untouched. */ }
      finally { requesting = false; }
    };
    const timer = setInterval(poll, 2000);
    const visible = () => { if (document.visibilityState === "visible") void poll(); };
    window.addEventListener("focus", visible); document.addEventListener("visibilitychange", visible);
    return () => { clearInterval(timer); controller.abort(); window.removeEventListener("focus", visible); document.removeEventListener("visibilitychange", visible); };
  }, [ready, projectId]);

  const acceptIncomingScene = useCallback((revision: number, document: DirectorProject) => {
    const incoming = incomingRef.current, current = sceneRef.current;
    if (!incoming || !current || incoming.id !== current.id || revision !== incoming.revision || revision <= current.revision || savesInFlight.current) return false;
    sceneRef.current = incoming; latestDraftRef.current = document; lastSavedRef.current = document.updatedAt;
    persistBackup(backupKeyRef.current, null);
    return true;
  }, []);

  const rememberDraft = useCallback((document: DirectorProject) => {
    latestDraftRef.current = document;
    if (sceneRef.current && document.updatedAt !== lastSavedRef.current) persistBackup(backupKeyRef.current, { revision: sceneRef.current.revision, document });
  }, []);
  const save = useCallback(async (document: DirectorProject) => {
    const current = sceneRef.current;
    if (!current) throw new Error("场景尚未就绪，请重新打开项目");
    const generation = loadGeneration.current;
    savesInFlight.current++;
    try {
      const saved = await api<WorkbenchScene>(`/api/workbench/projects/${encodeURIComponent(projectId)}/scenes/${current.id}`, { method: "PATCH", body: JSON.stringify({ revision: current.revision, document }) });
      if (generation !== loadGeneration.current) return;
      sceneRef.current = saved; lastSavedRef.current = document.updatedAt;
      if (incomingRef.current?.id === saved.id && incomingRef.current.revision <= saved.revision) {
        incomingRef.current = null; setIncomingScene(undefined);
      }
      const draft = latestDraftRef.current;
      persistBackup(backupKeyRef.current, draft && draft.updatedAt !== document.updatedAt ? { revision: saved.revision, document: draft } : null);
    } finally { if (generation === loadGeneration.current) savesInFlight.current--; }
  }, [projectId]);
  const capture = useCallback(async (png: string, shot: DirectorShot) => {
    const name = filename(shot.name, "png"); download(await (await fetch(png)).blob(), name); return name;
  }, []);
  const exportVideo = useCallback(async (bytes: ArrayBuffer, shot: DirectorShot) => {
    const name = filename(shot.name, "webm"); download(new Blob([bytes], { type: "video/webm" }), name); return name;
  }, []);

  if (error) return <div className="director-load" role="alert"><h1>无法打开工作台项目</h1><p>{error}</p><Link href="/workbench">返回我的项目</Link></div>;
  if (!loaded) return <div className="director-load" role="status">正在读取场景与镜头…</div>;
  if (loaded.conflictingBackup) return <div className="director-load"><h1>发现未保存的本地版本</h1><p>服务器中的场景已更新。你可以先下载本地备份，再继续使用服务器版本。</p><button onClick={() => download(new Blob([JSON.stringify(loaded.conflictingBackup, null, 2)], { type: "application/json" }), filename(loaded.projectName + "-本地备份", "json"))}>下载本地未保存版本</button><button onClick={() => { persistBackup(loaded.backupKey, null); latestDraftRef.current = loaded.scene.document; setLoaded({ ...loaded, conflictingBackup: undefined, document: loaded.scene.document }); }}>使用服务器版本</button><Link href="/workbench">返回项目列表</Link></div>;
  return <EditorBoundary><Stage project={loaded.document} projectTitle={loaded.projectName} projectId={projectId} incomingScene={incomingScene} onIncomingSceneApply={acceptIncomingScene} savedUpdatedAt={loaded.savedUpdatedAt} onDraftChange={rememberDraft} onChange={save} onClose={() => router.push("/workbench")} onCapture={capture} onExportVideo={exportVideo}/></EditorBoundary>;
}
