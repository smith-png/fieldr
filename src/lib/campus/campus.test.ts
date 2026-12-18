import fs from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import {
  IDLE_CLIP_NAME,
  SPRINT_CLIP_NAME,
  WALK_CLIP_NAME,
  CROSSFADE_DURATION,
  computePlaybackScale,
  createCharacterAnimationController,
  relaxFingerAnimationClips,
  shortestAngleDelta,
  updateCharacterAnimation,
} from './animation'
import {
  MIN_CAMERA_Y,
  createThirdPersonCamera,
  rotateThirdPersonCamera,
  updateThirdPersonCamera,
} from './camera'
import {
  EXISTING_CAMPUS_TEXTURES,
  buildLooseTshirtGeometry,
  buildSkinnedBackpackGroup,
  buildSneakerPairSkinnedGeometry,
  buildStraightJeansGeometry,
  clipSkinBodyUnderClothes,
  classifyBoneToZone,
  sanitizeCampusGltfJson,
  slimStudentBodyGeometry,
  type RawGltfJson,
} from './character'
import {
  computeCameraRelativeMovement,
  speedFromJoystickMagnitude,
} from './controls'
import {
  CAMERA_DISTANCE,
  CAMERA_FOV,
  CAMERA_HEIGHT,
  CHARACTER_HEIGHT,
  RUN_SPEED,
  WALK_SPEED,
} from './types'

function loadRealRigMesh(): {
  geometry: THREE.BufferGeometry
  boneNames: string[]
  skeleton: THREE.Skeleton
} {
  const modelsDir = path.resolve(process.cwd(), 'public/models/campus')
  const gltf = JSON.parse(
    fs.readFileSync(
      path.join(modelsDir, 'Superhero_Male_FullBody.gltf'),
      'utf8',
    ),
  ) as {
    accessors: Array<{
      bufferView: number
      byteOffset?: number
      componentType: number
      count: number
      type: string
    }>
    bufferViews: Array<{ byteOffset?: number }>
    nodes: Array<{
      name?: string
      translation?: number[]
      rotation?: number[]
      scale?: number[]
    }>
    skins: Array<{ joints: number[]; inverseBindMatrices: number }>
    meshes: Array<{
      primitives: Array<{
        indices: number
        attributes: {
          POSITION: number
          TEXCOORD_0: number
          JOINTS_0: number
          WEIGHTS_0: number
        }
      }>
    }>
  }
  const bin = fs.readFileSync(
    path.join(modelsDir, 'Superhero_Male_FullBody.bin'),
  )

  const getAcc = (idx: number) => {
    const acc = gltf.accessors[idx]
    const bv = gltf.bufferViews[acc.bufferView]
    const offset = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0)
    const compCount =
      { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[acc.type] ?? 1
    if (acc.componentType === 5126) {
      return new Float32Array(
        bin.buffer,
        bin.byteOffset + offset,
        acc.count * compCount,
      )
    }
    if (acc.componentType === 5123) {
      return new Uint16Array(
        bin.buffer,
        bin.byteOffset + offset,
        acc.count * compCount,
      )
    }
    if (acc.componentType === 5125) {
      return new Uint32Array(
        bin.buffer,
        bin.byteOffset + offset,
        acc.count * compCount,
      )
    }
    return new Uint8Array(
      bin.buffer,
      bin.byteOffset + offset,
      acc.count * compCount,
    )
  }

  const skin = gltf.skins[0]
  const boneNames = skin.joints.map((j) => gltf.nodes[j].name ?? '')
  const bones = skin.joints.map((j) => {
    const n = gltf.nodes[j]
    const b = new THREE.Bone()
    b.name = n.name ?? ''
    if (n.translation)
      b.position.set(n.translation[0], n.translation[1], n.translation[2])
    if (n.rotation)
      b.quaternion.set(
        n.rotation[0],
        n.rotation[1],
        n.rotation[2],
        n.rotation[3],
      )
    if (n.scale) b.scale.set(n.scale[0], n.scale[1], n.scale[2])
    return b
  })
  const skeleton = new THREE.Skeleton(bones)

  const prim = gltf.meshes[2].primitives[0]
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(getAcc(prim.attributes.POSITION), 3),
  )
  geometry.setAttribute(
    'uv',
    new THREE.BufferAttribute(getAcc(prim.attributes.TEXCOORD_0), 2),
  )
  geometry.setAttribute(
    'skinIndex',
    new THREE.BufferAttribute(getAcc(prim.attributes.JOINTS_0), 4),
  )
  geometry.setAttribute(
    'skinWeight',
    new THREE.BufferAttribute(getAcc(prim.attributes.WEIGHTS_0), 4),
  )
  geometry.setIndex(new THREE.BufferAttribute(getAcc(prim.indices), 1))

  return { geometry, boneNames, skeleton }
}

describe('campus rigged character assets, slim build, and separate garments', () => {
  it('sanitizes body and hair glTF JSONs to remove missing normal/roughness maps and keep existing textures', () => {
    const modelsDir = path.resolve(process.cwd(), 'public/models/campus')
    for (const file of [
      'Superhero_Male_FullBody.gltf',
      'Hair_SimpleParted.gltf',
    ]) {
      const raw = JSON.parse(
        fs.readFileSync(path.join(modelsDir, file), 'utf8'),
      ) as RawGltfJson
      const sanitized = sanitizeCampusGltfJson(raw)

      for (const mat of sanitized.materials ?? []) {
        expect(mat.normalTexture).toBeUndefined()
        expect(
          mat.pbrMetallicRoughness?.metallicRoughnessTexture,
        ).toBeUndefined()
        expect(mat.pbrMetallicRoughness?.metallicFactor).toBe(0)
      }
      for (const img of sanitized.images ?? []) {
        expect(EXISTING_CAMPUS_TEXTURES.has(img.uri ?? '')).toBe(true)
        expect(fs.existsSync(path.join(modelsDir, img.uri ?? ''))).toBe(true)
      }
    }
  })

  it('slims chest/shoulders/arms/thighs and builds separate loose garments with hidden under-body skin', () => {
    expect(classifyBoneToZone('Head')).toBe('skin')
    expect(classifyBoneToZone('spine_03')).toBe('tshirt')
    expect(classifyBoneToZone('thigh_l')).toBe('jeans')
    expect(classifyBoneToZone('foot_l')).toBe('sneakers')

    const { geometry, boneNames, skeleton } = loadRealRigMesh()
    geometry.computeBoundingBox()
    const rawHeight = geometry.boundingBox!.max.y - geometry.boundingBox!.min.y
    const modelScale = CHARACTER_HEIGHT / rawHeight

    const slimGeo = slimStudentBodyGeometry(geometry, boneNames)

    // Verify chest protrusion was genuinely reduced vs heroic raw mesh
    const maxFrontZ = (g: THREE.BufferGeometry) => {
      const p = g.getAttribute('position') as THREE.BufferAttribute
      let best = -9
      for (let v = 0; v < p.count; v++) {
        if (
          Math.abs(p.getX(v)) < 0.14 &&
          p.getY(v) > 1.25 &&
          p.getY(v) < 1.44
        ) {
          best = Math.max(best, p.getZ(v))
        }
      }
      return best
    }
    expect(maxFrontZ(slimGeo)).toBeLessThan(maxFrontZ(geometry) - 0.018)

    // Verify separate loose garments and clean straight boundaries
    const tshirtGeo = buildLooseTshirtGeometry(slimGeo)
    const jeansGeo = buildStraightJeansGeometry(slimGeo)
    const skinGeo = clipSkinBodyUnderClothes(slimGeo)
    const sneakersGeo = buildSneakerPairSkinnedGeometry(boneNames)

    tshirtGeo.computeBoundingBox()
    jeansGeo.computeBoundingBox()
    sneakersGeo.computeBoundingBox()

    expect(tshirtGeo.groups.length).toBe(2)
    expect(jeansGeo.groups.length).toBe(2)
    expect(sneakersGeo.groups.length).toBe(3)

    // T-shirt hem (0.975) hangs cleanly over jeans waistband (1.045)
    expect(tshirtGeo.boundingBox!.min.y).toBeCloseTo(0.975, 2)
    expect(jeansGeo.boundingBox!.max.y).toBeCloseTo(1.045, 2)
    expect(jeansGeo.boundingBox!.min.y).toBeCloseTo(0.08, 2)

    // Body surface under torso & legs is removed so nothing pokes through while running
    const skinPos = skinGeo.getAttribute('position') as THREE.BufferAttribute
    let torsoOrLegSkinVerts = 0
    for (let v = 0; v < skinPos.count; v++) {
      const x = skinPos.getX(v)
      const y = skinPos.getY(v)
      if (
        (y > 1.0 && y < 1.38 && Math.abs(x) < 0.25) ||
        (y > 0.12 && y < 0.96)
      ) {
        torsoOrLegSkinVerts++
      }
    }
    expect(torsoOrLegSkinVerts).toBe(0)

    // Backpack scales to ~40 cm tall x 30 cm wide with two front shoulder straps
    const extraGeos: THREE.BufferGeometry[] = []
    const extraMats: THREE.Material[] = []
    const backpack = buildSkinnedBackpackGroup(
      tshirtGeo,
      boneNames,
      skeleton,
      new THREE.Matrix4(),
      modelScale,
      extraGeos,
      extraMats,
    )
    expect(backpack.getObjectByName('backpack-strap-l')).toBeDefined()
    expect(backpack.getObjectByName('backpack-strap-r')).toBeDefined()
    const mainPack = backpack.getObjectByName('backpack-main') as THREE.Mesh
    mainPack.geometry.computeBoundingBox()
    const packSize = new THREE.Vector3()
    mainPack.geometry.boundingBox!.getSize(packSize)
    expect(packSize.y * modelScale).toBeCloseTo(0.4, 2)
    expect(packSize.x * modelScale).toBeCloseTo(0.3, 2)

    geometry.dispose()
    slimGeo.dispose()
    tshirtGeo.dispose()
    jeansGeo.dispose()
    skinGeo.dispose()
    sneakersGeo.dispose()
    extraGeos.forEach((g) => g.dispose())
    extraMats.forEach((m) => m.dispose())
  })
})

describe('campus AnimationMixer locomotion and relaxed hands', () => {
  it('relaxes clenched fist keyframes into slightly curled fingers and strips root motion', () => {
    const { skeleton } = loadRealRigMesh()
    const fistQuat = new THREE.Quaternion(0.623, 0, 0, 0.782).normalize()
    const rawClip = new THREE.AnimationClip(IDLE_CLIP_NAME, 1, [
      new THREE.QuaternionKeyframeTrack(
        'index_02_l.quaternion',
        [0, 1],
        [
          fistQuat.x,
          fistQuat.y,
          fistQuat.z,
          fistQuat.w,
          fistQuat.x,
          fistQuat.y,
          fistQuat.z,
          fistQuat.w,
        ],
      ),
      new THREE.VectorKeyframeTrack(
        'root.position',
        [0, 1],
        [0, 0, 0, 0, 0, 1],
      ),
    ])

    const [relaxed] = relaxFingerAnimationClips([rawClip], skeleton)
    expect(relaxed.tracks.some((t) => t.name.startsWith('root.position'))).toBe(
      false,
    )

    const fingerTrack = relaxed.tracks.find(
      (t) => t.name === 'index_02_l.quaternion',
    )!
    const relaxedQ = new THREE.Quaternion(
      fingerTrack.values[0],
      fingerTrack.values[1],
      fingerTrack.values[2],
      fingerTrack.values[3],
    )
    const curlDeg =
      (2 * Math.acos(Math.min(1, Math.abs(relaxedQ.w))) * 180) / Math.PI
    expect(curlDeg).toBeGreaterThan(8)
    expect(curlDeg).toBeLessThan(35)
  })

  it('crossfades Idle_Loop, Walk_Loop (2.5 m/s), and Sprint_Loop (6 m/s) over ~0.2s and scales playback speed', () => {
    const dummyBone = new THREE.Bone()
    dummyBone.name = 'pelvis'
    const dummyRoot = new THREE.Group()
    dummyRoot.add(dummyBone)
    const playerRoot = new THREE.Group()
    playerRoot.add(dummyRoot)

    const makeClip = (name: string, duration: number) =>
      new THREE.AnimationClip(name, duration, [
        new THREE.QuaternionKeyframeTrack(
          'pelvis.quaternion',
          [0, duration],
          [0, 0, 0, 1, 0, 0, 0, 1],
        ),
      ])

    const clips = [
      makeClip(IDLE_CLIP_NAME, 2.5),
      makeClip(WALK_CLIP_NAME, 1.3333),
      makeClip(SPRINT_CLIP_NAME, 0.6667),
    ]

    const ctrl = createCharacterAnimationController(dummyRoot, clips, 0.92, 0)
    expect(ctrl.weights.idle).toBe(1)
    expect(ctrl.weights.walk).toBe(0)
    expect(ctrl.weights.run).toBe(0)

    // Crossfade toward walk over 0.2s and ramp speed to 2.5 m/s
    for (let i = 0; i < 24; i++) {
      updateCharacterAnimation(
        playerRoot,
        ctrl,
        0,
        1,
        WALK_SPEED,
        CROSSFADE_DURATION / 8,
      )
    }
    expect(ctrl.weights.walk).toBeCloseTo(1, 3)
    expect(ctrl.weights.idle).toBeCloseTo(0, 3)
    expect(ctrl.currentSpeed).toBeCloseTo(WALK_SPEED, 1)
    const walkScale = ctrl.actions.walk.getEffectiveTimeScale()

    // Crossfade toward run (6 m/s)
    for (let i = 0; i < 24; i++) {
      updateCharacterAnimation(playerRoot, ctrl, 0, 1, RUN_SPEED, 0.025)
    }
    expect(ctrl.weights.run).toBeCloseTo(1, 3)
    expect(ctrl.currentSpeed).toBeCloseTo(RUN_SPEED, 1)
    const runScale = ctrl.actions.run.getEffectiveTimeScale()

    expect(computePlaybackScale(WALK_SPEED, ctrl.walkBaseSpeed)).toBeCloseTo(
      walkScale,
      1,
    )
    expect(runScale).toBeGreaterThan(1)
    // Root motion must remain zero (code-driven movement only)
    expect(playerRoot.position.length()).toBe(0)

    ctrl.dispose()
  })

  it('turns smoothly along shortest angular path', () => {
    const dummyBone = new THREE.Bone()
    dummyBone.name = 'pelvis'
    const dummyRoot = new THREE.Group()
    dummyRoot.add(dummyBone)
    const playerRoot = new THREE.Group()
    playerRoot.add(dummyRoot)
    const makeClip = (name: string, duration: number) =>
      new THREE.AnimationClip(name, duration, [
        new THREE.QuaternionKeyframeTrack(
          'pelvis.quaternion',
          [0, duration],
          [0, 0, 0, 1, 0, 0, 0, 1],
        ),
      ])
    const ctrl = createCharacterAnimationController(
      dummyRoot,
      [
        makeClip(IDLE_CLIP_NAME, 2.5),
        makeClip(WALK_CLIP_NAME, 1.3333),
        makeClip(SPRINT_CLIP_NAME, 0.6667),
      ],
      0.92,
      0,
    )

    updateCharacterAnimation(playerRoot, ctrl, 1, 0, WALK_SPEED, 0.02)
    expect(ctrl.facingYaw).toBeGreaterThan(0)
    expect(ctrl.facingYaw).toBeLessThan(Math.PI / 2)
    expect(shortestAngleDelta(Math.PI * 0.9, -Math.PI * 0.9)).toBeCloseTo(
      Math.PI * 0.2,
      4,
    )

    ctrl.dispose()
  })
})

describe('campus controls', () => {
  it('computes camera-relative movement directions accurately', () => {
    const forwardDefault = computeCameraRelativeMovement(0, 1, 0, WALK_SPEED)
    expect(forwardDefault.dirX).toBeCloseTo(0, 5)
    expect(forwardDefault.dirZ).toBeCloseTo(-1, 5)
    expect(forwardDefault.speed).toBe(WALK_SPEED)

    const rotatedRight = computeCameraRelativeMovement(
      1,
      0,
      Math.PI / 2,
      RUN_SPEED,
    )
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
