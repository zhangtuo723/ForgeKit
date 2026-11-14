"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, Pause, Play, RotateCcw } from "lucide-react";
import { useCityWallMedia } from "./landing/use-city-wall-media";
import "./forge-landing.css";

const ForgeScene = dynamic(() => import("./landing/ForgeScene"), {
  ssr: false,
  loading: () => <div className="fl-city-loading" role="status"><span/> 创作城市正在苏醒</div>,
});

export default function ForgeLanding() {
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [resetToken, setResetToken] = useState(0);
  const media = useCityWallMedia();
  const needsStart = !paused && ["blocked", "off", "error"].includes(media.status);
  function togglePlayback() {
    if (needsStart) { media.activate(); return; }
    const next = !paused;
    setPaused(next); media.setScenePaused(next);
  }

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(preference.matches);
    update(); preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  return <div className="forge-landing" data-testid="landing" data-phase="0" data-paused={paused || reduced} data-music={media.status}>
    <Link href="#landing-content" className="skip-link">跳转到主要内容</Link>
    <header className="fl-header"><div className="fl-header-inner">
      <Link href="/" className="fl-brand" aria-label="ForgeKit 官网"><img src="/brand/forgekit-mark.svg" width="30" height="30" alt=""/><strong>ForgeKit</strong></Link>
      <nav className="fl-nav" aria-label="创作入口"><Link className="fl-nav-cta" href="/home">进入创作中心 <ArrowUpRight size={14}/></Link></nav>
    </div></header>
    <main id="landing-content" className="fl-city-main" aria-label="ForgeKit 3D 影视创作城市" tabIndex={-1}>
      <div className="fl-city-background"><ForgeScene paused={paused} resetToken={resetToken} stage={0} sampleAudio={media.sample} audioActive={media.status === "playing"} onWallVideoReady={media.onVideoReady} onWallPlaybackAllowed={media.onAllowedChange}/></div>
    </main>
    <div className="fl-corner-controls">
      <div className="fl-scene-controls">
      <button onClick={togglePlayback} aria-label={needsStart ? "播放视频与音乐" : paused ? "继续播放" : "暂停播放"} aria-pressed={paused}>{paused || needsStart ? <Play size={14}/> : <Pause size={14}/>}</button>
      <button onClick={() => setResetToken(value => value + 1)} aria-label="复位场景视角"><RotateCcw size={14}/></button>
    </div></div>
  </div>;
}
