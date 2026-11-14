import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { parseArgs } from "node:util";
import { AnimationMixer, Box3, Vector3, BufferAttribute } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

const MEN_PAGE = "https://quaternius.com/packs/ultimatemodularcharacters.html";
const WOMEN_PAGE = "https://quaternius.com/packs/ultimatemodularwomen.html";

// Converts already-downloaded, untextured Quaternius glTF files. No network,
// account access, credentials, downloads, or additional codecs are used.
const { values } = parseArgs({ options: {
  "source-root": { type: "string" }, "output-dir": { type: "string" },
  manifest: { type: "string" }, models: { type: "string" }, help: { type: "boolean" },
} });
if (values.help || !values["source-root"] || !values["output-dir"]) {
  console.log("Usage: node scripts/prepare-city-characters.mjs --source-root <directory with men/ and women/> --output-dir <directory> [--manifest <json>] [--models man-suit,woman-casual]");
  if (!values.help) process.exitCode = 1;
} else {
  await prepare();
}

function catalogue() {
  return [
    { name: "man-suit", source: "men/Suit.gltf", sourceId: "1NhXHnGU0zK9hBrT5FoZp8nTz_EmvTPg5", gender: "male", outfit: "suit", packUrl: MEN_PAGE },
    { name: "man-hoodie", source: "men/Casual_Hoodie.gltf", sourceId: "1em1So1xwwQNfHJYMvzKcXkZllvtxpKP5", gender: "male", outfit: "hoodie", packUrl: MEN_PAGE },
    { name: "woman-casual", source: "women/Casual.gltf", sourceId: "18b3WwlrwrFYWAM7BcnjWeIxKJyxAQiGh", gender: "female", outfit: "casual", packUrl: WOMEN_PAGE },
    { name: "woman-formal", source: "women/Formal.gltf", sourceId: "1iayBzVv_zLjuPtaNPouw_auwKlQLLmes", gender: "female", outfit: "formal dress", packUrl: WOMEN_PAGE },
    { name: "man-casual", source: "men/Casual_2.gltf", sourceId: "1Jn7kULNmrtqP8BUUL19h8MhbdOnwPFhv", gender: "male", outfit: "casual", packUrl: MEN_PAGE },
    { name: "man-worker", source: "men/Worker.gltf", sourceId: "14d8n7IDnnlnGt_uiATnNg3uvi_4dyd9V", gender: "male", outfit: "worker", packUrl: MEN_PAGE },
    { name: "woman-suit", source: "women/Suit.gltf", sourceId: "1GjWtofxjmPku25cXJxHrzLLeUbXw7A_s", gender: "female", outfit: "suit", packUrl: WOMEN_PAGE },
    { name: "woman-worker", source: "women/Worker.gltf", sourceId: "1iwF_fqDErPH9uyol6NmS-MnzGgsZ5ejV", gender: "female", outfit: "worker", packUrl: WOMEN_PAGE },
  ];
}

function installNodeAdapters() {
  globalThis.ProgressEvent ??= class ProgressEvent extends Event { constructor(type, properties = {}) { super(type); Object.assign(this, properties); } };
  globalThis.FileReader ??= class FileReader {
    result = null;
    error = null;
    readAsArrayBuffer(blob) { this.read(blob, false); }
    readAsDataURL(blob) { this.read(blob, true); }
    read(blob, dataUrl) {
      blob.arrayBuffer().then(buffer => {
        this.result = dataUrl ? "data:" + (blob.type || "application/octet-stream") + ";base64," + Buffer.from(buffer).toString("base64") : buffer;
        this.onload?.({ target: this }); this.onloadend?.({ target: this });
      }).catch(error => { this.error = error; this.onerror?.({ target: this }); });
    }
  };
}

function stats(scene) {
  scene.updateMatrixWorld(true);
  let triangles = 0, vertices = 0, bones = 0, skinnedMeshes = 0;
  scene.traverse(node => {
    if (node.isBone) bones++;
    if (!node.isMesh) return;
    triangles += (node.geometry.index?.count || node.geometry.attributes.position.count) / 3;
    vertices += node.geometry.attributes.position.count;
    if (node.isSkinnedMesh) skinnedMeshes++;
  });
  const bounds = new Box3().setFromObject(scene);
  return { triangles, vertices, bones, skinnedMeshes, heightMeters: bounds.max.y - bounds.min.y, groundOffsetMeters: -bounds.min.y };
}

function removeProps(scene, name) {
  if (name !== "man-suit") return [];
  const pistol = scene.getObjectByName("Pistol");
  assert(pistol, "The known Suit source no longer has its expected Pistol prop; review the new source before converting");
  const meshes = [];
  pistol.traverse(node => { if (node.isMesh) meshes.push(node); });
  assert.equal(meshes.length, 3, "Unexpected Pistol prop structure");
  const triangles = meshes.reduce((total, node) => total + (node.geometry.index?.count || node.geometry.attributes.position.count) / 3, 0);
  for (const mesh of meshes) mesh.removeFromParent();
  // Keep the complete skeleton, including any unused prop bones.
  return [{ node: "Pistol", meshes: meshes.length, triangles }];
}

function compactGeometry(scene) {
  scene.traverse(node => {
    if (!node.isMesh) return;
    const geometry = node.geometry.clone();
    geometry.deleteAttribute("uv"); geometry.deleteAttribute("uv1"); geometry.deleteAttribute("tangent");
    const normals = geometry.getAttribute("normal");
    if (normals) {
      const data = new Int8Array(normals.count * normals.itemSize);
      for (let index = 0; index < data.length; index++) data[index] = Math.round(Math.max(-1, Math.min(1, normals.array[index])) * 127);
      geometry.setAttribute("normal", new BufferAttribute(data, normals.itemSize, true));
    }
    const joints = geometry.getAttribute("skinIndex");
    if (joints && joints.array.every(value => value < 256)) geometry.setAttribute("skinIndex", new BufferAttribute(Uint8Array.from(joints.array), joints.itemSize));
    const weights = geometry.getAttribute("skinWeight");
    if (weights) {
      const data = new Uint16Array(weights.count * 4);
      for (let vertex = 0; vertex < weights.count; vertex++) {
        const source = [weights.getX(vertex), weights.getY(vertex), weights.getZ(vertex), weights.getW(vertex)];
        const sum = source.reduce((total, value) => total + value, 0) || 1;
        const scaled = source.map(value => value / sum * 65535), integers = scaled.map(Math.floor);
        const order = scaled.map((value, index) => ({ index, remainder: value - integers[index] })).sort((a, b) => b.remainder - a.remainder);
        let remainder = 65535 - integers.reduce((total, value) => total + value, 0);
        for (let index = 0; remainder > 0; index++, remainder--) integers[order[index % 4].index]++;
        data.set(integers, vertex * 4);
      }
      geometry.setAttribute("skinWeight", new BufferAttribute(data, 4, true));
    }
    node.geometry = mergeVertices(geometry, 1e-6);
  });
}

function checkAnimationDeformation(reference, processed) {
  const sourceMeshes = [];
  reference.scene.traverse(node => { if (node.isMesh) sourceMeshes.push(node); });
  let maximumError = 0, samples = 0;
  for (const clip of processed.animations) {
    const original = reference.animations.find(item => item.name === clip.name);
    assert(original && Math.abs(original.duration - clip.duration) < 1e-6, "Animation duration changed");
    const sourceMixer = new AnimationMixer(reference.scene), outputMixer = new AnimationMixer(processed.scene);
    sourceMixer.clipAction(original).play(); outputMixer.clipAction(clip).play();
    for (const time of [0, .33, Math.min(.9, clip.duration * .8)]) {
      sourceMixer.setTime(time); outputMixer.setTime(time);
      reference.scene.updateMatrixWorld(true); processed.scene.updateMatrixWorld(true);
      for (const source of sourceMeshes) {
        const target = processed.scene.getObjectByName(source.name);
        assert(target?.isMesh, "Missing mesh: " + source.name);
        const count = source.geometry.index?.count || source.geometry.attributes.position.count;
        assert.equal(target.geometry.index?.count || target.geometry.attributes.position.count, count);
        for (const corner of [0, Math.floor(count * .25), Math.floor(count * .5), Math.floor(count * .75), count - 1]) {
          const a = source.geometry.index ? source.geometry.index.getX(corner) : corner;
          const b = target.geometry.index ? target.geometry.index.getX(corner) : corner;
          const before = new Vector3().fromBufferAttribute(source.geometry.attributes.position, a), after = new Vector3().fromBufferAttribute(target.geometry.attributes.position, b);
          if (source.isSkinnedMesh) source.applyBoneTransform(a, before);
          if (target.isSkinnedMesh) target.applyBoneTransform(b, after);
          before.applyMatrix4(source.matrixWorld); after.applyMatrix4(target.matrixWorld);
          maximumError = Math.max(maximumError, before.distanceTo(after)); samples++;
        }
      }
    }
    sourceMixer.stopAllAction(); outputMixer.stopAllAction();
  }
  assert(Number.isFinite(maximumError) && maximumError < .001, "Animated vertex deformation exceeds 1 mm");
  return { sampledVertices: samples, maximumErrorMeters: maximumError };
}

async function exportBinary(exporter, scene, clips) {
  const warn = console.warn;
  // Int8 unit normals have rounding error. Exporter normalizes them again;
  // this known warning is expected and does not change the chosen precision.
  console.warn = (...args) => { if (args[0] !== "THREE.GLTFExporter: Creating normalized normal attribute from the non-normalized one.") warn(...args); };
  try { return await exporter.parseAsync(scene, { binary: true, trs: true, onlyVisible: false, animations: clips }); }
  finally { console.warn = warn; }
}

async function prepare() {
  installNodeAdapters();
  const sourceRoot = resolve(values["source-root"]), outputDir = resolve(values["output-dir"]);
  const manifestPath = resolve(values.manifest || resolve(outputDir, "manifest.json"));
  const names = values.models?.split(",").filter(Boolean), all = catalogue();
  if (names) for (const name of names) assert(all.some(item => item.name === name), "Unknown model: " + name);
  const selected = names ? all.filter(item => names.includes(item.name)) : all;
  const loader = new GLTFLoader(), exporter = new GLTFExporter(), models = [];
  await mkdir(outputDir, { recursive: true }); await mkdir(dirname(manifestPath), { recursive: true });
  for (const item of selected) {
    const sourceBytes = await readFile(resolve(sourceRoot, item.source)), text = sourceBytes.toString("utf8"), json = JSON.parse(text);
    assert.equal((json.images || []).length, 0, "Only the known untextured local assets are supported");
    assert((json.buffers || []).every(buffer => !buffer.uri || buffer.uri.startsWith("data:")), "External buffer URLs are not permitted");
    const gltf = await loader.parseAsync(text, ""), originalStats = stats(gltf.scene);
    const removedProps = removeProps(gltf.scene, item.name), retainedStats = stats(gltf.scene);
    compactGeometry(gltf.scene);
    const clips = [gltf.animations.find(clip => clip.name === "Idle_Neutral") || gltf.animations.find(clip => clip.name === "Idle"), gltf.animations.find(clip => clip.name === "Walk"), gltf.animations.find(clip => clip.name === "Interact")];
    assert(clips.every(Boolean), "Expected idle, walk and interact clips");
    const optimizedClips = clips.map(clip => clip.clone().optimize());
    const binary = await exportBinary(exporter, gltf.scene, optimizedClips);
    assert(binary instanceof ArrayBuffer);
    const output = Buffer.from(binary), roundTrip = await loader.parseAsync(binary, ""), outputStats = stats(roundTrip.scene);
    assert.equal(outputStats.triangles, retainedStats.triangles); assert.equal(outputStats.bones, originalStats.bones); assert.equal(outputStats.skinnedMeshes, retainedStats.skinnedMeshes);
    assert.deepEqual(roundTrip.animations.map(clip => clip.name), optimizedClips.map(clip => clip.name));
    const reference = await loader.parseAsync(text, ""); removeProps(reference.scene, item.name);
    const validation = checkAnimationDeformation(reference, roundTrip);
    const outputFile = item.name + ".glb";
    await writeFile(resolve(outputDir, outputFile), output);
    models.push({ name: item.name, gender: item.gender, outfit: item.outfit, sourceFile: item.source, outputFile, packUrl: item.packUrl, sourceId: item.sourceId, originalSha256: createHash("sha256").update(sourceBytes).digest("hex"), outputSha256: createHash("sha256").update(output).digest("hex"), originalBytes: sourceBytes.length, bytes: output.length, sourceTriangles: originalStats.triangles, triangles: outputStats.triangles, vertices: outputStats.vertices, bones: outputStats.bones, skinnedMeshes: outputStats.skinnedMeshes, heightMeters: retainedStats.heightMeters, groundOffsetMeters: retainedStats.groundOffsetMeters, clips: roundTrip.animations.map(clip => clip.name), removedProps, validation });
    console.log(item.name + ": " + sourceBytes.length + " -> " + output.length + " bytes; " + outputStats.triangles + " triangles; " + optimizedClips.map(clip => clip.name).join(", "));
  }
  const manifest = { schemaVersion: 1, author: "Quaternius", license: "CC0-1.0", licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/", licenseFiles: ["docs/third-party/quaternius-men-LICENSE.txt", "docs/third-party/quaternius-women-LICENSE.txt"], process: { tool: "scripts/prepare-city-characters.mjs", localInputOnly: true, clips: ["Idle_Neutral", "Walk", "Interact"], optimizeRedundantKeyframes: true, positionPrecision: "Float32 unchanged", normalPrecision: "normalized Int8", boneIndexPrecision: "Uint8", skinWeightPrecision: "normalized Uint16", removeUnusedUntexturedUVs: true, mergeDuplicateVertices: true, removeProps: "Pistol meshes removed from man-suit; complete skeleton retained", requiredExtension: "KHR_mesh_quantization (built into Three GLTFLoader)", validation: "Round-trip triangle/skin/bone/clip checks plus sampled deformation below 1 mm" }, totalOriginalBytes: models.reduce((sum, model) => sum + model.originalBytes, 0), totalBytes: models.reduce((sum, model) => sum + model.bytes, 0), models };
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  console.log("Prepared " + models.length + " local models, " + manifest.totalBytes + " bytes total.");
}
