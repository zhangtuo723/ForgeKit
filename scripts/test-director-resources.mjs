// Offline contract tests: real route/auth/catalog code, synthetic accounts and DB.
// Does not load .env, start Next.js, or contact a server/database.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Euler, Group, PropertyBinding, Quaternion, Texture, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nativeRequire = createRequire(import.meta.url);
const sourceRoot = path.join(root, "src") + path.sep;
const digest = value => createHash("sha256").update(value).digest("hex");
const users = new Map();
const keys = new Map();
const dbCalls = [];
const forbidden = name => () => { throw new Error(`Offline resources test forbids ${name}`); };

function fixture(name, permission = "read", extra = {}) {
  // Deliberately generated fixtures; no user credentials or environment access.
  const token = `fg_workbench_${digest(`offline-resource-${name}`)}`;
  const userId = `offline-user-${name}`;
  users.set(userId, { isActive: 1 });
  const key = {
    id: `offline-key-${name}`, userId, permission,
    expiresAt: new Date(Date.now() + 86400000).toISOString(), ...extra,
  };
  keys.set(digest(token), key);
  return { token, key, user: users.get(userId) };
}

const db = {
  async first(sql, parameters) {
    dbCalls.push({ operation: "lookup", sql, parameters });
    assert.match(sql, /^SELECT k\.id,k\.userId,k\.permission,k\.expiresAt FROM workbench_agent_keys k JOIN workbench_users u ON u\.id=k\.userId WHERE k\.tokenHash=\? AND u\.isActive=1$/);
    assert.equal(parameters.length, 1);
    const key = keys.get(parameters[0]);
    return key && users.get(key.userId)?.isActive === 1
      ? { id: key.id, userId: key.userId, permission: key.permission, expiresAt: key.expiresAt }
      : undefined;
  },
  async execute(sql, parameters) {
    dbCalls.push({ operation: "touch", sql, parameters });
    assert.equal(sql, "UPDATE workbench_agent_keys SET lastUsedAt=? WHERE id=? AND userId=? AND expiresAt>?");
    assert.equal(parameters.length, 4);
    const [lastUsedAt, id, userId, validAfter] = parameters;
    assert.ok(Number.isFinite(Date.parse(lastUsedAt)));
    const entry = [...keys.entries()].find(([, key]) => key.id === id && key.userId === userId);
    if (!entry) return { affectedRows: 0 };
    const [hash, key] = entry;
    if (key.revokeBeforeTouch) { keys.delete(hash); return { affectedRows: 0 }; }
    if (Date.parse(key.expiresAt) <= Date.parse(validAfter)) return { affectedRows: 0 };
    key.lastUsedAt = lastUsedAt;
    return { affectedRows: 1 };
  },
  rows: forbidden("project/catalog SQL"), transaction: forbidden("transactions"),
  addActivity: forbidden("activity writes"),
};

// Keep the real ApiError and success helper, but do not load their unrelated
// Studio/session dependencies (which otherwise pull in application DB setup).
const overrides = new Map([
  [path.join(root, "src/lib/db.ts"), db],
  [path.join(root, "src/lib/auth.ts"), {
    getSession: forbidden("browser sessions"), secureCookie: forbidden("browser cookies"),
  }],
  [path.join(root, "src/lib/agent-auth.ts"), { authenticateAgent: forbidden("Studio auth") }],
]);
const moduleCache = new Map();
function loadSource(filename) {
  const resolved = path.resolve(filename);
  if (overrides.has(resolved)) return overrides.get(resolved);
  assert.ok(resolved.startsWith(sourceRoot), `Unexpected local module: ${resolved}`);
  if (moduleCache.has(resolved)) return moduleCache.get(resolved).exports;
  if (resolved.endsWith(".json")) return JSON.parse(readFileSync(resolved, "utf8"));
  const compiled = ts.transpileModule(readFileSync(resolved, "utf8"), {
    fileName: resolved,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
      esModuleInterop: true, resolveJsonModule: true,
    },
  }).outputText;
  const module = { exports: {} };
  moduleCache.set(resolved, module);
  const localRequire = specifier => {
    if (specifier.startsWith(".") || specifier.startsWith("@/")) {
      const target = specifier.startsWith("@/")
        ? path.join(root, "src", specifier.slice(2))
        : path.resolve(path.dirname(resolved), specifier);
      return loadSource(path.extname(target) ? target : `${target}.ts`);
    }
    assert.ok(["node:crypto", "next/server", "three", "zod"].includes(specifier), `Unexpected external dependency: ${specifier}`);
    return nativeRequire(specifier);
  };
  new Function("module", "exports", "require", compiled)(module, module.exports, localRequire);
  return module.exports;
}

const originalFetch = globalThis.fetch;
let networkAttempts = 0;
globalThis.fetch = async () => { networkAttempts++; throw new Error("Network is disabled in offline resources tests"); };
let completed = 0;
async function check(name, work) {
  await work(); completed++; console.log(`PASS ${name}`);
}

try {
  const { GET } = loadSource(path.join(root, "src/app/api/workbench/agent/resources/route.ts"));
  const { DIRECTOR_ACTOR_MODELS, DIRECTOR_BODY_PROFILES } = loadSource(path.join(root, "src/lib/director/actor-model.ts"));
  const { DIRECTOR_ELEMENT_CATALOG } = loadSource(path.join(root, "src/lib/director/director-element-catalog.ts"));
  const { DIRECTOR_PRIMITIVE_GEOMETRY } = loadSource(path.join(root, "src/lib/director/director-primitive-geometry.ts"));
  const { DIRECTOR_FIXTURE_PARTS } = loadSource(path.join(root, "src/lib/director/director-primitive-parts.ts"));
  const { describeDirectorActor, directorActorBoneScales, DIRECTOR_ACTOR_POSES } = loadSource(path.join(root, "src/lib/director/actor-rig.ts"));
  const { DIRECTOR_GAIT_DEFINITION, resolveDirectorGaitMetrics } = loadSource(path.join(root, "src/lib/director/actor-gait.ts"));
  const { DIRECTOR_ACTOR_MOTION_SETTINGS } = loadSource(path.join(root, "src/lib/director/director-model.ts"));
  const reader = fixture("reader"), writer = fixture("writer", "write");
  const foreign = fixture("other-account");
  const defaults = { bodyType: "standard", poseId: "stand", heightM: 1.72, color: "#6D92A2" };
  function expectedRig(options = {}) {
    const rig = describeDirectorActor({ ...defaults, ...options });
    function finite(value) {
      if (typeof value === "number") assert.ok(Number.isFinite(value), "Rig has a non-finite number");
      else if (Array.isArray(value)) value.forEach(finite);
      else if (value && typeof value === "object") Object.values(value).forEach(finite);
    }
    finite(rig);
    for (const adjustment of rig.boneAdjustments) {
      if (!adjustment.quaternion) continue;
      assert.equal(adjustment.quaternion.length, 4);
      const quaternion = new Quaternion().fromArray(adjustment.quaternion);
      assert.ok(Math.abs(quaternion.length() - 1) < 1e-8, 'Resolved IK quaternion must be normalized');
      const eulerQuaternion = new Quaternion().setFromEuler(new Euler(...adjustment.rotation, 'XYZ'));
      assert.ok(Math.abs(Math.abs(quaternion.dot(eulerQuaternion)) - 1) < 1e-8,
        'Euler fallback and resolved quaternion must describe the same offset');
    }
    return JSON.parse(JSON.stringify(rig));
  }

  async function request(query = "", { token = reader.token, headers = {}, status = 200 } = {}) {
    const start = dbCalls.length;
    const response = await GET(new Request(`https://offline.invalid/api/workbench/agent/resources${query ? `?${query}` : ""}`, {
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    }));
    const body = await response.json();
    assert.equal(response.status, status, `${query || "default"}: ${response.status} ${body.error || ""}`);
    assert.match(response.headers.get("cache-control") || "", /(?:^|,)\s*no-store(?:\s|,|$)/);
    assert.match(response.headers.get("content-type") || "", /application\/json/);
    if (status === 200) {
      assert.deepEqual(Object.keys(body), ["data"]);
      assert.deepEqual(dbCalls.slice(start).map(call => call.operation), ["lookup", "touch"]);
    } else {
      assert.equal(typeof body.error, "string");
      assert.ok(body.error.length > 0);
      assert.ok(!("data" in body));
    }
    return { response, body, data: body.data, calls: dbCalls.slice(start) };
  }

  let baseline;
  await check("read and write Workbench keys retrieve the same account-independent catalog", async () => {
    baseline = (await request()).data;
    assert.deepEqual((await request("", { token: writer.token })).data, baseline);
    assert.deepEqual((await request("", { token: foreign.token })).data, baseline);
    assert.ok(reader.key.lastUsedAt && writer.key.lastUsedAt && foreign.key.lastUsedAt);
    assert.equal(baseline.resourceSchemaVersion, 2);
    assert.equal(typeof baseline.resourceRevision, "string");
    assert.match(baseline.resourceRevision, /^[a-f0-9]{64}$/);
    const { resourceRevision, ...resources } = baseline;
    assert.equal(resourceRevision, digest(JSON.stringify(resources)));
    for (const key of ["userId", "ownerId", "projectId", "projects", "scenes", "token", "tokenHash"]) {
      assert.ok(!(key in baseline), `Shared resources must not include ${key}`);
    }
    for (const marker of [reader.key.userId, writer.key.userId, foreign.key.userId, reader.token, writer.token]) {
      assert.ok(!JSON.stringify(baseline).includes(marker));
    }
  });

  await check("missing, malformed, Studio and browser credentials fail before a key lookup", async () => {
    for (const options of [
      { token: null },
      { token: null, headers: { Cookie: "forge_workbench_session=offline-browser-session" } },
      { token: `fg_agent_${digest("offline-studio")}` },
      { token: "fg_workbench_short" },
      { token: null, headers: { Authorization: `Basic ${reader.token}` } },
    ]) {
      const result = await request("", { ...options, status: 401 });
      assert.equal(result.calls.length, 0);
    }
  });

  await check("unknown, revoked, expired and disabled-account keys are rejected by real auth", async () => {
    const revoked = fixture("revoked"), expired = fixture("expired", "read", { expiresAt: "2000-01-01T00:00:00.000Z" });
    const invalidExpiry = fixture("invalid-expiry", "read", { expiresAt: "invalid" });
    const disabled = fixture("disabled"); disabled.user.isActive = 0;
    keys.delete(digest(revoked.token));
    for (const token of [
      `fg_workbench_${digest("offline-unknown")}`, revoked.token,
      expired.token, invalidExpiry.token, disabled.token,
    ]) {
      const result = await request("", { token, status: 401 });
      assert.deepEqual(result.calls.map(call => call.operation), ["lookup"]);
    }
    const racing = fixture("revoked-during-auth", "read", { revokeBeforeTouch: true });
    const result = await request("", { token: racing.token, status: 401 });
    assert.deepEqual(result.calls.map(call => call.operation), ["lookup", "touch"]);
  });

  await check("catalog contents and GLB identity match the editor's shared resources", async () => {
    assert.deepEqual(baseline.actorModels, DIRECTOR_ACTOR_MODELS);
    assert.deepEqual(baseline.bodyProfiles, DIRECTOR_BODY_PROFILES.map(({ id, label, defaultHeightM }) => ({
      id, label, defaultHeightM, boneScales: directorActorBoneScales(id),
    })));
    assert.deepEqual(baseline.poses, DIRECTOR_ACTOR_POSES);
    assert.deepEqual(baseline.elements, DIRECTOR_ELEMENT_CATALOG);
    assert.deepEqual(baseline.primitiveGeometry, DIRECTOR_PRIMITIVE_GEOMETRY);
    assert.deepEqual(baseline.fixtures, DIRECTOR_FIXTURE_PARTS);
    for (const [key, value] of Object.entries({ ...DIRECTOR_GAIT_DEFINITION, ...DIRECTOR_ACTOR_MOTION_SETTINGS })) {
      assert.deepEqual(baseline.rendering.walk[key], value, `Server locomotion rule differs at ${key}`);
    }
    assert.deepEqual(baseline.rendering.walk.metrics, resolveDirectorGaitMetrics(defaults));
    assert.ok(!('cyclesPerSecond' in baseline.rendering.walk), 'Do not advertise a fixed cadence');
    assert.deepEqual(baseline.coordinates, {
      unit: "meter", up: "+Y", actorForward: "+Z", elementRotationUnit: "degree",
      assetNodeUnits: "authored-local-preserve-hierarchy-matrices", poseControlUnit: "degree",
      poseRotationUnit: "radian", quaternionOrder: "xyzw", eulerOrder: "XYZ",
      cameraFov: "vertical-degrees", cameraRoll: "degrees-positive-local-Z",
      actorRoot: "grounded-feet", primitiveRoot: "bottom-center",
      fixtureBounds: { x: [-0.5, 0.5], y: [0, 1], z: [-0.5, 0.5] },
    });
    assert.equal(baseline.asset.url, "/models/director/ue-mannequin-retopology.glb");
    const glb = readFileSync(path.join(root, "public", baseline.asset.url));
    assert.equal(glb.toString("ascii", 0, 4), "glTF");
    assert.equal(glb.readUInt32LE(4), 2);
    assert.equal(glb.readUInt32LE(8), glb.length);
    assert.equal(baseline.asset.bytes, glb.length);
    assert.equal(baseline.asset.sha256, digest(glb));
    assert.equal(baseline.rendering.walk.calibrationAssetSha256, baseline.asset.sha256);
    const gltf = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)));
    assert.equal(gltf.asset.version, "2.0");
    assert.equal(baseline.asset.jointCount, gltf.skins[0].joints.length);
    assert.equal(baseline.asset.meshCount, gltf.meshes.length);
    const jointNames = new Set(gltf.skins[0].joints.map(index => PropertyBinding.sanitizeNodeName(gltf.nodes[index].name)));
    assert.ok(jointNames.size >= 60, "The supplied GLB must contain the full humanoid skeleton");
    assert.ok(baseline.actorRig.boneAdjustments.length > 30, "Actor rig must describe its actual body and finger joints");
    for (const adjustment of baseline.actorRig.boneAdjustments) {
      assert.ok(jointNames.has(adjustment.bone), `Rig references a joint missing from the actual GLB: ${adjustment.bone}`);
      for (const vector of [adjustment.rotation, adjustment.scale]) {
        assert.equal(vector.length, 3);
        assert.ok(vector.every(Number.isFinite));
      }
    }
    assert.deepEqual(baseline.actorRig, expectedRig());
  });

  await check("actor options reach the same shared rig used by the editor", async () => {
    const options = { bodyType: "heavy", poseId: "walk", heightM: 1.83, color: "#123abc", motionPhase: 0.25 };
    const data = (await request(new URLSearchParams(options).toString())).data;
    for (const [name, value] of Object.entries(options)) assert.equal(data.actorRig[name], value);
    assert.equal(data.actorRig.material.color, options.color);
    assert.deepEqual(data.actorRig, expectedRig(options));
    assert.notDeepEqual(data.actorRig, baseline.actorRig);
    assert.deepEqual(data.actorModels, baseline.actorModels);
    assert.deepEqual(data.poses, baseline.poses);
    assert.notEqual(data.resourceRevision, baseline.resourceRevision);
    assert.equal((await request(new URLSearchParams(options).toString())).data.resourceRevision, data.resourceRevision);
    const phase = (await request("poseId=walk&motionPhase=0.75")).data;
    const earlierPhase = (await request("poseId=walk&motionPhase=0.25")).data;
    assert.notDeepEqual(phase.actorRig, earlierPhase.actorRig, "Walk phase must change the returned pose");
    const locomotion = { poseId: "walk", motionPhase: 1.25, motionSpeedMps: .95,
      motionStrideM: 1.15, motionWeight: .6, motion: "walk" };
    const moving = (await request(new URLSearchParams(locomotion).toString())).data;
    assert.deepEqual(moving.actorRig, expectedRig(locomotion));
    assert.deepEqual(moving.rendering.walk.metrics, resolveDirectorGaitMetrics({ ...defaults,
      speedMps: locomotion.motionSpeedMps, motion: locomotion.motion }));
    assert.notDeepEqual(moving.actorRig, expectedRig({ ...locomotion, motionWeight: 0 }));
    assert.notEqual(moving.resourceRevision, earlierPhase.resourceRevision);
    const running = { ...locomotion, motion: "run", motionSpeedMps: 2.5, motionStrideM: 2 };
    assert.deepEqual((await request(new URLSearchParams(running).toString())).data.actorRig, expectedRig(running));
  });

  await check("all advertised bodies and poses can be requested as finite JSON", async () => {
    assert.ok(baseline.poses.length >= 16);
    assert.equal(new Set(baseline.poses.map(pose => pose.id)).size, baseline.poses.length);
    for (const id of ["stand", "stand-talk", "read", "walk", "sit", "sit-talk", "sit-read", "arms-crossed", "point", "kneel", "hands-on-hips", "wave", "hands-up", "crouch", "lean", "look-back"]) {
      assert.ok(baseline.poses.some(pose => pose.id === id), `Missing advertised pose ${id}`);
    }
    for (const body of baseline.bodyProfiles) {
      const data = (await request(new URLSearchParams({ bodyType: body.id }).toString())).data;
      assert.deepEqual(data.actorRig, expectedRig({ bodyType: body.id, heightM: body.defaultHeightM }));
      for (const [bone, scale] of Object.entries(body.boneScales)) {
        const adjustment = data.actorRig.boneAdjustments.find(item => item.bone === bone);
        assert.ok(adjustment, `Body profile ${body.id} references an absent rig bone: ${bone}`);
        assert.deepEqual(adjustment.scale, scale, `Body profile ${body.id} scales differ from the rig at ${bone}`);
      }
    }
    for (const pose of baseline.poses) {
      const data = (await request(new URLSearchParams({ poseId: pose.id }).toString())).data;
      assert.deepEqual(data.actorRig, expectedRig({ poseId: pose.id }));
    }
  });

  await check("invalid, unknown and duplicate query options return 400 without catalog data", async () => {
    for (const query of [
      "bodyType=unknown", "bodyType=", "poseId=unknown", "poseId=",
      "heightM=NaN", "heightM=Infinity", "heightM=-Infinity", "heightM=1e309",
      "heightM=", "heightM=0", "heightM=-1", "heightM=0.099", "heightM=10.001",
      "motionPhase=NaN", "motionPhase=Infinity", "motionPhase=", "motionPhase=-0.01", "motionPhase=1000000.01",
      "color=invalid", "color=%23abc", "color=", "projectId=untrusted",
      "bodyType=standard&bodyType=heavy", "heightM=1.7&heightM=1.8",
      "motion=unknown", "motion=", "motion=walk&motion=run",
      "motionSpeedMps=NaN", "motionSpeedMps=Infinity", "motionSpeedMps=-.1", "motionSpeedMps=20.001", "motionSpeedMps=",
      "motionStrideM=NaN", "motionStrideM=0", "motionStrideM=.009", "motionStrideM=100.001", "motionStrideM=",
      "motionWeight=NaN", "motionWeight=Infinity", "motionWeight=-.001", "motionWeight=1.001", "motionWeight=",
      "motionSpeedMps=1&motionSpeedMps=2", "motionWeight=0&motionWeight=1", "motionStrideM=1&motionStrideM=2",
    ]) await request(query, { status: 400 });
    // Authentication precedes parsing, so bad queries cannot bypass the key gate.
    assert.equal((await request("heightM=NaN", { token: null, status: 401 })).calls.length, 0);
    for (const query of ["heightM=0.1", "heightM=10", "motionPhase=0", "motionPhase=1000000"]) await request(query);
  });

  await check("actual skinned GLB stays grounded and correctly sized under transformed parents", async () => {
    // Runtime helpers and GLTFLoader must share ESM Three classes for instanceof.
    const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
    const esmCache = new Map();
    function sourceUrl(filename) {
      const resolved = path.resolve(filename);
      if (esmCache.has(resolved)) return esmCache.get(resolved);
      let source = resolved.endsWith('.json')
        ? `export default ${JSON.stringify(JSON.parse(readFileSync(resolved, 'utf8')))};`
        : ts.transpileModule(readFileSync(resolved, 'utf8'), {
          compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
        }).outputText;
      source = source.replace(/from (['"])([^'"]+)\1/g, (statement, quote, specifier) => {
        if (specifier === 'three') return `from '${import.meta.resolve('three')}'`;
        assert.ok(specifier.startsWith('.'), `Unexpected ESM dependency ${specifier}`);
        const target = path.resolve(path.dirname(resolved), specifier);
        return `from '${sourceUrl(path.extname(target) ? target : `${target}.ts`)}'`;
      });
      const url = moduleUrl(source);
      esmCache.set(resolved, url);
      return url;
    }
    const runtimeUrl = sourceUrl(path.join(root, 'src/lib/director/actor-rig-runtime.ts'));
    const { applyDirectorActorRig, captureDirectorActorRestPose, directorActorLocalBounds, resolveDirectorActorPlacement } = await import(runtimeUrl);
    const loader = new GLTFLoader();
    loader.register(() => ({ name: "offline-textures", loadTexture: async () => new Texture() }));
    const bytes = readFileSync(path.join(root, "public", baseline.asset.url));
    const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
    const rest = captureDirectorActorRestPose(scene);
    assert.equal(rest.size, baseline.asset.jointCount);
    const ancestor = new Group(), actorScale = new Group();
    ancestor.position.set(2, 3, -4);
    ancestor.rotation.set(0.1, 1.2, -0.05);
    ancestor.scale.set(1.4, 1.2, 0.85);
    ancestor.add(actorScale); actorScale.add(scene);
    for (const body of baseline.bodyProfiles) {
      for (const pose of baseline.poses) {
        scene.position.set(0, 0, 0); actorScale.scale.setScalar(1);
        const description = describeDirectorActor({ bodyType: body.id, poseId: pose.id, heightM: 1.72 });
        const placement = resolveDirectorActorPlacement(scene, rest, description);
        assert.ok(Number.isFinite(placement.scale) && placement.scale > 0);
        assert.equal(placement.position[0], 0); assert.equal(placement.position[2], 0);
        scene.position.set(...placement.position); actorScale.scale.setScalar(placement.scale);
        applyDirectorActorRig(scene, rest, description);
        const bounds = directorActorLocalBounds(scene);
        const floor = (bounds.min.y + scene.position.y) * placement.scale;
        assert.ok(Math.abs(floor) < 0.000001, `${body.id}/${pose.id} floats or sinks by ${floor}m`);
        if (pose.id === "stand") {
          const height = bounds.getSize(new Vector3()).y * placement.scale;
          assert.ok(Math.abs(height - 1.72) < 0.000001, `${body.id} standing height is ${height}m`);
        }
      }
      const positions = [];
      for (const motionPhase of [0, 0.25, 0.5, 0.75]) {
        const description = describeDirectorActor({ bodyType: body.id, poseId: "walk", heightM: 1.72, motionPhase });
        const placement = resolveDirectorActorPlacement(scene, rest, description);
        positions.push(placement.position);
        assert.equal(placement.position[0], 0);
        assert.equal(placement.position[2], 0);
        scene.position.set(...placement.position); actorScale.scale.setScalar(placement.scale);
        applyDirectorActorRig(scene, rest, description);
        const bounds = directorActorLocalBounds(scene);
        const floor = (bounds.min.y + scene.position.y) * placement.scale;
        assert.ok(Math.abs(floor) < .002, `${body.id}/walk/${motionPhase} floor contact error is ${floor}m`);
      }
      assert.ok(positions.every(position => position.every(Number.isFinite)), 'Authored pelvis offsets must remain finite');
      assert.deepEqual(ancestor.position.toArray(), [2, 3, -4], "Pose changes must preserve the scene anchor");
    }
  });

  assert.equal(networkAttempts, 0);
  console.log(`PASS ${completed} offline Director resources checks; no server, network, environment file, or real database used`);
} finally {
  globalThis.fetch = originalFetch;
}
