"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowUpRight, Box, CheckCircle2, Clapperboard, Film, FolderOpen, LoaderCircle, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { api, relativeTime } from "@/lib/client";
import { WORKBENCH_ASPECT_RATIOS, WORKBENCH_STATUSES, workbenchStatusLabels, type WorkbenchProject, type WorkbenchProjectDetail } from "@/lib/workbench-types";
import { ListPagination, useStudioList } from "./studio-list";
import "./workbench.css";

type ProjectDialog = { mode: "create" } | { mode: "view" | "edit" | "delete"; project: WorkbenchProject };

function ProjectCover() {
  return <svg className="wb-cover-scene" viewBox="0 0 320 200" aria-hidden="true">
    <path className="wb-scene-floor" d="M24 133 157 65 294 132 161 199Z"/>
    <path className="wb-scene-wall" d="M24 133V53L157 0V65Z"/>
    <path className="wb-scene-side" d="M157 0 294 69V132L157 65Z"/>
    <path className="wb-scene-door" d="M176 26 208 42V103L176 87Z"/>
    <path className="wb-scene-top" d="M58 118 99 98 140 118 99 139Z"/>
    <path className="wb-scene-front" d="M58 118V146L99 167V139Z"/>
    <path className="wb-scene-side" d="M99 139 140 118V146L99 167Z"/>
    <path className="wb-scene-top" d="M199 117 226 103 256 118 229 132Z"/>
    <path className="wb-scene-front" d="M199 117V142L229 157V132Z"/>
    <path className="wb-scene-side" d="M229 132 256 118V143L229 157Z"/>
    <path className="wb-scene-line" d="m43 143 134-68m-94 88 132-68m-90 89 130-68M66 113l137 67M110 91l137 67"/>
    <ellipse className="wb-scene-door" cx="166" cy="135" rx="12" ry="5"/>
    <circle className="wb-scene-person" cx="166" cy="101" r="5"/>
    <path className="wb-scene-person" d="M162 108q4-3 8 0l2 16h-4v12h-4v-12h-4Z"/>
    <path className="wb-scene-light" d="M47 50 131 16V19L47 53Z"/>
  </svg>;
}

function Modal({ title, subtitle, busy, onClose, children }: { title: string; subtitle?: string; busy?: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!; dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog className="wb-modal" ref={ref} aria-labelledby="wb-modal-title" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }} onClick={event => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <div className="wb-modal-inner"><header><div><h2 id="wb-modal-title">{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button className="wb-icon-button" type="button" aria-label="关闭弹窗" disabled={busy} onClick={onClose}><X size={20}/></button></header>{children}</div>
  </dialog>;
}

function ProjectForm({ project, onClose, onSaved }: { project?: WorkbenchProject; onClose: () => void; onSaved: (name: string) => void }) {
  const [pending, setPending] = useState(false), [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true); setError("");
    try {
      const saved = await api<WorkbenchProjectDetail>(project ? `/api/workbench/projects/${project.id}` : "/api/workbench/projects", {
        method: project ? "PATCH" : "POST",
        body: JSON.stringify({ name: form.get("name"), description: form.get("description"), status: form.get("status"), aspectRatio: form.get("aspectRatio"), ...(project ? { revision: project.revision } : {}) }),
      });
      onSaved(saved.name);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "保存失败"); setPending(false); }
  }
  return <Modal title={project ? "编辑项目" : "新建预演项目"} subtitle={project ? "更新项目资料，整理你的预演计划。" : "从一个空场景开始，为镜头预留创作空间。"} busy={pending} onClose={onClose}>
    <form className="wb-form" onSubmit={submit}>
      <label htmlFor="wb-project-name">项目名称 <span>*</span></label><input id="wb-project-name" name="name" placeholder="例如：雨夜重逢 · 第一场" required maxLength={120} defaultValue={project?.name || ""} autoFocus disabled={pending}/>
      <label htmlFor="wb-project-description">项目说明 <small>选填</small></label><textarea id="wb-project-description" name="description" placeholder="记录故事背景、场景想法或预演目标…" maxLength={2000} rows={4} defaultValue={project?.description || ""} disabled={pending}/>
      <div className="wb-form-columns"><div><label htmlFor="wb-project-ratio">默认画幅</label><select id="wb-project-ratio" name="aspectRatio" defaultValue={project?.aspectRatio || "16:9"} disabled={pending}>{WORKBENCH_ASPECT_RATIOS.map(ratio => <option key={ratio} value={ratio}>{ratio}{ratio === "16:9" ? " · 横屏" : ratio === "9:16" ? " · 竖屏" : ratio === "1:1" ? " · 方形" : " · 经典"}</option>)}</select></div>
      <div><label htmlFor="wb-project-status">项目状态</label><select id="wb-project-status" name="status" defaultValue={project?.status || "draft"} disabled={pending}>{WORKBENCH_STATUSES.map(status => <option key={status} value={status}>{workbenchStatusLabels[status]}</option>)}</select></div></div>
      <p className="wb-form-note"><Film size={15}/>{project ? "默认画幅用于后续新镜头；已有镜头的画幅保留。" : "24 fps · 自动创建空场景与一个 5 秒的默认镜头。"}</p>
      {error && <p className="wb-error" role="alert">{error}</p>}
      <footer><button className="wb-button" type="button" onClick={onClose} disabled={pending}>取消</button><button className="wb-button wb-primary" type="submit" disabled={pending}>{pending ? <LoaderCircle size={16} className="spin"/> : <Plus size={16}/>} {pending ? "正在保存" : project ? "保存修改" : "创建项目"}</button></footer>
    </form>
  </Modal>;
}

function ProjectDetails({ project, onClose, onEdit }: { project: WorkbenchProject; onClose: () => void; onEdit: (project: WorkbenchProject) => void }) {
  const [detail, setDetail] = useState<WorkbenchProjectDetail>(), [error, setError] = useState(""), [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setError(""); setDetail(undefined);
    api<WorkbenchProjectDetail>(`/api/workbench/projects/${project.id}`, { signal: controller.signal }).then(value => { if (!controller.signal.aborted) setDetail(value); }).catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "详情加载失败"); });
    return () => controller.abort();
  }, [project.id, retry]);
  const value = detail || project;
  return <Modal title="项目详情" subtitle="查看项目资料与已保存的场景。" onClose={onClose}>
    <div className="wb-detail"><div className="wb-detail-heading"><span className={`wb-badge wb-status-${value.status}`}>{workbenchStatusLabels[value.status]}</span><span>{value.aspectRatio} · {value.fps} fps</span></div>
      <h3>{value.name}</h3><p className="wb-description-full">{value.description || "还没有项目说明"}</p>
      <dl className="wb-detail-meta"><div><dt>创建者</dt><dd>{value.createdBy}</dd></div><div><dt>更新时间</dt><dd>{new Date(value.updatedAt).toLocaleString("zh-CN", { hour12: false })}</dd></div><div><dt>创建时间</dt><dd>{new Date(value.createdAt).toLocaleString("zh-CN", { hour12: false })}</dd></div><div><dt>当前版本</dt><dd>v{value.revision}</dd></div></dl>
      <div className="wb-section-heading"><h4>场景与镜头</h4><span>{value.sceneCount} 个场景 · {value.shotCount} 个镜头</span></div>
      {error ? <div className="wb-error" role="alert">{error}<button className="wb-text-button" onClick={() => setRetry(count => count + 1)}>重新加载</button></div> : !detail ? <p className="wb-loading" role="status"><LoaderCircle size={18} className="spin"/> 正在读取场景</p> : detail.scenes.map(scene => <div className="wb-scene" key={scene.id}><span className="wb-scene-icon"><Box size={21}/></span><div><strong>{scene.name}</strong><p>{scene.document.elements.length} 个元素 · {scene.document.shots.map(shot => `${shot.name} / ${shot.durationSec} 秒 / ${shot.aspectRatio}`).join("，")}</p></div></div>)}
      <p className="wb-scope-note">进入导演台，布置角色与场景、规划镜头并预演。</p>
      <footer><button className="wb-button" onClick={onClose}>关闭</button><button className="wb-button" disabled={!detail} onClick={() => detail && onEdit(detail)}><Pencil size={15}/> 编辑资料</button><Link className="wb-button wb-primary" href={`/workbench/${project.id}`}>进入导演台 <ArrowUpRight size={15}/></Link></footer>
    </div>
  </Modal>;
}

function DeleteProject({ project, onClose, onDeleted }: { project: WorkbenchProject; onClose: () => void; onDeleted: () => void }) {
  const [pending, setPending] = useState(false), [error, setError] = useState("");
  async function remove() {
    setPending(true); setError("");
    try { await api(`/api/workbench/projects/${project.id}`, { method: "DELETE", body: JSON.stringify({ revision: project.revision }) }); onDeleted(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "删除失败"); setPending(false); }
  }
  return <Modal title="删除工作台项目" busy={pending} onClose={onClose}><div className="wb-delete"><span className="wb-delete-icon"><Trash2 size={25}/></span><p>确定删除「<strong>{project.name}</strong>」？</p><p className="wb-muted">项目及其全部场景、镜头数据会一并删除，无法恢复。</p>{error && <p className="wb-error" role="alert">{error}</p>}<footer><button className="wb-button" onClick={onClose} disabled={pending} autoFocus>取消</button><button className="wb-button wb-danger" onClick={remove} disabled={pending}>{pending ? <LoaderCircle size={16} className="spin"/> : <Trash2 size={16}/>} {pending ? "正在删除" : "确认删除"}</button></footer></div></Modal>;
}

export function WorkbenchProjects() {
  const [query, setQuery] = useState(""), [status, setStatus] = useState("");
  const list = useStudioList<WorkbenchProject>("/api/workbench/projects", { q: query, status });
  const [dialog, setDialog] = useState<ProjectDialog | null>(null), [notice, setNotice] = useState("");
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(""), 4500); return () => clearTimeout(timer); }, [notice]);
  function finish(message: string) { setDialog(null); setNotice(message); list.reload(); }
  return <main className="wb-page">
    <section className="wb-hero"><div><span className="wb-eyebrow">DIRECTOR WORKSPACE</span><h1>我的预演项目</h1><p>管理场景与镜头，继续你的下一次创作。</p></div><button className="wb-button wb-primary" onClick={() => setDialog({ mode: "create" })}><Plus size={16}/> 新建项目</button></section>
    <section className="wb-projects" aria-labelledby="wb-projects-title"><div className="wb-library-title"><h2 id="wb-projects-title"><FolderOpen size={15}/> 项目库</h2><span>按最近更新排序</span></div>
      <div className="wb-toolbar"><label className="wb-search"><Search size={18}/><input aria-label="搜索项目" placeholder="搜索项目名称或说明" value={query} maxLength={200} onChange={event => setQuery(event.target.value)}/>{query && <button className="wb-icon-button" aria-label="清除搜索" onClick={() => setQuery("")}><X size={15}/></button>}</label><label className="wb-filter"><span>状态</span><select aria-label="筛选项目状态" value={status} onChange={event => setStatus(event.target.value)}><option value="">全部状态</option>{WORKBENCH_STATUSES.map(value => <option key={value} value={value}>{workbenchStatusLabels[value]}</option>)}</select></label><span className="wb-result-count" role="status">{list.loading ? "正在加载…" : `${list.pagination.total} 个项目`}</span></div>
      {list.error ? <div className="wb-empty"><p className="wb-error" role="alert">{list.error}</p><button className="wb-button" onClick={list.reload}>重新加载</button></div> : list.loading ? <div className="wb-card-grid" aria-label="正在加载项目" aria-busy="true">{[0, 1, 2].map(index => <div key={index} className="wb-skeleton"><div/><span/><span/></div>)}</div> : list.items.length ? <div className="wb-card-grid">{list.items.map(project => <article className="wb-card" key={project.id}>
        <button className="wb-card-cover" aria-label={`查看项目 ${project.name}`} onClick={() => setDialog({ mode: "view", project })}><span className="wb-cover-grid"/><ProjectCover/><span className="wb-cover-ratio">{project.aspectRatio}</span><span className={`wb-badge wb-status-${project.status}`}>{workbenchStatusLabels[project.status]}</span><span className="wb-cover-caption">3D PREVIS PROJECT</span></button>
        <div className="wb-card-body"><button className="wb-card-name" onClick={() => setDialog({ mode: "view", project })}>{project.name}<ArrowUpRight size={16}/></button><p>{project.description || "从空场景开始，记录你的预演想法。"}</p><div className="wb-card-stats"><span><Box size={13}/>{project.sceneCount} 场景</span><span><Clapperboard size={13}/>{project.shotCount} 镜头</span><span>{project.fps} fps</span></div><Link href={`/workbench/${project.id}`} className="wb-enter-editor" aria-label={`进入导演台 ${project.name}`}>进入导演台 <ArrowUpRight size={15}/></Link><footer><span title={new Date(project.updatedAt).toLocaleString("zh-CN")}>{relativeTime(project.updatedAt)}更新</span><div><button className="wb-icon-button" aria-label={`编辑项目 ${project.name}`} onClick={() => setDialog({ mode: "edit", project })}><Pencil size={15}/></button><button className="wb-icon-button wb-delete-button" aria-label={`删除项目 ${project.name}`} onClick={() => setDialog({ mode: "delete", project })}><Trash2 size={15}/></button></div></footer></div>
      </article>)}</div> : <div className="wb-empty"><span><FolderOpen size={33} strokeWidth={1.3}/></span><h3>{query || status ? "没有找到匹配的项目" : "第一个镜头，从这里开始"}</h3><p>{query || status ? "试试其他关键词，或调整状态筛选。" : "创建一个预演项目，保存场景与镜头的起点。"}</p><button className="wb-button wb-primary" onClick={() => query || status ? (setQuery(""), setStatus("")) : setDialog({ mode: "create" })}>{query || status ? "清除筛选" : <><Plus size={16}/> 创建第一个项目</>}</button></div>}
      {!list.error && <ListPagination pagination={list.pagination} disabled={list.loading} onPage={list.setPage} onPageSize={list.setPageSize}/>}
    </section>
    <footer className="wb-page-footer"><span>ForgeKit · 让每个镜头，有迹可循。</span><span><Box size={13}/> 3D 导演工作空间</span></footer>
    {notice && <div className="wb-toast" role="status"><CheckCircle2 size={18}/>{notice}</div>}
    {dialog?.mode === "create" && <ProjectForm onClose={() => setDialog(null)} onSaved={name => finish(`已创建「${name}」`)}/>}
    {dialog?.mode === "edit" && <ProjectForm project={dialog.project} onClose={() => setDialog(null)} onSaved={name => finish(`已保存「${name}」`)}/>}
    {dialog?.mode === "view" && <ProjectDetails project={dialog.project} onClose={() => setDialog(null)} onEdit={project => setDialog({ mode: "edit", project })}/>}
    {dialog?.mode === "delete" && <DeleteProject project={dialog.project} onClose={() => setDialog(null)} onDeleted={() => finish("项目已删除")}/>}
  </main>;
}
