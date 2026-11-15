/** Rebuild the small, authored-rig calibration used by the DOM-free gait solver. */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ConvexHull } from 'three/addons/math/ConvexHull.js';
import { Matrix4, SkinnedMesh, Texture, Vector3 } from 'three';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const asUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const compile = filename => ts.transpileModule(readFileSync(path.join(root, 'src/lib/director', filename), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, resolveJsonModule: true },
}).outputText;
// Calibration is intentionally measured from the neutral pose only.
let source = compile('actor-rig.ts');
source = source.replace(/import\s+\{[^}]+\}\s+from ['"]\.\/actor-gait['"];?/g, '');
source = `const sampleDirectorRelaxedArms = () => [];\n${source}`;
source = source.replace(/from (['"])three\1/g, `from '${import.meta.resolve('three')}'`);
const rigUrl = asUrl(source);
const rig = await import(rigUrl);
const runtimeUrl = asUrl(compile('actor-rig-runtime.ts')
  .replace(/from (['"])three\1/g, `from '${import.meta.resolve('three')}'`)
  .replace(/from (['"])\.\/actor-rig\1/g, `from '${rigUrl}'`));
const runtime = await import(runtimeUrl);
const bytes = readFileSync(path.join(root, 'public/models/director/ue-mannequin-retopology.glb'));
const loader = new GLTFLoader();
loader.register(() => ({ name: 'calibration-no-textures', loadTexture: async () => new Texture() }));
const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
const rest = runtime.captureDirectorActorRestPose(scene);
const data = { version: 2, assetSha256: createHash('sha256').update(bytes).digest('hex'), referenceHeightM: 1.72, profiles: {} };
for (const bodyType of ['standard', 'heavy', 'slim', 'short', 'tall']) {
  scene.position.set(0, 0, 0);
  const description = rig.describeDirectorActor({ poseId: 'stand', bodyType, heightM: 1.72 });
  const placement = runtime.resolveDirectorActorPlacement(scene, rest, description);
  runtime.applyDirectorActorRig(scene, rest, description);
  const normalized = new Matrix4().makeScale(placement.scale, placement.scale, placement.scale)
    .multiply(new Matrix4().makeTranslation(0, placement.position[1], 0))
    .multiply(new Matrix4().copy(scene.matrixWorld).invert());
  const chains = {};
  for (const [label, names] of Object.entries({
    leftLeg: ['leftThigh', 'leftCalf', 'leftFoot'], rightLeg: ['rightThigh', 'rightCalf', 'rightFoot'],
    leftArm: ['leftArm', 'leftForearm', 'leftHand'], rightArm: ['rightArm', 'rightForearm', 'rightHand'],
  })) {
    const bones = names.map(name => scene.getObjectByName(rig.DIRECTOR_ACTOR_BONES[name]));
    if (bones[1].parent !== bones[0] || bones[2].parent !== bones[1]) throw new Error(`${label} no longer forms a direct two-bone chain`);
    let solePoints = [];
    if (label.endsWith('Leg')) {
      const inverseFoot = new Matrix4().copy(bones[2].matrixWorld).invert();
      const footDescendants = new Set(); bones[2].traverse(bone => footDescendants.add(bone));
      scene.traverse(mesh => {
        if (!(mesh instanceof SkinnedMesh)) return;
        const indices = mesh.geometry.getAttribute('skinIndex'), weights = mesh.geometry.getAttribute('skinWeight');
        const vertex = new Vector3();
        for (let i = 0; i < indices.count; i++) {
          let influence = 0;
          for (let j = 0; j < 4; j++) if (footDescendants.has(mesh.skeleton.bones[indices.getComponent(i, j)])) influence += weights.getComponent(i, j);
          if (influence < .75) continue;
          mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverseFoot);
          solePoints.push(vertex.toArray());
        }
      });
      // The exact convex hull keeps all possible supporting extremes without
      // shipping the source foot mesh in the calibration manifest.
      const extrema = new Set();
      const hull = new ConvexHull().setFromPoints(solePoints.map(point => new Vector3(...point)));
      for (const face of hull.faces) {
        let edge = face.edge;
        do { extrema.add(edge.head().point); edge = edge.next; } while (edge !== face.edge);
      }
      solePoints = [...extrema].map(point => point.toArray());
    }
    chains[label] = {
      parentMatrix: new Matrix4().multiplyMatrices(normalized, bones[0].parent.matrixWorld).toArray(),
      joints: bones.map(bone => ({ name: bone.name, position: bone.position.toArray(), quaternion: bone.quaternion.toArray(),
        scale: bone.scale.toArray(), restQuaternion: rest.get(bone.name).quaternion.toArray() })),
      ...(solePoints.length ? { solePoints } : {}),
      ...(label.endsWith('Arm') ? { handBasis: (() => {
        const left = label === 'leftArm';
        const middle = scene.getObjectByName(left ? 'Bones_L_Finger2_019' : 'Bones_R_Finger2_043');
        const index = scene.getObjectByName(left ? 'Bones_L_Finger1_015' : 'Bones_R_Finger1_039');
        const little = scene.getObjectByName(left ? 'Bones_L_Finger4_027' : 'Bones_R_Finger4_051');
        const inverseHand = new Matrix4().copy(bones[2].matrixWorld).invert();
        const finger = middle.getWorldPosition(new Vector3()).applyMatrix4(inverseHand).normalize();
        const thumb = index.getWorldPosition(new Vector3()).applyMatrix4(inverseHand)
          .sub(little.getWorldPosition(new Vector3()).applyMatrix4(inverseHand));
        thumb.addScaledVector(finger, -thumb.dot(finger)).normalize();
        return { fingerAxis: finger.toArray(), thumbAxis: thumb.toArray() };
      })() } : {}),
    };
  }
  const pivots = {};
  for (const name of ['pelvis', 'torso']) {
    const bone = scene.getObjectByName(rig.DIRECTOR_ACTOR_BONES[name]);
    pivots[name] = new Matrix4().multiplyMatrices(normalized, bone.parent.matrixWorld)
      .multiply(new Matrix4().compose(bone.position, bone.quaternion, new Vector3(1, 1, 1))).toArray();
  }
  const poseGroundOffsetsM = {};
  for (const { id } of rig.DIRECTOR_ACTOR_POSES) {
    const pose = rig.describeDirectorActor({ poseId: id, bodyType, heightM: 1.72 });
    const posedPlacement = runtime.resolveDirectorActorPlacement(scene, rest, pose);
    poseGroundOffsetsM[id] = posedPlacement.position[1] * posedPlacement.scale;
  }
  data.profiles[bodyType] = { scale: placement.scale, groundOffset: placement.position[1], pivots, chains, poseGroundOffsetsM };
}
const filename = path.join(root, 'src/lib/director/actor-gait-calibration.json');
writeFileSync(filename, `${JSON.stringify(data, null, 2)}\n`);
console.log(`Wrote ${path.relative(root, filename)}`);
