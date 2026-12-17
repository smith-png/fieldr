import * as THREE from 'three'
import { PELVIS_BASE_Y, type StudentJoints } from './character'
import { RUN_SPEED, WALK_SPEED, type MovementMode } from './types'

export interface AnimationState {
  idleTime: number
  stridePhase: number
  currentSpeed: number
  moveBlend: number
  runBlend: number
  facingYaw: number
  bobOffset: number
}

export function createAnimationState(initialYaw = 0): AnimationState {
  return {
    idleTime: 0,
    stridePhase: 0,
    currentSpeed: 0,
    moveBlend: 0,
    runBlend: 0,
    facingYaw: initialYaw,
    bobOffset: 0
  }
}

export function shortestAngleDelta(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2)
  if (diff > Math.PI) diff -= Math.PI * 2
  if (diff < -Math.PI) diff += Math.PI * 2
  return diff
}

export function computeStrideLength(runBlend: number): number {
  // Effective full 2-step stride distance in metres matched to limb arc so feet don't slide
  return THREE.MathUtils.lerp(1.42, 2.48, THREE.MathUtils.clamp(runBlend, 0, 1))
}

export interface StepResult {
  mode: MovementMode
  speedMps: number
  bobOffset: number
}

export function updateCharacterAnimation(
  joints: StudentJoints,
  state: AnimationState,
  targetVelocityX: number,
  targetVelocityZ: number,
  targetSpeed: number,
  dt: number
): StepResult {
  const safeDt = Math.max(0, Math.min(dt, 0.05))

  // Smooth speed acceleration/deceleration
  const speedLambda = targetSpeed > state.currentSpeed ? 14 : 11
  state.currentSpeed = THREE.MathUtils.damp(state.currentSpeed, targetSpeed, speedLambda, safeDt)
  if (targetSpeed === 0 && state.currentSpeed < 0.02) {
    state.currentSpeed = 0
  }

  // Smoothly blend idle <-> locomotion and walk <-> run
  const isMoving = targetSpeed > 0.05 || state.currentSpeed > 0.1
  const targetMoveBlend = isMoving ? THREE.MathUtils.clamp(state.currentSpeed / WALK_SPEED, 0, 1) : 0
  const targetRunBlend =
    state.currentSpeed > WALK_SPEED
      ? THREE.MathUtils.clamp((state.currentSpeed - WALK_SPEED) / (RUN_SPEED - WALK_SPEED), 0, 1)
      : 0

  state.moveBlend = THREE.MathUtils.damp(state.moveBlend, targetMoveBlend, 10, safeDt)
  state.runBlend = THREE.MathUtils.damp(state.runBlend, targetRunBlend, 8.5, safeDt)

  // Smooth character yaw toward movement direction
  const dirMagSq = targetVelocityX * targetVelocityX + targetVelocityZ * targetVelocityZ
  if (dirMagSq > 0.0004) {
    const desiredYaw = Math.atan2(targetVelocityX, targetVelocityZ)
    const delta = shortestAngleDelta(state.facingYaw, desiredYaw)
    const turnAlpha = 1 - Math.exp(-12 * safeDt)
    state.facingYaw += delta * turnAlpha
  }
  joints.root.rotation.y = state.facingYaw

  // Advance idle breathing clock & speed-locked stride phase
  state.idleTime += safeDt
  const strideLen = computeStrideLength(state.runBlend)
  if (state.currentSpeed > 0.01) {
    state.stridePhase = (state.stridePhase + (state.currentSpeed / strideLen) * Math.PI * 2 * safeDt) % (Math.PI * 2)
  }

  const m = state.moveBlend
  const r = state.runBlend
  const p = state.stridePhase

  // --- Idle breathing pose ---
  const breath = Math.sin(state.idleTime * 2.1)
  const idlePelvisY = PELVIS_BASE_Y + breath * 0.004
  const idleTorsoPitch = 0.012 + breath * 0.014
  const idleTorsoScaleY = 1 + breath * 0.012
  const idleShoulderZ = 0.045
  const idleElbowX = -0.14 - breath * 0.03

  // --- Locomotion cycle (walk blended smoothly into run) ---
  const hipSwingAmp = THREE.MathUtils.lerp(0.42, 0.88, r)
  const kneeBendAmp = THREE.MathUtils.lerp(0.46, 1.15, r)
  const armSwingAmp = THREE.MathUtils.lerp(0.36, 0.98, r)
  const elbowBase = THREE.MathUtils.lerp(-0.24, -1.28, r)
  const elbowPumpAmp = THREE.MathUtils.lerp(0.14, 0.42, r)
  const forwardLean = THREE.MathUtils.lerp(0.05, 0.27, r)
  const bobAmp = THREE.MathUtils.lerp(0.024, 0.068, r)
  const pelvisTwistAmp = THREE.MathUtils.lerp(0.05, 0.12, r)

  const sinP = Math.sin(p)
  const cosP = Math.cos(p)

  // Legs: negative X rotation swings thigh forward (+Z)
  const leftHipLoc = -sinP * hipSwingAmp
  const rightHipLoc = sinP * hipSwingAmp

  // Knee bends backward (positive X) during swing phase when leg lifts forward
  const leftKneeLoc = Math.max(0, cosP * 0.55 + 0.35) * kneeBendAmp
  const rightKneeLoc = Math.max(0, -cosP * 0.55 + 0.35) * kneeBendAmp

  // Arms swing opposite to legs (left arm forward when right leg forward)
  const leftShoulderLoc = sinP * armSwingAmp
  const rightShoulderLoc = -sinP * armSwingAmp

  // Elbows stay bent forward (-X) in run and swing naturally
  const leftElbowLoc = elbowBase - Math.max(0, sinP) * elbowPumpAmp
  const rightElbowLoc = elbowBase - Math.max(0, -sinP) * elbowPumpAmp

  // Double-frequency vertical stride bob (lowest at passing stance, highest at push-off)
  const strideBob = (0.5 - 0.5 * Math.cos(p * 2)) * bobAmp - hipSwingAmp * 0.045
  const targetPelvisY = THREE.MathUtils.lerp(idlePelvisY, PELVIS_BASE_Y + strideBob, m)

  // Blend joint transforms cleanly between idle and locomotion
  joints.pelvis.position.y = targetPelvisY
  joints.pelvis.rotation.y = sinP * pelvisTwistAmp * m
  joints.pelvis.rotation.z = cosP * THREE.MathUtils.lerp(0.015, 0.035, r) * m

  joints.torso.rotation.x = THREE.MathUtils.lerp(idleTorsoPitch, forwardLean, m)
  joints.torso.rotation.y = -sinP * pelvisTwistAmp * 1.15 * m
  joints.torso.scale.y = THREE.MathUtils.lerp(idleTorsoScaleY, 1, m)

  // Counter-tilt head slightly so student looks ahead even while leaning forward in a sprint
  joints.head.rotation.x = THREE.MathUtils.lerp(-breath * 0.012, -forwardLean * 0.68, m)
  joints.head.rotation.y = sinP * 0.04 * m

  // Lab coat lower panels follow thighs cleanly (forward + gentle flare) so legs never poke through
  const leftHipActual = THREE.MathUtils.lerp(0, leftHipLoc, m)
  const rightHipActual = THREE.MathUtils.lerp(0, rightHipLoc, m)
  const maxBackwardThigh = Math.max(leftHipActual, rightHipActual, 0)

  joints.coatLeftPanel.rotation.x =
    leftHipActual < 0 ? leftHipActual * 0.68 : leftHipActual * 0.5
  joints.coatRightPanel.rotation.x =
    rightHipActual < 0 ? rightHipActual * 0.68 : rightHipActual * 0.5
  joints.coatLeftPanel.rotation.z = -0.02 - Math.abs(leftHipActual) * 0.08 * m
  joints.coatRightPanel.rotation.z = 0.02 + Math.abs(rightHipActual) * 0.08 * m
  joints.coatBackPanel.rotation.x = (maxBackwardThigh * 0.68 + r * 0.06) * m

  // Backpack bounces slightly with vertical acceleration
  joints.backpack.position.y = 0.24 + (targetPelvisY - PELVIS_BASE_Y) * 0.35
  joints.backpack.rotation.x = THREE.MathUtils.lerp(0, -0.06, r) * m

  joints.leftHip.rotation.x = leftHipActual
  joints.rightHip.rotation.x = rightHipActual
  joints.leftKnee.rotation.x = THREE.MathUtils.lerp(0, leftKneeLoc, m)
  joints.rightKnee.rotation.x = THREE.MathUtils.lerp(0, rightKneeLoc, m)

  joints.leftShoulder.rotation.x = THREE.MathUtils.lerp(0, leftShoulderLoc, m)
  joints.rightShoulder.rotation.x = THREE.MathUtils.lerp(0, rightShoulderLoc, m)
  joints.leftShoulder.rotation.z = -THREE.MathUtils.lerp(idleShoulderZ, 0.09 + r * 0.05, m)
  joints.rightShoulder.rotation.z = THREE.MathUtils.lerp(idleShoulderZ, 0.09 + r * 0.05, m)

  joints.leftElbow.rotation.x = THREE.MathUtils.lerp(idleElbowX, leftElbowLoc, m)
  joints.rightElbow.rotation.x = THREE.MathUtils.lerp(idleElbowX, rightElbowLoc, m)

  state.bobOffset = targetPelvisY - PELVIS_BASE_Y

  let mode: MovementMode = 'idle'
  if (state.currentSpeed > WALK_SPEED + 0.8) {
    mode = 'run'
  } else if (state.currentSpeed > 0.15) {
    mode = 'walk'
  }

  return {
    mode,
    speedMps: state.currentSpeed,
    bobOffset: state.bobOffset
  }
}
