// Anatomical regressions against the real skinned GLB. No server, env or network.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { Group, Matrix4, SkinnedMesh, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceRoot = path.join(root, 'src/lib/director') + path.sep;
const sourceUrls = new Map();
function sourceUrl(filename) {
  const resolved = path.resolve(filename);
  assert.ok(resolved.startsWith(sourceRoot));
  if (sourceUrls.has(resolved)) return sourceUrls.get(resolved);
  let source = resolved.endsWith('.json')
    ? `export default ${JSON.stringify(JSON.parse(readFileSync(resolved, 'utf8')))};`
    : ts.transpileModule(readFileSync(resolved, 'utf8'), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText;
  source = source.replace(/from (['"])([^'"]+)\1/g, (_, quote, specifier) => {
    if (specifier === 'three') return `from '${import.meta.resolve('three')}'`;
    assert.ok(specifier.startsWith('.'), `Unexpected dependency ${specifier}`);
    const target = path.resolve(path.dirname(resolved), specifier);
    return `from '${sourceUrl(path.extname(target) ? target : `${target}.ts`)}'`;
  });
  const url = `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
  sourceUrls.set(resolved, url);
  return url;
}

const originalFetch = globalThis.fetch;
globalThis.fetch = () => { throw new Error('Hand anatomy regressions must remain offline'); };
let checks = 0;
const check = (name, work) => { work(); checks++; console.log(`PASS ${name}`); };
const deg = radians => radians * 180 / Math.PI;
const angle = (a, b) => deg(Math.acos(Math.max(-1, Math.min(1, a.dot(b)))));
const near = (value, expected, tolerance = 1e-7) => assert.ok(Math.abs(value - expected) < tolerance,
  `${value} differs from ${expected}`);
const correlation = (first, second) => {
  const mean = array => array.reduce((sum, value) => sum + value, 0) / array.length;
  const a = mean(first), b = mean(second);
  let numerator = 0, denominatorA = 0, denominatorB = 0;
  first.forEach((value, index) => {
    const da = value - a, db = second[index] - b;
    numerator += da * db; denominatorA += da * da; denominatorB += db * db;
  });
  return numerator / Math.sqrt(denominatorA * denominatorB);
};
const range = array => Math.max(...array) - Math.min(...array);

try {
  const rig = await import(sourceUrl(path.join(root, 'src/lib/director/actor-rig.ts')));
  const runtime = await import(sourceUrl(path.join(root, 'src/lib/director/actor-rig-runtime.ts')));
  const bytes = readFileSync(path.join(root, 'public/models/director/ue-mannequin-retopology.glb'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'offline-anatomy-textures', loadTexture: async () => new Texture() }));
  const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const rest = runtime.captureDirectorActorRestPose(scene);
  const actor = new Group(), placementGroup = new Group();
  actor.add(placementGroup); placementGroup.add(scene);
  const inverseActor = new Matrix4();
  const bonesInSkins = new Set();
  const meshes = [];
  scene.traverse(object => {
    if (!(object instanceof SkinnedMesh)) return;
    meshes.push(object); object.skeleton.bones.forEach(bone => bonesInSkins.add(bone));
  });
  assert.ok(meshes.length > 0 && bonesInSkins.size >= 60);

  const sides = ['left', 'right'];
  const anatomy = Object.fromEntries(sides.map(side => {
    const bone = part => scene.getObjectByName(rig.DIRECTOR_ACTOR_BONES[`${side}${part}`]);
    const wrist = bone('Hand'), elbow = bone('Forearm'), shoulder = bone('Arm');
    const mcp = number => wrist.children.find(child => child.name.includes(`_Finger${number}_`));
    const index = mcp(1), middle = mcp(2), little = mcp(4);
    const skinBones = new Set(); wrist.traverse(child => skinBones.add(child));
    const probes = [];
    for (const mesh of meshes) {
      const indices = mesh.geometry.getAttribute('skinIndex'), weights = mesh.geometry.getAttribute('skinWeight');
      for (let i = 0; i < indices.count && probes.length < 12; i++) {
        let influence = 0;
        for (let joint = 0; joint < 4; joint++) {
          if (skinBones.has(mesh.skeleton.bones[indices.getComponent(i, joint)])) influence += weights.getComponent(i, joint);
        }
        if (influence > .75) probes.push({ mesh, index: i });
      }
    }
    assert.ok([wrist, elbow, shoulder, index, middle, little].every(item => bonesInSkins.has(item)),
      `${side}: anatomy must come from the loaded GLB skeleton`);
    assert.ok(probes.length >= 3, `${side}: missing actual hand skin probes`);
    return [side, { wrist, elbow, shoulder, index, middle, little, ankle: bone('Foot'), probes }];
  }));

  const point = bone => bone.getWorldPosition(new Vector3()).applyMatrix4(inverseActor);
  const observe = side => {
    const joints = anatomy[side];
    const wrist = point(joints.wrist), elbow = point(joints.elbow), shoulder = point(joints.shoulder);
    const distal = point(joints.middle).sub(wrist).normalize();
    const radial = point(joints.index).sub(point(joints.little)).normalize();
    // Mirrored MCP winding; the positive curl direction of this GLB's middle
    // finger confirms these signs identify the palmar, rather than dorsal, side.
    const palm = distal.clone().cross(radial).normalize().multiplyScalar(side === 'left' ? 1 : -1);
    const forearm = wrist.clone().sub(elbow).normalize();
    const upper = elbow.clone().sub(shoulder).normalize();
    const skin = joints.probes.map(probe => probe.mesh.getVertexPosition(probe.index, new Vector3())
      .applyMatrix4(probe.mesh.matrixWorld).applyMatrix4(inverseActor));
    for (const vector of [wrist, elbow, shoulder, distal, radial, palm, forearm, ...skin]) {
      assert.ok(vector.toArray().every(Number.isFinite), `${side}: non-finite actual bone/skin position`);
    }
    return { wrist, elbow, shoulder, distal, radial, palm, skin, ankle: point(joints.ankle),
      inward: palm.x * (side === 'left' ? -1 : 1), thumbForward: radial.z,
      wristAngle: angle(distal, forearm), elbowFlex: angle(upper, forearm) };
  };
  const apply = options => {
    const description = rig.describeDirectorActor(options);
    const placement = runtime.resolveDirectorActorPlacement(scene, rest, description);
    placementGroup.scale.setScalar(placement.scale); scene.position.set(...placement.position);
    runtime.applyDirectorActorRig(scene, rest, description);
    actor.updateMatrixWorld(true); inverseActor.copy(actor.matrixWorld).invert();
    return Object.fromEntries(sides.map(side => [side, observe(side)]));
  };
  const assertHandFrame = (sample, label) => {
    assert.ok(sample.inward > .55, `${label}: palm inward dot ${sample.inward.toFixed(3)}`);
    assert.ok(sample.thumbForward > .45, `${label}: thumb-side forward dot ${sample.thumbForward.toFixed(3)}`);
    assert.ok(sample.wristAngle < 25, `${label}: wrist/forearm angle ${sample.wristAngle.toFixed(2)} degrees`);
  };

  check('relaxed stand has inward palms and forward thumb sides in all actual body profiles', () => {
    for (const bodyType of ['standard', 'heavy', 'slim', 'short', 'tall']) for (const heightM of [1.45, 1.72, 1.95]) {
      const observed = apply({ poseId: 'stand', bodyType, heightM });
      for (const side of sides) {
        assertHandFrame(observed[side], `${bodyType}/${heightM}/${side}/stand`);
        assert.ok(-observed[side].distal.y > .75, `${bodyType}/${side}: relaxed digits should point down`);
      }
    }
  });

  check('walk hands follow forearms with reachable elbows and contralateral swing over a full cycle', () => {
    for (const bodyType of ['standard', 'heavy', 'slim', 'short', 'tall']) for (const speed of [.55, 1.05, 1.65]) {
      const samples = Array.from({ length: 33 }, (_, frame) => apply({ poseId: 'stand', bodyType, heightM: 1.72,
        motionPhase: frame / 32, motionSpeedMps: speed, motionWeight: 1, motion: 'walk' }));
      for (const side of sides) {
        const values = samples.map(sample => sample[side]);
        for (const [frame, sample] of values.entries()) {
          const label = `${bodyType}/${speed}/${side}/${frame}`;
          assertHandFrame(sample, label);
          assert.ok(sample.elbowFlex > 8 && sample.elbowFlex < 90,
            `${label}: elbow flex ${sample.elbowFlex.toFixed(2)} degrees, expected a relaxed reachable bend`);
        }
        assert.ok(range(values.map(sample => sample.wristAngle)) < 12,
          `${bodyType}/${speed}/${side}: wrist should follow forearm instead of counter-rotating to a frozen world orientation`);
        assert.ok(range(values.map(sample => sample.wrist.z)) > .08, `${bodyType}/${side}: arms must actually swing`);
        assert.ok(correlation(values.slice(0, -1).map(sample => sample.wrist.z),
          values.slice(0, -1).map(sample => sample.ankle.z)) < -.5, `${bodyType}/${side}: arm should oppose its same-side leg`);
        for (let i = 1; i < values.length; i++) {
          assert.ok(values[i].wrist.distanceTo(values[i - 1].wrist) < .06, `${bodyType}/${side}: wrist motion discontinuity`);
        }
        values[0].skin.forEach((position, index) => near(position.distanceTo(values.at(-1).skin[index]), 0));
        assert.ok(values[0].skin.some((position, index) => position.distanceTo(values[16].skin[index]) > .05),
          `${bodyType}/${side}: actual skinned hand vertices must follow the moving bones`);
      }
    }
  });

  check('hand frame remains anatomical through stand-to-walk blending and transformed scene parents', () => {
    actor.position.set(3, 2, -4); actor.rotation.set(.07, 1.2, -.03); actor.scale.set(1.3, 1.1, .8);
    for (const bodyType of ['standard', 'heavy', 'slim', 'short', 'tall']) for (const weight of [0, .25, .5, .75, 1]) {
      const observed = apply({ poseId: 'stand', bodyType, heightM: 1.72, motionPhase: .37,
        motionSpeedMps: 1.05, motionWeight: weight, motion: 'walk' });
      for (const side of sides) assertHandFrame(observed[side], `${bodyType}/${side}/weight-${weight}`);
    }
  });

  check('run keeps inward palms and continuous wrists when forearms pass through horizontal', () => {
    actor.position.set(0, 0, 0); actor.rotation.set(0, 0, 0); actor.scale.set(1, 1, 1);
    for (const bodyType of ['standard', 'heavy', 'slim', 'short', 'tall']) {
      const samples = Array.from({ length: 65 }, (_, frame) => apply({ poseId: 'stand', bodyType, heightM: 1.72,
        motionPhase: frame / 64, motionSpeedMps: 2.7, motionWeight: 1, motion: 'run' }));
      for (const side of sides) {
        const values = samples.map(sample => sample[side]);
        const forearmHeights = values.map(sample => sample.wrist.y - sample.elbow.y);
        assert.ok(Math.min(...forearmHeights) < 0 && Math.max(...forearmHeights) > 0,
          `${bodyType}/run/${side}: regression must exercise both sides of horizontal`);
        for (const [frame, sample] of values.entries()) {
          const label = `${bodyType}/run/${side}/${frame}`;
          assert.ok(sample.inward > .55, `${label}: running palm points outward (${sample.inward.toFixed(3)})`);
          assert.ok(sample.wristAngle < 25, `${label}: wrist/forearm angle ${sample.wristAngle.toFixed(2)} degrees`);
          if (frame === 0) continue;
          const previous = values[frame - 1];
          assert.ok(angle(previous.palm, sample.palm) < 10, `${label}: palm orientation flips between adjacent phases`);
          assert.ok(angle(previous.radial, sample.radial) < 20, `${label}: thumb-side orientation jumps between adjacent phases`);
          assert.ok(angle(previous.distal, sample.distal) < 20, `${label}: digit direction jumps between adjacent phases`);
        }
        // With a raised running forearm, anatomical thumb-forward need not be
        // world +Z. Check the actual palm/digit frame rather than that shortcut.
        values[0].skin.forEach((position, index) => near(position.distanceTo(values.at(-1).skin[index]), 0));
      }
    }
  });

  console.log(`PASS ${checks} offline actual-GLB hand anatomy checks; no server, network, environment or database used`);
} finally {
  globalThis.fetch = originalFetch;
}
