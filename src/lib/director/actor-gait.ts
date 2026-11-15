import { Euler, Matrix3, Matrix4, Object3D, Quaternion, Vector3 } from 'three'
import calibration from './actor-gait-calibration.json'
import type { DirectorBodyType, DirectorPoseId } from './director.types'

export const DIRECTOR_GAIT_VERSION = 'distance-contact-gait-v2'
export const DIRECTOR_GAIT_DEFINITION = {
  version: DIRECTOR_GAIT_VERSION,
  phaseUnit: 'complete-left-right-cycle',
  phaseRule: 'cumulative-local-path-distance-meters / strideM',
  referenceHeightM: calibration.referenceHeightM,
  calibrationAssetSha256: calibration.assetSha256,
  bodyLegFactors: { standard: 1, heavy: 1, slim: 0.90, short: 0.84, tall: 1.06 },
  speedShaping: { base: 0.80, gain: 0.20, minimumRatio: 0.10, maximumRatio: 1.05 },
  walk: { stanceFraction: 0.60, liftHeightRatio: 0.039, baseStrideHeightRatio: 0.60, nominalSpeedMps: 1.05 },
  run: { stanceFraction: 0.45, liftHeightRatio: 0.070, baseStrideHeightRatio: 0.72, nominalSpeedMps: 2.7 },
  solver: 'calibrated-two-bone-analytic-pole-plus-ccd-60',
  contactRule: 'stance-foot-local-Z-decreases-by-strideM-per-cycle; swing-returns-with-C1-endpoint-velocity',
  interpolation: 'cubic-Hermite-stance-to-swing; smooth-contact; quaternion-slerp-base-pose',
  footOrientation: 'sole-plane-normal-and-calibrated-support-hull',
  handOrientation: 'anatomical-thumb-forward-palm-inward; forearm-axial-roll; wrist-follows-forearm',
  armMotion: 'contralateral-sagittal-upper-arm-arc; reachable-phase-dependent-elbow-flex',
  rootMotion: 'path-only-XZ; support-leg-reach-aware-pelvis-height-in-meters',
  startStop: 'caller-supplied-motionWeight; absolute-phase-remains-seek-safe',
  blendGrounding: 'resolved-blended-leg-support-hull; calibrated-base-pose-ground-offset',
} as const

type Motion = 'walk' | 'run'
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const finite = (n: number | undefined, fallback: number) => Number.isFinite(n) ? n! : fallback
export function resolveDirectorGaitMetrics({ bodyType = 'standard', heightM = 1.72, speedMps = 1.05, motion = 'walk' }: {
  bodyType?: DirectorBodyType; heightM?: number; speedMps?: number; motion?: Motion
} = {}) {
  const legFactor = DIRECTOR_GAIT_DEFINITION.bodyLegFactors[bodyType]
  const speed = Math.max(0, finite(speedMps, 1.05))
  const definition = DIRECTOR_GAIT_DEFINITION[motion]
  const shaping = DIRECTOR_GAIT_DEFINITION.speedShaping
  const strideM = heightM * legFactor * definition.baseStrideHeightRatio
    * (shaping.base + shaping.gain * clamp(speed / definition.nominalSpeedMps, shaping.minimumRatio, shaping.maximumRatio))
  const cyclesPerSecond = speed > 1e-6 ? speed / strideM : 0
  return { strideM, cyclesPerSecond, cycleDurationSec: cyclesPerSecond > 0 ? 1 / cyclesPerSecond : 0,
    stanceFraction: definition.stanceFraction, liftHeightM: heightM * legFactor * definition.liftHeightRatio }
}

type ChainData = typeof calibration.profiles.standard.chains.leftLeg
interface Chain {
  parent: Object3D
  baseParentMatrix: Matrix4
  bones: [Object3D, Object3D, Object3D]
  neutral: Quaternion[]
  rest: Quaternion[]
  positions: Vector3[]
  worldOrientation: Quaternion
  endLocalUpNormal: Vector3
  solePoints: Vector3[]
  handBasis?: { fingerAxis: Vector3; thumbAxis: Vector3 }
}
const chainsByBody = new Map<DirectorBodyType, Record<string, Chain>>()
function getChains(bodyType: DirectorBodyType) {
  const cached = chainsByBody.get(bodyType)
  if (cached) return cached
  const chains: Record<string, Chain> = {}
  for (const [name, data] of Object.entries(calibration.profiles[bodyType].chains)) {
    const source = data as ChainData
    const parent = new Object3D()
    parent.matrixAutoUpdate = false
    parent.matrix.fromArray(source.parentMatrix)
    const bones = source.joints.map(joint => {
      const bone = new Object3D()
      bone.name = joint.name
      bone.position.fromArray(joint.position)
      bone.quaternion.fromArray(joint.quaternion)
      bone.scale.fromArray(joint.scale)
      return bone
    }) as Chain['bones']
    parent.add(bones[0]); bones[0].add(bones[1]); bones[1].add(bones[2])
    parent.updateMatrixWorld(true)
    const basis = (data as unknown as { handBasis?: { fingerAxis: number[]; thumbAxis: number[] } }).handBasis
    chains[name] = { parent, baseParentMatrix: parent.matrix.clone(), bones, neutral: bones.map(bone => bone.quaternion.clone()),
      rest: source.joints.map(joint => new Quaternion().fromArray(joint.restQuaternion)),
      positions: bones.map(bone => bone.getWorldPosition(new Vector3())),
      worldOrientation: bones[2].getWorldQuaternion(new Quaternion()),
      endLocalUpNormal: new Vector3(0, 1, 0).applyMatrix3(new Matrix3().setFromMatrix4(bones[2].matrixWorld).transpose()).normalize(),
      solePoints: ('solePoints' in source ? source.solePoints : []).map(point => new Vector3(...point as [number, number, number])),
      handBasis: basis ? { fingerAxis: new Vector3().fromArray(basis.fingerAxis), thumbAxis: new Vector3().fromArray(basis.thumbAxis) } : undefined }
  }
  chainsByBody.set(bodyType, chains)
  return chains
}

const tmp = { a: new Vector3(), b: new Vector3(), from: new Vector3(), to: new Vector3(),
  inverse: new Matrix4(), delta: new Quaternion(), parentQuaternion: new Quaternion() }

/** Direction solve in each bone's parent frame also respects nonuniform profile scales. */
function aim(chain: Chain, boneIndex: 0 | 1, point: Vector3, effectorIndex = boneIndex + 1) {
  const bone = chain.bones[boneIndex], child = chain.bones[effectorIndex]
  tmp.inverse.copy(bone.parent!.matrixWorld).invert()
  child.getWorldPosition(tmp.from).applyMatrix4(tmp.inverse).sub(bone.position).normalize()
  tmp.to.copy(point).applyMatrix4(tmp.inverse).sub(bone.position).normalize()
  bone.quaternion.premultiply(tmp.delta.setFromUnitVectors(tmp.from, tmp.to)).normalize()
  chain.parent.updateMatrixWorld(true)
}

function boneAdjustments(chain: Chain) {
  return chain.bones.map((bone, index) => ({ bone: bone.name,
    quaternion: chain.rest[index].clone().invert().multiply(bone.quaternion).normalize().toArray() as [number, number, number, number] }))
}

/** Anatomical wrist frame: fingers continue the forearm, thumb faces forward.
 * Forearm pronation supplies the large axial roll; the wrist only adds a small
 * flexion, so changing palm direction does not introduce a sideways wrist kink.
 */
function orientRelaxedHand(chain: Chain, wristFlex = 0) {
  const [, forearm, hand] = chain.bones
  const basis = chain.handBasis!
  hand.quaternion.copy(chain.neutral[2])
  const axis = hand.position.clone().normalize()
  const finger = basis.fingerAxis.clone().multiply(hand.scale).applyQuaternion(hand.quaternion).normalize()
  hand.quaternion.premultiply(new Quaternion().setFromUnitVectors(finger, axis)).normalize()
  chain.parent.updateMatrixWorld(true)
  // Project desired radial/thumb direction into the actual scaled forearm
  // frame, then twist around its exact wrist-translation axis. Wrist position
  // is invariant under this operation, including nonuniform body profiles.
  const forearmDirection = hand.getWorldPosition(new Vector3()).sub(forearm.getWorldPosition(new Vector3())).normalize()
  // Palm-inward remains well-defined when a running forearm rises through
  // horizontal; projecting world-forward there would flip the wrist 180°.
  const desired = new Vector3(-1, 0, 0).cross(forearmDirection).normalize()
    .transformDirection(new Matrix4().copy(forearm.matrixWorld).invert())
  desired.addScaledVector(axis, -desired.dot(axis)).normalize()
  const radial = basis.thumbAxis.clone().multiply(hand.scale).applyQuaternion(hand.quaternion)
  radial.addScaledVector(axis, -radial.dot(axis)).normalize()
  const angle = Math.atan2(axis.dot(radial.clone().cross(desired)), radial.dot(desired))
  forearm.quaternion.multiply(new Quaternion().setFromAxisAngle(axis, angle)).normalize()
  hand.quaternion.multiply(new Quaternion().setFromAxisAngle(basis.thumbAxis, wristFlex)).normalize()
  chain.parent.updateMatrixWorld(true)
}

function solve(chain: Chain, target: Vector3, pole: Vector3, wristFlex = 0) {
  const [upper, lower, end] = chain.bones
  chain.bones.forEach((bone, index) => bone.quaternion.copy(chain.neutral[index]))
  chain.parent.updateMatrixWorld(true)
  const [a, b, c] = chain.bones.map(bone => bone.getWorldPosition(new Vector3()))
  const lengthA = a.distanceTo(b), lengthB = b.distanceTo(c)
  const delta = target.clone().sub(a)
  const distance = clamp(delta.length(), Math.abs(lengthA - lengthB) + .002, lengthA + lengthB - .0002)
  const direction = delta.normalize()
  const bend = pole.clone().addScaledVector(direction, -pole.dot(direction)).normalize()
  const along = (lengthA * lengthA - lengthB * lengthB + distance * distance) / (2 * distance)
  const knee = a.clone().addScaledVector(direction, along).addScaledVector(bend, Math.sqrt(Math.max(0, lengthA * lengthA - along * along)))
  aim(chain, 0, knee)
  aim(chain, 1, target)
  // The analytic pole fixes the bending side; CCD removes anisotropic-body
  // residuals using this rig's actual parent matrices rather than guessed axes.
  for (let iteration = 0; iteration < 60; iteration += 1) {
    end.getWorldPosition(tmp.a)
    if (tmp.a.distanceToSquared(target) < 1e-10) break
    aim(chain, 1, target); aim(chain, 0, target, 2)
  }
  if (chain.handBasis) {
    orientRelaxedHand(chain, wristFlex)
    return boneAdjustments(chain)
  }
  lower.getWorldQuaternion(tmp.parentQuaternion).invert()
  end.quaternion.copy(tmp.parentQuaternion.multiply(chain.worldOrientation))
  // Quaternion decomposition alone is not a normal transform under the heavy/
  // slim profiles' anisotropic ancestor scales. Align the sole-plane normal
  // using the inverse-transpose rule so a planted foot actually remains flat.
  const desiredNormal = new Vector3(0, 1, 0).applyMatrix3(new Matrix3().setFromMatrix4(lower.matrixWorld).transpose()).normalize()
  const localNormal = chain.endLocalUpNormal.clone().divide(end.scale).applyQuaternion(end.quaternion).normalize()
  end.quaternion.premultiply(new Quaternion().setFromUnitVectors(localNormal, desiredNormal)).normalize()
  chain.parent.updateMatrixWorld(true)
  return boneAdjustments(chain)
}

/** Correct the relaxed stand frame too, so stopping never restores back-facing
 * palms. Other authored gestures keep their original explicit wrist controls. */
export function sampleDirectorRelaxedArms(bodyType: DirectorBodyType = 'standard') {
  const profile = getChains(bodyType)
  const adjustments: ReturnType<typeof boneAdjustments> = []
  for (const side of ['left', 'right']) {
    const arm = profile[`${side}Arm`]
    arm.parent.matrix.copy(arm.baseParentMatrix)
    arm.bones.forEach((bone, index) => bone.quaternion.copy(arm.neutral[index]))
    arm.parent.updateMatrixWorld(true)
    orientRelaxedHand(arm, 2 * Math.PI / 180)
    adjustments.push(...boneAdjustments(arm))
  }
  return adjustments
}

function pivotRotation(matrix: number[], rotation: [number, number, number]) {
  const pivot = new Matrix4().fromArray(matrix)
  return pivot.clone().multiply(new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromEuler(new Euler(...rotation, 'XYZ'))))
    .multiply(pivot.clone().invert())
}

/** Exact support of the final slerped leg pose during a start/stop fade. This
 * avoids lowering the root on a different curve from the knees, which otherwise
 * sinks the feet a few millimeters at intermediate locomotion weights. */
export function resolveDirectorGaitBlendRoot({ bodyType, heightM, basePoseId, weight, controls, boneAdjustments,
  fallbackRootOffsetM }: { bodyType: DirectorBodyType; heightM: number; basePoseId: DirectorPoseId; weight: number;
  controls: Record<string, number>; boneAdjustments: { bone: string; rotation: [number, number, number]; quaternion?: [number, number, number, number] }[];
  fallbackRootOffsetM: [number, number, number] }) {
  if (weight <= 0) return [0, 0, 0] as [number, number, number]
  if (weight >= 1) return fallbackRootOffsetM
  const profile = getChains(bodyType)
  const rotation: [number, number, number] = [controls['body.yaw'] ?? 0, controls['body.roll'] ?? 0, -(controls['body.pitch'] ?? 0)]
    .map(value => value * Math.PI / 180) as [number, number, number]
  const delta = pivotRotation(calibration.profiles[bodyType].pivots.pelvis, rotation)
  let soleY = Infinity
  for (const side of ['left', 'right']) {
    const leg = profile[`${side}Leg`]
    leg.parent.matrix.copy(delta).multiply(leg.baseParentMatrix)
    leg.bones.forEach((bone, index) => {
      const adjustment = boneAdjustments.find(item => item.bone === bone.name)!
      const offset = adjustment.quaternion ? new Quaternion().fromArray(adjustment.quaternion)
        : new Quaternion().setFromEuler(new Euler(...adjustment.rotation, 'XYZ'))
      bone.quaternion.copy(leg.rest[index]).multiply(offset)
    })
    leg.parent.updateMatrixWorld(true)
    for (const point of leg.solePoints) soleY = Math.min(soleY, tmp.a.copy(point).applyMatrix4(leg.bones[2].matrixWorld).y)
  }
  const offsets = calibration.profiles[bodyType].poseGroundOffsetsM
  const placementDeltaM = (offsets[basePoseId] - offsets.stand) * (1 - weight)
  const y = (-soleY - placementDeltaM) * heightM / calibration.referenceHeightM
  return [0, Math.abs(y) < 1e-6 ? 0 : y, 0] as [number, number, number]
}

/** Maximum supported pelvis height from the actual parent-space reach ellipsoid.
 * Unlike a fixed crouch offset, this lets the stance knee extend under the hip. */
function supportPelvisHeight(chain: Chain, target: Vector3, kneeFlex: number) {
  chain.bones.forEach((bone, index) => bone.quaternion.copy(chain.neutral[index]))
  chain.parent.updateMatrixWorld(true)
  const hip = chain.bones[0].getWorldPosition(new Vector3())
  const localReach = (chain.bones[1].position.length() * chain.bones[0].scale.x
    + chain.bones[2].position.length() * chain.bones[0].scale.x * chain.bones[1].scale.x) * Math.cos(kneeFlex / 2)
  const inverse = new Matrix3().setFromMatrix4(chain.parent.matrixWorld).invert()
  const horizontal = target.clone().sub(hip); horizontal.y = 0; horizontal.applyMatrix3(inverse)
  const vertical = new Vector3(0, 1, 0).applyMatrix3(inverse)
  const a = vertical.lengthSq(), b = 2 * horizontal.dot(vertical), c = horizontal.lengthSq() - localReach * localReach
  const dy = (-b - Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a)
  return target.y - dy - hip.y
}

/** Explicit contact/swing channels: a planted foot moves backward at root speed. */
function footAt(phase: number, strideM: number, stance: number, liftM: number) {
  const p = ((phase % 1) + 1) % 1
  if (p <= stance) return { z: strideM * (stance / 2 - p), y: 0, contact: 1 }
  const u = (p - stance) / (1 - stance), u2 = u * u, u3 = u2 * u
  const first = -strideM * stance / 2, last = -first, tangent = -strideM * (1 - stance)
  return { z: (2 * u3 - 3 * u2 + 1) * first + (u3 - 2 * u2 + u) * tangent
      + (-2 * u3 + 3 * u2) * last + (u3 - u2) * tangent,
    y: liftM * Math.sin(Math.PI * u) ** 2, contact: 0 }
}

export function sampleDirectorGait({ bodyType = 'standard', heightM = 1.72, motionPhase = 0, motionSpeedMps = 1.05,
  motionStrideM, motion = 'walk' }: {
  bodyType?: DirectorBodyType; heightM?: number; motionPhase?: number; motionSpeedMps?: number; motionStrideM?: number; motion?: Motion
}) {
  const metrics = resolveDirectorGaitMetrics({ bodyType, heightM, speedMps: motionSpeedMps, motion })
  const strideM = Math.max(.01, finite(motionStrideM, metrics.strideM))
  const scale = heightM / calibration.referenceHeightM
  const phase = ((motionPhase % 1) + 1) % 1
  const strideReferenceM = strideM / scale
  const profile = getChains(bodyType)
  const legFactor = DIRECTOR_GAIT_DEFINITION.bodyLegFactors[bodyType]
  const strideRatio = clamp(strideReferenceM / (1.72 * .64 * legFactor), .45, 1.3)
  const wave = Math.cos(phase * Math.PI * 2), sway = Math.sin(phase * Math.PI * 2)
  const bodyControls: Record<string, number> = {
    'body.yaw': -3.2 * wave * strideRatio, 'body.roll': .8 * sway * strideRatio, 'body.pitch': 1.5,
    'torso.yaw': 5.2 * wave * strideRatio, 'torso.roll': -.6 * sway * strideRatio, 'torso.pitch': -1,
    'head.yaw': -1.4 * wave * strideRatio, 'head.roll': -.15 * sway * strideRatio,
  }
  const radians = (prefix: string): [number, number, number] => [bodyControls[`${prefix}.yaw`] ?? 0,
    bodyControls[`${prefix}.roll`] ?? 0, -(bodyControls[`${prefix}.pitch`] ?? 0)].map(value => value * Math.PI / 180) as [number, number, number]
  const pelvisDelta = pivotRotation(calibration.profiles[bodyType].pivots.pelvis, radians('body'))
  const torsoDelta = pelvisDelta.clone().multiply(pivotRotation(calibration.profiles[bodyType].pivots.torso, radians('torso')))
  for (const [name, chain] of Object.entries(profile)) {
    chain.parent.matrix.copy(name.endsWith('Arm') ? torsoDelta : pelvisDelta).multiply(chain.baseParentMatrix)
    chain.parent.updateMatrixWorld(true)
  }
  const footChannels = [0, .5].map(offset => footAt(phase + offset, strideReferenceM, metrics.stanceFraction, metrics.liftHeightM / scale))
  const legTargets = ['left', 'right'].map((side, index) => {
    const leg = profile[`${side}Leg`], foot = footChannels[index]
    return leg.positions[2].clone().add(new Vector3(0, foot.y, foot.z + leg.positions[0].z - leg.positions[2].z))
  })
  const supportHeights = ['left', 'right'].map((side, index) => supportPelvisHeight(profile[`${side}Leg`], legTargets[index],
    (12 + 4 * footChannels[index].y / Math.max(.001, metrics.liftHeightM / scale)) * Math.PI / 180))
  // Smooth minimum avoids a sharp vertical handover at double support.
  const blend = Math.max(.008 - Math.abs(supportHeights[0] - supportHeights[1]), 0) / .008
  const pelvisY = Math.min(...supportHeights) - blend * blend * .002 - .004 * legFactor
  const targets: Record<string, { positionM: number[]; soleHeightM: number; targetWeight: 1; contact: number }> = {}
  const adjustments: ReturnType<typeof solve> = []
  for (const [index, [side, phaseOffset, sign]] of ([['left', 0, 1], ['right', .5, -1]] as const).entries()) {
    const leg = profile[`${side}Leg`], arm = profile[`${side}Arm`]
    const foot = footChannels[index]
    const target = legTargets[index].clone(); target.y -= pelvisY
    const pole = new Vector3(sign * .08, 0, 1)
    let legAdjustments = solve(leg, target, pole)
    // Resolve the ankle height from the actual supporting foot hull. Profile
    // scaling can change sole thickness as the leg turns; a neutral ankle Y
    // alone would let the heavy/short feet sink through the contact plane.
    for (let iteration = 0; iteration < 12; iteration += 1) {
      let soleY = Infinity
      for (const point of leg.solePoints) soleY = Math.min(soleY, tmp.a.copy(point).applyMatrix4(leg.bones[2].matrixWorld).y)
      const correction = foot.y - (soleY + pelvisY)
      if (!Number.isFinite(correction) || Math.abs(correction) < 1e-5) break
      target.y += correction * .45
      legAdjustments = solve(leg, target, pole)
    }
    adjustments.push(...legAdjustments)
    targets[side] = { positionM: [target.x * scale, (target.y + pelvisY) * scale, target.z * scale],
      soleHeightM: foot.y * scale, targetWeight: 1, contact: foot.contact }
    arm.bones.forEach((bone, joint) => bone.quaternion.copy(arm.neutral[joint]))
    arm.parent.updateMatrixWorld(true)
    const shoulder = arm.bones[0].getWorldPosition(new Vector3())
    const swing = -Math.cos((phase + phaseOffset) * Math.PI * 2)
    const upperAngle = swing * (motion === 'run' ? 30 : 19) * Math.PI / 180 * strideRatio
    const elbowAngle = (motion === 'run' ? 70 + 12 * swing : 24 + 6 * swing) * Math.PI / 180
    const outward = (bodyType === 'heavy' || bodyType === 'short' ? 18 : 14) * Math.PI / 180
    const upperDirection = new Vector3(sign * Math.sin(outward), -Math.cos(upperAngle) * Math.cos(outward), Math.sin(upperAngle) * Math.cos(outward))
    const lowerDirection = new Vector3(sign * Math.sin(outward * .35), -Math.cos(upperAngle + elbowAngle) * Math.cos(outward * .35),
      Math.sin(upperAngle + elbowAngle) * Math.cos(outward * .35))
    // Author directions, not a low wrist position: this preserves the intended
    // elbow bend rather than saturating IK at full arm extension. Each aim uses
    // the actual scaled parent frame, so all five bodies follow the same arc.
    aim(arm, 0, shoulder.clone().addScaledVector(upperDirection, 10))
    const elbow = arm.bones[1].getWorldPosition(new Vector3())
    aim(arm, 1, elbow.clone().addScaledVector(lowerDirection, 10))
    orientRelaxedHand(arm, (2 + 2 * swing) * Math.PI / 180)
    adjustments.push(...boneAdjustments(arm))
  }
  return { version: DIRECTOR_GAIT_VERSION, phase, motion, strideM, speedMps: motionSpeedMps,
    stanceFraction: metrics.stanceFraction, feet: targets, bodyControls,
    rootOffsetM: [0, pelvisY * scale, 0] as [number, number, number], adjustments,
    solver: DIRECTOR_GAIT_DEFINITION.solver }
}
