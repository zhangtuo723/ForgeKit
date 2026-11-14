"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, KeyRound, LoaderCircle, Save, ShieldCheck } from "lucide-react";
import { api } from "@/lib/client";
import type { WorkbenchUser } from "@/lib/workbench-auth";

export function WorkbenchProfile({ initialUser }: { initialUser: WorkbenchUser }) {
  const router = useRouter();
  const [user, setUser] = useState(initialUser), [name, setName] = useState(initialUser.name), [bio, setBio] = useState(initialUser.bio);
  const [saving, setSaving] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [changing, setChanging] = useState(false), [passwordError, setPasswordError] = useState(""), [passwordNotice, setPasswordNotice] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const saved = await api<WorkbenchUser>("/api/workbench/profile", { method: "PATCH", body: JSON.stringify({ name, bio }) });
      setUser(saved); setName(saved.name); setBio(saved.bio); setNotice("个人资料已保存"); router.refresh();
    } catch (failure) { setError(failure instanceof Error ? failure.message : "保存失败，请重试"); }
    finally { setSaving(false); }
  }
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const element = event.currentTarget, data = new FormData(element);
    setChanging(true); setPasswordError(""); setPasswordNotice("");
    if (data.get("newPassword") !== data.get("confirmPassword")) { setPasswordError("两次输入的新密码不一致"); setChanging(false); return; }
    try {
      await api("/api/workbench/auth/password", { method: "POST", body: JSON.stringify({ currentPassword: data.get("currentPassword"), newPassword: data.get("newPassword") }) });
      element.reset(); setPasswordNotice("密码已更新，其他已登录会话已退出。当前登录继续有效。");
    } catch (failure) { setPasswordError(failure instanceof Error ? failure.message : "密码更新失败，请重试"); }
    finally { setChanging(false); }
  }
  return <main className="wbs-section"><div className="wbs-section-heading"><div><span className="wbs-eyebrow">YOUR ACCOUNT</span><h1>个人资料</h1><p>完善你的创作者资料，管理账户与登录密码。</p></div></div>
    <div className="wbs-profile-grid"><section className="wbs-panel" aria-labelledby="profile-information-title"><header className="wbs-panel-header"><h2 id="profile-information-title">基本信息</h2><p>昵称将显示在你的项目与工作空间中。</p></header><div className="wbs-panel-body"><div className="wbs-profile-summary"><span className="wbs-profile-avatar">{user.name.trim().slice(0, 1).toUpperCase() || "F"}</span><div><strong>{user.name}</strong><p>{user.email}</p></div></div>
      <form onSubmit={save}><div className="wbs-field"><label className="wbs-form-label" htmlFor="profile-name">昵称</label><input className="wbs-input" id="profile-name" name="name" value={name} onChange={event => setName(event.target.value)} autoComplete="nickname" required maxLength={80} disabled={saving}/></div><div className="wbs-field"><label className="wbs-form-label" htmlFor="profile-email">登录邮箱</label><input className="wbs-input" id="profile-email" type="email" value={user.email} autoComplete="email" readOnly/><p className="wbs-help">邮箱用于登录，当前不能在此修改。</p></div><div className="wbs-field"><label className="wbs-form-label" htmlFor="profile-bio">个人简介</label><textarea className="wbs-input" id="profile-bio" name="bio" rows={4} maxLength={1000} placeholder="介绍你的创作方向，或记录一点关于自己的想法。" value={bio} onChange={event => setBio(event.target.value)} disabled={saving} style={{ resize: "vertical", lineHeight: 1.8, minHeight: 110 }}/><p className="wbs-help">选填，最多 1000 个字符。</p></div>{error && <p className="wbs-message error" role="alert">{error}</p>}{notice && <p className="wbs-message" role="status"><Check size={13} style={{ display: "inline", verticalAlign: "middle", marginRight: 5 }}/>{notice}</p>}<footer className="wbs-form-footer"><span><ShieldCheck size={12} style={{ display: "inline", verticalAlign: "middle", marginRight: 4 }}/> 资料仅用于当前工作台账户</span><button className="wbs-button primary" type="submit" disabled={saving}>{saving ? <LoaderCircle size={15} className="spin"/> : <Save size={15}/>} {saving ? "正在保存" : "保存资料"}</button></footer></form><p className="wbs-profile-date">加入工作台于 {new Date(user.createdAt).toLocaleDateString("zh-CN")}</p>
    </div></section><section className="wbs-panel" aria-labelledby="profile-password-title"><header className="wbs-panel-header"><h2 id="profile-password-title">修改密码</h2><p>使用当前密码确认身份，再设置新的登录密码。</p></header><div className="wbs-panel-body"><form onSubmit={changePassword}><div className="wbs-field"><label className="wbs-form-label" htmlFor="current-password">当前密码</label><input className="wbs-input" id="current-password" name="currentPassword" type="password" autoComplete="current-password" minLength={8} maxLength={256} required disabled={changing}/></div><div className="wbs-field"><label className="wbs-form-label" htmlFor="new-password">新密码</label><input className="wbs-input" id="new-password" name="newPassword" type="password" autoComplete="new-password" placeholder="至少 8 个字符" minLength={8} maxLength={256} required disabled={changing}/></div><div className="wbs-field"><label className="wbs-form-label" htmlFor="confirm-new-password">确认新密码</label><input className="wbs-input" id="confirm-new-password" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={256} required disabled={changing}/></div>{passwordError && <p className="wbs-message error" role="alert">{passwordError}</p>}{passwordNotice && <p className="wbs-message" role="status">{passwordNotice}</p>}<footer className="wbs-form-footer"><button type="submit" className="wbs-button" disabled={changing}>{changing ? <LoaderCircle size={15} className="spin"/> : <KeyRound size={15}/>} {changing ? "正在更新" : "更新密码"}</button></footer></form></div></section></div>
  </main>;
}
