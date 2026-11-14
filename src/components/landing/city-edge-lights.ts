import * as THREE from "three";

export type CityAudioBands = { bass: number; mid: number; treble: number; energy: number; active: boolean };
export type CityAudioLightOptions = { reduced?: boolean; paused?: boolean };
export type CityEdgeLightState = CityAudioBands & CityAudioLightOptions;

const silent = { bass: 0, mid: 0, treble: 0, energy: 0 };
const palette = ["#00dcff", "#0874ff", "#9825ff", "#ff148b", "#ff9b08"].map(color => new THREE.Color(color));
const alternate = [1, 2, 3, 2, 3];
const unitY = new THREE.Vector3(0, 1, 0);
const clampBand = (value: number) => Number.isFinite(value) ? THREE.MathUtils.clamp(value, 0, 1) : 0;

/** Static facade contours, shaded by a single shared instance-colour buffer.
 * Three draws total: crisp LED, close halo and a faint wider additive halo. */
export function createCityEdgeLights() {
  const group = new THREE.Group(); group.name = "city-audio-edge-lights";
  const segments: { matrix: THREE.Matrix4; length: number; width: number; color: number; band: "bass" | "mid" | "treble" }[] = [];
  const cursor = new THREE.Object3D();
  function line(a: THREE.Vector3, b: THREE.Vector3, width: number, color: number, band: "bass" | "mid" | "treble") {
    const length = a.distanceTo(b); if (length < .001) return;
    width *= 2.4;
    cursor.position.copy(a).add(b).multiplyScalar(.5);
    cursor.quaternion.setFromUnitVectors(unitY, b.clone().sub(a).normalize());
    cursor.scale.set(width, length, width); cursor.updateMatrix();
    segments.push({ matrix: cursor.matrix.clone(), length, width, color: color % palette.length, band });
  }
  function v(x: number, y: number, z: number) { return new THREE.Vector3(x, y, z); }
  function outline(x: number, z: number, w: number, d: number, bottom: number, top: number, color: number, width = .055) {
    const left = x - w / 2 - .1, right = x + w / 2 + .1, front = z + d / 2 + .1, back = z - d / 2 - .1;
    const corners = [v(left, top, front), v(right, top, front), v(right, top, back), v(left, top, back)];
    for (let i = 0; i < 4; i++) line(corners[i], corners[(i + 1) % 4], width, color + (i === 2 ? 1 : 0), "treble");
    line(v(left, bottom, front), corners[0], width, color, "mid");
    line(v(right, bottom, front), corners[1], width, color + 1, "bass");
    line(v(right, bottom, back), corners[2], width, color, "mid");
  }
  function tower(x: number, z: number, w: number, d: number, h: number, type: number, color: number) {
    if (type === 1) {
      outline(x - w * .23, z, w * .44, d * .92, 10.4, h + 1.6, color);
      outline(x + w * .23, z, w * .44, d * .92, 10.4, h - 3.4, color + 1);
      line(v(x - w / 2, 10.55, z + d / 2 + .12), v(x + w / 2, 10.55, z + d / 2 + .12), .06, color + 3, "bass");
    } else if (type === 2) {
      outline(x, z, w, d, 1.45, h * .48 + 1.6, color);
      outline(x + w * .12, z - d * .08, w * .73, d * .76, h * .48 + 1.45, h + 1.6, color + 1);
    } else if (type === 3) {
      const radius = w * .52 + .06;
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6, b = (i + 1) * Math.PI / 6;
        line(v(x + Math.sin(a) * radius, h + 1.9, z + Math.cos(a) * radius), v(x + Math.sin(b) * radius, h + 1.9, z + Math.cos(b) * radius), .06, color, "treble");
      }
      for (const angle of [-Math.PI / 3, 0, Math.PI / 3]) {
        const px = x + Math.sin(angle) * (w * .5 + .12), pz = z + Math.cos(angle) * (w * .5 + .12);
        line(v(px, 1.45, pz), v(px, h + 1.45, pz), .055, color + (angle ? 1 : 0), angle ? "mid" : "bass");
      }
    } else outline(x, z, w, d, 1.45, h + 1.6, color);
  }
  // Match the existing eight near towers; no building/camera repositioning.
  const towers = [[-29, 5, 14, 16, 46, 1], [33, -1, 15, 15, 55, 0], [-16, -31, 16, 14, 43, 2], [8, -31, 14, 16, 58, 1], [42, 31, 18, 20, 62, 3], [-43, 31, 18, 18, 51, 0], [-40, -30, 14, 17, 38, 3], [38, -34, 18, 16, 49, 2]];
  towers.forEach(([x, z, w, d, h, type], index) => tower(x, z, w, d, h, type, index % palette.length));
  outline(-15.5, -10.3, 5.9, 5.8, .48, 7.48, 0, .035);
  outline(.1, -10.9, 7.1, 6.2, .48, 9.08, 2, .035);
  for (const [x, w, h, color] of [[-1.4, 3.3, 4.7, 1], [2.2, 3.5, 5.8, 3], [5.9, 3.3, 4.2, 4]]) outline(x, 4.1, w, 1.15, .48, h + .68, color, .03);
  line(v(6.55, 7.7, -1.43), v(15.65, 7.7, -1.43), .05, 0, "treble");
  line(v(6.65, .7, -1.42), v(6.65, 7.7, -1.42), .045, 1, "mid");
  line(v(15.55, .7, -1.42), v(15.55, 7.7, -1.42), .045, 3, "bass");

  const geometry = new THREE.BoxGeometry(1, 1, 1);
  // A tiny shared one-dimensional Gaussian softens the halo across each long
  // face of the LED, so a wider glow does not turn into a solid coloured tube.
  const gradient = new Uint8Array(64 * 4);
  for (let i = 0; i < 64; i++) {
    const distance = i / 63 * 2 - 1, alpha = Math.round(Math.exp(-distance * distance * 7.5) * 255);
    gradient.set([alpha, alpha, alpha, 255], i * 4);
  }
  const haloMap = new THREE.DataTexture(gradient, 64, 1, THREE.RGBAFormat);
  haloMap.minFilter = THREE.LinearFilter; haloMap.magFilter = THREE.LinearFilter; haloMap.generateMipmaps = false; haloMap.needsUpdate = true;
  // InstancedMesh supplies instanceColor automatically. Enabling vertexColors
  // would additionally multiply by a missing per-vertex colour on BoxGeometry.
  const coreMaterial = new THREE.MeshBasicMaterial({ toneMapped: false });
  const innerMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: .28, alphaMap: haloMap, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const outerMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: .12, alphaMap: haloMap, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const core = new THREE.InstancedMesh(geometry, coreMaterial, segments.length);
  const inner = new THREE.InstancedMesh(geometry, innerMaterial, segments.length);
  const outer = new THREE.InstancedMesh(geometry, outerMaterial, segments.length);
  const transform = new THREE.Matrix4(), scale = new THREE.Matrix4(), color = new THREE.Color();
  segments.forEach((segment, i) => {
    core.setMatrixAt(i, segment.matrix);
    inner.setMatrixAt(i, transform.copy(segment.matrix).multiply(scale.makeScale(4.8, 1 + segment.width / segment.length, 4.8)));
    outer.setMatrixAt(i, transform.copy(segment.matrix).multiply(scale.makeScale(9.5, 1 + segment.width * 2 / segment.length, 9.5)));
    core.setColorAt(i, color.copy(palette[segment.color]).multiplyScalar(.95));
  });
  inner.instanceColor = core.instanceColor; outer.instanceColor = core.instanceColor;
  for (const item of [core, inner, outer]) { item.castShadow = false; item.receiveShadow = false; item.computeBoundingSphere(); group.add(item); }
  core.instanceColor!.setUsage(THREE.DynamicDrawUsage);
  let lastTime: number | null = null, disposed = false, wasActive = false;
  const smooth = { ...silent }, previous = { ...silent };
  function paint(active: boolean) {
    segments.forEach((segment, i) => {
      const local = active ? smooth[segment.band] : 0;
      const mix = active ? Math.min(.26, smooth.mid * .15 + smooth.treble * .11) : 0;
      const bassPulse = Math.pow(smooth.bass, .72);
      const brightness = active ? .4 + smooth.energy * .28 + Math.pow(local, .85) * .7 + bassPulse * 1.12 : .95;
      color.copy(palette[segment.color]).lerp(palette[alternate[segment.color]], mix).multiplyScalar(brightness);
      core.setColorAt(i, color);
    });
    core.instanceColor!.needsUpdate = true;
    const bassPulse = Math.pow(smooth.bass, .72);
    innerMaterial.opacity = active ? .1 + smooth.energy * .08 + bassPulse * .38 : .28;
    outerMaterial.opacity = active ? .035 + smooth.energy * .04 + bassPulse * .17 : .12;
  }
  return {
    group,
    update(time: number, state: CityEdgeLightState) {
      if (disposed) return;
      const active = state.active && !state.paused && !state.reduced;
      const dt = lastTime === null || !Number.isFinite(time) ? 1 / 30 : THREE.MathUtils.clamp(time - lastTime, 0, 1 / 15);
      lastTime = Number.isFinite(time) ? time : null;
      if (!active) {
        Object.assign(smooth, silent);
        if (wasActive) paint(false);
        wasActive = false; return;
      }
      let changed = !wasActive;
      for (const band of ["bass", "mid", "treble", "energy"] as const) {
        const value = clampBand(state[band]);
        smooth[band] += (value - smooth[band]) * (1 - Math.exp(-dt * (value > smooth[band] ? 10 : 4)));
        if (Math.abs(smooth[band] - previous[band]) > .0004) changed = true;
      }
      if (changed) { paint(true); Object.assign(previous, smooth); }
      wasActive = true;
    },
    dispose() {
      if (disposed) return; disposed = true;
      core.dispose(); inner.dispose(); outer.dispose(); geometry.dispose(); haloMap.dispose();
      coreMaterial.dispose(); innerMaterial.dispose(); outerMaterial.dispose(); group.clear(); group.removeFromParent();
    },
  };
}
