export const cityCharacters = {
  "man-suit": "/models/city/characters/man-suit.glb",
  "man-hoodie": "/models/city/characters/man-hoodie.glb",
  "woman-casual": "/models/city/characters/woman-casual.glb",
  "woman-formal": "/models/city/characters/woman-formal.glb",
  "man-casual": "/models/city/characters/man-casual.glb",
  "man-worker": "/models/city/characters/man-worker.glb",
  "woman-suit": "/models/city/characters/woman-suit.glb",
  "woman-worker": "/models/city/characters/woman-worker.glb",
} as const;
export type CityCharacterId = keyof typeof cityCharacters;
export type CityActorPlacement = { x: number; z: number; model: CityCharacterId; clip: "Idle_Neutral" | "Walk" | "Interact" };

// Existing roles/locations are retained: two script conversations, writers,
// exterior actors, two camera operators and pedestrians. No new crowd density.
export const cityActorPlacements: readonly CityActorPlacement[] = [
  { x: .85, z: -5.9, model: "man-suit", clip: "Interact" },
  { x: 2.15, z: -5.58, model: "woman-formal", clip: "Interact" },
  { x: 3.95, z: 11.1, model: "man-hoodie", clip: "Interact" },
  { x: 5.25, z: 11.42, model: "woman-casual", clip: "Interact" },
  { x: -17.8, z: -3.7, model: "man-hoodie", clip: "Idle_Neutral" },
  { x: -11.8, z: -3.7, model: "woman-formal", clip: "Idle_Neutral" },
  { x: 1.5, z: 6.5, model: "man-casual", clip: "Idle_Neutral" },
  { x: 3.6, z: 6.2, model: "woman-casual", clip: "Idle_Neutral" },
  { x: 1.7, z: 12.7, model: "man-worker", clip: "Idle_Neutral" },
  { x: 16.3, z: 12.6, model: "woman-worker", clip: "Idle_Neutral" },
  { x: 0, z: .4, model: "man-suit", clip: "Walk" },
  { x: 13, z: .5, model: "woman-suit", clip: "Walk" },
];
