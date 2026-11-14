import * as THREE from "three";

export type WallVideoStatus = "playing" | "paused" | "poster";
export type WallDisplayState = { paused: boolean; reduced: boolean; visible: boolean };
type Params = {
  mount: HTMLElement;
  src: string;
  posterUrl: string;
  onFrame: () => void;
  onStatus?: (status: WallVideoStatus) => void;
  onPlaybackAllowedChange?: (allowed: boolean) => void;
  name?: string;
  width?: number;
  placement?: { x: number; y: number; z: number; rotationY?: number };
  silentLoop?: boolean;
  gestureTarget?: HTMLElement;
};

/** A physical facade display. The primary uses the parent's audio/playback
 * controller; optional silent loops use native playback and never an audio graph. */
export function createCityWallDisplay(params: Params) {
  const width = params.width || 9, height = width * 9 / 16;
  const group = new THREE.Group(); group.name = params.name || "city-wall-video-display";
  // The screen's front is x=-22.50. Its 16cm enclosure meets the wall ribs,
  // while its z=0..9 extent leaves the existing vertical edge lights exposed.
  const placement = params.placement || { x: -22.59, y: 16.5, z: 4.5, rotationY: Math.PI / 2 };
  group.position.set(placement.x, placement.y, placement.z); group.rotation.y = placement.rotationY || 0;
  const frameGeometry = new THREE.BoxGeometry(width + .28, height + .28, .16);
  const frameMaterial = new THREE.MeshStandardMaterial({ color: "#14232d", metalness: .82, roughness: .26 });
  const frame = new THREE.Mesh(frameGeometry, frameMaterial); group.add(frame);
  const screenGeometry = new THREE.PlaneGeometry(width, height);
  const screenMaterial = new THREE.MeshBasicMaterial({ color: "#102533", toneMapped: false, fog: false });
  const screen = new THREE.Mesh(screenGeometry, screenMaterial); screen.position.z = .09; group.add(screen);
  const edgeGeometry = new THREE.BoxGeometry(1, 1, 1);
  const edgeMaterial = new THREE.MeshBasicMaterial({ color: "#62d3e6", toneMapped: false });
  const edges = new THREE.InstancedMesh(edgeGeometry, edgeMaterial, 4), transform = new THREE.Object3D();
  [[width + .12, .022, 0, height / 2 + .062], [width + .12, .022, 0, -height / 2 - .062], [.022, height + .12, width / 2 + .062, 0], [.022, height + .12, -width / 2 - .062, 0]].forEach(([w, h, x, y], i) => {
    transform.position.set(x, y, .1); transform.scale.set(w, h, .018); transform.updateMatrix(); edges.setMatrixAt(i, transform.matrix);
  }); edges.computeBoundingSphere(); group.add(edges);

  const video = document.createElement("video");
  if (params.silentLoop) video.dataset.citySecondaryWallVideo = "true";
  else video.dataset.cityWallVideo = "true";
  video.hidden = true; video.tabIndex = -1; video.setAttribute("aria-hidden", "true");
  video.loop = true; video.playsInline = true; video.preload = "metadata";
  video.setAttribute("playsinline", ""); video.disablePictureInPicture = true;
  if (params.silentLoop) { video.muted = true; video.defaultMuted = true; video.volume = 0; video.setAttribute("muted", ""); }
  // The primary's parent owns gain, the one audio source and its muted fallback.
  // Secondary silent loops use only the isolated native transport below.
  params.mount.appendChild(video);
  let disposed = false, posterReady = false, hasStarted = false;
  let state: WallDisplayState = { paused: true, reduced: false, visible: false };
  let lastStatus: WallVideoStatus | null = null;
  let frameCallback: number | null = null;
  let videoTexture: THREE.VideoTexture | null = null;
  let posterTexture: THREE.Texture | null = null;
  let transportRevision = 0, pendingPlayRevision: number | null = null, rejectedAtRevision: number | null = null;
  const allowed = () => state.visible && !state.paused && (!params.silentLoop || !state.reduced);
  const visualPlaying = () => allowed() && !state.reduced && !video.paused && !video.ended;
  function redraw() { if (!disposed) params.onFrame(); }
  function status(next: WallVideoStatus) {
    if (disposed || next === lastStatus) return; lastStatus = next; params.onStatus?.(next);
  }
  function map(texture: THREE.Texture | null) {
    if (screenMaterial.map === texture) return;
    screenMaterial.map = texture; screenMaterial.color.set(texture ? "#ffffff" : "#102533"); screenMaterial.needsUpdate = true;
  }
  function cancelDecodedFrame() {
    if (frameCallback !== null) { video.cancelVideoFrameCallback(frameCallback); frameCallback = null; }
  }
  function dropVideoTexture() {
    if (!videoTexture) return;
    if (screenMaterial.map === videoTexture) map(posterReady ? posterTexture : null);
    // Three r187's dispose cancels its own private rVFC in addition to ours.
    videoTexture.dispose(); videoTexture = null;
  }
  function ensureVideoTexture() {
    if (videoTexture) return videoTexture;
    videoTexture = new THREE.VideoTexture(video); videoTexture.colorSpace = THREE.SRGBColorSpace;
    videoTexture.minFilter = THREE.LinearFilter; videoTexture.magFilter = THREE.LinearFilter;
    videoTexture.needsUpdate = true; return videoTexture;
  }
  function scheduleDecodedFrame() {
    if (disposed || !visualPlaying() || frameCallback !== null || typeof video.requestVideoFrameCallback !== "function") return;
    frameCallback = video.requestVideoFrameCallback(() => {
      frameCallback = null;
      if (disposed || !visualPlaying()) return;
      ensureVideoTexture().needsUpdate = true;
      redraw(); scheduleDecodedFrame();
    });
  }
  function syncVisual() {
    if (disposed) return;
    if (state.reduced) {
      // Audio may keep playing, but reduced motion produces neither video
      // texture uploads nor either of the video's visual frame callbacks.
      cancelDecodedFrame(); dropVideoTexture(); map(posterReady ? posterTexture : null); status("poster"); return;
    }
    if (hasStarted && video.readyState >= video.HAVE_CURRENT_DATA) {
      map(ensureVideoTexture()); status(video.paused || !allowed() ? "paused" : "playing");
      if (visualPlaying()) scheduleDecodedFrame(); else cancelDecodedFrame();
    } else { cancelDecodedFrame(); map(posterReady ? posterTexture : null); status("poster"); }
  }
  function playing() {
    if (disposed) return;
    // Primary playback intent lives in its controller and can change inside
    // a resume gesture before React refreshes this visual state.
    if (params.silentLoop && !allowed()) { video.pause(); return; }
    hasStarted = true; syncVisual(); redraw();
  }
  function pause() { if (!disposed) { cancelDecodedFrame(); syncVisual(); redraw(); } }
  function loaded() { if (!disposed) { syncVisual(); redraw(); } }
  function timeUpdate() {
    if (!disposed && visualPlaying() && typeof video.requestVideoFrameCallback !== "function") {
      ensureVideoTexture().needsUpdate = true; redraw();
    }
  }
  function error() {
    if (disposed) return;
    hasStarted = false; cancelDecodedFrame(); dropVideoTexture(); map(posterReady ? posterTexture : null); status("poster"); redraw();
  }
  function keepSilent() {
    if (!params.silentLoop || disposed) return;
    if (!video.muted) video.muted = true;
    if (!video.defaultMuted) video.defaultMuted = true;
    if (video.volume !== 0) video.volume = 0;
  }
  function syncSilentPlayback() {
    if (!params.silentLoop || disposed) return;
    keepSilent(); video.autoplay = allowed();
    if (!allowed()) { video.pause(); return; }
    if (!video.paused || pendingPlayRevision !== null || rejectedAtRevision === transportRevision) return;
    const revision = transportRevision; pendingPlayRevision = revision;
    void Promise.resolve().then(() => {
      if (disposed || !allowed()) return;
      return video.play();
    }).catch(() => {
      if (!disposed && revision === transportRevision) { rejectedAtRevision = revision; syncVisual(); redraw(); }
    }).finally(() => {
      pendingPlayRevision = null;
      // A quick pause/resume may abort an older play promise. Replay only the
      // newer allowed intent, never spin on a rejected unchanged request.
      if (!disposed && allowed() && video.paused && revision !== transportRevision) syncSilentPlayback();
    });
  }
  function retrySilentPlayback(event: Event) {
    if (!params.silentLoop || disposed || !allowed()) return;
    if (event instanceof KeyboardEvent && !["Enter", " ", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    transportRevision++; rejectedAtRevision = null; syncSilentPlayback();
  }
  video.addEventListener("playing", playing); video.addEventListener("pause", pause);
  video.addEventListener("loadeddata", loaded); video.addEventListener("seeked", loaded);
  video.addEventListener("timeupdate", timeUpdate); video.addEventListener("error", error);
  const gestureTarget = params.gestureTarget || params.mount;
  if (params.silentLoop) {
    video.addEventListener("volumechange", keepSilent);
    gestureTarget.addEventListener("pointerdown", retrySilentPlayback);
    gestureTarget.addEventListener("keydown", retrySilentPlayback);
  }
  posterTexture = new THREE.TextureLoader().load(params.posterUrl, texture => {
    if (disposed) return;
    texture.colorSpace = THREE.SRGBColorSpace; texture.minFilter = THREE.LinearFilter; texture.generateMipmaps = false;
    posterReady = true; syncVisual(); redraw();
  }, undefined, () => { if (!disposed) { status("poster"); redraw(); } });
  status("poster"); video.poster = params.posterUrl; video.src = params.src; video.load();
  return {
    group, video,
    update(next: WallDisplayState) {
      if (disposed || (state.paused === next.paused && state.reduced === next.reduced && state.visible === next.visible)) return;
      const before = allowed(); state = { ...next }; const after = allowed();
      if (params.silentLoop) transportRevision++;
      if (before !== after) params.onPlaybackAllowedChange?.(after);
      if (!after && params.silentLoop) video.pause();
      syncVisual(); syncSilentPlayback(); redraw();
    },
    refresh() {
      if (disposed) return;
      if (posterReady && posterTexture) posterTexture.needsUpdate = true;
      if (videoTexture) videoTexture.needsUpdate = true;
      screenMaterial.needsUpdate = true; syncVisual(); redraw();
    },
    dispose() {
      if (disposed) return;
      const wasAllowed = allowed(); disposed = true;
      transportRevision++;
      if (wasAllowed) params.onPlaybackAllowedChange?.(false);
      cancelDecodedFrame();
      video.removeEventListener("playing", playing); video.removeEventListener("pause", pause);
      video.removeEventListener("loadeddata", loaded); video.removeEventListener("seeked", loaded);
      video.removeEventListener("timeupdate", timeUpdate); video.removeEventListener("error", error);
      if (params.silentLoop) {
        video.removeEventListener("volumechange", keepSilent);
        gestureTarget.removeEventListener("pointerdown", retrySilentPlayback);
        gestureTarget.removeEventListener("keydown", retrySilentPlayback);
      }
      video.pause(); video.removeAttribute("src"); video.removeAttribute("poster"); video.load(); video.remove();
      dropVideoTexture(); posterTexture?.dispose();
      edges.dispose(); frameGeometry.dispose(); screenGeometry.dispose(); edgeGeometry.dispose();
      frameMaterial.dispose(); screenMaterial.dispose(); edgeMaterial.dispose(); group.clear(); group.removeFromParent();
    },
  };
}
