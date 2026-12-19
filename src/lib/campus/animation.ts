import * as THREE from 'three'
import { RUN_SPEED, WALK_SPEED, type MovementMode } from './types'

export const CROSSFADE_DURATION = 0.2
export const IDLE_CLIP_NAME = 'Idle_Loop'
export const WALK_CLIP_NAME = 'Walk_Loop'
export const SPRINT_CLIP_NAME = 'Sprint_Loop'

const WALK_RAW_CYCLE_DISTANCE = 1.56
const SPRINT_RAW_CYCLE_DISTANCE = 2.45

const FINGER_TRACK_RE =
  /^(index|middle|ring|pinky|thumb)_(01|02|03)_[lr]\.quaternion$/

const FINGER_RELAX_FACTORS: Record<string, Record<string, number>> = {
  index: { '01': 0.16, '02': 0.22, '03': 0.16 },
  middle: { '01': 0.2, '02': 0.26, '03': 0.19 },
  ring: { '01': 0.24, '02': 0.3, '03': 0.22 },
  pinky: { '01': 0.27, '02': 0.34, '03': 0.25 },
  thumb: { '01': 0.3, '02': 0.28, '03': 0.18 },
}

/**
 * Strips root-motion translation tracks and replaces the clenched fist pose in
 * animation clips with relaxed, slightly curled fingers in bind-pose space.
 */
export function relaxFingerAnimationClips(
  clips: THREE.AnimationClip[],
  skeleton: THREE.Skeleton,
): THREE.AnimationClip[] {
  const boneRestByName = new Map<string, THREE.Quaternion>()
  for (const bone of skeleton.bones) {
    boneRestByName.set(bone.name, bone.quaternion.clone().normalize())
  }

  const qAnim = new THREE.Quaternion()
  const qRest = new THREE.Quaternion()
  const qOut = new THREE.Quaternion()

  return clips.map((clip) => {
    const cloned = clip.clone()
    cloned.tracks = cloned.tracks
      .filter((track) => !track.name.startsWith('root.position'))
      .map((track) => {
        const match = FINGER_TRACK_RE.exec(track.name)
        if (!match) return track
        const boneName = track.name.slice(0, track.name.indexOf('.'))
        const rest = boneRestByName.get(boneName)
        if (!rest) return track

        const factor = FINGER_RELAX_FACTORS[match[1]]?.[match[2]] ?? 0.24
        const values = track.values
        qRest.copy(rest)

        for (let i = 0; i < values.length; i += 4) {
          qAnim
            .set(values[i], values[i + 1], values[i + 2], values[i + 3])
            .normalize()
          if (qRest.dot(qAnim) < 0) {
            qAnim.set(-qAnim.x, -qAnim.y, -qAnim.z, -qAnim.w)
          }
          qOut.copy(qRest).slerp(qAnim, factor).normalize()
          values[i] = qOut.x
          values[i + 1] = qOut.y
          values[i + 2] = qOut.z
          values[i + 3] = qOut.w
        }
        return track
      })
    return cloned
  })
}

export interface CharacterAnimationController {
  mixer: THREE.AnimationMixer
  actions: {
    idle: THREE.AnimationAction
    walk: THREE.AnimationAction
    run: THREE.AnimationAction
  }
  weights: {
    idle: number
    walk: number
    run: number
  }
  walkBaseSpeed: number
  sprintBaseSpeed: number
  currentSpeed: number
  facingYaw: number
  activeMode: MovementMode
  dispose: () => void
}

export interface StepResult {
  mode: MovementMode
  speedMps: number
}

export function shortestAngleDelta(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2)
  if (diff > Math.PI) diff -= Math.PI * 2
  if (diff < -Math.PI) diff += Math.PI * 2
  return diff
}

function findRequiredClip(
  clips: THREE.AnimationClip[],
  name: string,
): THREE.AnimationClip {
  const exact = THREE.AnimationClip.findByName(clips, name)
  if (exact) return exact
  const fallback = clips.find((c) =>
    c.name.toLowerCase().includes(name.toLowerCase()),
  )
  if (fallback) return fallback
  throw new Error(`Missing required animation clip: ${name}`)
}

function moveToward(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) return target
  return current + Math.sign(target - current) * maxDelta
}

export function computePlaybackScale(
  speedMps: number,
  baseSpeedMps: number,
  minScale = 0.35,
  maxScale = 3.0,
): number {
  if (baseSpeedMps <= 0) return 1
  return THREE.MathUtils.clamp(speedMps / baseSpeedMps, minScale, maxScale)
}

export function createCharacterAnimationController(
  root: THREE.Object3D,
  clips: THREE.AnimationClip[],
  modelScale: number,
  initialYaw = 0,
): CharacterAnimationController {
  const mixer = new THREE.AnimationMixer(root)

  const idleClip = findRequiredClip(clips, IDLE_CLIP_NAME)
  const walkClip = findRequiredClip(clips, WALK_CLIP_NAME)
  const sprintClip = findRequiredClip(clips, SPRINT_CLIP_NAME)

  const idle = mixer.clipAction(idleClip)
  const walk = mixer.clipAction(walkClip)
  const run = mixer.clipAction(sprintClip)

  for (const action of [idle, walk, run]) {
    action.setLoop(THREE.LoopRepeat, Infinity)
    action.enabled = true
    action.play()
  }

  idle.setEffectiveWeight(1)
  walk.setEffectiveWeight(0)
  run.setEffectiveWeight(0)
  walk.paused = true
  run.paused = true

  // Apply frame 0 of idle pose immediately so initial render has natural stance
  mixer.update(0)

  const walkDuration = Math.max(walkClip.duration, 0.2)
  const sprintDuration = Math.max(sprintClip.duration, 0.2)

  return {
    mixer,
    actions: { idle, walk, run },
    weights: { idle: 1, walk: 0, run: 0 },
    walkBaseSpeed: (WALK_RAW_CYCLE_DISTANCE * modelScale) / walkDuration,
    sprintBaseSpeed: (SPRINT_RAW_CYCLE_DISTANCE * modelScale) / sprintDuration,
    currentSpeed: 0,
    facingYaw: initialYaw,
    activeMode: 'idle',
    dispose: () => {
      mixer.stopAllAction()
      mixer.uncacheRoot(root)
    },
  }
}

export function updateCharacterAnimation(
  playerRoot: THREE.Object3D,
  ctrl: CharacterAnimationController,
  targetVelocityX: number,
  targetVelocityZ: number,
  targetSpeed: number,
  dt: number,
): StepResult {
  const safeDt = Math.max(0, Math.min(dt, 0.05))

  // Smooth code-driven acceleration/deceleration
  const speedLambda = targetSpeed > ctrl.currentSpeed ? 14 : 11
  ctrl.currentSpeed = THREE.MathUtils.damp(
    ctrl.currentSpeed,
    targetSpeed,
    speedLambda,
    safeDt,
  )
  if (targetSpeed === 0 && ctrl.currentSpeed < 0.02) {
    ctrl.currentSpeed = 0
  }

  // Smooth character yaw toward movement direction
  const dirMagSq =
    targetVelocityX * targetVelocityX + targetVelocityZ * targetVelocityZ
  if (dirMagSq > 0.0004) {
    const desiredYaw = Math.atan2(targetVelocityX, targetVelocityZ)
    const delta = shortestAngleDelta(ctrl.facingYaw, desiredYaw)
    const turnAlpha = 1 - Math.exp(-12 * safeDt)
    ctrl.facingYaw += delta * turnAlpha
  }
  playerRoot.rotation.y = ctrl.facingYaw

  // Select locomotion mode (responsive to input, hysteresis prevents flicker)
  let nextMode: MovementMode = 'idle'
  if (
    targetSpeed > WALK_SPEED + 0.5 ||
    (targetSpeed > 0.1 && ctrl.currentSpeed > WALK_SPEED + 1.0)
  ) {
    nextMode = 'run'
  } else if (targetSpeed > 0.05 || ctrl.currentSpeed > 0.25) {
    nextMode = 'walk'
  }
  ctrl.activeMode = nextMode

  // 0.2s smooth crossfade weights summed to 1.0
  const fadeStep = safeDt / CROSSFADE_DURATION
  const prevIdle = ctrl.weights.idle
  const prevWalk = ctrl.weights.walk
  const prevRun = ctrl.weights.run

  let wIdle = moveToward(prevIdle, nextMode === 'idle' ? 1 : 0, fadeStep)
  let wWalk = moveToward(prevWalk, nextMode === 'walk' ? 1 : 0, fadeStep)
  let wRun = moveToward(prevRun, nextMode === 'run' ? 1 : 0, fadeStep)

  const sum = wIdle + wWalk + wRun || 1
  wIdle /= sum
  wWalk /= sum
  wRun /= sum

  ctrl.weights.idle = wIdle
  ctrl.weights.walk = wWalk
  ctrl.weights.run = wRun

  // Wake paused actions cleanly on transition from 0 weight
  if (prevIdle === 0 && wIdle > 0) ctrl.actions.idle.time = 0
  if (prevWalk === 0 && wWalk > 0) ctrl.actions.walk.time = 0
  if (prevRun === 0 && wRun > 0) ctrl.actions.run.time = 0

  ctrl.actions.idle.paused = wIdle <= 0.001
  ctrl.actions.walk.paused = wWalk <= 0.001
  ctrl.actions.run.paused = wRun <= 0.001

  ctrl.actions.idle.setEffectiveWeight(wIdle)
  ctrl.actions.walk.setEffectiveWeight(wWalk)
  ctrl.actions.run.setEffectiveWeight(wRun)

  // Match step playback rate proportionally to movement speed so feet don't slide
  const effectiveSpeed = Math.max(ctrl.currentSpeed, targetSpeed > 0 ? 0.5 : 0)
  ctrl.actions.idle.setEffectiveTimeScale(1)
  ctrl.actions.walk.setEffectiveTimeScale(
    computePlaybackScale(effectiveSpeed, ctrl.walkBaseSpeed, 0.45, 2.8),
  )
  ctrl.actions.run.setEffectiveTimeScale(
    computePlaybackScale(
      Math.max(effectiveSpeed, RUN_SPEED * 0.55),
      ctrl.sprintBaseSpeed,
      0.65,
      2.4,
    ),
  )

  ctrl.mixer.update(safeDt)

  let reportedMode: MovementMode = 'idle'
  if (ctrl.currentSpeed > WALK_SPEED + 0.8) {
    reportedMode = 'run'
  } else if (ctrl.currentSpeed > 0.15) {
    reportedMode = 'walk'
  }

  return {
    mode: reportedMode,
    speedMps: ctrl.currentSpeed,
  }
}
