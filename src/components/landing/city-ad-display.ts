import * as THREE from "three";

export type CityAdDisplayState = { paused: boolean; reduced: boolean };
type Placement = {
  position?: readonly [number, number, number];
  rotationY?: number;
  width?: number;
  height?: number;
};

const surfaceWidth = 384, surfaceHeight = 1152;
const secondsPerSlide = 7.4, transitionSeconds = 1.1, framesPerSecond = 12;
const font = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif';
const slides = [
  { title: ["广告位", "招租"], sizes: [84, 112], english: ["YOUR BRAND", "HERE"], caption: "让灵感被看见", accent: "#80f4ee" },
  { title: ["品牌", "合作"], sizes: [106, 106], english: ["MAKE YOUR", "MARK"], caption: "连接创意与品牌", accent: "#bca7ff" },
  { title: ["下一幕", "等你开场"], sizes: [84, 64], english: ["YOUR NEXT", "STORY"], caption: "在创作之城，点亮新想法", accent: "#ffaddb" },
] as const;

function page(index: number) {
  const surface = document.createElement("canvas"); surface.width = surfaceWidth; surface.height = surfaceHeight;
  const ctx = surface.getContext("2d");
  if (!ctx) return surface;
  const slide = slides[index];
  ctx.fillStyle = "#f1f8ff"; ctx.font = `600 25px ${font}`;
  ctx.fillText("ForgeKit", 32, 66);
  ctx.fillStyle = "#829baa"; ctx.font = `500 11px ${font}`;
  ctx.fillText("CREATIVE CITY / MEDIA", 32, 98);
  ctx.fillStyle = slide.accent; ctx.fillRect(32, 124, 320, 2);
  ctx.font = `500 13px ${font}`; ctx.fillText(`AD SPACE / 0${index + 1}`, 32, 166);
  ctx.strokeStyle = "#c5e8f012"; ctx.lineWidth = 1;
  ctx.font = `700 232px ${font}`; ctx.strokeText(`0${index + 1}`, 8, 388);
  ctx.fillStyle = "#f1f8ff";
  ctx.font = `700 ${slide.sizes[0]}px ${font}`; ctx.fillText(slide.title[0], 32, 478, 320);
  ctx.fillStyle = slide.accent;
  ctx.font = `700 ${slide.sizes[1]}px ${font}`; ctx.fillText(slide.title[1], 32, 605, 320);
  ctx.fillRect(32, 656, 66, 4);
  ctx.fillStyle = "#d0dfe8"; ctx.font = `500 24px ${font}`; ctx.fillText(slide.english[0], 32, 737);
  ctx.fillStyle = "#f1f8ff"; ctx.font = `650 63px ${font}`; ctx.fillText(slide.english[1], 28, 811, 328);
  ctx.fillStyle = "#b2c6d2"; ctx.font = `400 21px ${font}`; ctx.fillText(slide.caption, 32, 1002, 320);
  ctx.fillStyle = "#78919f"; ctx.font = `400 10px ${font}`; ctx.fillText("A PLACE FOR YOUR NEXT IDEA", 32, 1041);
  ctx.font = `500 10px ${font}`; ctx.fillText("FORGEKIT / CITY OF STORIES", 32, 1122);
  return surface;
}

/** A local canvas advertisement driven exclusively by the city's scene clock. */
export function createCityAdDisplay(placement: Placement = {}) {
  const width = placement.width ?? 4.6, height = placement.height ?? 13.8;
  const group = new THREE.Group(); group.name = "city-vertical-ad-display";
  // The rear blue tower's +Z front, beside the green tower: leave its neon
  // edge, the neighboring brand sign and the header clear.
  group.position.fromArray(placement.position ?? [17.7, 13, -39.39]);
  group.rotation.y = placement.rotationY ?? 0;
  const frameGeometry = new THREE.BoxGeometry(width + .25, height + .25, .18);
  const frameMaterial = new THREE.MeshStandardMaterial({ color: "#101d2b", metalness: .8, roughness: .28 });
  const frame = new THREE.Mesh(frameGeometry, frameMaterial); group.add(frame);
  const screenGeometry = new THREE.PlaneGeometry(width, height);
  const surface = document.createElement("canvas"); surface.width = surfaceWidth; surface.height = surfaceHeight;
  const ctx = surface.getContext("2d");
  const texture = new THREE.CanvasTexture(surface);
  texture.colorSpace = THREE.SRGBColorSpace; texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter; texture.generateMipmaps = false;
  const screenMaterial = new THREE.MeshBasicMaterial({ map: ctx ? texture : null, color: ctx ? "#ffffff" : "#102338", toneMapped: false, fog: false });
  const screen = new THREE.Mesh(screenGeometry, screenMaterial); screen.position.z = .1; group.add(screen);
  const edgeGeometry = new THREE.BoxGeometry(1, 1, 1);
  const edgeMaterial = new THREE.MeshBasicMaterial({ color: "#6bbdc8", toneMapped: false });
  const edges = new THREE.InstancedMesh(edgeGeometry, edgeMaterial, 4), transform = new THREE.Object3D();
  [[width + .1, .02, 0, height / 2 + .052], [width + .1, .02, 0, -height / 2 - .052], [.02, height + .1, width / 2 + .052, 0], [.02, height + .1, -width / 2 - .052, 0]].forEach(([w, h, x, y], i) => {
    transform.position.set(x, y, .105); transform.scale.set(w, h, .016); transform.updateMatrix(); edges.setMatrixAt(i, transform.matrix);
  }); edges.computeBoundingSphere(); group.add(edges);
  const pages = slides.map((_, index) => page(index));
  let disposed = false, previousFrame = -1, currentSlide = 0, uploads = 0;
  function paint(time: number) {
    if (!ctx || disposed) return;
    const background = ctx.createLinearGradient(0, 0, surfaceWidth, surfaceHeight);
    background.addColorStop(0, "#071a2b"); background.addColorStop(.48, "#13213d"); background.addColorStop(1, "#160e2c");
    ctx.fillStyle = background; ctx.fillRect(0, 0, surfaceWidth, surfaceHeight);
    const glow = ctx.createRadialGradient(70 + Math.sin(time * .18) * 28, 340, 8, 70, 340, 420);
    glow.addColorStop(0, "#20d4cf26"); glow.addColorStop(1, "#20d4cf00");
    ctx.fillStyle = glow; ctx.fillRect(0, 0, surfaceWidth, surfaceHeight);
    ctx.strokeStyle = "#c4edf00a"; ctx.lineWidth = 1;
    for (let y = 2; y < surfaceHeight; y += 8) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(surfaceWidth, y); ctx.stroke(); }
    ctx.strokeStyle = "#80f4ee19"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(360, 320, 176, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(360, 320, 212, 0, Math.PI * 2); ctx.stroke();
    const cycle = time / secondsPerSlide, slide = Math.floor(cycle) % slides.length;
    const nextSlide = (slide + 1) % slides.length;
    const phase = time % secondsPerSlide;
    const blend = THREE.MathUtils.clamp((phase - secondsPerSlide + transitionSeconds) / transitionSeconds, 0, 1);
    const fade = blend * blend * (3 - 2 * blend);
    ctx.globalAlpha = 1 - fade; ctx.drawImage(pages[slide], 0, -12 * fade);
    if (fade > 0) { ctx.globalAlpha = fade; ctx.drawImage(pages[nextSlide], 0, 18 * (1 - fade)); }
    ctx.globalAlpha = 1;
    // Slow low-contrast sweep: a digital display rather than a flashing light.
    const sweepY = time % 9 / 9 * (surfaceHeight + 440) - 220;
    const sweep = ctx.createLinearGradient(0, sweepY - 110, 0, sweepY + 110);
    sweep.addColorStop(0, "#9defff00"); sweep.addColorStop(.5, "#9defff10"); sweep.addColorStop(1, "#9defff00");
    ctx.fillStyle = sweep; ctx.fillRect(0, sweepY - 110, surfaceWidth, 220);
    for (let i = 0; i < slides.length; i++) {
      ctx.fillStyle = i === slide ? slides[slide].accent : "#6c839044";
      ctx.fillRect(32 + i * 111, 1078, 96, 3);
    }
    texture.needsUpdate = true; currentSlide = slide; uploads++;
    group.userData.adSlide = slide; group.userData.adFrame = previousFrame; group.userData.adUploads = uploads;
  }
  previousFrame = 0; paint(0);
  return {
    group,
    get slide() { return currentSlide; },
    get frame() { return previousFrame; },
    get uploads() { return uploads; },
    update(elapsed: number, state: CityAdDisplayState) {
      if (disposed || state.paused || state.reduced || !Number.isFinite(elapsed)) return;
      const time = Math.max(0, elapsed), nextFrame = Math.floor(time * framesPerSecond);
      if (nextFrame === previousFrame) return;
      previousFrame = nextFrame; paint(nextFrame / framesPerSecond);
    },
    refresh() { if (!disposed) { texture.needsUpdate = true; screenMaterial.needsUpdate = true; } },
    dispose() {
      if (disposed) return;
      disposed = true; texture.dispose(); edges.dispose();
      frameGeometry.dispose(); screenGeometry.dispose(); edgeGeometry.dispose();
      frameMaterial.dispose(); screenMaterial.dispose(); edgeMaterial.dispose();
      for (const page of pages) { page.width = 1; page.height = 1; }
      surface.width = 1; surface.height = 1; group.clear(); group.removeFromParent();
    },
  };
}
