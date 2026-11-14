import * as THREE from "three";
import type { CityAssetInstance, CityVehicleId } from "./city-assets";
import { cityActorPlacements, type CityActorPlacement, type CityCharacterId } from "./city-actors";
import { cityExtraProps, type CityPropPlacement } from "./city-props";
import { createCityEdgeLights, type CityAudioBands, type CityAudioLightOptions } from "./city-edge-lights";

type UpdateOptions = { stage?: number; paused?: boolean; reduced?: boolean };

/** An original procedural city. Every building, worker, vehicle and sign is local geometry. */
export function createForgeStage() {
  const group = new THREE.Group(), still = new THREE.Group(); group.add(still);
  const geometries = new Map<string, THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
  const instances: THREE.InstancedMesh[] = [], up = new THREE.Vector3(0, 1, 0);
  const propSlots: { root: THREE.Group; proxy?: THREE.Group; placement: CityPropPlacement; asset: CityAssetInstance | null }[] = [];
  function propSlot(placement: CityPropPlacement, proxy?: THREE.Group) {
    const root = new THREE.Group(); root.position.set(placement.x, placement.y, placement.z); root.rotation.y = placement.rotation || 0; group.add(root);
    if (proxy) group.add(proxy);
    propSlots.push({ root, proxy, placement, asset: null });
  }
  function geo(key: string, make: () => THREE.BufferGeometry) { if (!geometries.has(key)) geometries.set(key, make()); return geometries.get(key)!; }
  function mat(color: string, roughness = .7, metalness = 0) { const m = new THREE.MeshStandardMaterial({ color, roughness, metalness }); materials.add(m); return m; }
  const ivory = mat("#dcd7c5"), white = mat("#f0ead9"), limestone = mat("#71808a", .45, .55), wood = mat("#536165", .62, .28), walnut = mat("#344449", .58, .3);
  const bronze = mat("#89734d", .42, .65), charcoal = mat("#263134", .56, .2), black = mat("#131d20", .55, .25), road = mat("#283236", .98);
  const pavement = mat("#414d54", .88), paint = mat("#a5aa98"), glass = mat("#176785", .18, .72), sage = mat("#65a86e"), green = mat("#2d7652");
  const steel = mat("#566d79", .3, .78), darkSteel = mat("#233641", .35, .72), greenGlass = mat("#0e6767", .2, .7), silver = mat("#8b9fa7", .24, .82);
  const clay = mat("#e28b6d"), blue = mat("#3c9fb8"), violet = mat("#8267bf"), paper = mat("#efe8d4", .92), teal = mat("#70dfce", .5), amber = mat("#e0bc7c");
  teal.emissive.set("#448f82"); teal.emissiveIntensity = .35; amber.emissive.set("#b78d44"); amber.emissiveIntensity = .35;
  const cube = geo("box", () => new THREE.BoxGeometry(1, 1, 1));
  const cylinder = geo("cylinder", () => new THREE.CylinderGeometry(1, 1, 1, 12));
  const ball = geo("sphere", () => new THREE.SphereGeometry(1, 10, 8));
  function mesh(g: THREE.BufferGeometry, m: THREE.Material, parent = still) { const o = new THREE.Mesh(g, m); o.castShadow = m !== teal && m !== amber; o.receiveShadow = true; parent.add(o); return o; }
  function box(w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, p = still) { const o = mesh(cube, m, p); o.scale.set(w, h, d); o.position.set(x, y, z); return o; }
  function cyl(r: number, h: number, x: number, y: number, z: number, m: THREE.Material, p = still) { const o = mesh(cylinder, m, p); o.scale.set(r, h, r); o.position.set(x, y, z); return o; }
  function sphere(r: number, x: number, y: number, z: number, m: THREE.Material, p = still) { const o = mesh(ball, m, p); o.scale.setScalar(r); o.position.set(x, y, z); return o; }
  function v(x: number, y: number, z: number) { return new THREE.Vector3(x, y, z); }
  function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, p = still) { const o = cyl(r, a.distanceTo(b), 0, 0, 0, m, p); o.position.copy(a).add(b).multiplyScalar(.5); o.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize()); return o; }
  function sign(text: string, w: number, h: number, x: number, y: number, z: number, p = still, dark = true) {
    const c = document.createElement("canvas"); c.width = 1024; c.height = Math.max(128, Math.round(1024 * h / w)); const ctx = c.getContext("2d"); if (!ctx) return;
    ctx.fillStyle = dark ? "#243c3b" : "#e9e3d0"; ctx.fillRect(0, 0, c.width, c.height); ctx.fillStyle = dark ? "#e5e2cf" : "#344e48";
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `500 ${Math.round(c.height * .42)}px Arial`; ctx.fillText(text, 512, c.height * .52, 940);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; textures.add(t); const m = new THREE.MeshStandardMaterial({ map: t, roughness: .85 }); materials.add(m);
    const o = mesh(geo(`sign-${w}-${h}`, () => new THREE.PlaneGeometry(w, h)), m, p); o.position.set(x, y, z); return o;
  }
  // Facade-mounted signs are part of the city, with their own physical backing
  // and a restrained LED edge. Textures are painted once, then shared with the
  // normal geometry disposal lifecycle; no DOM or screen-space branding.
  function brandBoard(title: string, subtitle: string, w: number, h: number, x: number, y: number, z: number, accent: string, logo = true, vertical = false) {
    const surface = document.createElement("canvas"); surface.width = vertical ? 512 : 2048; surface.height = Math.round(surface.width * h / w);
    const ctx = surface.getContext("2d"); if (!ctx) return;
    const cw = surface.width, ch = surface.height;
    ctx.fillStyle = accent === "#ff8e8c" ? "#3b2441" : accent === "#c6adff" ? "#302c54" : "#102d46"; ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = accent; ctx.fillRect(0, ch * .955, cw, ch * .045);
    function drawMark(ox: number, oy: number, size: number) {
      ctx!.save(); ctx!.translate(ox, oy); ctx!.scale(size / 64, size / 64);
      const paths = [[[22, 8], [56, 8], [46, 19], [22, 19]], [[9, 29], [22, 19], [22, 29], [48, 29], [39, 40], [22, 40], [22, 58], [9, 51]], [[9, 18], [22, 8], [22, 19], [9, 29]]];
      paths.forEach((points, i) => { ctx!.fillStyle = i === 2 ? accent : "#f5f8ff"; ctx!.beginPath(); points.forEach(([px, py], j) => { if (j) ctx!.lineTo(px, py); else ctx!.moveTo(px, py); }); ctx!.closePath(); ctx!.fill(); }); ctx!.restore();
    }
    if (vertical) {
      drawMark(cw * .16, ch * .07, cw * .68); ctx.textAlign = "center"; ctx.fillStyle = "#f5f8ff";
      ctx.font = `700 ${cw * .19}px Arial`; ctx.fillText("STORY", cw / 2, ch * .53); ctx.fillText("/", cw / 2, ch * .64); ctx.fillText("FRAME", cw / 2, ch * .75);
      ctx.fillStyle = accent; ctx.font = `500 ${cw * .07}px Arial`; ctx.fillText("FORGEKIT", cw / 2, ch * .88);
    } else {
      const slot = logo ? ch * 1.05 : 0;
      if (logo) drawMark(cw * .035, ch * .13, ch * .71);
      ctx.textAlign = "left"; ctx.fillStyle = "#f5f8ff"; ctx.font = `700 ${ch * .46}px Arial, Microsoft YaHei, sans-serif`;
      ctx.fillText(title, cw * .05 + slot, ch * .59, cw * .9 - slot);
      ctx.fillStyle = accent; ctx.font = `500 ${ch * .112}px Arial, Microsoft YaHei, sans-serif`; ctx.fillText(subtitle, cw * .053 + slot, ch * .8, cw * .88 - slot);
    }
    const texture = new THREE.CanvasTexture(surface); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 2; textures.add(texture);
    const material = new THREE.MeshStandardMaterial({ map: texture, roughness: .42, metalness: .12, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: .32 }); materials.add(material);
    const edge = mat(accent, .42, .45); edge.emissive.set(accent); edge.emissiveIntensity = .26;
    box(w + .14, h + .14, .14, x, y, z - .08, darkSteel).castShadow = false;
    const panel = mesh(geo(`brand-${w}-${h}`, () => new THREE.PlaneGeometry(w, h)), material); panel.position.set(x, y, z + .012); panel.castShadow = false;
    box(w + .08, .025, .04, x, y - h / 2 - .045, z + .03, edge).castShadow = false;
  }
  // Static geometry is instanced. Animated groups are batched independently so
  // their transforms remain live; nested batches are expanded before regrouping.
  function batch(root: THREE.Group) {
    root.updateMatrixWorld(true); const inverse = root.matrixWorld.clone().invert();
    const buckets = new Map<string, { g: THREE.BufferGeometry; m: THREE.Material; matrices: THREE.Matrix4[]; cast: boolean }>();
    root.traverse(o => { if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return; const key = `${o.geometry.uuid}:${o.material.uuid}:${o.castShadow}`;
      let b = buckets.get(key); if (!b) { b = { g: o.geometry, m: o.material, matrices: [], cast: o.castShadow }; buckets.set(key, b); }
      const base = inverse.clone().multiply(o.matrixWorld);
      if (o instanceof THREE.InstancedMesh) { for (let i = 0; i < o.count; i++) { const im = new THREE.Matrix4(); o.getMatrixAt(i, im); b.matrices.push(base.clone().multiply(im)); } }
      else b.matrices.push(base);
    }); root.clear();
    for (const b of buckets.values()) { const o = new THREE.InstancedMesh(b.g, b.m, b.matrices.length); b.matrices.forEach((m, i) => o.setMatrixAt(i, m)); o.castShadow = b.cast; o.receiveShadow = true; o.computeBoundingSphere(); root.add(o); instances.push(o); }
  }
  // The visitor is inside a continuous, 240-metre city. There is no diorama
  // plinth or visible terminating edge underneath the production neighbourhood.
  box(600, .65, 600, 0, -.34, 0, darkSteel); box(600, .12, 600, 0, .14, 0, pavement);
  for (const x of [-101, -69, -37, 37, 69, 101]) box(8, .025, 290, x, .215, -15, road);
  for (const z of [-118, -86, -54, -22, 27, 59, 91]) box(290, .025, 8, 0, .215, z, road);
  for (let x = -140; x < 145; x += 6) for (const z of [-54, 27, 59]) box(2, .015, .1, x, .24, z, paint);
  box(47, .025, 3.4, 0, .215, 0, road); box(3.25, .025, 32, -6.3, .215, 0, road);
  for (const x of [-22, 21.4]) box(3.1, .025, 31, x, .215, 0, road);
  for (const z of [-15.1, 15.1]) box(44, .025, 3, -.3, .215, z, road);
  for (let x = -22; x < 24; x += 2) box(.75, .015, .055, x, .24, 0, paint);
  for (let z = -14; z < 16; z += 2) for (const x of [-22, -6.3, 21.4]) box(.055, .015, .7, x, .24, z, paint);
  for (let i = 0; i < 7; i++) { box(.13, .015, 1.8, -8.2 + i * .48, .245, 2.05, white); box(1.8, .015, .13, 19.4, .245, -2.7 + i * .48, white); }
  for (const [x, z, w, d] of [[-14, -8, 12, 11], [-14, 8, 12, 11], [5.8, 8, 20, 11], [11.5, -7, 15, 12], [-.5, -9.2, 8, 9.5]]) { box(w, .13, d, x, .3, z, ivory); box(w - .25, .03, d - .25, x, .385, z, wood); }
  box(44, .018, .045, -.3, .245, 13.52, teal); for (const x of [-20.35, 19.65]) box(.045, .018, 27, x, .245, 0, teal);
  function building(x: number, z: number, w: number, d: number, h: number, color = ivory, floors = 2) {
    const facade = color === clay ? greenGlass : glass;
    box(w, h, d, x, .4 + h / 2, z, facade); box(w + .22, .16, d + .22, x, h + .45, z, steel); box(w - .3, .15, d - .3, x, h + .58, z, darkSteel);
    for (let level = 1.7; level < h; level += 1.55) { box(w + .08, .09, d + .08, x, level, z, steel); }
    for (let col = -w / 2; col <= w / 2 + .01; col += Math.max(.8, w / 5)) box(.055, h, .075, x + col, .4 + h / 2, z + d / 2 + .05, silver);
    for (const side of [-1, 1]) for (let col = -d / 2; col <= d / 2 + .01; col += Math.max(.9, d / 4)) box(.075, h, .055, x + side * (w / 2 + .03), .4 + h / 2, z + col, steel);
    const n = Math.max(2, Math.floor(w / 1.35)); for (let f = 0; f < floors; f++) for (let c = 0; c < n; c++) { const wx = x - w / 2 + (c + .5) * w / n, wy = 1.1 + f * (h - .8) / floors;
      box(w / n * .63, (h - .8) / floors * .52, .045, wx, wy + .25, z + d / 2 + .025, glass); box(w / n * .68, .055, .13, wx, wy - .28, z + d / 2 + .06, bronze); }
    box(.82, 1.65, .06, x, 1.22, z + d / 2 + .06, charcoal); box(w * .65, .12, .8, x, 2.25, z + d / 2 + .35, wood);
  }
  // STORY / Writers' buildings, rooftop room and a populated outdoor work terrace.
  building(-15.5, -10.3, 5.9, 5.8, 6.8, ivory, 3); building(-20, -8.8, 2.5, 4.3, 4, limestone); building(-11.2, -11.1, 2.6, 4.5, 5, clay); building(-15, -14.1, 5.3, 1.5, 3.7);
  sign("01  /  STORY HOUSE", 4.8, .55, -15.5, 6.3, -7.36); box(3.5, .15, 2.2, -15.5, 7.5, -10.3, wood); box(3.5, 1.4, .12, -15.5, 8.15, -11.35, white); sign("WRITE THE NEXT WORLD", 2.9, .4, -15.5, 8.15, -11.27, still, false);
  function scriptPage(x: number, y: number, z: number, a = 0, parent = still) { const p = new THREE.Group(); p.position.set(x, y, z); p.rotation.y = a; parent.add(p); box(.58, .025, .78, 0, 0, 0, paper, p); for (let i = 0; i < 6; i++) box(i === 0 ? .23 : .4, .005, .015, i === 0 ? -.07 : 0, .018, -.24 + i * .077, charcoal, p); return p; }
  function desk(x: number, z: number, a = 0) { const p = new THREE.Group(); p.position.set(x, .41, z); p.rotation.y = a; still.add(p); box(1.6, .09, .9, 0, .86, 0, wood, p);
    for (const a of [-1, 1]) for (const b of [-1, 1]) box(.045, .82, .045, a * .66, .42, b * .32, charcoal, p); scriptPage(-.2, .925, .02, .13, p); box(.38, .35, .035, .51, 1.08, -.18, charcoal, p); cyl(.07, .14, -.6, .99, -.16, white, p); box(.52, .08, .45, 0, .47, .85, charcoal, p); box(.52, .55, .07, 0, .72, 1.05, charcoal, p); }
  for (const [x, z, a] of [[-17.7, -4.8, 0], [-14.7, -4.8, 0], [-11.7, -4.8, .2], [-18.1, -2.5, Math.PI], [-14.7, -2.5, Math.PI]]) desk(x, z, a);
  box(2.1, 1.8, .12, -11.3, 1.45, -3.2, ivory); for (let i = 0; i < 6; i++) box(.43, .3, .025, -11.9 + i % 3 * .58, 1.12 + Math.floor(i / 3) * .46, -3.12, i % 2 ? paper : teal);
  // REHEARSAL / Several script conversations share a courtyard and costume wing.
  building(-15.2, 3.3, 8.7, 2.1, 3.6, ivory, 1); building(-20, 7.8, 2.3, 5.9, 4.7, limestone); sign("02  /  REHEARSAL COURT", 6.4, .55, -15.2, 3.38, 4.4);
  box(8.6, .08, 6.5, -14.4, .49, 9.4, walnut); for (const x of [-18.4, -10.4]) for (const z of [5.2, 12.4]) cyl(.11, 3.1, x, 2, z, bronze); for (const z of [5.2, 12.4]) box(8.3, .12, .14, -14.4, 3.6, z, wood);
  for (const x of [-17, -14.3, -11.7]) { box(.45, .015, .05, x, .55, 8.1, teal); box(.05, .015, .45, x, .55, 8.1, teal); }
  box(2.6, 1.7, .1, -19, 1.35, 11.5, charcoal); for (let i = 0; i < 4; i++) box(.4, 1.1, .07, -19.9 + i * .6, 1.48, 11.4, [ivory, clay, blue, sage][i]);
  function streetBench(x: number, z: number, width = 1.6) {
    const proxy = new THREE.Group(); box(width, .13, .58, x, .96, z, wood, proxy); for (const a of [-.6, .6]) box(.08, .6, .45, x + a, .65, z, charcoal, proxy);
    batch(proxy); propSlot({ model: "bench", x: z === 8.5 ? 11.8 : x, y: z === 13 ? .54 : .49, z: z === 8.5 ? 10.7 : z, width }, proxy);
  }
  for (const x of [-17, -11.6]) streetBench(x, 13);
  // PRODUCTION / A facade street, a garden exterior and an open soundstage.
  const facades: [number, number, number, THREE.MeshStandardMaterial][] = [[-1.4, 3.3, 4.7, ivory], [2.2, 3.5, 5.8, clay], [5.9, 3.3, 4.2, white]];
  for (const [x, w, h, color] of facades) { building(x, 4.1, w, 1.15, h, color); box(w + .12, .15, .52, x, h + .52, 4.4, wood); }
  sign("SCENE 01  /  THE CITY STREET", 7.1, .55, 2.1, .83, 2.1); box(10.3, .025, 4.2, 2.2, .44, 8.7, road); for (let x = -2; x < 8; x += 1.2) box(.55, .01, .04, x, .46, 8.6, paint);
  building(16.2, 5.2, 3.8, 2.8, 4.4); sign("EXTERIOR B", 3.1, .45, 16.2, 4.18, 6.64); box(7.3, .07, 5.5, 14.7, .45, 10.1, sage); streetBench(13.3, 8.5, 2.2);
  box(9.1, .18, 8.2, 11.1, .54, -5.6, walnut); box(9.1, 6.8, .25, 11.1, 3.95, -9.55, charcoal); box(.25, 2.6, 8.2, 15.55, 1.85, -5.6, ivory); box(7.3, 4.5, .12, 11.1, 3.05, -9.36, sage);
  for (const z of [-8.5, -5.6, -2.6]) box(.25, 4.1, .25, 15.55, 5.2, z, ivory);
  for (const x of [6.65, 15.55]) for (const z of [-9.5, -1.55]) box(.22, 7.1, .22, x, 4.05, z, bronze);
  for (const z of [-9.45, -5.55, -1.6]) { box(9.2, .18, .18, 11.1, 7.52, z, charcoal); for (let x = 7; x < 15; x += 1.4) { rod(v(x, 7.45, z), v(x + .7, 7.05, z), .035, bronze); rod(v(x + .7, 7.05, z), v(x + 1.4, 7.45, z), .035, bronze); } }
  sign("03  /  SOUNDSTAGE", 7.7, .7, 11.1, 6.8, -1.46); box(2.7, .15, 8.1, 7.9, 7.68, -5.6, ivory); box(1.4, .15, 8.1, 14.9, 7.68, -5.6, ivory);
  const tableProxy = new THREE.Group(), sofaProxy = new THREE.Group(); box(1.5, 1.2, 1, 9.9, 1.22, -6.9, ivory, tableProxy); box(2.8, .15, 1.5, 12, .95, -6.5, clay, sofaProxy); batch(tableProxy); batch(sofaProxy);
  propSlot({ model: "coffee-table", x: 11.8, y: .65, z: -7.4, width: 1.4 }, tableProxy); propSlot({ model: "sofa", x: 12.5, y: .65, z: -8.4, width: 2.8 }, sofaProxy);
  // TECHNICAL / Equipment house, working light rigs and a connecting catwalk.
  building(18.7, -11, 4.8, 5.6, 4.3, limestone); building(11, -13.4, 6.8, 2, 3.6, ivory, 1); sign("04  /  LIGHT & CAMERA", 5.3, .48, 11, 3.39, -12.34); box(8.8, .15, 1.3, 11, 4.2, -10.6, wood);
  for (const x of [7.1, 14.9]) box(.12, 3.8, .12, x, 2.3, -10.6, bronze); for (let i = 0; i < 5; i++) { box(.9, .65, .7, 17.2 + i % 2 * 1.3, .74, -4 + Math.floor(i / 2) * 1.2, charcoal); box(.6, .08, .15, 17.2 + i % 2 * 1.3, 1.1, -4 + Math.floor(i / 2) * 1.2, bronze); }
  // EDITORIAL / A taller cutting-room hall, two annexes and a populated screening roof.
  building(.1, -10.9, 7.1, 6.2, 8.4, ivory, 4); building(-3.4, -14, 3.1, 2.6, 5.8, clay, 3); building(4.6, -12.7, 1.8, 4, 5.1, limestone, 3); sign("05  /  PICTURE & SOUND", 6.3, .65, .1, 7.9, -7.74);
  box(6.9, .1, 5.9, .1, 8.95, -10.9, walnut); box(6.4, 2.5, .13, .1, 10.2, -13.7, charcoal); box(5.7, 1.85, .035, .1, 10.28, -13.61, glass); sign("THE NEXT SCENE", 4.7, .65, .1, 10.36, -13.57);
  for (const z of [-11.5, -10]) for (let i = 0; i < 5; i++) { box(.65, .22, .64, -2.1 + i * 1.08, 9.16, z, clay); box(.65, .65, .09, -2.1 + i * 1.08, 9.47, z + .27, clay); }
  const screenBars = new THREE.Group(); screenBars.position.set(.1, 9.53, -13.55); group.add(screenBars); for (let i = 0; i < 10; i++) box(.35, .15, .02, -2.1 + i * .47, 0, 0, i % 3 ? teal : amber, screenBars); batch(screenBars);
  let treeIndex = 0;
  function tree(x: number, z: number, s = 1) {
    const proxy = new THREE.Group(); cyl(.11 * s, 1.8 * s, x, .4 + .9 * s, z, walnut, proxy); const crown = sphere(.75 * s, x, .4 + 2 * s, z, sage, proxy); crown.scale.y *= 1.25; sphere(.56 * s, x + .38 * s, .4 + 2.4 * s, z, green, proxy); box(1.6 * s, .3, 1.6 * s, x, .4, z, limestone, proxy);
    batch(proxy); propSlot({ model: ["tree-oak", "tree-pine", "tree-palm"][treeIndex++ % 3], x, y: .25, z, height: 3.3 * s }, proxy);
  }
  for (const [x, z, s] of [[-23.7, -12, 1], [-23.7, 5, 1.3], [-19.8, 14, .8], [-8.7, -12.7, .8], [-8.7, 6, 1], [-8.7, 11.8, .8], [18.2, 12, 1.1], [11.5, 11.5, 1], [23.9, 9, 1], [23.9, -5, 1.2], [5.7, -15.9, .9], [-2, 17, .8], [-14, 17, .9]]) tree(x, z, s);
  // Roof services, solar panels and water tower add a working-city skyline.
  for (const x of [-19.4, -17.8]) for (const z of [-13.8, -12.2]) rod(v(x, 4.8, z), v(x, 7.5, z), .06, bronze); cyl(1.23, 2, -18.6, 8.1, -13, ivory); cyl(1.3, .12, -18.6, 9.15, -13, charcoal);
  for (let i = 0; i < 4; i++) box(1.7, .08, 1.2, -17.8 + i * 1.55, 7.32, -9.8, glass).rotation.x = -.2;
  for (const [x, z, y] of [[18.7, -12, 5], [0, -9.5, 9.1], [-11.2, -11.5, 5.65], [16.5, 5, 5.1]]) { box(.95, .65, .85, x, y, z, charcoal); box(1.12, .1, 1.03, x, y + .38, z, limestone); }
  function lightStand(x: number, z: number, h: number, a = 0) { cyl(.045, h, x, .4 + h / 2, z, bronze); for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; rod(v(x, .85, z), v(x + Math.cos(a) * .5, .4, z + Math.sin(a) * .5), .035, charcoal); } const p = new THREE.Group(); p.position.set(x, h + .4, z); p.rotation.set(-.28, a, 0); still.add(p); box(1.25, .9, .13, 0, 0, 0, charcoal, p); box(1.09, .75, .025, 0, 0, .08, white, p); }
  for (const [x, z, h, a] of [[-2.9, 10.6, 3.3, .5], [7.9, 10.3, 3, -.6], [12, 12, 3.4, -.4], [17.7, 9.6, 2.7, .4], [7.6, -3.3, 3.5, .6], [13.8, -4, 3.4, -.6], [17.7, -7.4, 4.2, .4], [19.4, -6.1, 3.4, -.8], [-18.8, 8, 2.8, .7]]) lightStand(x, z, h, a);
  for (const [x, z] of [[-19.4, -.3], [-8.7, .2], [4, .3], [18.5, .2], [-5, 13], [20, -14]]) {
    const proxy = new THREE.Group(); cyl(.045, 3.3, x, 1.9, z, bronze, proxy); box(.7, .13, .4, x + .25, 3.56, z, charcoal, proxy); box(.5, .025, .28, x + .25, 3.48, z, amber, proxy); batch(proxy);
    propSlot({ model: "street-light", x, y: .23, z, height: 3.6 }, proxy);
  }
  function cameraRig(x: number, z: number, a: number, parent = still) { const p = new THREE.Group(); p.position.set(x, .4, z); p.rotation.y = a; parent.add(p); for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; rod(v(0, 1.4, 0), v(Math.cos(a) * .47, .1, Math.sin(a) * .47), .045, bronze, p); } box(.58, .43, .46, 0, 1.6, 0, charcoal, p); cyl(.14, .46, 0, 1.6, -.4, black, p).rotation.x = Math.PI / 2; cyl(.16, .055, 0, 1.6, -.63, bronze, p).rotation.x = Math.PI / 2; for (const a of [-1, 1]) { cyl(.23, .065, a * .22, 1.96, 0, bronze, p).rotation.x = Math.PI / 2; cyl(.17, .075, a * .22, 1.96, 0, black, p).rotation.x = Math.PI / 2; } return p; }
  cameraRig(1.8, 11.8, .08); cameraRig(15.9, 11.8, .65); cameraRig(10.8, -2.3, .12); cameraRig(18.4, -7.7, -.5); cameraRig(-11.3, 11.8, -.4);
  const actorSlots: { root: THREE.Group; proxy: THREE.Group; placement: CityActorPlacement; hold: boolean; asset: CityAssetInstance | null; phase: number }[] = [];
  const moving: { root: THREE.Group; origin: THREE.Vector3; angle: number; kind: "walk" | "gesture"; phase: number; arms: THREE.Group[] }[] = [];
  function person(x: number, z: number, a: number, color: THREE.Material, hold = false, motion: "walk" | "gesture" | null = null, y = .4) {
    const body = new THREE.Group(); body.position.set(x, y, z); body.rotation.y = a; const torso = new THREE.Group(); body.add(torso); sphere(.175, 0, 1.3, .025, ivory, torso).scale.y *= 1.17; cyl(.18, .48, 0, .9, 0, color, torso);
    for (const s of [-1, 1]) { rod(v(s * .1, .7, 0), v(s * .11, .14, .035), .065, charcoal, torso); box(.16, .1, .28, s * .11, .07, .09, charcoal, torso); }
    const arms: THREE.Group[] = []; for (const s of [-1, 1]) { const arm = new THREE.Group(); arm.position.set(s * .2, 1.06, 0); body.add(arm); arms.push(arm); const end = hold ? v(s * -.04, -.22, .31) : v(s * .055, -.45, .04); rod(v(0, 0, 0), end, .055, color, arm); sphere(.063, end.x, end.y, end.z, ivory, arm); if (motion) batch(arm); }
    if (hold) { box(.48, .61, .035, 0, .99, .36, paper, torso).rotation.x = -.5; for (let i = 0; i < 4; i++) box(.32, .018, .008, 0, .88 + i * .085, .42 + i * .04, charcoal, torso); }
    const placement = cityActorPlacements.find(item => Math.abs(item.x - x) < .01 && Math.abs(item.z - z) < .01);
    if (placement) {
      const proxy = new THREE.Group(); [...body.children].forEach(child => proxy.add(child)); body.add(proxy); batch(proxy);
      actorSlots.push({ root: body, proxy, placement, hold, asset: null, phase: actorSlots.length * .37 });
    } else if (motion) batch(torso);
    if (motion || placement) group.add(body); else still.add(body);
    if (motion) moving.push({ root: body, origin: body.position.clone(), angle: a, kind: motion, phase: moving.length * 1.7, arms });
    if (motion || placement) body.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = false; }); return body;
  }
  // Six page-holding conversations, three outdoor casts and a busy crew network.
  for (const [x, z, a] of [[-15.2, -2.5, 1.2], [-13, 8.6, 1.57], [-17.1, 10.1, 1.4], [4.6, 11.1, .9], [9.5, -3.6, 1.2], [1.5, -5.9, 1.57]]) { person(x - .65, z, a, ivory, true, "gesture"); person(x + .65, z + .32, a + Math.PI, clay, true); }
  const staff: [number, number, number, THREE.Material][] = [[-17.8, -3.7, Math.PI, blue], [-14.8, -3.7, Math.PI, sage], [-11.8, -3.7, Math.PI, clay], [-18.1, -3.4, 0, violet], [1.5, 6.5, 0, clay], [3.6, 6.2, -.2, ivory], [14, 8.9, Math.PI, violet], [15.3, 9.1, 2.7, clay], [10.4, -6.9, 0, ivory], [12.1, -6.4, -.5, clay], [-16.1, 7.2, 0, blue], [-11.6, 7.5, .6, sage]];
  for (const [x, z, a, m] of staff) person(x, z, a, m);
  for (const [x, z, a] of [[1.7, 12.7, 0], [16.3, 12.6, .6], [10.7, -1.7, 0], [18.7, -6.9, -.6], [-11, 12.5, -.4]]) person(x, z, a, blue, false, "gesture");
  for (const [x, z, a] of [[-6.3, -5, Math.PI], [-6.1, 7, 0], [0, .4, -1.57], [13, .5, 1.57], [20.8, 5.7, 0], [-20.8, 4, Math.PI]]) person(x, z, a, [blue, sage, violet, clay][Math.abs(Math.round(x)) % 4], false, "walk");
  for (const [x, z] of [[-1.8, -10.1], [.3, -10.1], [1.4, -11.5]]) person(x, z, Math.PI, blue, false, null, 9.05);
  const dollies: { root: THREE.Group; origin: THREE.Vector3; phase: number }[] = [];
  for (const [x, z, phase] of [[4.8, 12.8, 0], [12.1, -2, 2.4]]) { for (const dz of [-.28, .28]) rod(v(x - 2.5, .49, z + dz), v(x + 2.5, .49, z + dz), .035, bronze); const p = new THREE.Group(); p.position.set(x, 0, z); group.add(p); box(1.1, .14, .8, 0, .59, 0, black, p); cameraRig(0, 0, 0, p); batch(p); p.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = false; }); dollies.push({ root: p, origin: p.position.clone(), phase }); }
  const crane = new THREE.Group(); crane.position.set(8.4, .4, 12.3); group.add(crane); cyl(.22, 1.65, 0, .83, 0, charcoal, crane); rod(v(-1.4, 1.2, 0), v(3, 4.8, 0), .09, bronze, crane); box(.55, .5, .4, 3, 4.5, 0, charcoal, crane); box(.75, .7, .55, -1.1, 1.45, 0, black, crane); batch(crane); crane.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = false; });
  type VehicleSlot = { root: THREE.Group; proxy: THREE.Group; kind: CityVehicleId; asset: CityAssetInstance | null };
  const vehicleSlots: VehicleSlot[] = [];
  function vehicleSlot(kind: CityVehicleId, x: number, z: number, heading: number) {
    const root = new THREE.Group(), proxy = new THREE.Group(); group.add(root); root.add(proxy);
    root.name = `parked-city-vehicle-${vehicleSlots.length + 1}-${kind}`;
    root.position.set(x, .23, z); root.rotation.y = heading;
    box(1.25, .4, 1.8, 0, .28, 0, kind === "taxi" ? clay : ivory, proxy); box(1.1, .55, .7, 0, .7, -.35, glass, proxy);
    for (const x of [-.66, .66]) for (const z of [-.55, .55]) cyl(.19, .11, x, .17, z, black, proxy).rotation.z = Math.PI / 2;
    scriptPage(0, .55, .48, 0, proxy); box(.7, .08, .06, 0, 1.05, -.35, teal, proxy); batch(proxy); proxy.position.y = .02;
    proxy.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = false; });
    vehicleSlots.push({ root, proxy, kind, asset: null });
  }
  // Permanent curbside/production waiting spots. All dimensions allow for the
  // imported 1.8m-wide bodies without occupying the crew's walking paths.
  vehicleSlot("sedan", -3, 15.5, -Math.PI / 2);
  vehicleSlot("taxi", -22.45, 9.6, 0);
  vehicleSlot("van", 22, -3.9, 0);
  vehicleSlot("sedan", 1, -15.6, Math.PI / 2);
  vehicleSlot("taxi", 6, 0, Math.PI / 2);
  for (const [i, x, z] of [[1, -9.2, -3.6], [2, -9.3, 12], [3, 8.1, 2.3], [4, 18.8, -11.2], [5, -4.2, -7]]) { box(.8, 1.3, .2, x, 1.05, z, charcoal); sign(`0${i}`, .65, .65, x, 1.25, z + .12); }
  // Glass and metal towers surround the working streets on every side. Their
  // crowns exceed the frame, roads continue into atmospheric depth, and no
  // camera can see the city as one complete object on a presentation plinth.
  const towerGlass = mat("#237b9c", .18, .74), towerGreen = mat("#15796f", .22, .7), towerBlue = mat("#285c99", .2, .76);
  function towerBlock(x: number, z: number, w: number, d: number, h: number, y: number, facade: THREE.Material, fine = true) {
    box(w, h, d, x, y + h / 2, z, facade).castShadow = false;
    for (let floor = 2.5; floor < h; floor += 2.7) {
      box(w + .14, .13, d + .14, x, y + floor, z, darkSteel).castShadow = false;
      if (fine && Math.round(floor / 2.7) % 5 === 2) for (let col = 0; col < 3; col++) box(.9, .7, .035, x - w * .29 + col * w * .28, y + floor + 1, z + d / 2 + .04, amber).castShadow = false;
    }
    const divisions = fine ? 6 : 4;
    for (let i = 0; i <= divisions; i++) {
      const u = i / divisions;
      for (const side of [-1, 1]) { box(.1, h, .11, x - w / 2 + u * w, y + h / 2, z + side * (d / 2 + .055), steel).castShadow = false; box(.11, h, .1, x + side * (w / 2 + .055), y + h / 2, z - d / 2 + u * d, steel).castShadow = false; }
    }
    box(w + .35, .32, d + .35, x, y + h + .1, z, silver).castShadow = false;
    box(w * .82, .5, d * .82, x, y + h + .5, z, darkSteel).castShadow = false;
  }
  function tower(x: number, z: number, w: number, d: number, h: number, type: number, fine = false) {
    const facade = [towerGlass, towerGreen, towerBlue][type % 3];
    box(w + 2, 1.1, d + 2, x, .75, z, steel).castShadow = false;
    if (type === 1) {
      towerBlock(x, z, w, d, 9, 1.3, darkSteel, fine);
      towerBlock(x - w * .23, z, w * .44, d * .92, h - 9, 10.3, facade, fine);
      towerBlock(x + w * .23, z, w * .44, d * .92, h - 14, 10.3, towerGlass, fine);
      box(w, 1.4, d * .8, x, h * .65, z, silver).castShadow = false;
    } else if (type === 2) {
      towerBlock(x, z, w, d, h * .48, 1.3, facade, fine);
      towerBlock(x + w * .12, z - d * .08, w * .73, d * .76, h * .52, h * .48 + 1.3, towerBlue, fine);
      box(.12, h * .94, .14, x - w * .37, h * .48 + 1.3, z + d / 2 + .12, teal).castShadow = false;
    } else if (type === 3) {
      cyl(w * .5, h, x, h / 2 + 1.3, z, facade).castShadow = false;
      for (let level = 2; level < h; level += 2.7) cyl(w * .51, .14, x, level + 1.3, z, darkSteel).castShadow = false;
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; box(.12, h, .12, x + Math.sin(a) * w * .5, h / 2 + 1.3, z + Math.cos(a) * w * .5, steel).castShadow = false; }
      cyl(w * .52, .5, x, h + 1.6, z, silver).castShadow = false;
    } else towerBlock(x, z, w, d, h, 1.3, facade, fine);
    if (fine) {
      box(.13, h * .75, .16, x + w * .5 + .12, h * .4 + 1.3, z + d * .3, teal).castShadow = false;
      box(w * .65, .22, 2.8, x, 4.7, z + d / 2 + 1.2, silver).castShadow = false;
    }
  }
  // Near facades deliberately enter from the edges of the viewport.
  for (const [x, z, w, d, h, type] of [[-29, 5, 14, 16, 46, 1], [33, -1, 15, 15, 55, 0], [-16, -31, 16, 14, 43, 2], [8, -31, 14, 16, 58, 1], [42, 31, 18, 20, 62, 3], [-43, 31, 18, 18, 51, 0], [-40, -30, 14, 17, 38, 3], [38, -34, 18, 16, 49, 2]]) tower(x, z, w, d, h, type, true);
  for (let row = 0; row < 7; row++) for (let col = 0; col < 8; col++) {
    const x = -108 + col * 32, z = -112 + row * 32;
    if (Math.abs(x) < 46 && z > -44 && z < 31) continue;
    const type = (row + col) % 4, h = 29 + ((row * 11 + col * 7) % 9) * 4.6;
    tower(x, z, 13 + col % 3 * 2, 13 + row % 3 * 2, h, type);
  }
  brandBoard("ForgeKit", "A CITY FOR YOUR NEXT IDEA", 12, 2.3, -16, 12, -23.79, "#62e6e2");
  brandBoard("ForgeKit", "DIRECTOR LAB  /  FRAME YOUR WORLD", 10.2, 2.4, 8, 16, -23.48, "#ff8e8c");
  brandBoard("STORY", "FRAME", 1.45, 5.9, -9.25, 16.6, -23.79, "#ff8e8c", true, true);
  brandBoard("幕间 STUDIO", "WRITE YOUR NEXT WORLD", 3.4, .9, -15.5, 8.15, -11.19, "#c6adff", false);
  brandBoard("ForgeKit", "PICTURE  /  SOUND  /  NEXT", 6.2, .95, .1, 7.8, -7.59, "#62e6e2");
  cityExtraProps.forEach(placement => propSlot(placement));
  batch(still);
  const edgeLights = createCityEdgeLights(); group.add(edgeLights.group);
  let previousTime = -1;
  return { group,
    updateAudioLights(time: number, bands: CityAudioBands, options: CityAudioLightOptions = {}) { edgeLights.update(time, { ...bands, ...options }); },
    attachVehicle(kind: CityVehicleId, create: () => CityAssetInstance) {
      for (const slot of vehicleSlots) {
        if (slot.kind !== kind || slot.asset) continue;
        const asset = create(); slot.asset = asset; slot.root.add(asset.root); slot.proxy.visible = false;
        asset.setTime(Math.max(0, previousTime));
      }
    },
    vehicleCount() { return vehicleSlots.filter(slot => slot.asset).length; },
    attachCharacter(kind: CityCharacterId, create: (placement: CityActorPlacement) => CityAssetInstance) {
      for (const slot of actorSlots) {
        if (slot.placement.model !== kind || slot.asset) continue;
        const asset = create(slot.placement); slot.asset = asset; slot.root.add(asset.root); slot.proxy.visible = false; slot.root.userData.cityActorLoaded = true;
        asset.setTime(Math.max(0, previousTime) + slot.phase);
        if (slot.hold) {
          const wrist = asset.root.getObjectByName("WristR");
          if (wrist) {
            const pages = new THREE.Group(); box(.26, .36, .012, 0, 0, 0, paper, pages);
            for (let i = 0; i < 6; i++) box(i ? .2 : .13, .007, .003, 0, .113 - i * .039, .008, charcoal, pages);
            batch(pages); pages.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = false; });
            group.updateMatrixWorld(true);
            const at = wrist.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, .02, .07).applyQuaternion(slot.root.quaternion));
            const orientation = slot.root.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.25, 0, 0)));
            const local = wrist.matrixWorld.clone().invert().multiply(new THREE.Matrix4().compose(at, orientation, new THREE.Vector3(1, 1, 1)));
            local.decompose(pages.position, pages.quaternion, pages.scale); wrist.add(pages);
          }
        }
      }
    },
    characterCount() { return actorSlots.filter(slot => slot.asset).length; },
    attachProp(kind: string, create: (placement: CityPropPlacement) => CityAssetInstance) {
      const loadedProps = new THREE.Group();
      for (const slot of propSlots) {
        if (slot.placement.model !== kind || slot.asset) continue;
        slot.asset = create(slot.placement); slot.root.add(slot.asset.root); if (slot.proxy) slot.proxy.visible = false;
        loadedProps.add(slot.root);
      }
      // These verified props have no skin/animation. Keep characters and vehicle
      // slots outside this batch, while repeated trees/lamps share one draw each.
      if (loadedProps.children.length) { group.add(loadedProps); batch(loadedProps); }
    },
    propCount() { return propSlots.filter(slot => slot.asset).length; },
    update(time: number, options: UpdateOptions = {}) {
      // Renderer freezes its shared elapsed clock when paused or reduced. Using
      // that one clock also lets reset restore the crew exactly.
      if (time === previousTime) return; previousTime = time;
      moving.forEach(o => { if (o.kind === "walk") { o.root.position.copy(o.origin); const stride = Math.sin(time * .47 + o.phase) * 2.1; o.root.position.x += Math.sin(o.angle) * stride; o.root.position.z += Math.cos(o.angle) * stride; if (o.root.userData.cityActorLoaded) o.root.rotation.y = o.angle + (Math.cos(time * .47 + o.phase) < 0 ? Math.PI : 0); else o.root.position.y += Math.abs(Math.sin(time * 3.7 + o.phase)) * .035; o.arms.forEach((arm, i) => { arm.rotation.x = Math.sin(time * 3.7 + o.phase + i * Math.PI) * .23; }); } else o.arms.forEach((arm, i) => { arm.rotation.z = Math.sin(time * 1.2 + o.phase + i) * .12; }); });
      actorSlots.forEach(slot => slot.asset?.setTime(time + slot.phase));
      dollies.forEach(o => { o.root.position.x = o.origin.x + Math.sin(time * .55 + o.phase) * 2.15; }); crane.rotation.y = -.4 + Math.sin(time * .32) * .32; screenBars.scale.x = .8 + Math.sin(time * .9) * .16;
    },
    dispose() { edgeLights.dispose(); propSlots.forEach(slot => slot.asset?.dispose()); actorSlots.forEach(slot => slot.asset?.dispose()); vehicleSlots.forEach(slot => slot.asset?.dispose()); instances.forEach(o => o.dispose()); geometries.forEach(o => o.dispose()); materials.forEach(o => o.dispose()); textures.forEach(o => o.dispose()); group.clear(); },
  };
}
