import * as THREE from 'three'
import { CAMERA_DISTANCE, CAMERA_FOV, CAMERA_HEIGHT } from './types'

const TARGET_HEIGHT = 1.35
const VERTICAL_OFFSET = CAMERA_HEIGHT - TARGET_HEIGHT
const ORBIT_RADIUS = Math.hypot(CAMERA_DISTANCE, VERTICAL_OFFSET)
export const DEFAULT_CAMERA_PITCH = Math.atan2(VERTICAL_OFFSET, CAMERA_DISTANCE)
export const MIN_CAMERA_PITCH = -0.1
export const MAX_CAMERA_PITCH = 1.05
export const MIN_CAMERA_Y = 0.45

export interface ThirdPersonCameraState {
  camera: THREE.PerspectiveCamera
  yaw: number
  pitch: number
  followPos: THREE.Vector3
  lookTarget: THREE.Vector3
}

export function createThirdPersonCamera(aspect: number, initialYaw = 0): ThirdPersonCameraState {
  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, aspect, 0.1, 260)
  const state: ThirdPersonCameraState = {
    camera,
    yaw: initialYaw,
    pitch: DEFAULT_CAMERA_PITCH,
    followPos: new THREE.Vector3(),
    lookTarget: new THREE.Vector3(0, TARGET_HEIGHT, 0)
  }
  snapCameraToTarget(state, 0, 0)
  return state
}

export function rotateThirdPersonCamera(
  state: ThirdPersonCameraState,
  deltaYaw: number,
  deltaPitch: number
): void {
  state.yaw += deltaYaw
  state.pitch = THREE.MathUtils.clamp(state.pitch + deltaPitch, MIN_CAMERA_PITCH, MAX_CAMERA_PITCH)
}

export function snapCameraToTarget(
  state: ThirdPersonCameraState,
  targetX: number,
  targetZ: number
): void {
  state.followPos.set(targetX, 0, targetZ)
  applyCameraTransform(state)
}

export function updateThirdPersonCamera(
  state: ThirdPersonCameraState,
  targetX: number,
  targetZ: number,
  dt: number
): void {
  const safeDt = Math.max(0, Math.min(dt, 0.05))
  const alpha = 1 - Math.exp(-10 * safeDt)
  state.followPos.x = THREE.MathUtils.lerp(state.followPos.x, targetX, alpha)
  state.followPos.z = THREE.MathUtils.lerp(state.followPos.z, targetZ, alpha)
  applyCameraTransform(state)
}

function applyCameraTransform(state: ThirdPersonCameraState): void {
  const horiz = Math.cos(state.pitch) * ORBIT_RADIUS
  const vert = Math.sin(state.pitch) * ORBIT_RADIUS

  const lookY = state.followPos.y + TARGET_HEIGHT
  state.lookTarget.set(state.followPos.x, lookY, state.followPos.z)

  const camX = state.followPos.x + Math.sin(state.yaw) * horiz
  const camZ = state.followPos.z + Math.cos(state.yaw) * horiz
  const camY = Math.max(MIN_CAMERA_Y, lookY + vert)

  state.camera.position.set(camX, camY, camZ)
  state.camera.lookAt(state.lookTarget)
}
