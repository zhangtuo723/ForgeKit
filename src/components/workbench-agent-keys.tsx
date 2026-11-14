"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Check, Copy, KeyRound, LoaderCircle, Plus, ShieldCheck, Trash2, X } from "lucide-react";
import { api, relativeTime } from "@/lib/client";

type WorkbenchKey = { id: string; name: string; prefix: string; permission: "read" | "write"; createdAt: string; lastUsedAt: string | null; expiresAt: string };
function TokenDialog({ title, subtitle, onClose, busy, children, secret }: { title: string; subtitle?: string; onClose: () => void; busy?: boolean; secret?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current!; dialog.showModal(); return () => dialog.close(); }, []);
  return <dialog className="wbs-token-dialog" ref={ref} aria-labelledby="workbench-token-dialog-title" onCancel={event => { event.preventDefault(); if (!busy && !secret) onClose(); }} onClick={event => { if (event.target === event.currentTarget && !busy && !secret) onClose(); }}><header><div><h2 id="workbench-token-dialog-title">{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{!secret && <button type="button" className="wbs-dialog-close" aria-label="关闭 Token 弹窗" disabled={busy} onClick={onClose}><X size={19}/></button>}</header>{children}</dialog>;
}

export function WorkbenchAgentKeys() {
  const [keys, setKeys] = useState<WorkbenchKey[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState(""), [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false), [pending, setPending] = useState(false), [formError, setFormError] = useState("");
  const [created, setCreated] = useState<{ token: string; key: WorkbenchKey } | null>(null), [copied, setCopied] = useState(false), [copyError, setCopyError] = useState("");
  const [revoking, setRevoking] = useState<WorkbenchKey | null>(null), [notice, setNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError("");
    api<WorkbenchKey[]>("/api/workbench/agent-keys", { signal: controller.signal }).then(result => { if (!controller.signal.aborted) setKeys(result); }).catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Token 列表加载失败"); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [version]);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(""), 4500); return () => clearTimeout(timer); }, [notice]);
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget); setPending(true); setFormError("");
    try {
      const result = await api<{ token: string; key: WorkbenchKey }>("/api/workbench/agent-keys", { method: "POST", body: JSON.stringify({ name: form.get("name"), permission: form.get("permission"), expiresInDays: Number(form.get("expiresInDays")) }) });
      setCreated(result); setCreating(false); setCopied(false); setCopyError(""); setVersion(value => value + 1);
    } catch (failure) { setFormError(failure instanceof Error ? failure.message : "创建失败，请重试"); }
    finally { setPending(false); }
  }
  async function copyToken() {
    if (!created) return;
    try { await navigator.clipboard.writeText(created.token); setCopied(true); setCopyError(""); }
    catch { setCopyError("无法自动复制，请选择上方 Token 手动复制。"); }
  }
  async function revoke() {
    if (!revoking) return; setPending(true); setFormError("");
    try { await api(`/api/workbench/agent-keys/${revoking.id}`, { method: "DELETE", body: "{}" }); setRevoking(null); setNotice("Token 已撤销"); setVersion(value => value + 1); }
    catch (failure) { setFormError(failure instanceof Error ? failure.message : "撤销失败，请重试"); }
    finally { setPending(false); }
  }
  function openCreate() { setCreating(true); setFormError(""); }
  return <main className="wbs-section"><div className="wbs-section-heading"><div><span className="wbs-eyebrow">CONNECT YOUR AGENT</span><h1>Agent Token</h1><p>为你的 Agent 创建独立凭据，让它协助搭建场景。</p></div><button className="wbs-button primary" onClick={openCreate}><Plus size={16}/> 创建 Token</button></div>
    <div className="wbs-token-guide"><ShieldCheck size={20}/><div><p><strong>只连接你的工作台项目。</strong> Agent 需要这里创建的 Token，以及导演台顶部的项目 ID，才能读取或修改该项目场景。Token 不提供项目列表、新建和删除能力。</p><p>配置到 Agent 的环境变量 <code>FORGE_WORKBENCH_API_KEY</code> 中。剧本 Studio 的 Token 不适用于这里。</p></div></div>
    {notice && <p className="wbs-message" role="status">{notice}</p>}
    <section className="wbs-panel" aria-label="我的 Agent Token">{loading ? <p className="wbs-loading" role="status"><LoaderCircle size={18} className="spin"/> 正在读取 Token</p> : error ? <div className="wbs-panel-body"><p className="wbs-message error" role="alert">{error}</p><button className="wbs-button" onClick={() => setVersion(value => value + 1)}>重新加载</button></div> : !keys.length ? <div className="wbs-empty"><KeyRound size={36} strokeWidth={1.3}/><h2>给 Agent 一把专属钥匙</h2><p>创建 Token 后，把它配置到 Agent，再提供已创建项目的 ID，即可让 Agent 搭建场景。</p><button className="wbs-button primary" onClick={openCreate}><Plus size={15}/> 创建第一个 Token</button></div> : <div className="wbs-key-list">{keys.map(key => {
      const expired = Date.parse(key.expiresAt) <= Date.now();
      return <article className="wbs-key-row" key={key.id}><div className="wbs-key-name"><strong>{key.name}</strong><code>{key.prefix}…</code></div><span className={`wbs-key-permission${expired ? " expired" : ""}`}>{expired ? "已过期" : key.permission === "write" ? "场景读写" : "仅读取"}</span><div className="wbs-key-meta">{new Date(key.expiresAt).toLocaleDateString("zh-CN")} 到期<small>{key.lastUsedAt ? `最近使用：${relativeTime(key.lastUsedAt)}` : "尚未使用"}</small></div><button type="button" aria-label={`撤销 Token ${key.name}`} onClick={() => { setFormError(""); setRevoking(key); }}>撤销</button></article>;
    })}</div>}</section>
    {creating && <TokenDialog title="创建 Agent Token" subtitle="为不同的 Agent 或用途分别创建，便于管理和撤销。" busy={pending} onClose={() => setCreating(false)}><form onSubmit={create}><div className="wbs-field"><label className="wbs-form-label" htmlFor="token-name">Token 名称</label><input className="wbs-input" id="token-name" name="name" placeholder="例如：我的场景助手" maxLength={60} required disabled={pending} autoFocus/></div><div className="wbs-field"><label className="wbs-form-label" htmlFor="token-permission">权限</label><select className="wbs-input" id="token-permission" name="permission" defaultValue="write" disabled={pending}><option value="write">场景读写 · 读取与搭建场景</option><option value="read">仅读取 · 查看场景内容</option></select></div><div className="wbs-field"><label className="wbs-form-label" htmlFor="token-expiry">有效期</label><select className="wbs-input" id="token-expiry" name="expiresInDays" defaultValue="30" disabled={pending}><option value="30">30 天</option><option value="90">90 天</option><option value="365">365 天</option></select></div>{formError && <p className="wbs-message error" role="alert">{formError}</p>}<footer className="wbs-form-footer"><button className="wbs-button" type="button" disabled={pending} onClick={() => setCreating(false)}>取消</button><button className="wbs-button primary" type="submit" disabled={pending}>{pending ? <LoaderCircle size={15} className="spin"/> : <KeyRound size={15}/>} {pending ? "正在创建" : "创建并显示 Token"}</button></footer></form></TokenDialog>}
    {created && <TokenDialog title="Token 已创建" secret onClose={() => setCreated(null)}><span className="wbs-secret-icon"><KeyRound size={25}/></span><p className="wbs-secret-warning">请保存「{created.key.name}」的完整 Token。完整内容仅显示这一次，关闭后无法再次查看。</p><label className="wbs-form-label" htmlFor="new-workbench-token">新 Token</label><textarea id="new-workbench-token" className="wbs-input wbs-secret-field" value={created.token} readOnly rows={3} autoComplete="off" spellCheck={false}/><button className="wbs-button wbs-secret-copy" onClick={() => void copyToken()} aria-label="复制新 Token">{copied ? <Check size={15}/> : <Copy size={15}/>}<span role="status">{copied ? "已复制" : "复制完整 Token"}</span></button>{copyError && <p className="wbs-message error" role="alert">{copyError}</p>}<p className="wbs-help">使用环境变量 FORGE_WORKBENCH_API_KEY 配置到你的 Agent 中，不要把 Token 发到公开聊天或代码仓库。</p><footer className="wbs-form-footer"><button className="wbs-button primary" onClick={() => setCreated(null)}>我已保存，关闭</button></footer></TokenDialog>}
    {revoking && <TokenDialog title="撤销 Agent Token" subtitle="撤销立即生效，无法恢复。" busy={pending} onClose={() => setRevoking(null)}><span className="wbs-secret-icon"><Trash2 size={24}/></span><p className="wbs-revoke-copy">确定撤销「<strong>{revoking.name}</strong>」？使用它的 Agent 将无法继续访问你的场景。</p>{formError && <p className="wbs-message error" role="alert">{formError}</p>}<footer className="wbs-form-footer"><button className="wbs-button" disabled={pending} onClick={() => setRevoking(null)} autoFocus>取消</button><button className="wbs-button danger" disabled={pending} onClick={() => void revoke()}>{pending ? <LoaderCircle size={15} className="spin"/> : <Trash2 size={15}/>} {pending ? "正在撤销" : "确认撤销"}</button></footer></TokenDialog>}
  </main>;
}
