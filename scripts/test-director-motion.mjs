// Deterministic locomotion regressions. No environment, server, network or database.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const nativeRequire = createRequire(import.meta.url);
const cache = new Map();
function load(filename) {
  const resolved = path.resolve(filename);
  assert.ok(resolved.startsWith(path.join(root, 'src/lib/director') + path.sep));
  if (cache.has(resolved)) return cache.get(resolved).exports;
  if (resolved.endsWith('.json')) return JSON.parse(readFileSync(resolved, 'utf8'));
  const module = { exports: {} };
  cache.set(resolved, module);
  const source = ts.transpileModule(readFileSync(resolved, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
      esModuleInterop: true, resolveJsonModule: true },
  }).outputText;
  new Function('module', 'exports', 'require', source)(module, module.exports, name => {
    if (name.startsWith('.')) {
      const target = path.resolve(path.dirname(resolved), name);
      return load(path.extname(target) ? target : `${target}.ts`);
    }
    assert.ok(['zod', 'three'].includes(name), `Unexpected dependency ${name}`);
    return nativeRequire(name);
  });
  return module.exports;
}

const previousFetch = globalThis.fetch;
globalThis.fetch = () => { throw new Error('Motion tests must be offline'); };
let checks = 0;
const near = (value, expected, epsilon = 1e-9) => assert.ok(Math.abs(value - expected) < epsilon,
  `${value} differs from ${expected}`);
const angleDelta = (a, b) => ((b - a + 180) % 360 + 360) % 360 - 180;
const frozen = value => {
  if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); }
  return value;
};
const v = (x = 0, y = 0, z = 0) => ({ x, y, z });
const actor = (id = 'actor-a', extra = {}) => ({ id, kind: 'actor', name: id, color: '#397EA1', visible: true,
  locked: false, poseId: 'walk', bodyType: 'standard', heightM: 1.72,
  transform: { position: v(), rotation: v(), scale: v(1, 1, 1) }, ...extra });
const track = (id = 'actor-a', extra = {}) => ({ id: `track-${id}`, elementId: id, startFrame: 0,
  endFrame: 96, points: [v(), v(0, 0, 4)], interpolation: 'linear', orientToPath: true, motion: 'walk', ...extra });
const shot = (...tracks) => ({ id: 'shot', durationSec: 6, actorTracks: tracks, cameraKeyframes: [],
  position: v(0, 1, -3), target: v(0, 1, 0), fov: 38,
  cameraConstraint: { mode: 'free', targetOffset: v(0, 1, 0), followOffset: v(0, 1, -3) } });
const check = (name, run) => { run(); checks++; console.log(`PASS ${name}`); };

try {
  const model = load(path.join(root, 'src/lib/director/director-model.ts'));
  const { resolveDirectorGaitMetrics } = load(path.join(root, 'src/lib/director/actor-gait.ts'));
  const { describeDirectorActor } = load(path.join(root, 'src/lib/director/actor-rig.ts'));
  const { Euler, Quaternion } = nativeRequire('three');
  const { sampleDirectorActorMotion: sample, sampleDirectorActorPosition: position,
    sampleDirectorActorTransform: transform, sampleDirectorConstrainedCamera: camera,
    directorActorProximityWarnings: warnings, DIRECTOR_ACTOR_MOTION_SETTINGS: settings } = model;

  check('path timing and world blocking stay unchanged when locomotion is enabled', () => {
    const t = frozen(track('actor-a', { points: [v(0, 0, 0), v(0, 0, 4), v(3, 0, 4)], endFrame: 168 }));
    const s = frozen(shot(t)), a = frozen(actor());
    for (const [frame, expected] of [[0, v()], [48, v(0, 0, 2)], [96, v(0, 0, 4)], [132, v(1.5, 0, 4)], [168, v(3, 0, 4)]]) {
      assert.deepEqual(position(t, frame), expected);
      assert.deepEqual(sample(s, a, frame).transform.position, expected);
    }
    assert.deepEqual(position(t, -50), v());
    assert.deepEqual(position(t, 500), v(3, 0, 4));
  });

  check('gait cycles follow measured distance for each body, speed and scale', () => {
    for (const bodyType of ['standard', 'heavy', 'slim', 'short', 'tall']) {
      for (const speed of [.45, 1, 1.65]) for (const scale of [.7, 1, 1.4]) {
        const a = actor('actor-a', { bodyType, transform: { position: v(), rotation: v(), scale: v(scale, scale, scale) } });
        const s = shot(track('actor-a', { points: [v(), v(0, 0, speed * 4)] }));
        const state = sample(s, a, 48);
        near(state.speedMps, speed);
        near(state.distanceM, speed * 2);
        near(state.phase * state.strideM, state.distanceM);
        near(state.rigOptions.motionPhase, state.phase);
        near(state.rigOptions.motionSpeedMps, speed / scale);
        near(state.rigOptions.motionStrideM * scale, state.strideM);
        const metric = resolveDirectorGaitMetrics({ bodyType, heightM: a.heightM, speedMps: speed / scale, motion: 'walk' });
        near(state.strideM, metric.strideM * scale);
      }
    }
    const a = actor();
    const slow = sample(shot(track('actor-a', { points: [v(), v(0, 0, 2)] })), a, 48);
    const fast = sample(shot(track('actor-a', { points: [v(), v(0, 0, 6)] })), a, 48);
    assert.ok(fast.phase > slow.phase * 1.5, 'Phase must respond to distance instead of fixed elapsed seconds');
    const miniature = actor('actor-a', { heightM: .1,
      transform: { position: v(), rotation: v(), scale: v(.001, .001, .001) } });
    const tiny = sample(shot(track('actor-a', { points: [v(), v(0, 0, .001)] })), miniature, 48);
    near(tiny.strideM, tiny.rigOptions.motionStrideM * .001);
    assert.ok(tiny.strideM < .001, 'Scene stride must retain valid miniature actor scale');
    near(tiny.phase * tiny.strideM, tiny.distanceM);
  });

  check('arbitrary track ends freeze phase and settle continuously without a limb flip', () => {
    const t = frozen(track('actor-a', { startFrame: 13, endFrame: 107 }));
    const s = frozen(shot(t)), a = frozen(actor());
    near(sample(s, a, 13).weight, 0);
    near(sample(s, a, 13 + settings.startBlendSec * 24).weight, 1);
    const end = sample(s, a, 107);
    near(end.weight, 1);
    near(end.speedMps, 0);
    assert.ok(end.referenceSpeedMps > 0);
    near(sample(s, a, 107 - 1e-6).phase, end.phase, 1e-6);
    near(sample(s, a, 107 + 1e-6).weight, end.weight, 1e-6);
    for (const frame of [107.01, 108, 110, 112, 107 + settings.stopBlendSec * 24, 500]) {
      const state = sample(s, a, frame);
      near(state.phase, end.phase);
      near(state.rigOptions.motionSpeedMps, end.rigOptions.motionSpeedMps);
      assert.deepEqual(state.transform.position, end.transform.position);
    }
    near(sample(s, a, 107 + settings.stopBlendSec * 24).weight, 0);
    // A shot that ends at the track endpoint retains the same moving pose.
    const lastShot = shot(track('actor-a', { endFrame: 121 }));
    lastShot.durationSec = 122 / 24;
    const final = sample(lastShot, a, 121);
    assert.ok(final.rigOptions.motionPhase !== undefined && final.weight === 1);
  });

  check('seeking, fractional playback and reverse order produce identical samples', () => {
    const s = frozen(shot(track('actor-a', { points: [v(), v(0, 0, 2), v(1, 0, 3), v(2, 0, 3)], interpolation: 'smooth' })));
    const a = frozen(actor());
    const frames = [0, .5, 11.125, 48, 95.99, 96, 100.25, 200];
    const expected = new Map(frames.map(frame => [frame, sample(s, a, frame)]));
    for (const frame of [...frames].reverse().concat(frames)) assert.deepEqual(sample(s, a, frame), expected.get(frame));
    const otherFps = sample(s, a, 48, 48);
    near(otherFps.speedMps, sample(s, a, 48).speedMps * 2);
    near(otherFps.phase * otherFps.strideM, otherFps.distanceM);
  });

  check('corner yaw follows the shortest continuous turn and camera follow shares it', () => {
    const a = actor();
    const t = track('actor-a', { points: [v(), v(0, 0, 2), v(2, 0, 2)], endFrame: 96 });
    const s = shot(t);
    near(transform(s, a, 0).rotation.y, 0);
    near(transform(s, a, 48).rotation.y, 45);
    near(transform(s, a, 96).rotation.y, 90);
    for (let frame = 43; frame < 53; frame += .25) {
      assert.ok(Math.abs(angleDelta(transform(s, a, frame).rotation.y, transform(s, a, frame + .25).rotation.y)) < 6);
    }
    const direction = yaw => v(Math.sin(yaw * Math.PI / 180), 0, Math.cos(yaw * Math.PI / 180));
    const p = direction(175), q = direction(-175);
    const u = shot(track('actor-a', { points: [v(), p, v(p.x + q.x, 0, p.z + q.z)] }));
    assert.ok(Math.abs(angleDelta(transform(u, a, 43).rotation.y, transform(u, a, 53).rotation.y)) < 11);
    s.cameraConstraint = { mode: 'follow', targetElementId: a.id, followOffset: v(0, 1, -3), targetOffset: v(0, 1.2, 0) };
    const state = sample(s, a, 48), view = camera(s, [a], 48);
    near(view.position.x, state.transform.position.x - 3 * Math.sin(Math.PI / 4));
    near(view.position.z, state.transform.position.z - 3 * Math.cos(Math.PI / 4));
    near(view.target.x, state.transform.position.x);
  });

  check('free camera curves and look-at framing preserve their world coordinates', () => {
    const a = actor();
    const s = shot(track('actor-a', { points: [v(), v(0, 0, 2), v(2, 0, 2)] }));
    s.cameraKeyframes = [
      { id: 'camera-start', frame: 0, position: v(-3, 2, -4), target: v(), fov: 42, interpolation: 'smooth' },
      { id: 'camera-end', frame: 96, position: v(4, 3, -2), target: v(2, 1, 2), fov: 35, interpolation: 'linear' },
    ];
    for (const frame of [0, 12.5, 47.9, 48, 90, 96, 120]) {
      const base = model.sampleDirectorCamera(s, frame);
      assert.deepEqual(camera(s, [a], frame), base);
      const constrained = { ...s, cameraConstraint: { mode: 'look-at', targetElementId: a.id,
        targetOffset: v(.2, 1.4, -.1), followOffset: v(0, 1, -3) } };
      const root = position(s.actorTracks[0], frame);
      assert.deepEqual(camera(constrained, [a], frame), { ...base,
        target: v(root.x + .2, root.y + 1.4, root.z - .1) });
    }
  });

  check('empty, stationary and zero-duration tracks preserve the selected static pose', () => {
    const a = actor('actor-a', { poseId: 'sit-talk' });
    for (const s of [shot(), shot(track('actor-a', { points: [v()] })), shot(track('actor-a', { endFrame: 0 })), shot(track('actor-a', { points: [v(), v()] }))]) {
      const state = sample(s, a, 20);
      near(state.phase, 0); near(state.speedMps, 0); near(state.weight, 0);
      assert.equal(state.rigOptions.poseId, 'sit-talk');
      assert.equal(state.rigOptions.motionPhase, undefined);
    }
    const run = sample(shot(track('actor-a', { motion: 'run' })), actor(), 48);
    assert.equal(run.motion, 'run');
    assert.equal(run.rigOptions.motion, 'run');
    assert.ok(run.strideM > sample(shot(track()), actor(), 48).strideM);
  });

  check('locomotion removes selected-pose parent rotations and restores the original pose at rest', () => {
    const orientation = adjustment => adjustment.quaternion
      ? new Quaternion().fromArray(adjustment.quaternion)
      : new Quaternion().setFromEuler(new Euler(...adjustment.rotation, 'XYZ'));
    const samePose = (actual, expected, label) => {
      for (const control of new Set([...Object.keys(actual.controls), ...Object.keys(expected.controls)])) {
        near(actual.controls[control] ?? 0, expected.controls[control] ?? 0, 1e-8);
      }
      const expectedBones = new Map(expected.boneAdjustments.map(adjustment => [adjustment.bone, adjustment]));
      for (const adjustment of actual.boneAdjustments) {
        const other = expectedBones.get(adjustment.bone);
        assert.ok(other, `${label}: missing expected bone ${adjustment.bone}`);
        near(Math.abs(orientation(adjustment).dot(orientation(other))), 1, 1e-8);
        assert.deepEqual(adjustment.scale, other.scale);
      }
      actual.root.motionOffsetM.forEach((value, index) => near(value, expected.root.motionOffsetM[index]));
    };
    for (const bodyType of ['standard', 'heavy', 'slim', 'short', 'tall']) {
      for (const poseId of ['crouch', 'read', 'look-back', 'sit-talk', 'lean']) {
        const a = actor('actor-a', { bodyType, poseId });
        const state = sample(shot(track()), a, 48);
        near(state.weight, 1);
        samePose(describeDirectorActor(state.rigOptions),
          describeDirectorActor({ ...state.rigOptions, poseId: 'stand' }), `${bodyType}/${poseId} full gait`);
        samePose(describeDirectorActor({ ...state.rigOptions, motionWeight: 0 }),
          describeDirectorActor({ bodyType, poseId, heightM: a.heightM, color: a.color }), `${bodyType}/${poseId} rest`);
      }
    }
  });

  check('proximity warnings detect unsafe crossing without mutating actor blocking', () => {
    const a = actor('actor-a'), b = actor('actor-b', { color: '#C77945' });
    const s = frozen(shot(track('actor-a', { points: [v(0, 0, -2), v(0, 0, 2)] }),
      track('actor-b', { points: [v(-2, 0, 0), v(2, 0, 0)] })));
    const result = warnings(s, frozen([a, b]));
    assert.equal(result.length, 1);
    assert.ok(result[0].distanceM < .1);
    assert.deepEqual(new Set(result[0].elementIds), new Set([a.id, b.id]));
    const far = shot(track('actor-a'), track('actor-b', { points: [v(3, 0, 0), v(3, 0, 4)] }));
    assert.equal(warnings(far, [a, b]).length, 0);
    assert.equal(warnings(shot(), [a, b]).length, 0);
    const hidden = actor('actor-b', { visible: false });
    assert.equal(warnings(s, [a, hidden]).length, 0);
    const giant = actor('actor-a', { transform: { position: v(), rotation: v(), scale: v(100, 100, 100) } });
    const nearGiant = actor('actor-b', { transform: { position: v(25, 0, 0), rotation: v(), scale: v(1, 1, 1) } });
    assert.equal(warnings(shot(track()), [giant, nearGiant]).length, 1,
      'Large actor scales must not escape a fixed neighbor-range bound');
  });

  check('proximity scanning caches stationary positions and skips stationary pairs', () => {
    let stationaryPositionReads = 0;
    const stationary = Array.from({ length: 250 }, (_, index) => actor(`stationary-${index}`, {
      transform: { get position() { stationaryPositionReads++; return v(1000, 0, 1000); },
        rotation: v(), scale: v(1, 1, 1) },
    }));
    const s = shot(track()); s.durationSec = 120;
    assert.deepEqual(warnings(s, [actor(), ...stationary]), []);
    assert.ok(stationaryPositionReads <= stationary.length * 2,
      'A long shot should not resample unmoving transforms at every warning frame');
  });

  console.log(`PASS ${checks} offline locomotion checks`);
} finally {
  globalThis.fetch = previousFetch;
}
