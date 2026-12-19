import { RUN_SPEED, WALK_SPEED } from './types'

export interface MovementIntent {
  dirX: number
  dirZ: number
  speed: number
}

export interface CameraRotationDelta {
  deltaYaw: number
  deltaPitch: number
}

const KEY_CODES = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ShiftLeft',
  'ShiftRight'
])

const JOYSTICK_DEADZONE = 0.12
const JOYSTICK_RUN_THRESHOLD = 0.72
const JOYSTICK_FULL_RUN = 0.94

const MOUSE_SENSITIVITY = 0.0055
const TOUCH_SENSITIVITY = 0.0065

export function computeCameraRelativeMovement(
  localX: number,
  localY: number,
  cameraYaw: number,
  targetSpeed: number
): MovementIntent {
  const len = Math.hypot(localX, localY)
  if (len < 1e-4 || targetSpeed <= 0) {
    return { dirX: 0, dirZ: 0, speed: 0 }
  }

  const nx = localX / len
  const ny = localY / len

  // Camera forward on XZ plane is (-sin(yaw), -cos(yaw)); right is (cos(yaw), -sin(yaw))
  const sinY = Math.sin(cameraYaw)
  const cosY = Math.cos(cameraYaw)

  const dirX = -sinY * ny + cosY * nx
  const dirZ = -cosY * ny - sinY * nx

  return { dirX, dirZ, speed: targetSpeed }
}

export function speedFromJoystickMagnitude(magnitude: number): number {
  const mag = Math.max(0, Math.min(1, magnitude))
  if (mag < JOYSTICK_DEADZONE) return 0
  if (mag < JOYSTICK_RUN_THRESHOLD) return WALK_SPEED
  const t = Math.max(0, Math.min(1, (mag - JOYSTICK_RUN_THRESHOLD) / (JOYSTICK_FULL_RUN - JOYSTICK_RUN_THRESHOLD)))
  return WALK_SPEED + (RUN_SPEED - WALK_SPEED) * t
}

export class CampusControls {
  private keys = new Set<string>()
  private joyX = 0
  private joyY = 0
  private joyActive = false

  private dragPointerId: number | null = null
  private dragPointerType = 'mouse'
  private lastDragX = 0
  private lastDragY = 0
  private pendingYaw = 0
  private pendingPitch = 0
  private lookElement: HTMLElement | null = null

  private onKeyDown = (e: KeyboardEvent) => {
    if (!KEY_CODES.has(e.code)) return
    const target = e.target as HTMLElement | null
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
      return
    }
    e.preventDefault()
    this.keys.add(e.code)
  }

  private onKeyUp = (e: KeyboardEvent) => {
    if (!KEY_CODES.has(e.code)) return
    this.keys.delete(e.code)
  }

  private onWindowBlur = () => {
    this.keys.clear()
    this.dragPointerId = null
  }

  private onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return
    if (this.dragPointerId !== null) return

    this.dragPointerId = e.pointerId
    this.dragPointerType = e.pointerType
    this.lastDragX = e.clientX
    this.lastDragY = e.clientY

    try {
      this.lookElement?.setPointerCapture(e.pointerId)
    } catch {
      /* ignore synthetic pointer capture failures */
    }
  }

  private onPointerMove = (e: PointerEvent) => {
    if (this.dragPointerId !== e.pointerId) return
    const dx = e.clientX - this.lastDragX
    const dy = e.clientY - this.lastDragY
    this.lastDragX = e.clientX
    this.lastDragY = e.clientY

    const sens = this.dragPointerType === 'touch' ? TOUCH_SENSITIVITY : MOUSE_SENSITIVITY
    this.pendingYaw -= dx * sens
    this.pendingPitch += dy * sens
  }

  private onPointerEnd = (e: PointerEvent) => {
    if (this.dragPointerId !== e.pointerId) return
    try {
      if (this.lookElement?.hasPointerCapture?.(e.pointerId)) {
        this.lookElement.releasePointerCapture(e.pointerId)
      }
    } catch {
      /* ignore */
    }
    this.dragPointerId = null
  }

  attach(lookElement: HTMLElement): void {
    this.lookElement = lookElement
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.onWindowBlur)

    lookElement.addEventListener('pointerdown', this.onPointerDown)
    lookElement.addEventListener('pointermove', this.onPointerMove)
    lookElement.addEventListener('pointerup', this.onPointerEnd)
    lookElement.addEventListener('pointercancel', this.onPointerEnd)
  }

  detach(): void {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onWindowBlur)

    if (this.lookElement) {
      this.lookElement.removeEventListener('pointerdown', this.onPointerDown)
      this.lookElement.removeEventListener('pointermove', this.onPointerMove)
      this.lookElement.removeEventListener('pointerup', this.onPointerEnd)
      this.lookElement.removeEventListener('pointercancel', this.onPointerEnd)
      this.lookElement = null
    }
    this.keys.clear()
    this.dragPointerId = null
  }

  setJoystick(x: number, y: number, active: boolean): void {
    this.joyActive = active
    this.joyX = active ? x : 0
    this.joyY = active ? y : 0
  }

  clearInputs(): void {
    this.keys.clear()
    this.joyActive = false
    this.joyX = 0
    this.joyY = 0
    this.dragPointerId = null
    this.pendingYaw = 0
    this.pendingPitch = 0
  }

  consumeCameraDelta(): CameraRotationDelta {
    const deltaYaw = this.pendingYaw
    const deltaPitch = this.pendingPitch
    this.pendingYaw = 0
    this.pendingPitch = 0
    return { deltaYaw, deltaPitch }
  }

  getMovementIntent(cameraYaw: number): MovementIntent {
    const keyRight = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0)
    const keyForward = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0)

    if (keyRight !== 0 || keyForward !== 0) {
      const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')
      return computeCameraRelativeMovement(keyRight, keyForward, cameraYaw, sprint ? RUN_SPEED : WALK_SPEED)
    }

    if (this.joyActive) {
      const mag = Math.hypot(this.joyX, this.joyY)
      const speed = speedFromJoystickMagnitude(mag)
      return computeCameraRelativeMovement(this.joyX, this.joyY, cameraYaw, speed)
    }

    return { dirX: 0, dirZ: 0, speed: 0 }
  }
}
