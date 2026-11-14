import * as THREE from "three";

// Display colors live here; the downloaded model files remain unchanged.
// Keys inside a model are the original material names from its GLB.
export const cityPropColors: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "tree-oak": { leafsGreen: "#164f37", woodBark: "#61432f" },
  "tree-pine": { leafsDark: "#0e4435", woodBarkDark: "#503d30" },
  "tree-palm": { leafsGreen: "#1b5c40", woodBark: "#704a31" },
  "planter-tall": { plant: "#20573b" },
  "planter-small": { plant: "#296044" },
  sofa: { carpetBlue: "#557fae" },
};

// Multipliers retain the texture's lights, windows, tires and stone details.
// These assets use one color atlas, so replacing the material with a flat color
// would erase those features. Character materials are deliberately excluded.
export const cityModelTints: Readonly<Record<string, string>> = {
  sedan: "#68798b",
  taxi: "#9b814f",
  van: "#496a81",
  "castle-tower": "#465b70",
  "castle-gate": "#465b70",
  "castle-wall": "#465b70",
  "castle-flag": "#7086ab",
};

export function applyCityAssetMaterials(scene: THREE.Object3D, path: string) {
  const vehicle = path.startsWith("/models/city/vehicles/");
  if (!vehicle && !path.startsWith("/models/city/props/")) return;
  const name = path.split("/").pop()?.replace(/\.glb$/, "") || "";
  const colors = cityPropColors[name];
  const visited = new Set<THREE.Material>();
  scene.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!(material instanceof THREE.MeshStandardMaterial) || visited.has(material)) continue;
      visited.add(material);
      // The nature pack exports wood/leaves with metallic=1 and the sofa's
      // fabric with metallic=.5. Use diffuse materials for these surfaces.
      if (/^(leafs|wood|plant|carpet|fabric)/i.test(material.name)) {
        material.metalness = 0;
        material.roughness = .86;
        material.envMapIntensity = .22;
      }
      if (colors?.[material.name]) material.color.set(colors[material.name]);
      if (cityModelTints[name]) {
        material.color.set(cityModelTints[name]);
        material.roughness = vehicle ? .62 : .9;
        material.envMapIntensity = vehicle ? .38 : .25;
      }
    }
  });
}
