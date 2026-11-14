"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createCityMusic, type CityMusicStatus } from "./city-music";
import type { CityAudioBands } from "./city-edge-lights";

const quiet: CityAudioBands = { bass: 0, mid: 0, treble: 0, energy: 0, active: false };

/** The wall video owns the only soundtrack; there is no separate audio player. */
export function useCityWallMedia() {
  const engine = useRef<ReturnType<typeof createCityMusic> | null>(null);
  const allowed = useRef(true);
  const mounted = useRef(true);
  const [status, setStatus] = useState<CityMusicStatus>("loading");

  const onVideoReady = useCallback((video: HTMLVideoElement | null) => {
    engine.current?.dispose(); engine.current = null;
    if (!video) return;
    const playback = createCityMusic(video, {
      src: video.getAttribute("src") || video.src,
      enabled: true, allowed: allowed.current, volume: .18,
      onStatus(value) { if (mounted.current) setStatus(value); },
      onEnabled() {},
    });
    engine.current = playback;
    if (allowed.current) void playback.start();
  }, []);

  const onAllowedChange = useCallback((value: boolean) => {
    allowed.current = value;
    engine.current?.setAllowed(value);
  }, []);
  const setScenePaused = useCallback((paused: boolean) => {
    allowed.current = !paused;
    // A resume button is a real gesture: resume both native media and its
    // AudioContext here, before React effects lose the activation window.
    engine.current?.setAllowed(!paused, !paused);
  }, []);
  const activate = useCallback(() => {
    if (allowed.current) engine.current?.setAllowed(true, true);
  }, []);
  const sample = useCallback(() => engine.current?.sample() || quiet, []);

  useEffect(() => {
    mounted.current = true;
    function unlock(event: PointerEvent | KeyboardEvent) {
      if (!engine.current || !["loading", "muted", "blocked"].includes(engine.current.status) || !allowed.current) return;
      if (event.target instanceof Element && event.target.closest("a,button,input,textarea,select,summary")) return;
      if (event instanceof KeyboardEvent && !["Enter", " ", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
      engine.current.setAllowed(true, true);
    }
    document.addEventListener("pointerdown", unlock, { capture: true });
    document.addEventListener("keydown", unlock, { capture: true });
    return () => {
      mounted.current = false;
      document.removeEventListener("pointerdown", unlock, true);
      document.removeEventListener("keydown", unlock, true);
      engine.current?.dispose(); engine.current = null;
    };
  }, []);

  return { status, onVideoReady, onAllowedChange, setScenePaused, activate, sample };
}
