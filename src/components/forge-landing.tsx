import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight } from "lucide-react";
import "./forge-landing.css";

const workspaces = [
  {
    href: "/studio",
    cover: "/visuals/studio-cover.webp",
    title: "幕间 Studio",
    description: "编写剧本，建立人物档案，把角色设定和视觉素材整理在一起。",
  },
  {
    href: "/workbench",
    cover: "/visuals/director-cover.webp",
    title: "3D 导演工作台",
    description: "搭建场景、安排走位、调度机位，在时间线上预演镜头。",
  },
];

export default function ForgeLanding() {
  return (
    <div className="forge-landing" data-testid="landing">
      <a href="#landing-content" className="skip-link">跳转到主要内容</a>
      <header className="fl-header">
        <div className="fl-container fl-header-inner">
          <Link href="/" className="fl-brand" aria-label="ForgeKit 官网">
            <span className="fl-brand-mark">
              <img src="/brand/forgekit-mark.svg" width="21" height="21" alt="" />
            </span>
            <strong>ForgeKit</strong>
          </Link>
          <nav className="fl-nav" aria-label="官网导航">
            <a href="#workspaces" className="fl-nav-link">工作空间</a>
            <Link className="btn btn-secondary fl-nav-cta" href="/home">
              进入创作中心 <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </nav>
        </div>
      </header>

      <main id="landing-content" tabIndex={-1}>
        <section className="fl-hero fl-container" aria-labelledby="landing-title">
          <div className="fl-hero-copy">
            <p className="fl-hero-category">影视创作工作空间</p>
            <h1 id="landing-title">从剧本，<span>到镜头。</span></h1>
            <p className="fl-hero-description">
              写剧本，整理人物与素材。搭建场景，安排机位，预演故事的下一幕。
            </p>
            <div className="fl-hero-actions">
              <Link href="/home" className="btn btn-primary fl-primary-action">
                进入创作中心 <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <a href="#workspaces" className="btn btn-secondary fl-secondary-action">
                浏览工作空间 <ArrowDown size={16} aria-hidden="true" />
              </a>
            </div>
          </div>
          <Image
            className="fl-hero-image"
            src="/visuals/forgekit-set.webp"
            width={1448}
            height={1086}
            sizes="(max-width: 880px) 90vw, (max-width: 1700px) 49vw, 830px"
            loading="eager"
            fetchPriority="high"
            alt="暖色片场灯光下的摄影机和打开的剧本"
          />
        </section>

        <section id="workspaces" className="fl-workspaces fl-container" aria-labelledby="workspaces-title">
          <h2 id="workspaces-title">创作工作空间</h2>
          <div className="fl-workspace-grid">
            {workspaces.map(({ href, cover, title, description }) => (
              <Link key={href} href={href} className="fl-workspace-card">
                <img src={cover} width="1672" height="941" alt="" loading="lazy" />
                <div className="fl-workspace-copy">
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
                <ArrowUpRight className="fl-workspace-arrow" size={19} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
