"use client";

import { useEffect, useId, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { createForgeStage } from "./forge-stage-model";
import { cityVehicles, createCityAssetLibrary, type CityVehicleId } from "./city-assets";
import { cityCharacters, type CityCharacterId } from "./city-actors";
import { cityProps } from "./city-props";
import { createCityWallDisplay } from "./city-wall-display";
import { createCityAdDisplay } from "./city-ad-display";
import type { CityAudioBands } from "./city-edge-lights";
import styles from "./forge-scene.module.css";

type Props = {
  paused?: boolean;
  resetToken?: number;
  stage?: number;
  onReady?: () => void;
  sampleAudio?: () => CityAudioBands;
  audioActive?: boolean;
  onWallVideoReady?: (video: HTMLVideoElement | null) => void;
  onWallPlaybackAllowed?: (allowed: boolean) => void;
};
type SceneHandle = { refresh: () => void; reset: () => void };
type Status = "loading" | "ready" | "fallback";
const stageIndex = (value: number) => Math.max(0, Math.min(5, Math.round(Number.isFinite(value) ? value : 0)));
const views = [
  { target: [-3, 5, -3], offset: [24, 17, 31] },
  { target: [-14, 2.6, -5.8], offset: [12, 12, 18] },
  { target: [-14.5, 1.5, 8.7], offset: [-17, 15, 22] },
  { target: [8, 2, 5.5], offset: [23, 23, 29] },
  { target: [12.4, 2.1, -3.7], offset: [15, 18, 27] },
  { target: [.1, 6.5, -10.9], offset: [14, 22, 25] },
];

export default function ForgeScene({ paused = false, resetToken = 0, stage = 0, onReady, sampleAudio, audioActive = false, onWallVideoReady, onWallPlaybackAllowed }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const options = useRef({ paused, stage: stageIndex(stage), onReady, sampleAudio, audioActive, onWallVideoReady, onWallPlaybackAllowed });
  const handle = useRef<SceneHandle | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const descriptionId = useId();

  useEffect(() => {
    options.current = { paused, stage: stageIndex(stage), onReady, sampleAudio, audioActive, onWallVideoReady, onWallPlaybackAllowed };
    handle.current?.refresh();
  }, [paused, stage, onReady, sampleAudio, audioActive, onWallVideoReady, onWallPlaybackAllowed]);
  useEffect(() => { handle.current?.reset(); }, [resetToken]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let renderer: THREE.WebGLRenderer;
    try {
      // Reuse the probed canvas/context. Unsupported devices get the cover
      // without asking Three to log a failed renderer initialization.
      const surface = document.createElement("canvas");
      const context = surface.getContext("webgl2", { antialias: true, alpha: true, powerPreference: "low-power" });
      if (!context) { setStatus("fallback"); return; }
      renderer = new THREE.WebGLRenderer({ canvas: surface, context, antialias: true, alpha: true, powerPreference: "low-power" });
    } catch {
      setStatus("fallback");
      return;
    }
    let disposed = false;
    let lost = false;
    let onScreen = true;
    let frame = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let ready = false;
    let lastTime = 0;
    let elapsed = 0;
    let width = 1;
    let height = 1;
    let lastStage = -1;
    let transitionStarted = 0;
    let transitioning = false;
    let targetYaw = 0;
    let yaw = 0;
    let targetPitch = 0;
    let pitch = 0;
    let hoverX = 0;
    let hoverY = 0;
    let parallaxX = 0;
    let parallaxY = 0;
    let activePointer: number | null = null;
    let downX = 0;
    let downY = 0;
    let downYaw = 0;
    let downPitch = 0;
    let dragging = false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x193c55);
    scene.fog = new THREE.FogExp2(0x193c55, .0058);
    const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 450);
    const currentTarget = new THREE.Vector3();
    const currentOffset = new THREE.Vector3();
    const nextTarget = new THREE.Vector3();
    const nextOffset = new THREE.Vector3();
    const fromTarget = new THREE.Vector3();
    const fromOffset = new THREE.Vector3();
    const orbit = new THREE.Spherical();
    const renderedOffset = new THREE.Vector3();
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(0x0b1011, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    const canvas = renderer.domElement;
    canvas.className = styles.canvas;
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "ForgeKit 3D 影视制作城市");
    canvas.setAttribute("aria-describedby", descriptionId);
    mount.appendChild(canvas);

    let environmentTarget: THREE.WebGLRenderTarget | null = null;
    function refreshEnvironment() {
      const room = new RoomEnvironment();
      const generator = new THREE.PMREMGenerator(renderer);
      environmentTarget?.dispose();
      environmentTarget = generator.fromScene(room, .04);
      scene.environment = environmentTarget.texture;
      scene.environmentIntensity = .72;
      room.dispose();
      generator.dispose();
    }
    refreshEnvironment();

    const stageModel = createForgeStage();
    const assetLibrary = createCityAssetLibrary();
    scene.add(stageModel.group);
    const hemisphere = new THREE.HemisphereLight(0xc6e3ed, 0x243038, .95);
    const key = new THREE.DirectionalLight(0xffe6cf, 3);
    key.position.set(-26, 55, 35);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -35;
    key.shadow.camera.right = 35;
    key.shadow.camera.top = 35;
    key.shadow.camera.bottom = -35;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 150;
    key.shadow.normalBias = 0.035;
    key.shadow.bias = -0.00015;
    key.shadow.radius = 3;
    const rim = new THREE.DirectionalLight(0x95d6d0, 1.7);
    rim.position.set(25, 25, -35);
    const fill = new THREE.DirectionalLight(0xc8dbe8, 1.2);
    fill.position.set(25, 15, 35);
    scene.add(hemisphere, key, rim, fill);

    const floorGeometry = new THREE.CircleGeometry(250, 64);
    const floorMaterial = new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.28 });
    const floor = new THREE.Mesh(floorGeometry, floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.69;
    floor.receiveShadow = true;
    scene.add(floor);

    function cancelTimer() {
      if (timer !== null) { clearTimeout(timer); timer = null; }
    }
    function suspend() {
      cancelAnimationFrame(frame);
      frame = 0;
      cancelTimer();
      lastTime = 0;
    }
    function requestFrame() {
      cancelTimer();
      if (!frame && !disposed && !lost && onScreen && !document.hidden) frame = requestAnimationFrame(render);
    }
    const wallDisplay = createCityWallDisplay({
      mount, src: "/videos/forge-city-demo.mp4?v=9d55e092c511", posterUrl: "/videos/forge-city-demo-poster.webp?v=130a2f5c492d", onFrame: requestFrame,
      onStatus: value => { canvas.dataset.wallVideo = value; },
      onPlaybackAllowedChange: value => options.current.onWallPlaybackAllowed?.(value),
    });
    const secondaryWallDisplay = createCityWallDisplay({
      mount, src: "/videos/forge-city-demo-silent.mp4?v=c4f784aa7ebb", posterUrl: "/videos/forge-city-demo-silent-poster.webp?v=4942e65f775c",
      name: "city-secondary-wall-video-display", width: 9, placement: { x: -17, y: 17, z: -23.81 },
      silentLoop: true, gestureTarget: canvas, onFrame: requestFrame,
      onStatus: value => { canvas.dataset.secondaryWallVideo = value; },
    });
    // The broad +Z face of the rear blue tower, not the green tower's narrow
    // +X side. The left bezel clears the green podium/cornice in front of it.
    const adDisplay = createCityAdDisplay({ position: [17.7, 13, -39.39], rotationY: 0, width: 4.6, height: 13.8 });
    scene.add(wallDisplay.group, secondaryWallDisplay.group, adDisplay.group);
    updateWallDisplay();
    options.current.onWallVideoReady?.(wallDisplay.video);
    function updateWallDisplay() {
      const state = { paused: options.current.paused, reduced: reduced.matches, visible: !disposed && !lost && onScreen && !document.hidden };
      wallDisplay.update(state); secondaryWallDisplay.update(state);
    }
    function chooseView(immediate = false) {
      const index = options.current.stage;
      const view = views[index];
      nextTarget.fromArray(view.target);
      nextOffset.fromArray(view.offset);
      const mobile = width <= 760;
      if (mobile) {
        nextOffset.multiplyScalar(.92);
        nextTarget.y -= index === 1 || index === 5 ? 3 : index === 0 ? 2 : 1;
      }
      fromTarget.copy(currentTarget);
      fromOffset.copy(currentOffset);
      lastStage = index;
      canvas.dataset.stage = String(index);
      transitionStarted = performance.now();
      transitioning = !immediate && !reduced.matches;
      if (!transitioning) {
        currentTarget.copy(nextTarget);
        currentOffset.copy(nextOffset);
      }
    }
    function reset() {
      targetYaw = 0;
      targetPitch = 0;
      hoverX = 0;
      hoverY = 0;
      elapsed = 0;
      if (reduced.matches) { yaw = 0; pitch = 0; parallaxX = 0; parallaxY = 0; }
      chooseView();
      requestFrame();
    }
    function render(time: number) {
      frame = 0;
      updateWallDisplay();
      if (disposed || lost || !onScreen || document.hidden) { lastTime = 0; return; }
      const delta = lastTime ? Math.min((time - lastTime) / 1000, 0.1) : 1 / 30;
      lastTime = time;
      if (lastStage !== options.current.stage) {
        targetYaw = 0;
        targetPitch = 0;
        chooseView();
      }
      if (transitioning) {
        const progress = reduced.matches ? 1 : Math.min(1, (time - transitionStarted) / 1150);
        const ease = progress * progress * (3 - 2 * progress);
        currentTarget.lerpVectors(fromTarget, nextTarget, ease);
        currentOffset.lerpVectors(fromOffset, nextOffset, ease);
        transitioning = progress < 1;
      }
      const blend = reduced.matches ? 1 : 1 - Math.exp(-delta * 9);
      yaw = THREE.MathUtils.lerp(yaw, targetYaw, blend);
      pitch = THREE.MathUtils.lerp(pitch, targetPitch, blend);
      parallaxX = THREE.MathUtils.lerp(parallaxX, hoverX, blend);
      parallaxY = THREE.MathUtils.lerp(parallaxY, hoverY, blend);
      const animate = !options.current.paused && !reduced.matches && !dragging;
      if (animate) elapsed += delta;
      const autoYaw = Math.sin(elapsed * 0.09) * 0.018;
      orbit.setFromVector3(currentOffset);
      orbit.theta += yaw + autoYaw + parallaxX;
      orbit.phi = THREE.MathUtils.clamp(orbit.phi + pitch + parallaxY, 0.3, 1.43);
      renderedOffset.setFromSpherical(orbit);
      camera.position.copy(currentTarget).add(renderedOffset);
      camera.lookAt(currentTarget);
      stageModel.update(elapsed, { stage: options.current.stage, paused: options.current.paused, reduced: reduced.matches });
      adDisplay.update(elapsed, { paused: options.current.paused, reduced: reduced.matches });
      canvas.dataset.adSlide = String(adDisplay.slide);
      canvas.dataset.adFrame = String(adDisplay.frame);
      const audio = options.current.sampleAudio?.() || { bass: 0, mid: 0, treble: 0, energy: 0, active: false };
      stageModel.updateAudioLights(time / 1000, audio, { paused: options.current.paused, reduced: reduced.matches });
      const reactive = audio.active && !options.current.paused && !reduced.matches;
      canvas.dataset.audioReactive = String(reactive);
      canvas.dataset.audioEnergy = audio.energy.toFixed(3);
      try {
        renderer.render(scene, camera);
      } catch {
        lost = true;
        updateWallDisplay();
        suspend();
        canvas.tabIndex = -1;
        setStatus("fallback");
        return;
      }
      if (lost) return;
      canvas.dataset.yaw = (yaw + autoYaw + parallaxX).toFixed(4);
      if (!ready) {
        ready = true;
        setStatus("ready");
        options.current.onReady?.();
      }
      const settling = Math.abs(yaw - targetYaw) + Math.abs(pitch - targetPitch) + Math.abs(parallaxX - hoverX) + Math.abs(parallaxY - hoverY) > 0.0001;
      if (transitioning || settling) requestFrame();
      else if (animate || reactive) timer = setTimeout(() => { timer = null; requestFrame(); }, 32);
    }
    function resize() {
      const nextWidth = mount!.clientWidth;
      const nextHeight = mount!.clientHeight;
      if (!nextWidth || !nextHeight) return;
      width = nextWidth;
      height = nextHeight;
      camera.aspect = width / height;
      camera.fov = width <= 760 ? 57 : 50;
      camera.updateProjectionMatrix();
      const mobile = window.matchMedia("(max-width: 720px)").matches;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5));
      renderer.shadowMap.enabled = !mobile;
      renderer.setSize(width, height);
      chooseView(true);
      requestFrame();
    }
    function pointerDown(event: PointerEvent) {
      if (event.button !== 0 || activePointer !== null) return;
      activePointer = event.pointerId;
      downX = event.clientX;
      downY = event.clientY;
      downYaw = targetYaw;
      downPitch = targetPitch;
      dragging = false;
      canvas.setPointerCapture(event.pointerId);
    }
    function pointerMove(event: PointerEvent) {
      if (activePointer === event.pointerId) {
        const dx = event.clientX - downX;
        const dy = event.clientY - downY;
        if (!dragging && Math.hypot(dx, dy) > 4) dragging = true;
        if (!dragging) return;
        targetYaw = THREE.MathUtils.clamp(downYaw - dx * 0.006, -Math.PI * 0.85, Math.PI * 0.85);
        targetPitch = THREE.MathUtils.clamp(downPitch - dy * 0.0025, -0.28, 0.3);
        hoverX = 0;
        hoverY = 0;
        canvas.style.cursor = "grabbing";
        requestFrame();
      } else if (event.pointerType === "mouse" && !options.current.paused && !reduced.matches) {
        const rect = canvas.getBoundingClientRect();
        hoverX = ((event.clientX - rect.left) / rect.width - 0.5) * 0.035;
        hoverY = ((event.clientY - rect.top) / rect.height - 0.5) * 0.018;
        requestFrame();
      }
    }
    function pointerUp(event: PointerEvent) {
      if (event.pointerId !== activePointer) return;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      activePointer = null;
      dragging = false;
      canvas.style.cursor = "grab";
      requestFrame();
    }
    function pointerLeave() {
      if (activePointer !== null) return;
      hoverX = 0;
      hoverY = 0;
      requestFrame();
    }
    function keyDown(event: KeyboardEvent) {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home"].includes(event.key)) return;
      event.preventDefault();
      if (event.key === "Home") { reset(); return; }
      if (event.key === "ArrowLeft") targetYaw -= 0.12;
      if (event.key === "ArrowRight") targetYaw += 0.12;
      if (event.key === "ArrowUp") targetPitch -= 0.07;
      if (event.key === "ArrowDown") targetPitch += 0.07;
      targetYaw = THREE.MathUtils.clamp(targetYaw, -Math.PI * 0.85, Math.PI * 0.85);
      targetPitch = THREE.MathUtils.clamp(targetPitch, -0.28, 0.3);
      requestFrame();
    }
    function visibility() {
      updateWallDisplay();
      if (document.hidden) suspend();
      else requestFrame();
    }
    function motionPreference() {
      if (reduced.matches) { hoverX = 0; hoverY = 0; elapsed = 0; }
      requestFrame();
    }
    function contextLost(event: Event) {
      event.preventDefault();
      lost = true;
      updateWallDisplay();
      suspend();
      canvas.tabIndex = -1;
      setStatus("fallback");
    }
    function contextRestored() {
      lost = false;
      canvas.tabIndex = 0;
      refreshEnvironment();
      wallDisplay.refresh(); secondaryWallDisplay.refresh(); adDisplay.refresh(); updateWallDisplay();
      renderer.shadowMap.needsUpdate = true;
      ready = false;
      requestFrame();
    }

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(mount);
    const intersection = new IntersectionObserver(entries => {
      onScreen = entries[0]?.isIntersecting ?? true;
      updateWallDisplay();
      if (!onScreen) suspend();
      else requestFrame();
    }, { rootMargin: "40px" });
    intersection.observe(mount);
    canvas.addEventListener("pointerdown", pointerDown);
    canvas.addEventListener("pointermove", pointerMove);
    canvas.addEventListener("pointerup", pointerUp);
    canvas.addEventListener("pointercancel", pointerUp);
    canvas.addEventListener("pointerleave", pointerLeave);
    canvas.addEventListener("keydown", keyDown);
    canvas.addEventListener("webglcontextlost", contextLost);
    canvas.addEventListener("webglcontextrestored", contextRestored);
    document.addEventListener("visibilitychange", visibility);
    reduced.addEventListener("change", motionPreference);
    handle.current = { refresh: requestFrame, reset };
    resize();
    for (const [kind, path] of Object.entries(cityVehicles)) {
      void assetLibrary.load(path).then(asset => {
        if (!asset || disposed) return;
        stageModel.attachVehicle(kind as CityVehicleId, () => assetLibrary.instantiate(asset, { width: 1.8 }));
        canvas.dataset.vehicles = String(stageModel.vehicleCount());
        renderer.shadowMap.needsUpdate = true;
        requestFrame();
      });
    }
    for (const [kind, path] of Object.entries(cityCharacters)) {
      void assetLibrary.load(path).then(asset => {
        if (!asset || disposed) return;
        stageModel.attachCharacter(kind as CityCharacterId, placement => assetLibrary.instantiate(asset, { height: 1.72, clip: placement.clip }));
        canvas.dataset.characters = String(stageModel.characterCount());
        renderer.shadowMap.needsUpdate = true;
        requestFrame();
      });
    }
    for (const [kind, path] of Object.entries(cityProps)) {
      void assetLibrary.load(path).then(asset => {
        if (!asset || disposed) return;
        stageModel.attachProp(kind, placement => assetLibrary.instantiate(asset, { width: placement.width, height: placement.height }));
        canvas.dataset.props = String(stageModel.propCount());
        renderer.shadowMap.needsUpdate = true;
        requestFrame();
      });
    }

    return () => {
      disposed = true;
      handle.current = null;
      suspend();
      updateWallDisplay();
      options.current.onWallVideoReady?.(null);
      wallDisplay.dispose();
      secondaryWallDisplay.dispose();
      adDisplay.dispose();
      resizeObserver.disconnect();
      intersection.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      reduced.removeEventListener("change", motionPreference);
      canvas.removeEventListener("pointerdown", pointerDown);
      canvas.removeEventListener("pointermove", pointerMove);
      canvas.removeEventListener("pointerup", pointerUp);
      canvas.removeEventListener("pointercancel", pointerUp);
      canvas.removeEventListener("pointerleave", pointerLeave);
      canvas.removeEventListener("keydown", keyDown);
      canvas.removeEventListener("webglcontextlost", contextLost);
      canvas.removeEventListener("webglcontextrestored", contextRestored);
      stageModel.dispose();
      assetLibrary.dispose();
      floorGeometry.dispose();
      floorMaterial.dispose();
      environmentTarget?.dispose();
      key.shadow.map?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      scene.clear();
      canvas.remove();
    };
  }, [descriptionId]);

  return (
    <div className={styles.scene} data-forge-scene="" data-status={status} data-paused={paused} data-stage={stageIndex(stage)}>
      <div ref={mountRef} className={styles.mount} aria-hidden={status === "fallback" || undefined} />
      {status !== "ready" && (
        <div className={styles.fallback} role="status">
          <div className={styles.fallbackShade} />
          <p>{status === "loading" ? "正在点亮影视创作之城…" : "影视创作之城 · 场景封面"}</p>
        </div>
      )}
      <p id={descriptionId} className={styles.srOnly}>拖动探索影视制作城市，方向键调整视角，Home 键复位。触屏可横向旋转和纵向调整视角，探索编剧街区、演员排练、片场摄制、灯光机位与后期审片。</p>
    </div>
  );
}
