"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, Box, Clapperboard, FilePenLine, FolderOpen, Frame, Home, ImageIcon, KeyRound, Layers3, Menu, Sparkles, UsersRound, X } from "lucide-react";

const tools = [
  { href: "/studio/scripts", title: "剧本创作", detail: "写下故事的第一行", icon: FilePenLine },
  { href: "/studio/characters", title: "人物档案", detail: "让每个角色鲜活", icon: UsersRound },
  { href: "/studio/assets", title: "人物资产", detail: "整理你的视觉参考", icon: ImageIcon },
  { href: "/workbench", title: "3D 场景", detail: "搭建想象中的世界", icon: Box },
  { href: "/workbench", title: "镜头预演", detail: "找到故事的视角", icon: Frame },
  { href: "#agent-connections", title: "Agent 协作", detail: "连接你的创作助手", icon: Sparkles },
];
const modules = [
  { href: "/studio", image: "/visuals/studio-cover.webp", title: "幕间 Studio", subtitle: "剧本创作", description: "从一句对白到完整故事，让剧本、人物与视觉参考各就其位。", tags: ["剧本编辑", "人物资产", "Agent 协作"], icon: Clapperboard, action: "进入创作空间" },
  { href: "/workbench", image: "/visuals/director-cover.webp", title: "3D 导演工作台", subtitle: "场景与镜头预演", description: "把想象搭成场景，让角色入座，用镜头讲好下一段故事。", tags: ["场景搭建", "多机位", "时间线预演"], icon: Box, action: "进入 3D 工作台" },
];

export function HomeWorkspace() {
  const [open, setOpen] = useState(false);
  const navigation = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const links = () => Array.from(navigation.current?.querySelectorAll<HTMLElement>("a[href],button") || []);
    links()[0]?.focus();
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
      if (event.key !== "Tab") return;
      const nodes = links(), first = nodes[0], last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    const wide = window.matchMedia("(min-width: 900px)");
    function resize() { if (wide.matches) setOpen(false); }
    document.addEventListener("keydown", handleKey);
    wide.addEventListener("change", resize);
    return () => { document.body.style.overflow = previous; document.removeEventListener("keydown", handleKey); wide.removeEventListener("change", resize); toggle.current?.focus(); };
  }, [open]);
  const close = () => setOpen(false);
  return <div className="hub-app">
    <Link className="skip-link" href="#home-content">跳转到主要内容</Link>
    {open && <button className="hub-scrim" aria-label="关闭创作中心导航" onClick={close}/>}
    <aside className="hub-sidebar" data-open={open} ref={navigation} id="home-navigation">
      <div className="hub-brand-row"><Link className="hub-brand" href="/" aria-label="ForgeKit 品牌官网" onClick={close}><img src="/brand/forgekit-mark.svg" width="29" height="29" alt=""/><strong>ForgeKit</strong></Link><button className="hub-close" aria-label="收起创作中心导航" onClick={close}><X size={20}/></button></div>
      <nav className="hub-navigation" aria-label="创作中心导航">
        <Link className="hub-nav-link active" href="/home" aria-current="page" onClick={close}><Home size={18}/><span>创作中心</span></Link>
        <p className="hub-nav-label">创作空间</p>
        <Link className="hub-nav-link" href="/studio" onClick={close}><Clapperboard size={18}/><span>幕间 Studio</span></Link>
        <Link className="hub-nav-link" href="/workbench" onClick={close}><Box size={18}/><span>3D 导演工作台</span><span className="hub-nav-new">3D</span></Link>
        <p className="hub-nav-label">探索工具</p>
        <Link className="hub-nav-link" href="/studio/scripts" onClick={close}><FilePenLine size={18}/><span>剧本创作</span></Link>
        <Link className="hub-nav-link" href="/studio/assets" onClick={close}><ImageIcon size={18}/><span>人物资产</span></Link>
        <Link className="hub-nav-link" href="#agent-connections" onClick={close}><Sparkles size={18}/><span>Agent 协作</span></Link>
      </nav>
      <div className="hub-sidebar-bottom"><div className="hub-sidebar-note"><Layers3 size={23} strokeWidth={1.4}/><strong>给想象，一个发生的地方。</strong><p>写故事，造场景，让创作继续。</p><Link href="#workspace-modules" onClick={close}>探索工作空间 <ArrowRight size={14}/></Link></div><div className="hub-sidebar-foot"><span className="hub-tiny-dot"/> 为创作者而造 <span>ForgeKit</span></div></div>
    </aside>
    <div className="hub-shell" inert={open || undefined}>
      <header className="hub-topbar"><div><button className="hub-menu" ref={toggle} aria-label="展开创作中心导航" aria-controls="home-navigation" aria-expanded={open} onClick={() => setOpen(true)}><Menu size={21}/></button><span>创作中心</span><span className="hub-topbar-caption">YOUR NEXT STORY STARTS HERE</span></div><Link href="/workbench" className="hub-topbar-link"><FolderOpen size={15}/><span>我的 3D 项目</span><ArrowUpRight size={14}/></Link></header>
      <main id="home-content" className="hub-content">
        <div className="hub-page-heading"><div><p>YOUR CREATIVE SPACE</p><h1>创作，从这里开始。</h1></div><span>让灵感有迹可循，让故事自由发生。</span></div>
        <section className="hub-feature-banner" aria-labelledby="hub-hero-title"><div className="hub-banner-art" aria-hidden="true"/><div className="hub-banner-content"><span className="hub-feature-label"><span/> FROM IDEA TO FRAME</span><h2 id="hub-hero-title">你的下一幕，<br/>正在等待开场。</h2><p>从纸上的故事，到镜头里的世界。<br/>为每一个想法，找到合适的创作空间。</p><Link href="#workspace-modules" className="hub-white-button">开始创作 <ArrowDown size={15}/></Link></div><div className="hub-banner-caption"><span>FORGE YOUR NEXT SCENE</span><i/><strong>01 / ∞</strong></div></section>
        <section className="hub-tool-section" id="creation-tools" aria-labelledby="tool-heading"><div className="hub-section-title"><h2 id="tool-heading">创作工具</h2><span>把注意力，留给创作本身。</span></div><div className="hub-tool-grid">{tools.map(tool => <Link key={tool.title} href={tool.href} className="hub-tool"><span className="hub-tool-icon"><tool.icon size={25} strokeWidth={1.5}/><ArrowUpRight size={12} className="hub-tool-arrow"/></span><strong>{tool.title}</strong><small>{tool.detail}</small></Link>)}</div></section>
        <section id="workspace-modules" aria-labelledby="workspace-heading" className="hub-workspace-section"><div className="hub-section-title"><div><h2 id="workspace-heading">你的工作空间</h2><p>独立的工具，共同的创作热爱。</p></div><span>02 WORKSPACES</span></div><div className="hub-module-grid">{modules.map(module => <Link key={module.href} href={module.href} className="hub-module-card"><div className="hub-module-image"><img src={module.image} alt="" width="1672" height="941" loading="lazy"/><div className="hub-module-image-top"><span><module.icon size={14}/>{module.subtitle}</span><i><ArrowUpRight size={19}/></i></div><div className="hub-module-overlay"><span>FORGEKIT WORKSPACE</span><strong>{module.title}</strong></div></div><div className="hub-module-info"><div className="hub-module-text"><h3>{module.title}</h3><p>{module.description}</p></div><div className="hub-module-tags">{module.tags.map(tag => <span key={tag}>{tag}</span>)}</div><div className="hub-module-bottom"><span>{module.action}</span><ArrowUpRight size={16}/></div></div></Link>)}</div></section>
        <section className="hub-agent-section" id="agent-connections" aria-labelledby="agent-heading"><span className="hub-agent-icon"><Sparkles size={25} strokeWidth={1.5}/></span><div><span className="hub-agent-eyebrow">HUMAN IDEAS. AGENT HANDS.</span><h2 id="agent-heading">灵感由你，琐事交给 Agent。</h2><p>为两个工作空间分别配置专属 Token，连接你熟悉的创作助手。</p></div><div className="hub-agent-actions"><Link href="/studio/integrations"><KeyRound size={14}/> Studio API <ArrowUpRight size={13}/></Link><Link href="/workbench/integrations"><Box size={14}/> 导演台 API <ArrowUpRight size={13}/></Link></div></section>
        <footer className="hub-footer"><span><img src="/brand/forgekit-mark.svg" width="16" height="16" alt=""/> <Link href="/" aria-label="ForgeKit 品牌官网">ForgeKit · 为创作留一盏灯。</Link></span><span>MADE FOR THE NEXT IDEA <i/></span></footer>
      </main>
    </div>
  </div>;
}
