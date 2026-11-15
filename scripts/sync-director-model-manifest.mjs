// Refresh API metadata after deliberately replacing the server-owned GLB.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { PropertyBinding } from 'three';

const file = new URL('../public/models/director/ue-mannequin-retopology.glb', import.meta.url);
const binary = await readFile(file);
if (binary.toString('ascii', 0, 4) !== 'glTF' || binary.readUInt32LE(4) !== 2 || binary.readUInt32LE(16) !== 0x4e4f534a) throw new Error('Expected a glTF 2 binary JSON chunk');
const gltf = JSON.parse(binary.toString('utf8', 20, 20 + binary.readUInt32LE(12)));
if ((gltf.buffers ?? []).some(buffer => buffer.uri) || (gltf.images ?? []).some(image => image.uri)) throw new Error('Director model must have embedded buffers and textures');
const parents = new Map();
gltf.nodes.forEach((node, index) => node.children?.forEach(child => parents.set(child, index)));
const joints = new Set(gltf.skins.flatMap(skin => skin.joints));
const manifest = {
  format: 'glb', gltfVersion: gltf.asset.version,
  url: '/models/director/ue-mannequin-retopology.glb',
  sha256: createHash('sha256').update(binary).digest('hex'), bytes: binary.length,
  sourceUrl: 'https://github.com/zhangtuo723/aigc_line/blob/main/public/models/ue-mannequin-retopology.glb',
  attribution: gltf.asset.extras ?? {},
  jointCount: joints.size, meshCount: gltf.meshes.length,
  vertexCount: gltf.meshes.reduce((sum, mesh) => sum + mesh.primitives.reduce((count, primitive) => count + gltf.accessors[primitive.attributes.POSITION].count, 0), 0),
  animationClips: (gltf.animations ?? []).map(animation => animation.name ?? ''),
  sceneRoots: gltf.scenes[gltf.scene ?? 0].nodes,
  nodes: gltf.nodes.map((node, index) => ({
    index, name: node.name ?? '', runtimeName: PropertyBinding.sanitizeNodeName(node.name ?? ''),
    parent: parents.get(index) ?? null, joint: joints.has(index),
    ...(node.matrix ? { matrix: node.matrix } : {
      translation: node.translation ?? [0, 0, 0], rotation: node.rotation ?? [0, 0, 0, 1], scale: node.scale ?? [1, 1, 1],
    }),
  })),
};
const output = new URL('../src/lib/director/actor-model-asset.json', import.meta.url);
await writeFile(output, JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify({ file: fileURLToPath(output), bytes: binary.length, joints: joints.size, sha256: manifest.sha256 }));
