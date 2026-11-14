import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkeleton } from "three/addons/utils/SkeletonUtils.js";
import { applyCityAssetMaterials } from "./city-materials";

export const cityVehicles = {
  sedan: "/models/city/vehicles/sedan.glb",
  taxi: "/models/city/vehicles/taxi.glb",
  van: "/models/city/vehicles/van.glb",
} as const;
export type CityVehicleId = keyof typeof cityVehicles;
export type CityAssetInstance = {
  root: THREE.Group;
  scale: number;
  setTime: (time: number) => void;
  dispose: () => void;
};

function collectResources(scene: THREE.Object3D, geometries: Set<THREE.BufferGeometry>, materials: Set<THREE.Material>, textures: Set<THREE.Texture>) {
  scene.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(material);
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
    }
  });
}
function releaseResources(geometries: Set<THREE.BufferGeometry>, materials: Set<THREE.Material>, textures: Set<THREE.Texture>) {
  const bitmaps = new Set<ImageBitmap>();
  textures.forEach(texture => {
    const image: unknown = texture.source.data;
    if (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap) bitmaps.add(image);
    texture.dispose();
  });
  materials.forEach(material => material.dispose());
  geometries.forEach(geometry => geometry.dispose());
  bitmaps.forEach(bitmap => bitmap.close());
}
function releaseLateAsset(asset: GLTF) {
  const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
  asset.scenes.forEach(scene => collectResources(scene, geometries, materials, textures));
  releaseResources(geometries, materials, textures);
}

/** One lifetime/cache for the landing scene, including later rigged city actors. */
export function createCityAssetLibrary() {
  const loader = new GLTFLoader(), abort = new AbortController();
  const cache = new Map<string, Promise<GLTF | null>>();
  const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
  const instances = new Set<CityAssetInstance>();
  let disposed = false;
  function load(path: string): Promise<GLTF | null> {
    const cached = cache.get(path); if (cached) return cached;
    const pending = (async () => {
      try {
        const url = new URL(path, window.location.href);
        const response = await fetch(url, { signal: abort.signal });
        if (!response.ok) return null;
        const data = url.pathname.endsWith(".gltf") ? await response.text() : await response.arrayBuffer();
        if (disposed) return null;
        const asset = await loader.parseAsync(data, new URL(".", url).href);
        if (disposed) { releaseLateAsset(asset); return null; }
        asset.scenes.forEach(scene => applyCityAssetMaterials(scene, path));
        asset.scenes.forEach(scene => collectResources(scene, geometries, materials, textures));
        return asset;
      } catch {
        // Procedural actors/vehicles remain in place when a local asset fails.
        return null;
      }
    })();
    cache.set(path, pending);
    return pending;
  }
  function instantiate(asset: GLTF, options: { width?: number; height?: number; clip?: string } = {}): CityAssetInstance {
    const source = cloneSkeleton(asset.scene), root = new THREE.Group();
    const attachments: THREE.Object3D[] = [];
    source.traverse(object => { if (!(object instanceof THREE.Bone) && /pistol|rifle|weapon|shotgun|sword/i.test(object.name)) attachments.push(object); });
    attachments.forEach(object => object.removeFromParent());
    root.add(source); root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(source), size = bounds.getSize(new THREE.Vector3()), center = bounds.getCenter(new THREE.Vector3());
    const scale = options.height ? options.height / Math.max(size.y, .001) : options.width ? options.width / Math.max(size.x, .001) : 1;
    source.position.x -= center.x; source.position.y -= bounds.min.y; source.position.z -= center.z;
    root.scale.setScalar(scale);
    root.traverse(object => { if (object instanceof THREE.Mesh) { object.castShadow = false; object.receiveShadow = true; } });
    const clip = asset.animations.find(item => item.name === options.clip);
    const mixer = clip ? new THREE.AnimationMixer(source) : null;
    if (clip && mixer) mixer.clipAction(clip).play();
    let released = false;
    const instance: CityAssetInstance = {
      root, scale,
      setTime(time) { if (!released) mixer?.setTime(time); },
      dispose() {
        if (released) return; released = true;
        mixer?.stopAllAction(); mixer?.uncacheRoot(source);
        const skeletons = new Set<THREE.Skeleton>();
        source.traverse(object => { if (object instanceof THREE.SkinnedMesh) skeletons.add(object.skeleton); });
        skeletons.forEach(skeleton => skeleton.dispose());
        root.removeFromParent(); root.clear(); instances.delete(instance);
      },
    };
    instances.add(instance); return instance;
  }
  return {
    load, instantiate,
    dispose() {
      if (disposed) return; disposed = true; abort.abort();
      [...instances].forEach(instance => instance.dispose());
      releaseResources(geometries, materials, textures);
      geometries.clear(); materials.clear(); textures.clear(); cache.clear();
    },
  };
}
