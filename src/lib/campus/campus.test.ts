import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import {
  computeStrideLength,
  createAnimationState,
  shortestAngleDelta,
  updateCharacterAnimation
} from './animation'
import {
  MIN_CAMERA_Y,
  createThirdPersonCamera,
  rotateThirdPersonCamera,
  updateThirdPersonCamera
} from './camera'
import { createStudentCharacter } from './character'
import { computeCameraRelativeMovement, speedFromJoystickMagnitude } from './controls'
import { CAMERA_DISTANCE, CAMERA_FOV, CAMERA_HEIGHT, RUN_SPEED, WALK_SPEED } from './types'

describe('campus student character', () => {
  it('builds a ~1.7m tall smooth low-poly student standing at y = 0 with adult proportions and lab coat', () => {
    const student = createStudentCharacter()
    student.joints.root.updateMatrixWorld(true)

    const box = new THREE.Box3().setFromObject(student.joints.root)
    const height = box.max.y - box.min.y

    expect(box.min.y).toBeCloseTo(0, 2)
    expect(height).toBeGreaterThanOrEqual(1.65)
    expect(height).toBeLessThanOrEqual(1.75)

    // Adult proportions: shoulders wider than hips, head ~1/6.5 of height
    const shoulderSpan = Math.abs(
      student.joints.rightShoulder.position.x - student.joints.leftShoulder.position.x
    )
    const hipSpan = Math.abs(student.joints.rightHip.position.x - student.joints.leftHip.position.x)
    expect(shoulderSpan).toBeGreaterThan(hipSpan * 1.8)

    const skull = student.joints.head.getObjectByName('head-skull')
    expect(skull).toBeDefined()
    const skullBox = new THREE.Box3().setFromObject(skull!)
    const skullHeight = skullBox.max.y - skullBox.min.y
    expect(height / skullHeight).toBeGreaterThan(6.1)
    expect(height / skullHeight).toBeLessThan(6.9)

    // Verify all required joints and lower lab coat panels exist in hierarchy
    expect(student.joints.leftShoulder.children).toContain(student.joints.leftElbow)
    expect(student.joints.rightShoulder.children).toContain(student.joints.rightElbow)
    expect(student.joints.leftHip.children).toContain(student.joints.leftKnee)
    expect(student.joints.rightHip.children).toContain(student.joints.rightKnee)
    expect(student.joints.torso.children).toContain(student.joints.backpack)
    expect(student.joints.torso.children).toContain(student.joints.head)
    expect(student.joints.pelvis.children).toContain(student.joints.coatLeftPanel)
    expect(student.joints.pelvis.children).toContain(student.joints.coatRightPanel)
    expect(student.joints.pelvis.children).toContain(student.joints.coatBackPanel)

    // Coat panels articulate with leg stride during sprint
    const state = createAnimationState(0)
    for (let i = 0; i < 45; i++) {
      updateCharacterAnimation(student.joints, state, 0, 1, RUN_SPEED, 0.025)
    }
    expect(
      Math.abs(student.joints.coatLeftPanel.rotation.x) +
        Math.abs(student.joints.coatRightPanel.rotation.x)
    ).toBeGreaterThan(0.1)
    expect(student.joints.coatBackPanel.rotation.x).toBeGreaterThan(0.05)

    student.dispose()
  })
})

describe('campus procedural animation', () => {
  it('blends smoothly between idle, walk (2.5 m/s), and run (6 m/s) with speed-tied stride rate', () => {
    const student = createStudentCharacter()
    const state = createAnimationState(0)

    // Idle breathing
    for (let i = 0; i < 20; i++) {
      updateCharacterAnimation(student.joints, state, 0, 0, 0, 0.03)
    }
    expect(state.currentSpeed).toBe(0)
    expect(student.joints.torso.rotation.x).toBeGreaterThan(-0.02)
    expect(student.joints.torso.rotation.x).toBeLessThan(0.05)

    // Walk at 2.5 m/s
    for (let i = 0; i < 40; i++) {
      updateCharacterAnimation(student.joints, state, 0, 1, WALK_SPEED, 0.025)
    }
    const walkPhaseDelta =
      ((WALK_SPEED / computeStrideLength(state.runBlend)) * Math.PI * 2 * 0.02) % (Math.PI * 2)
    const walkLean = student.joints.torso.rotation.x
    const walkElbow = Math.abs(student.joints.leftElbow.rotation.x)

    expect(state.currentSpeed).toBeCloseTo(WALK_SPEED, 1)
    expect(walkLean).toBeGreaterThan(0.01)
    expect(walkLean).toBeLessThan(0.12)

    // Run at 6 m/s: more forward lean, bent elbows, higher stride frequency
    for (let i = 0; i < 45; i++) {
      updateCharacterAnimation(student.joints, state, 0, 1, RUN_SPEED, 0.025)
    }
    const runPhaseDelta =
      ((RUN_SPEED / computeStrideLength(state.runBlend)) * Math.PI * 2 * 0.02) % (Math.PI * 2)
    const runLean = student.joints.torso.rotation.x
    const runElbow = Math.abs(student.joints.leftElbow.rotation.x)

    expect(state.currentSpeed).toBeCloseTo(RUN_SPEED, 1)
    expect(runLean).toBeGreaterThan(walkLean + 0.1)
    expect(runElbow).toBeGreaterThan(walkElbow + 0.5)
    expect(runPhaseDelta).toBeGreaterThan(walkPhaseDelta)

    student.dispose()
  })

  it('turns smoothly along shortest angular path', () => {
    const student = createStudentCharacter()
    const state = createAnimationState(0)

    updateCharacterAnimation(student.joints, state, 1, 0, WALK_SPEED, 0.02)
    // Should rotate gradually toward +PI/2, not snap instantly
    expect(state.facingYaw).toBeGreaterThan(0)
    expect(state.facingYaw).toBeLessThan(Math.PI / 2)

    expect(shortestAngleDelta(Math.PI * 0.9, -Math.PI * 0.9)).toBeCloseTo(Math.PI * 0.2, 4)

    student.dispose()
  })
})

describe('campus controls', () => {
  it('computes camera-relative movement directions accurately', () => {
    const forwardDefault = computeCameraRelativeMovement(0, 1, 0, WALK_SPEED)
    expect(forwardDefault.dirX).toBeCloseTo(0, 5)
    expect(forwardDefault.dirZ).toBeCloseTo(-1, 5)
    expect(forwardDefault.speed).toBe(WALK_SPEED)

    const rotatedRight = computeCameraRelativeMovement(1, 0, Math.PI / 2, RUN_SPEED)
    expect(rotatedRight.dirX).toBeCloseTo(0, 5)
    expect(rotatedRight.dirZ).toBeCloseTo(-1, 5)
    expect(rotatedRight.speed).toBe(RUN_SPEED)
  })

  it('maps small joystick push to walk and full push to run', () => {
    expect(speedFromJoystickMagnitude(0.05)).toBe(0)
    expect(speedFromJoystickMagnitude(0.4)).toBe(WALK_SPEED)
    expect(speedFromJoystickMagnitude(1.0)).toBe(RUN_SPEED)
  })
})

describe('campus third-person camera', () => {
  it('positions camera ~6m behind and 3m up with FOV 60 and never below ground', () => {
    const camState = createThirdPersonCamera(16 / 9, 0)
    expect(camState.camera.fov).toBe(CAMERA_FOV)
    expect(camState.camera.position.z).toBeCloseTo(CAMERA_DISTANCE, 2)
    expect(camState.camera.position.y).toBeCloseTo(CAMERA_HEIGHT, 2)

    // Extreme downward pitch drag must clamp above ground
    rotateThirdPersonCamera(camState, 0, -10)
    updateThirdPersonCamera(camState, 4, -8, 0.05)
    expect(camState.camera.position.y).toBeGreaterThanOrEqual(MIN_CAMERA_Y)
    expect(camState.camera.position.y).toBeGreaterThan(0)
  })
})
