"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Box, ChevronRight, FolderOpen, KeyRound, LoaderCircle, LogOut, Menu, ShieldCheck, UserRound, X } from "lucide-react";
import { api } from "@/lib/client";
import type { WorkbenchUser } from "@/lib/workbench-auth";
import "./workbench-shell.css";

const navigation = [
  { href: "/workbench", label: "我的项目", detail: "场景与镜头", icon: FolderOpen },
  { href: "/workbench/profile", label: "个人资料", detail: "账户与密码", icon: UserRound },
  { href: "/workbench/integrations", label: "Agent Token", detail: "连接你的 Agent", icon: KeyRound },
];

export function WorkbenchShell({ user, children }: { user: WorkbenchUser; children: ReactNode }) {
  const pathname = usePathname();
  const current = navigation.find(item => item.href === pathname) || navigation[0];
  const [open, setOpen] = useState(false), [leaving, setLeaving] = useState(false), [error, setError] = useState("");
  const aside = useRef<HTMLElement>(null), menu = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 900px)");
    const reset = () => { if (wide.matches) setOpen(false); };
    wide.addEventListener("change", reset); return () => wide.removeEventListener("change", reset);
  }, []);
  useEffect(() => {
    if (!open) return;
    const before = document.body.style.overflow; document.body.style.overflow = "hidden";
    const focusable = () => [...(aside.current?.querySelectorAll<HTMLElement>('a[href],button:not(:disabled)') || [])];
    focusable()[0]?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); setOpen(false); }
      if (event.key !== "Tab") return;
      const items = focusable(), first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = before; document.removeEventListener("keydown", onKey); menu.current?.focus(); };
  }, [open]);
  async function logout() {
    setLeaving(true); setError("");
    try { await api("/api/workbench/auth/logout", { method: "POST", body: "{}" }); window.location.assign("/workbench/login"); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "退出失败，请重试"); setLeaving(false); }
  }
  return <div className="wbs-app">
    {open && <button className="wbs-scrim" aria-label="关闭导航菜单" onClick={() => setOpen(false)}/>}
    <aside className="wbs-sidebar" data-open={open} id="workbench-navigation" ref={aside}>
      <div className="wbs-brand-row"><Link className="wbs-brand" href="/workbench" onClick={() => setOpen(false)}><img className="forge-brand-mark" src="/brand/forgekit-mark.svg" width="29" height="29" alt=""/><strong>ForgeKit</strong></Link><button className="wbs-menu-close" aria-label="收起导航" onClick={() => setOpen(false)}><X size={19}/></button></div>
      <div className="wbs-workspace"><span><Box size={20} strokeWidth={1.5}/></span><div><strong>3D 导演工作台</strong><small>DIRECTOR WORKSPACE</small></div></div>
      <div className="wbs-nav-label">工作空间</div>
      <nav aria-label="工作台导航">{navigation.map(item => <Link key={item.href} href={item.href} aria-label={item.label} className={pathname === item.href ? "wbs-nav-item active" : "wbs-nav-item"} aria-current={pathname === item.href ? "page" : undefined} onClick={() => setOpen(false)}><item.icon size={19} strokeWidth={1.6}/><span><strong>{item.label}</strong><small>{item.detail}</small></span>{pathname === item.href && <span className="wbs-nav-dot"/>}</Link>)}</nav>
      <div className="wbs-sidebar-footer"><div className="wbs-private-note"><ShieldCheck size={17}/><span>项目与 Token<br/><strong>由你的账户独立管理</strong></span></div>
        <Link href="/workbench/profile" className="wbs-user" onClick={() => setOpen(false)}><span>{user.name.trim().slice(0, 1).toUpperCase() || "F"}</span><div><strong>{user.name}</strong><small>{user.email}</small></div><ChevronRight size={15}/></Link>
        {error && <p className="wbs-sidebar-error" role="alert">{error}</p>}
        <div className="wbs-bottom-actions"><Link href="/home"><ArrowLeft size={14}/> 返回创作中心</Link><button onClick={() => void logout()} disabled={leaving} aria-label="退出工作台登录">{leaving ? <LoaderCircle size={14} className="spin"/> : <LogOut size={14}/>}退出登录</button></div>
      </div>
    </aside>
    <div className="wbs-main" inert={open || undefined}>
      <header className="wbs-topbar"><div><button ref={menu} className="wbs-menu-toggle" onClick={() => setOpen(true)} aria-label="展开工作台导航" aria-controls="workbench-navigation" aria-expanded={open}><Menu size={21}/></button><span className="wbs-breadcrumb-parent">3D 工作台</span><ChevronRight size={13} className="wbs-breadcrumb-chevron"/><strong>{current.label}</strong></div><Link className="wbs-header-user" href="/workbench/profile"><span className="wbs-online"/><span>{user.name}</span><i>{user.name.trim().slice(0, 1).toUpperCase() || "F"}</i></Link></header>
      <div className="wbs-content">{children}</div>
    </div>
  </div>;
}
