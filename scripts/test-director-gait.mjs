// Offline locomotion regressions against the real skinned GLB. No app, network,
// account, environment file, database, or animation delta is involved.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Group, Quaternion, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const modules = new Map();
function sourceModule(filename) {
  if (modules.has(filename)) return modules.get(filename);
  const original = readFileSync(path.join(root, 'src/lib/director', filename), 'utf8');
  let source = filename.endsWith('.json') ? `export default ${original};` : ts.transpileModule(original, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  source = source.replace(/from (['"])([^'"]+)\1/g, (_, quote, specifier) => `from '${specifier.startsWith('.')
    ? sourceModule(specifier.slice(2) + (specifier.endsWith('.json') ? '' : '.ts')) : import.meta.resolve(specifier)}'`);
  const url = `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
  modules.set(filename, url);
  return url;
}
const rig = await import(sourceModule('actor-rig.ts'));
const runtime = await import(sourceModule('actor-rig-runtime.ts'));
const gait = await import(sourceModule('actor-gait.ts'));
const loader = new GLTFLoader();
loader.register(() => ({ name: 'offline-no-textures', loadTexture: async () => new Texture() }));
const bytes = readFileSync(path.join(root, 'public/models/director/ue-mannequin-retopology.glb'));
const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
const rest = runtime.captureDirectorActorRestPose(scene);
const parent = new Group(); parent.add(scene);
const bodyTypes = ['standard', 'heavy', 'slim', 'short', 'tall'];
let worstFloor = 0, worstContactDrift = 0, worstCycleAngle = 0;
for (const bodyType of bodyTypes) {
  for (const speedMps of [.55, 1.05, 1.6]) {
    const settings = { bodyType, heightM: 1.72, poseId: 'stand', motionSpeedMps: speedMps };
    const metrics = gait.resolveDirectorGaitMetrics({ bodyType, heightM: 1.72, speedMps });
    const last = {};
    for (let frame = 0; frame <= 100; frame++) {
      const phase = frame / 100;
      const description = rig.describeDirectorActor({ ...settings, motionPhase: phase });
      scene.position.set(0, 0, 0); parent.scale.setScalar(1);
      const placement = runtime.resolveDirectorActorPlacement(scene, rest, description);
      parent.scale.setScalar(placement.scale); scene.position.set(...placement.position);
      runtime.applyDirectorActorRig(scene, rest, description);
      if (frame % 5 === 0) {
        const floor = (runtime.directorActorLocalBounds(scene).min.y + placement.position[1]) * placement.scale;
        worstFloor = Math.min(worstFloor, floor);
        assert.ok(floor > -.003, `${bodyType}/${speedMps}/${phase}: sole penetrates floor by ${-floor}m`);
        assert.ok(floor < .012, `${bodyType}/${speedMps}/${phase}: supporting sole floats ${floor}m`);
      }
      for (const side of ['left', 'right']) {
        const target = description.locomotion.feet[side];
        const ankle = scene.getObjectByName(rig.DIRECTOR_ACTOR_BONES[`${side}Foot`]).getWorldPosition(new Vector3());
        // Add the exact path distance represented by this phase. A planted
        // foot must remain still in X/Z while the actor root advances.
        ankle.z += phase * metrics.strideM;
        if (target.contact && last[side]?.contact && phase < 1) {
          const drift = Math.hypot(ankle.x - last[side].ankle.x, ankle.z - last[side].ankle.z);
          worstContactDrift = Math.max(worstContactDrift, drift);
          assert.ok(drift < .003, `${bodyType}/${speedMps}/${phase}: planted foot slides ${drift}m per 1% cycle`);
        }
        last[side] = { ankle, contact: target.contact };
      }
    }
    const first = rig.describeDirectorActor({ ...settings, motionPhase: 0 });
    const repeated = rig.describeDirectorActor({ ...settings, motionPhase: 1 });
    assert.deepEqual(first.boneAdjustments, repeated.boneAdjustments, 'absolute cycle sampling must repeat exactly');
    const before = rig.describeDirectorActor({ ...settings, motionPhase: 1 - 1e-5 });
    const after = rig.describeDirectorActor({ ...settings, motionPhase: 1e-5 });
    first.boneAdjustments.forEach((bone, index) => {
      if (!bone.quaternion) return;
      const angle = new Quaternion().fromArray(before.boneAdjustments[index].quaternion)
        .angleTo(new Quaternion().fromArray(after.boneAdjustments[index].quaternion));
      worstCycleAngle = Math.max(worstCycleAngle, angle);
      assert.ok(angle < .02, `${bodyType}/${bone.bone}: discontinuous cycle seam (${angle}rad)`);
    });
  }
}
console.log(`PASS actual GLB: 5 bodies × 3 speeds × 101 absolute phases; floor ${worstFloor.toFixed(6)}m, max contact drift ${worstContactDrift.toFixed(6)}m, cycle seam ${worstCycleAngle.toFixed(6)}rad`);

let blendFloorError = 0;
for (const bodyType of bodyTypes) for (const motion of ['walk', 'run']) {
  for (const motionPhase of [0, .125, .25, .5, .75]) for (const motionWeight of [.25, .5, .75]) {
    const description = rig.describeDirectorActor({ bodyType, poseId: 'stand', heightM: 1.72,
      motion, motionPhase, motionWeight, motionSpeedMps: motion === 'walk' ? 1.05 : 2.7 });
    scene.position.set(0, 0, 0); parent.scale.setScalar(1);
    const placement = runtime.resolveDirectorActorPlacement(scene, rest, description);
    parent.scale.setScalar(placement.scale); scene.position.set(...placement.position);
    runtime.applyDirectorActorRig(scene, rest, description);
    const floor = (runtime.directorActorLocalBounds(scene).min.y + placement.position[1]) * placement.scale;
    blendFloorError = Math.max(blendFloorError, Math.abs(floor));
    assert.ok(Math.abs(floor) < .001, `${bodyType}/${motion}/${motionPhase}/weight=${motionWeight}: blended sole floor error ${floor}m`);
  }
}
console.log(`PASS actual GLB partial blends: 5 bodies × walk/run × 5 phases × 3 weights; max floor error ${blendFloorError.toFixed(6)}m`);

// Descriptors must remain cheap enough to sample both actors every render frame.
const start = performance.now();
for (let frame = 0; frame < 2000; frame++) rig.describeDirectorActor({ bodyType: bodyTypes[frame % bodyTypes.length], motionPhase: frame / 173 });
console.log(`INFO descriptor benchmark: ${((performance.now() - start) / 2000).toFixed(3)}ms/actor (not a hardware-dependent pass/fail threshold)`);
