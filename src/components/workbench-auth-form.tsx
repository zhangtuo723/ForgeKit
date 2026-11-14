"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Box, Camera, Eye, EyeOff, KeyRound, LoaderCircle, Mail, ShieldCheck, UserRound } from "lucide-react";
import { api } from "@/lib/client";
import "./workbench-auth-form.css";

export function WorkbenchAuthForm({ mode, next }: { mode: "login" | "register"; next: string }) {
  const register = mode === "register";
  const [pending, setPending] = useState(false), [showPassword, setShowPassword] = useState(false), [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setError("");
    const form = new FormData(event.currentTarget);
    if (register && form.get("password") !== form.get("confirmPassword")) { setError("两次输入的密码不一致"); setPending(false); return; }
    try {
      await api(`/api/workbench/auth/${mode}`, { method: "POST", body: JSON.stringify({ email: form.get("email"), password: form.get("password"), ...(register ? { name: form.get("name") } : { remember: form.get("remember") === "on" }) }) });
      window.location.assign(next);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "暂时无法进入工作台，请重试"); setPending(false); }
  }
  const other = `/workbench/${register ? "login" : "register"}${next === "/workbench" ? "" : `?next=${encodeURIComponent(next)}`}`;
  return <main className="wba-page">
    <section className="wba-story"><Link href="/" className="wba-brand"><img className="forge-brand-mark" src="/brand/forgekit-mark.svg" width="31" height="31" alt=""/><strong>ForgeKit</strong><small>3D WORKSPACE</small></Link><div className="wba-story-copy"><span>BEFORE THE FIRST TAKE</span><h1>让故事，<br/>先在片场成形。</h1><p>布置场景，调度角色，推敲每一次运镜。<br/>让灵感从一个空场景，走向下一个镜头。</p></div><div className="wba-art" aria-hidden="true"><div className="wba-art-grid"/><div className="wba-art-frame"><span>DIRECTOR’S VIEW</span><Camera size={76} strokeWidth={.9}/><i/><small>01 / YOUR NEXT SCENE</small></div><span className="wba-art-chip"><Box size={17}/> 一个账户，你的片场</span></div><footer><ShieldCheck size={14}/><span>项目与 Agent Token，由你的账户独立管理</span></footer></section>
    <section className="wba-form-side"><header><Link href="/"><ArrowLeft size={14}/> 返回首页</Link><span>{register ? "已经有账户？" : "第一次来到这里？"} <Link href={other}>{register ? "登录工作台" : "创建账户"}</Link></span></header><div className="wba-form-wrap"><div className="wba-form-mark"><Box size={25} strokeWidth={1.3}/></div><span className="wba-eyebrow">{register ? "CREATE YOUR WORKSPACE" : "WELCOME TO YOUR WORKSPACE"}</span><h2>{register ? "创建你的工作台账户" : "登录 3D 工作台"}</h2><p className="wba-subtitle">{register ? "使用邮箱注册，开始你的场景与镜头预演。" : "回到你的项目，继续每一个镜头的创作。"}</p>
      <form className="wba-form" onSubmit={submit}>
        {register && <><label htmlFor="workbench-name">昵称</label><div className="wba-input"><UserRound size={17}/><input id="workbench-name" name="name" placeholder="希望如何称呼你" autoComplete="nickname" required maxLength={80} disabled={pending} autoFocus/></div></>}
        <label htmlFor="workbench-email">邮箱地址</label><div className="wba-input"><Mail size={17}/><input id="workbench-email" name="email" type="email" placeholder="你的登录邮箱" autoComplete="email" required maxLength={254} disabled={pending} autoFocus={!register}/></div>
        <label htmlFor="workbench-password">{register ? "设置密码" : "登录密码"}</label><div className="wba-input"><KeyRound size={17}/><input id="workbench-password" name="password" type={showPassword ? "text" : "password"} autoComplete={register ? "new-password" : "current-password"} placeholder={register ? "至少 8 个字符" : "请输入密码"} minLength={8} maxLength={256} required disabled={pending}/><button type="button" aria-label={showPassword ? "隐藏密码" : "显示密码"} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div>
        {register && <><label htmlFor="workbench-password-confirm">确认密码</label><div className="wba-input"><KeyRound size={17}/><input id="workbench-password-confirm" name="confirmPassword" type={showPassword ? "text" : "password"} autoComplete="new-password" placeholder="再次输入密码" minLength={8} maxLength={256} required disabled={pending}/></div></>}
        {!register && <label className="wba-remember"><input name="remember" type="checkbox" disabled={pending}/> 7 天内保持登录</label>}
        {error && <p className="wba-error" role="alert">{error}</p>}
        <button type="submit" className="wba-submit" disabled={pending}>{pending ? <><LoaderCircle size={17} className="spin"/> {register ? "正在创建账户" : "正在登录"}</> : <>{register ? "创建账户并进入工作台" : "进入工作台"}<ArrowRight size={17}/></>}</button>
      </form><p className="wba-account-note"><ShieldCheck size={14}/><span>工作台使用独立账户，与剧本 Studio 登录分开。</span></p>
    </div><footer>ForgeKit · 给每个镜头，一片自己的空间。</footer></section>
  </main>;
}
