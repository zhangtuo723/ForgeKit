export const cityProps = Object.fromEntries([
  "tree-oak", "tree-pine", "tree-palm", "planter-tall", "planter-small", "bench", "trashcan", "sofa", "coffee-table", "coat-rack", "floor-lamp", "castle-tower", "castle-gate", "castle-wall", "castle-flag", "street-light",
].map(name => [name, `/models/city/props/${name}.glb`])) as Record<string, string>;
export type CityPropPlacement = { model: string; x: number; y: number; z: number; height?: number; width?: number; rotation?: number };

// Small furnishing and one practical fantasy exterior set within the existing
// production garden. The city towers and working street layout stay intact.
export const cityExtraProps: readonly CityPropPlacement[] = [
  { model: "planter-tall", x: -2.8, y: .4, z: -7.2, height: 1.05 },
  { model: "planter-tall", x: -10.6, y: .4, z: -6.9, height: 1.05 },
  { model: "planter-small", x: -10.4, y: .4, z: -2.9, height: .48 },
  { model: "planter-small", x: 3, y: 9, z: -12.4, height: .48 },
  { model: "trashcan", x: -9, y: .23, z: 1.8, height: .78 },
  { model: "trashcan", x: 19, y: .23, z: 1.8, height: .78 },
  { model: "coat-rack", x: 7.5, y: .65, z: -7.6, height: 1.65 },
  { model: "floor-lamp", x: 14, y: .65, z: -7.9, height: 1.85 },
  { model: "castle-tower", x: 12.1, y: .51, z: 8, height: 3.5 },
  { model: "castle-tower", x: 17.3, y: .51, z: 8, height: 3.5 },
  { model: "castle-gate", x: 14.7, y: .51, z: 8, height: 2.8, rotation: -Math.PI / 2 },
  { model: "castle-wall", x: 13.2, y: .51, z: 8, height: 2.5, rotation: -Math.PI / 2 },
  { model: "castle-wall", x: 16.2, y: .51, z: 8, height: 2.5, rotation: -Math.PI / 2 },
  { model: "castle-flag", x: 12.1, y: 4.01, z: 8, height: 1 },
  { model: "castle-flag", x: 17.3, y: 4.01, z: 8, height: 1, rotation: Math.PI },
];
