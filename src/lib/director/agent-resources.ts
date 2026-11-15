import { createHash } from 'node:crypto'
import { ApiError } from '../api'
import { DIRECTOR_ACTOR_MODELS, DIRECTOR_BODY_PROFILES } from './actor-model'
import asset from './actor-model-asset.json'
import { describeDirectorActor, directorActorBoneScales, DIRECTOR_ACTOR_POSES, DIRECTOR_ACTOR_RIG_VERSION } from './actor-rig'
import { DIRECTOR_GAIT_DEFINITION, resolveDirectorGaitMetrics } from './actor-gait'
import { DIRECTOR_ACTOR_MOTION_SETTINGS } from './director-model'
import { DIRECTOR_ELEMENT_CATALOG } from './director-element-catalog'
import { DIRECTOR_STAGE_LIGHTS } from './director-lighting'
import { DIRECTOR_PRIMITIVE_GEOMETRY } from './director-primitive-geometry'
import { DIRECTOR_FIXTURE_PARTS } from './director-primitive-parts'
import type { DirectorBodyType, DirectorPoseId } from './director.types'

const optionNames = new Set([
  'bodyType', 'poseId', 'heightM', 'color', 'motionPhase',
  'motionSpeedMps', 'motionStrideM', 'motionWeight', 'motion',
])

/** Catalog variants are explicit; typos must not silently render another pose. */
export function parseAgentResourceOptions(query: URLSearchParams) {
  for (const name of query.keys()) {
    if (!optionNames.has(name) || query.getAll(name).length !== 1) throw new ApiError(400, '资源查询参数无效或重复')
  }
  const bodyType = query.get('bodyType') ?? 'standard'
  const profile = DIRECTOR_BODY_PROFILES.find(profile => profile.id === bodyType)
  if (!profile) throw new ApiError(400, '人物体型无效')
  const poseId = query.get('poseId') ?? 'stand'
  if (!DIRECTOR_ACTOR_POSES.some(pose => pose.id === poseId)) throw new ApiError(400, '人物姿态无效')
  const number = (name: string, fallback: number, min: number, max: number) => {
    const raw = query.get(name)
    const value = raw === null ? fallback : raw.trim() ? Number(raw) : NaN
    if (!Number.isFinite(value) || value < min || value > max) throw new ApiError(400, `${name} 超出有效范围`)
    return value
  }
  const heightM = number('heightM', profile.defaultHeightM, .1, 10)
  const color = query.get('color') ?? '#6D92A2'
  if (!/^#[\da-f]{6}$/i.test(color)) throw new ApiError(400, '人物颜色须为六位十六进制颜色')
  const motion = query.get('motion')
  if (motion !== null && motion !== 'walk' && motion !== 'run') throw new ApiError(400, '人物运动类型无效')
  return {
    bodyType: bodyType as DirectorBodyType, poseId: poseId as DirectorPoseId, heightM, color,
    ...(query.has('motionPhase') ? { motionPhase: number('motionPhase', 0, 0, 1000000) } : {}),
    ...(query.has('motionSpeedMps') ? { motionSpeedMps: number('motionSpeedMps', 0, 0, 20) } : {}),
    ...(query.has('motionStrideM') ? { motionStrideM: number('motionStrideM', 1, .01, 100) } : {}),
    ...(query.has('motionWeight') ? { motionWeight: number('motionWeight', 1, 0, 1) } : {}),
    ...(motion ? { motion: motion as 'walk' | 'run' } : {}),
  }
}

/** The editor and Agent API consume the same rig, poses, bodies and mesh recipes. */
export function getDirectorAgentResources(options: ReturnType<typeof parseAgentResourceOptions>) {
  const resources = {
    resourceSchemaVersion: 2,
    sceneDocumentVersion: 2,
    fps: 24,
    rigVersion: DIRECTOR_ACTOR_RIG_VERSION,
    coordinates: {
      unit: 'meter', up: '+Y', actorForward: '+Z', elementRotationUnit: 'degree',
      poseRotationUnit: 'radian', quaternionOrder: 'xyzw', eulerOrder: 'XYZ',
      poseControlUnit: 'degree', assetNodeUnits: 'authored-local-preserve-hierarchy-matrices',
      cameraFov: 'vertical-degrees', cameraRoll: 'degrees-positive-local-Z',
      actorRoot: 'grounded-feet', primitiveRoot: 'bottom-center',
      fixtureBounds: { x: [-.5, .5], y: [0, 1], z: [-.5, .5] },
    },
    asset,
    actorModels: DIRECTOR_ACTOR_MODELS,
    bodyProfiles: DIRECTOR_BODY_PROFILES.map(({ id, label, defaultHeightM }) => ({ id, label, defaultHeightM, boneScales: directorActorBoneScales(id) })),
    poses: DIRECTOR_ACTOR_POSES,
    actorRig: describeDirectorActor(options),
    elements: DIRECTOR_ELEMENT_CATALOG,
    primitiveGeometry: DIRECTOR_PRIMITIVE_GEOMETRY,
    fixtures: DIRECTOR_FIXTURE_PARTS,
    rendering: {
      colorSpace: 'srgb', toneMapping: 'ACESFilmic',
      lights: DIRECTOR_STAGE_LIGHTS,
      cameraInterpolation: 'position-and-target-linear-between-keyframes-with-left-key-easing',
      easing: { smooth: 't*t*(3-2*t)', 'ease-in': 't*t', 'ease-out': '1-(1-t)*(1-t)' },
      walk: {
        ...DIRECTOR_GAIT_DEFINITION,
        ...DIRECTOR_ACTOR_MOTION_SETTINGS,
        metrics: resolveDirectorGaitMetrics({ bodyType: options.bodyType, heightM: options.heightM,
          speedMps: options.motionSpeedMps, motion: options.motion }),
        translationInterval: '[startFrame,endFrame)',
        finalFrameRule: 'endFrame-keeps-final-phase-and-full-weight; settle-after-endFrame',
        scenePhaseRule: 'clamped-path-distance-meters / scene-strideM',
        sceneStrideRule: 'local-strideM * max(0.001,abs(element.transform.scale.z))',
        localSpeedRule: '(path-length-meters / track-duration-seconds) / max(0.001,abs(element.transform.scale.z))',
        rotationRule: 'restQuaternion * (adjustment.quaternion ?? Quaternion(EulerXYZ(adjustment.rotation)))',
      },
      output: 'center-crop-source-viewport-to-shot-aspect-ratio',
    },
  }
  const resourceRevision = createHash('sha256').update(JSON.stringify(resources)).digest('hex')
  return { resourceRevision, ...resources }
}
