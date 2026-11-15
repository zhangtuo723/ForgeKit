import { Bone, Box3, Euler, Matrix4, Mesh, Quaternion, SkinnedMesh, Vector3, type Object3D } from 'three'
import { describeDirectorActor, type DirectorActorRigDescription, type DirectorRigVector } from './actor-rig'

export type DirectorActorRestPose = Map<string, {
  object: Bone
  position: Vector3
  quaternion: Quaternion
  scale: Vector3
}>

export function captureDirectorActorRestPose(scene: Object3D): DirectorActorRestPose {
  const rest: DirectorActorRestPose = new Map()
  scene.traverse((object) => {
    if (!(object instanceof Bone)) return
    rest.set(object.name, { object, position: object.position.clone(), quaternion: object.quaternion.clone(), scale: object.scale.clone() })
  })
  return rest
}

/** Apply the exact same rest-relative rotations and local scales exposed by the API. */
export function applyDirectorActorRig(scene: Object3D, rest: DirectorActorRestPose, description: DirectorActorRigDescription): void {
  for (const { object, position, quaternion, scale } of rest.values()) {
    object.position.copy(position)
    object.quaternion.copy(quaternion)
    object.scale.copy(scale)
  }
  const rotation = new Quaternion()
  const euler = new Euler()
  for (const adjustment of description.boneAdjustments) {
    const bone = rest.get(adjustment.bone)
    if (!bone) continue
    bone.object.quaternion.multiply(rotation.setFromEuler(euler.set(...adjustment.rotation, 'XYZ')))
    bone.object.scale.multiply(new Vector3(...adjustment.scale))
  }
  scene.parent?.updateWorldMatrix(true, false)
  // SkinnedMesh overrides updateMatrixWorld (not updateWorldMatrix) to refresh
  // bindMatrixInverse in attached mode. This matters under actor scale/rotation.
  scene.updateMatrixWorld(true)
  scene.traverse((object) => { if (object instanceof SkinnedMesh) object.skeleton.update() })
}

/** Posed vertex bounds in model-local coordinates, independent of actor parents.
 * Box3.setFromObject's world-space result would ground a rotated/scaled actor
 * against the wrong plane. Skin vertices are sampled only when a pose changes.
 */
export function directorActorLocalBounds(scene: Object3D): Box3 {
  scene.parent?.updateWorldMatrix(true, false)
  scene.updateMatrixWorld(true)
  scene.traverse((object) => { if (object instanceof SkinnedMesh) object.skeleton.update() })
  const bounds = new Box3()
  const inverseRoot = new Matrix4().copy(scene.matrixWorld).invert()
  const meshToRoot = new Matrix4()
  const vertex = new Vector3()
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return
    const positions = object.geometry.getAttribute('position')
    if (!positions) return
    meshToRoot.multiplyMatrices(inverseRoot, object.matrixWorld)
    for (let index = 0; index < positions.count; index += 1) {
      object.getVertexPosition(index, vertex)
      bounds.expandByPoint(vertex.applyMatrix4(meshToRoot))
    }
  })
  return bounds
}

const standingHeights = new Map<string, number>()
const groundOffsets = new Map<string, number>()

/** Resolve geometry-dependent placement once per body/pose, then restore the
 * requested pose. Only model-local Y changes: scene X/Z and path anchors stay put.
 * Walk uses a canonical phase instead of shifting the whole actor every frame.
 */
export function resolveDirectorActorPlacement(scene: Object3D, rest: DirectorActorRestPose, description: DirectorActorRigDescription): { scale: number; position: DirectorRigVector } {
  const bodyKey = `${description.rigVersion}:${description.bodyType}`
  let standingHeight = standingHeights.get(bodyKey)
  if (standingHeight === undefined) {
    applyDirectorActorRig(scene, rest, describeDirectorActor({ bodyType: description.bodyType, poseId: 'stand' }))
    standingHeight = directorActorLocalBounds(scene).getSize(new Vector3()).y
    standingHeight = Number.isFinite(standingHeight) && standingHeight > 0.001 ? standingHeight : 1.821247
    standingHeights.set(bodyKey, standingHeight)
  }
  const animatedWalk = description.poseId === 'walk' && description.motionPhase !== null
  const poseKey = `${bodyKey}:${description.poseId}:${animatedWalk ? 'animated' : 'static'}`
  let groundOffset = groundOffsets.get(poseKey)
  if (groundOffset === undefined) {
    const reference = describeDirectorActor({
      bodyType: description.bodyType,
      poseId: description.poseId,
      motionPhase: animatedWalk ? 0 : undefined,
    })
    applyDirectorActorRig(scene, rest, reference)
    const minY = directorActorLocalBounds(scene).min.y
    groundOffset = Number.isFinite(minY) ? -minY : 0
    groundOffsets.set(poseKey, groundOffset)
  }
  applyDirectorActorRig(scene, rest, description)
  return { scale: description.heightM / standingHeight, position: [0, groundOffset, 0] }
}
