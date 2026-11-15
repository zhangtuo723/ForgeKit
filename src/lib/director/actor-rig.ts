// Pose control conventions adapted from aigc_line. MIT notice:
// docs/third-party/aigc-line-LICENSE.txt. The GLB has its own asset license.
import type { DirectorBodyType, DirectorPoseId } from './director.types'
import { Euler, Quaternion } from 'three'
import { resolveDirectorGaitBlendRoot, sampleDirectorGait, sampleDirectorRelaxedArms } from './actor-gait'

export const DIRECTOR_ACTOR_RIG_VERSION = 'ue-mannequin-poses-v4'
export const DIRECTOR_ACTOR_ASSET_URL = '/models/director/ue-mannequin-retopology.glb'

export type DirectorRigVector = [number, number, number]
export type DirectorRigControls = Record<string, number>

export const DIRECTOR_ACTOR_BONES = {
  pelvis: 'Bip001_Pelvis_03',
  torso: 'Bip001_Spine1_05',
  head: 'Bip001_Head_055',
  leftClavicle: 'Bip001_L_Clavicle_07',
  rightClavicle: 'Bip001_R_Clavicle_031',
  leftArm: 'Bip001_L_UpperArm_08',
  rightArm: 'Bip001_R_UpperArm_032',
  leftForearm: 'Bip001_L_Forearm_09',
  rightForearm: 'Bip001_R_Forearm_033',
  leftHand: 'Bip001_L_Hand_010',
  rightHand: 'Bip001_R_Hand_034',
  leftThigh: 'Bip001_L_Thigh_057',
  rightThigh: 'Bip001_R_Thigh_061',
  leftCalf: 'Bip001_L_Calf_058',
  rightCalf: 'Bip001_R_Calf_062',
  leftFoot: 'Bip001_L_Foot_059',
  rightFoot: 'Bip001_R_Foot_063',
} as const

export const DIRECTOR_ACTOR_POSES: Array<{ id: DirectorPoseId; label: string; description: string }> = [
  { id: 'stand', label: '自然站立', description: '双臂自然垂落，肘部微弯，双脚落地' },
  { id: 'stand-talk', label: '站立交谈', description: '单手在胸前自然示意，另一只手放松' },
  { id: 'read', label: '站立阅读', description: '双手在身前托持，头部低垂' },
  { id: 'walk', label: '迈步行走', description: '交替摆臂迈步，可按运动相位采样' },
  { id: 'sit', label: '放松坐姿', description: '膝盖弯曲，双手置于腿上' },
  { id: 'sit-talk', label: '坐姿交谈', description: '坐姿中单手抬起示意，另一只手置于腿上' },
  { id: 'sit-read', label: '坐姿阅读', description: '坐姿中双手托持，视线朝向手前' },
  { id: 'arms-crossed', label: '抱臂', description: '双肘收拢，前臂交叠于胸前' },
  { id: 'point', label: '指向', description: '右臂向前伸出，食指伸直' },
  { id: 'kneel', label: '单膝跪地', description: '前脚支撑，另一侧膝盖着地' },
  { id: 'hands-on-hips', label: '双手叉腰', description: '双肘向外，手掌收向腰侧' },
  { id: 'wave', label: '挥手', description: '右手举至头侧，手指舒展' },
  { id: 'hands-up', label: '双手举起', description: '双手举过头顶，肘部微弯' },
  { id: 'crouch', label: '蹲下', description: '屈髋屈膝，双臂在身前保持平衡' },
  { id: 'lean', label: '前倾观察', description: '上身前倾，抬头观察' },
  { id: 'look-back', label: '回头', description: '躯干和头部逐级转向身后' },
]

// These are offsets from this asset's authored rest pose, not absolute joint
// angles. In particular its elbows already have approximately 32 degrees flex.
// Neutral shoulders were fitted against the actual hierarchy to lower the
// source A-pose without pushing the hands through the thighs.
const NEUTRAL: DirectorRigControls = {
  'leftShoulder.twist': 88, 'leftShoulder.spread': 2, 'leftShoulder.pitch': 28,
  'rightShoulder.twist': -88, 'rightShoulder.spread': -2, 'rightShoulder.pitch': 28,
  'leftElbow.bend': -17, 'rightElbow.bend': -17,
  'leftFingers.curl': 10, 'rightFingers.curl': 10,
}
const SEATED: DirectorRigControls = {
  'leftHip.pitch': 80, 'rightHip.pitch': 80,
  'leftKnee.bend': 90, 'rightKnee.bend': 90,
  'leftFoot.pitch': 10, 'rightFoot.pitch': 10,
  'leftShoulder.twist': 64, 'leftShoulder.spread': 0, 'leftShoulder.pitch': 34,
  'rightShoulder.twist': -64, 'rightShoulder.spread': 0, 'rightShoulder.pitch': 34,
  'leftElbow.bend': 18, 'rightElbow.bend': 18,
  'leftHand.twist': 24, 'leftHand.roll': -29, 'leftHand.pitch': -58,
  'rightHand.twist': -24, 'rightHand.roll': 29, 'rightHand.pitch': -58,
}
const READING: DirectorRigControls = {
  'head.pitch': 18,
  'leftShoulder.twist': 49, 'leftShoulder.spread': 11, 'leftShoulder.pitch': 30,
  'rightShoulder.twist': -49, 'rightShoulder.spread': -11, 'rightShoulder.pitch': 30,
  'leftElbow.bend': 49, 'rightElbow.bend': 49,
  'leftHand.twist': -60, 'leftHand.roll': 20, 'leftHand.pitch': 10,
  'rightHand.twist': 60, 'rightHand.roll': -20, 'rightHand.pitch': 10,
  'leftFingers.curl': 18, 'rightFingers.curl': 18,
}
const TALKING: DirectorRigControls = {
  'leftShoulder.twist': 3, 'leftShoulder.spread': 26, 'leftShoulder.pitch': 13,
  'leftElbow.bend': 57, 'leftHand.roll': -12, 'leftHand.pitch': -8,
  'leftFingers.curl': 3, 'head.yaw': -8,
}

export const DIRECTOR_ACTOR_POSE_CONTROLS: Record<DirectorPoseId, DirectorRigControls> = {
  stand: {},
  'stand-talk': TALKING,
  read: READING,
  walk: {
    'leftShoulder.pitch': 44, 'rightShoulder.pitch': 12,
    'leftHip.pitch': -16, 'rightHip.pitch': 16,
    'leftKnee.bend': 2, 'rightKnee.bend': -4,
  },
  sit: SEATED,
  'sit-talk': { ...SEATED, ...TALKING },
  'sit-read': { ...SEATED, ...READING, 'head.pitch': 22 },
  'arms-crossed': {
    'leftShoulder.twist': 58, 'leftShoulder.spread': -16, 'leftShoulder.pitch': 50,
    'rightShoulder.twist': -58, 'rightShoulder.spread': 16, 'rightShoulder.pitch': 54,
    'leftElbow.bend': 58, 'rightElbow.bend': 64,
    'leftHand.twist': -51, 'leftHand.roll': 6, 'leftHand.pitch': 20,
    'rightHand.twist': 53, 'rightHand.roll': 2, 'rightHand.pitch': 13,
    'leftFingers.curl': 20, 'rightFingers.curl': 20,
  },
  point: {
    'rightShoulder.twist': -20, 'rightShoulder.spread': -12, 'rightShoulder.pitch': 83,
    'rightElbow.bend': -15, 'rightHand.pitch': -6,
    'rightFingers.curl': 52, 'rightIndex.curl': -8,
  },
  kneel: {
    'body.pitch': -6, 'head.pitch': 6,
    'leftHip.pitch': 98, 'leftKnee.bend': 90, 'leftFoot.pitch': -2,
    'rightHip.pitch': 0, 'rightKnee.bend': 76, 'rightFoot.pitch': -100,
    'leftShoulder.twist': 64, 'leftShoulder.spread': 6, 'leftShoulder.pitch': 30,
    'leftElbow.bend': -3,
  },
  'hands-on-hips': {
    'leftShoulder.twist': 108, 'leftShoulder.spread': -18, 'leftShoulder.pitch': -8,
    'rightShoulder.twist': -108, 'rightShoulder.spread': 18, 'rightShoulder.pitch': -8,
    'leftElbow.bend': 65, 'rightElbow.bend': 65,
    'leftHand.roll': -18, 'rightHand.roll': 18,
    'leftFingers.curl': 4, 'rightFingers.curl': 4,
  },
  wave: {
    'rightShoulder.twist': 52, 'rightShoulder.spread': -11, 'rightShoulder.pitch': 89,
    'rightElbow.bend': 32, 'rightHand.roll': -8,
    'rightFingers.curl': -3,
  },
  'hands-up': {
    'leftShoulder.twist': -61, 'leftShoulder.spread': 3, 'leftShoulder.pitch': 106,
    'rightShoulder.twist': 61, 'rightShoulder.spread': -3, 'rightShoulder.pitch': 106,
    'leftElbow.bend': 20, 'rightElbow.bend': 20,
    'leftFingers.curl': -3, 'rightFingers.curl': -3,
  },
  crouch: {
    'body.pitch': -22, 'torso.pitch': -12, 'head.pitch': 26,
    'leftHip.pitch': 92, 'rightHip.pitch': 92,
    'leftKnee.bend': 112, 'rightKnee.bend': 112,
    'leftFoot.pitch': 42, 'rightFoot.pitch': 42,
    'leftShoulder.twist': 43, 'leftShoulder.spread': 2, 'leftShoulder.pitch': 36,
    'rightShoulder.twist': -43, 'rightShoulder.spread': -2, 'rightShoulder.pitch': 36,
    'leftElbow.bend': 1, 'rightElbow.bend': 1,
  },
  lean: { 'body.pitch': -12, 'torso.pitch': -8, 'head.pitch': 16 },
  'look-back': { 'body.yaw': 12, 'torso.yaw': 28, 'head.yaw': 48 },
}

/** Multipliers in the GLB bone's LOCAL axes: X runs along each limb. */
export function directorActorBoneScales(bodyType: DirectorBodyType): Record<string, DirectorRigVector> {
  const b = DIRECTOR_ACTOR_BONES
  const scales: Record<string, DirectorRigVector> = {}
  const both = (left: string, right: string, scale: DirectorRigVector) => { scales[left] = [...scale]; scales[right] = [...scale] }
  if (bodyType === 'heavy') {
    scales[b.pelvis] = [1.02, 1.18, 1.14]; scales[b.torso] = [1.02, 1.3, 1.16]
    both(b.leftClavicle, b.rightClavicle, [1.14, 1, 1])
    both(b.leftArm, b.rightArm, [1, 1.18, 1.18]); both(b.leftForearm, b.rightForearm, [1, 1.12, 1.12])
    both(b.leftThigh, b.rightThigh, [1, 1.14, 1.12])
  } else if (bodyType === 'slim') {
    scales[b.pelvis] = [0.98, 0.78, 0.9]; scales[b.torso] = [0.98, 0.86, 0.9]
    both(b.leftClavicle, b.rightClavicle, [0.9, 1, 0.9])
    both(b.leftArm, b.rightArm, [1, 0.82, 0.82]); both(b.leftForearm, b.rightForearm, [1, 0.78, 0.78])
    both(b.leftThigh, b.rightThigh, [1, 0.84, 0.84])
  } else if (bodyType === 'short') {
    scales[b.head] = [1.3, 1.3, 1.3]; scales[b.pelvis] = [0.9, 0.94, 0.94]; scales[b.torso] = [0.88, 0.9, 0.9]
    both(b.leftArm, b.rightArm, [0.86, 0.94, 0.94]); both(b.leftThigh, b.rightThigh, [0.78, 0.92, 0.92])
    both(b.leftCalf, b.rightCalf, [0.84, 0.92, 0.92])
  } else if (bodyType === 'tall') {
    scales[b.head] = [0.92, 0.92, 0.92]; scales[b.torso] = [1.08, 1.02, 1.02]
    both(b.leftArm, b.rightArm, [1.1, 1, 1]); both(b.leftThigh, b.rightThigh, [1.12, 1, 1])
    both(b.leftCalf, b.rightCalf, [1.08, 1, 1])
  }
  return scales
}

export interface DirectorActorRigOptions {
  poseId?: DirectorPoseId
  bodyType?: DirectorBodyType
  heightM?: number
  color?: string
  motionPhase?: number
  motionSpeedMps?: number
  motionStrideM?: number
  motionWeight?: number
  motion?: 'walk' | 'run'
}
export interface DirectorActorBoneAdjustment {
  bone: string
  /** XYZ Euler offset in radians, post-multiplied onto the rest quaternion. */
  rotation: DirectorRigVector
  /** Same rest-relative offset as rotation, avoiding Euler branch ambiguity. */
  quaternion?: [number, number, number, number]
  scale: DirectorRigVector
}

const rad = (value = 0) => value * Math.PI / 180

/** Shared by the browser renderer and server resource API; no DOM or I/O. */
export function describeDirectorActor({ poseId = 'stand', bodyType = 'standard', heightM = 1.72, color = '#38a0b3', motionPhase,
  motionSpeedMps, motionStrideM, motionWeight = 1, motion = 'walk' }: DirectorActorRigOptions = {}) {
  const basePoseId = motionPhase !== undefined && poseId === 'walk' ? 'stand' : poseId
  const controls: DirectorRigControls = { ...NEUTRAL, ...DIRECTOR_ACTOR_POSE_CONTROLS[basePoseId] }
  const gait = motionPhase !== undefined ? sampleDirectorGait({ bodyType, heightM, motionPhase, motionSpeedMps, motionStrideM, motion }) : null
  const weight = gait ? Math.min(1, Math.max(0, motionWeight)) : 0
  if (gait) {
    for (const channel of Object.keys(controls)) {
      controls[channel] = (controls[channel] ?? 0) * (1 - weight) + (NEUTRAL[channel] ?? 0) * weight
    }
    for (const [channel, value] of Object.entries(gait.bodyControls)) controls[channel] = (controls[channel] ?? 0) + value * weight
    // The asset already has flexed interphalangeal joints. A small additional
    // curl gives a relaxed hand; a large offset closes the tips into the thigh.
    controls['leftFingers.curl'] = (controls['leftFingers.curl'] ?? 10) * (1 - weight) + 8 * weight
    controls['rightFingers.curl'] = (controls['rightFingers.curl'] ?? 10) * (1 - weight) + 8 * weight
  }
  const b = DIRECTOR_ACTOR_BONES
  const spine = (prefix: string): DirectorRigVector => [rad(controls[`${prefix}.yaw`]), rad(controls[`${prefix}.roll`]), -rad(controls[`${prefix}.pitch`])]
  const shoulder = (prefix: string): DirectorRigVector => [rad(controls[`${prefix}.twist`]), rad(controls[`${prefix}.spread`]), -rad(controls[`${prefix}.pitch`])]
  const hip = (prefix: string): DirectorRigVector => [rad(controls[`${prefix}.twist`]), -rad(controls[`${prefix}.spread`]), rad(controls[`${prefix}.pitch`])]
  const hand = (prefix: string): DirectorRigVector => [rad(controls[`${prefix}.twist`]), rad(controls[`${prefix}.roll`]), rad(controls[`${prefix}.pitch`])]
  const rotations: Record<string, DirectorRigVector> = {
    [b.pelvis]: spine('body'), [b.torso]: spine('torso'),
    [b.head]: [rad(controls['head.yaw']), rad(controls['head.roll']), rad(controls['head.pitch'])],
    [b.leftArm]: shoulder('leftShoulder'), [b.rightArm]: shoulder('rightShoulder'),
    [b.leftForearm]: [0, 0, -rad(controls['leftElbow.bend'])], [b.rightForearm]: [0, 0, -rad(controls['rightElbow.bend'])],
    [b.leftHand]: hand('leftHand'), [b.rightHand]: hand('rightHand'),
    [b.leftThigh]: hip('leftHip'), [b.rightThigh]: hip('rightHip'),
    [b.leftCalf]: [0, 0, -rad(controls['leftKnee.bend'])], [b.rightCalf]: [0, 0, -rad(controls['rightKnee.bend'])],
    [b.leftFoot]: hand('leftFoot'), [b.rightFoot]: hand('rightFoot'),
  }
  // Finger0 is the thumb. Leave its authored opposition intact; flex only the
  // three phalanges of the other four fingers, with a straight index for point.
  for (const side of ['left', 'right'] as const) {
    const code = side === 'left' ? 'L' : 'R'
    const firstIndex = side === 'left' ? 15 : 39
    for (let finger = 1; finger <= 4; finger += 1) {
      const curl = controls[`${side}${finger === 1 ? 'Index' : 'Fingers'}.curl`] ?? controls[`${side}Fingers.curl`] ?? 0
      for (let joint = 0; joint < 3; joint += 1) {
        const index = String(firstIndex + (finger - 1) * 4 + joint).padStart(3, '0')
        rotations[`Bones_${code}_Finger${finger}${joint || ''}_${index}`] = [0, 0, rad(curl * (joint ? 0.7 : 1))]
      }
    }
  }
  const scales = directorActorBoneScales(bodyType)
  const boneAdjustments: DirectorActorBoneAdjustment[] = [...new Set([...Object.keys(rotations), ...Object.keys(scales)])].map((bone) => ({
    bone, rotation: rotations[bone] ?? [0, 0, 0], scale: scales[bone] ?? [1, 1, 1],
  }))
  if (basePoseId === 'stand') {
    for (const solved of sampleDirectorRelaxedArms(bodyType)) {
      const adjustment = boneAdjustments.find(item => item.bone === solved.bone)!
      adjustment.quaternion = solved.quaternion
      const euler = new Euler().setFromQuaternion(new Quaternion().fromArray(solved.quaternion), 'XYZ')
      adjustment.rotation = [euler.x, euler.y, euler.z]
    }
  }
  if (gait) {
    for (const solved of gait.adjustments) {
      const adjustment = boneAdjustments.find(item => item.bone === solved.bone)!
      const quaternion = (adjustment.quaternion ? new Quaternion().fromArray(adjustment.quaternion) : new Quaternion().setFromEuler(new Euler(...adjustment.rotation, 'XYZ')))
        .slerp(new Quaternion().fromArray(solved.quaternion), weight)
      adjustment.quaternion = quaternion.toArray()
      const euler = new Euler().setFromQuaternion(quaternion, 'XYZ')
      adjustment.rotation = [euler.x, euler.y, euler.z]
    }
  }
  const motionOffsetM: DirectorRigVector = gait ? resolveDirectorGaitBlendRoot({ bodyType, heightM, basePoseId, weight, controls,
    boneAdjustments, fallbackRootOffsetM: gait.rootOffsetM }) : [0, 0, 0]
  return {
    modelId: 'director-rig-v1' as const,
    rigVersion: DIRECTOR_ACTOR_RIG_VERSION,
    assetUrl: DIRECTOR_ACTOR_ASSET_URL,
    poseId, bodyType, heightM, color,
    motionPhase: motionPhase ?? null,
    motionSpeedMps: motionSpeedMps ?? null, motionStrideM: motionStrideM ?? gait?.strideM ?? null,
    motionWeight: gait ? weight : null, motion: gait ? motion : null,
    locomotion: gait ? { version: gait.version, phase: gait.phase, strideM: gait.strideM, speedMps: gait.speedMps,
      weight, stanceFraction: gait.stanceFraction, feet: gait.feet, solver: gait.solver, basePoseId } : null,
    controls, boneAdjustments,
    root: {
      position: [0, 0, 0] as DirectorRigVector,
      rotation: [0, 0, 0] as DirectorRigVector,
      scaleRule: 'heightM / standing-profile-skinned-bounds-height' as const,
      motionOffsetM,
    },
    grounding: {
      strategy: 'posed-skinned-vertex-min-y' as const,
      referencePoseId: basePoseId,
      referenceMotionPhase: null,
      locomotionStandWeight: weight,
      stableDuringWalk: true,
      preserveRootXZ: true,
    },
    material: { color, roughness: 0.68, metalness: 0.04 },
    rotationConvention: 'restQuaternion * (quaternionXYZW ?? Quaternion(EulerXYZ(rotationRadians))); quaternion takes precedence' as const,
  }
}

export type DirectorActorRigDescription = ReturnType<typeof describeDirectorActor>
