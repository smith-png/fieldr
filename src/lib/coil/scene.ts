import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  createGrassTexture,
  createNameLabelTexture,
  createSnakeScaleTexture,
  createStoneTexture,
  createWallMasonryTexture,
  createWaterTexture
} from './textures'
import {
  ARENA_RADIUS,
  FOUNTAIN_RADIUS,
  MAX_FRUIT_COUNT,
  PATH_INNER_RADIUS,
  SNAKE_PALETTES,
  type FruitItem,
  type FruitKind,
  type SnakeRenderPose
} from './types'

export type QualityTier = 'high' | 'medium' | 'low'

const MAX_BODY_RINGS = 76
const RADIAL_SEGS = 10
const VERTS_PER_RING = RADIAL_SEGS + 1
const TOTAL_BODY_VERTS = (MAX_BODY_RINGS + 1) * VERTS_PER_RING
const WATER_DROP_COUNT = 28

const _dummy = new THREE.Object3D()
const _color = new THREE.Color()
const _vA = new THREE.Vector3()
const _vB = new THREE.Vector3()
const _tangent = new THREE.Vector3()
const _side = new THREE.Vector3()
const _normal = new THREE.Vector3()

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    if (!gl) return true
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER
    const gpu = String(gl.getParameter(param))
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu)
  } catch {
    return false
  }
}

function colorizeGeometry(
  geo: THREE.BufferGeometry,
  hex: number
): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone()
  geo.dispose()
  const pos = nonIndexed.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const c = new THREE.Color(hex)
  for (let i = 0; i < pos.count; i += 1) {
    colors[i * 3] = c.r
    colors[i * 3 + 1] = c.g
    colors[i * 3 + 2] = c.b
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  nonIndexed.computeVertexNormals()
  return nonIndexed
}

function buildFruitGeometry(kind: FruitKind): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []

  if (kind === 'apple') {
    const body = new THREE.SphereGeometry(0.42, 14, 10)
    body.scale(1, 0.92, 1)
    body.translate(0, 0.39, 0)
    parts.push(colorizeGeometry(body, 0xc9382b))

    const stem = new THREE.CylinderGeometry(0.035, 0.045, 0.22, 6)
    stem.rotateZ(0.18)
    stem.translate(0.02, 0.82, 0)
    parts.push(colorizeGeometry(stem, 0x5c3e24))

    const leaf = new THREE.SphereGeometry(0.12, 8, 6)
    leaf.scale(1.4, 0.35, 0.7)
    leaf.rotateZ(-0.45)
    leaf.translate(0.14, 0.84, 0)
    parts.push(colorizeGeometry(leaf, 0x4f7f3a))
  } else if (kind === 'orange') {
    const body = new THREE.SphereGeometry(0.45, 14, 10)
    body.scale(1.04, 0.94, 1.04)
    body.translate(0, 0.42, 0)
    parts.push(colorizeGeometry(body, 0xe07b1e))

    const calyx = new THREE.CylinderGeometry(0.07, 0.03, 0.06, 6)
    calyx.translate(0, 0.85, 0)
    parts.push(colorizeGeometry(calyx, 0x3f6e2d))

    const leaf = new THREE.SphereGeometry(0.11, 8, 6)
    leaf.scale(1.3, 0.3, 0.65)
    leaf.rotateZ(-0.3)
    leaf.translate(0.12, 0.87, 0)
    parts.push(colorizeGeometry(leaf, 0x4d7e38))
  } else if (kind === 'plum') {
    const body = new THREE.SphereGeometry(0.4, 14, 10)
    body.scale(0.92, 1.08, 0.92)
    body.translate(0, 0.44, 0)
    parts.push(colorizeGeometry(body, 0x6b2f6c))

    const stem = new THREE.CylinderGeometry(0.03, 0.035, 0.18, 6)
    stem.rotateZ(-0.14)
    stem.translate(-0.02, 0.9, 0)
    parts.push(colorizeGeometry(stem, 0x5c4028))
  } else {
    const berryA = new THREE.SphereGeometry(0.24, 12, 8)
    berryA.translate(-0.16, 0.25, 0.05)
    parts.push(colorizeGeometry(berryA, 0xa81f2c))

    const berryB = new THREE.SphereGeometry(0.23, 12, 8)
    berryB.translate(0.16, 0.24, -0.05)
    parts.push(colorizeGeometry(berryB, 0xbe2634))

    const stemA = new THREE.CylinderGeometry(0.022, 0.026, 0.48, 6)
    stemA.rotateZ(-0.34)
    stemA.translate(-0.08, 0.62, 0.02)
    parts.push(colorizeGeometry(stemA, 0x4d7436))

    const stemB = new THREE.CylinderGeometry(0.022, 0.026, 0.48, 6)
    stemB.rotateZ(0.34)
    stemB.translate(0.08, 0.62, -0.02)
    parts.push(colorizeGeometry(stemB, 0x4d7436))
  }

  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  return merged
}

function buildGrassTuftGeometry(): THREE.BufferGeometry {
  const blades: THREE.BufferGeometry[] = []
  const configs = [
    { rotY: 0, tilt: 0.24, h: 0.56, w: 0.09, offsetX: 0 },
    { rotY: 2.1, tilt: 0.3, h: 0.48, w: 0.08, offsetX: 0.06 },
    { rotY: 4.2, tilt: 0.26, h: 0.44, w: 0.08, offsetX: -0.06 }
  ]

  for (const cfg of configs) {
    const blade = new THREE.ConeGeometry(cfg.w, cfg.h, 3, 1)
    blade.translate(0, cfg.h * 0.5, 0)
    blade.rotateZ(cfg.tilt)
    blade.rotateY(cfg.rotY)
    blade.translate(cfg.offsetX, 0, 0)
    blades.push(blade.index ? blade.toNonIndexed() : blade)
  }

  const merged = mergeGeometries(blades, false)
  for (const b of blades) b.dispose()
  return merged
}

function createBodyTubeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry()
  const positions = new Float32Array(TOTAL_BODY_VERTS * 3)
  const normals = new Float32Array(TOTAL_BODY_VERTS * 3)
  const uvs = new Float32Array(TOTAL_BODY_VERTS * 2)

  const posAttr = new THREE.BufferAttribute(positions, 3)
  posAttr.setUsage(THREE.DynamicDrawUsage)
  const normAttr = new THREE.BufferAttribute(normals, 3)
  normAttr.setUsage(THREE.DynamicDrawUsage)
  const uvAttr = new THREE.BufferAttribute(uvs, 2)
  uvAttr.setUsage(THREE.DynamicDrawUsage)

  geo.setAttribute('position', posAttr)
  geo.setAttribute('normal', normAttr)
  geo.setAttribute('uv', uvAttr)

  const indices: number[] = []
  for (let r = 0; r < MAX_BODY_RINGS; r += 1) {
    const rowA = r * VERTS_PER_RING
    const rowB = (r + 1) * VERTS_PER_RING
    for (let s = 0; s < RADIAL_SEGS; s += 1) {
      const a = rowA + s
      const b = rowB + s
      const c = rowB + s + 1
      const d = rowA + s + 1
      indices.push(a, b, d)
      indices.push(b, c, d)
    }
  }
  geo.setIndex(indices)
  geo.setDrawRange(0, 0)
  return geo
}

interface SnakeVisual {
  id: string
  colorIndex: number
  root: THREE.Group
  bodyMesh: THREE.Mesh
  bodyGeo: THREE.BufferGeometry
  headGroup: THREE.Group
  nameSprite: THREE.Sprite
  nameTexture: THREE.CanvasTexture
  nameText: string
  bodyMat: THREE.MeshPhysicalMaterial
}

export class CoilScene {
  private container: HTMLElement
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(45, 1, 0.5, 280)
  private canvas: HTMLCanvasElement
  private ro: ResizeObserver
  private isSoftwareGl: boolean

  private envTex: THREE.Texture | null = null
  private textures: THREE.Texture[] = []
  private materials: THREE.Material[] = []
  private geometries: THREE.BufferGeometry[] = []

  private dirLight: THREE.DirectionalLight
  private fruitMeshes: Record<FruitKind, THREE.InstancedMesh>
  private grassMesh: THREE.InstancedMesh | null = null
  private totalGrassCount = 0
  private waterMesh: THREE.Mesh | null = null
  private waterTex: THREE.CanvasTexture | null = null
  private rippleRings: THREE.Mesh[] = []
  private dropMesh: THREE.InstancedMesh | null = null

  private snakeMatTemplates: THREE.MeshPhysicalMaterial[] = []
  private headMaterials: {
    body: THREE.MeshPhysicalMaterial[]
    belly: THREE.MeshStandardMaterial[]
    sclera: THREE.MeshStandardMaterial
    pupil: THREE.MeshStandardMaterial
  }
  private snakes = new Map<string, SnakeVisual>()

  private quality: QualityTier = 'high'
  private reducedMotion = false
  private mq: MediaQueryList | null = null
  private onMqChange = () => {
    this.reducedMotion = Boolean(this.mq?.matches)
    if (this.reducedMotion) {
      this.camera.fov = 45
      this.camera.updateProjectionMatrix()
    }
  }
  private onQualityChange?: (tier: QualityTier) => void

  // Smooth spring camera state
  private camTargetX = 0
  private camTargetZ = 22
  private camVelX = 0
  private camVelZ = 0
  private camZoom = 1
  private camZoomVel = 0
  private camFov = 45

  // Frame rate monitor for auto quality degradation
  private fpsSamples: number[] = []
  private lowFpsDuration = 0
  private disposed = false

  // Reusable Catmull-Rom curve for snake spline evaluation
  private curvePointsPool: THREE.Vector3[] = []
  private curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 1)
  ])

  constructor(
    container: HTMLElement,
    options: { onQualityChange?: (tier: QualityTier) => void } = {}
  ) {
    this.container = container
    this.onQualityChange = options.onQualityChange
    this.isSoftwareGl = detectSoftwareGl()

    this.mq = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null
    this.reducedMotion = Boolean(this.mq?.matches)
    this.mq?.addEventListener?.('change', this.onMqChange)

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance'
    })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
    )
    this.renderer.shadowMap.enabled = !this.isSoftwareGl
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap

    this.canvas = this.renderer.domElement
    this.canvas.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none;'
    this.container.appendChild(this.canvas)

    // Warm late-afternoon haze & sky
    const hazeColor = 0xe3d4b9
    this.scene.background = new THREE.Color(hazeColor)
    this.scene.fog = new THREE.FogExp2(hazeColor, 0.0068)

    const pmrem = new THREE.PMREMGenerator(this.renderer)
    const room = new RoomEnvironment()
    this.envTex = pmrem.fromScene(room, 0.04).texture
    pmrem.dispose()
    this.scene.environment = this.envTex
    this.scene.environmentIntensity = 0.34

    // Warm/cool garden court lighting rig (single shadow caster)
    const hemi = new THREE.HemisphereLight(0xfbe8c6, 0x4c5f37, 0.78)
    this.scene.add(hemi)

    this.dirLight = new THREE.DirectionalLight(0xffd394, 1.9)
    this.dirLight.position.set(46, 34, 28)
    this.dirLight.castShadow = !this.isSoftwareGl
    this.dirLight.shadow.mapSize.set(1024, 1024)
    const d = 34
    this.dirLight.shadow.camera.left = -d
    this.dirLight.shadow.camera.right = d
    this.dirLight.shadow.camera.top = d
    this.dirLight.shadow.camera.bottom = -d
    this.dirLight.shadow.camera.near = 10
    this.dirLight.shadow.camera.far = 130
    this.dirLight.shadow.bias = -0.0005
    this.dirLight.shadow.normalBias = 0.03
    this.scene.add(this.dirLight)
    this.scene.add(this.dirLight.target)

    const bounceFill = new THREE.DirectionalLight(0xb8cbe0, 0.28)
    bounceFill.position.set(-36, 18, -30)
    this.scene.add(bounceFill)

    // Pre-build shared snake material templates (one per palette)
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy()
    this.headMaterials = {
      body: [],
      belly: [],
      sclera: new THREE.MeshStandardMaterial({
        color: 0xfaf7ef,
        roughness: 0.22,
        metalness: 0.02
      }),
      pupil: new THREE.MeshStandardMaterial({
        color: 0x141714,
        roughness: 0.12,
        metalness: 0.08
      })
    }
    this.materials.push(this.headMaterials.sclera, this.headMaterials.pupil)

    for (const pal of SNAKE_PALETTES) {
      const scaleTex = createSnakeScaleTexture(pal, maxAniso)
      this.textures.push(scaleTex)
      const bodyMat = new THREE.MeshPhysicalMaterial({
        map: scaleTex,
        roughness: 0.36,
        metalness: 0.04,
        clearcoat: 0.24,
        clearcoatRoughness: 0.35
      })
      const headBodyMat = new THREE.MeshPhysicalMaterial({
        color: pal.bodyHex,
        roughness: 0.34,
        metalness: 0.04,
        clearcoat: 0.26,
        clearcoatRoughness: 0.32
      })
      const headBellyMat = new THREE.MeshStandardMaterial({
        color: pal.bellyHex,
        roughness: 0.48,
        metalness: 0.02
      })
      this.snakeMatTemplates.push(bodyMat)
      this.headMaterials.body.push(headBodyMat)
      this.headMaterials.belly.push(headBellyMat)
      this.materials.push(bodyMat, headBodyMat, headBellyMat)
    }

    this.buildSkyDome()
    this.buildCourtyard(maxAniso)
    this.buildFountain(maxAniso)
    this.fruitMeshes = this.buildFruitMeshes()

    this.camera.position.set(0, 18.5, 38)
    this.camera.lookAt(0, 0, 22)

    this.resize()
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(this.container)

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera)
    }
  }

  private buildSkyDome(): void {
    const geo = new THREE.SphereGeometry(210, 24, 14)
    const pos = geo.attributes.position
    const colors = new Float32Array(pos.count * 3)
    const low = new THREE.Color(0xe6d4b5)
    const mid = new THREE.Color(0xd5cab9)
    const high = new THREE.Color(0x9fb6c7)
    const tmp = new THREE.Color()

    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i) / 210
      const t = Math.max(0, Math.min(1, y))
      if (t < 0.28) {
        tmp.copy(low).lerp(mid, t / 0.28)
      } else {
        tmp.copy(mid).lerp(high, (t - 0.28) / 0.72)
      }
      colors[i * 3] = tmp.r
      colors[i * 3 + 1] = tmp.g
      colors[i * 3 + 2] = tmp.b
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      fog: false
    })
    const dome = new THREE.Mesh(geo, mat)
    this.scene.add(dome)
    this.geometries.push(geo)
    this.materials.push(mat)
  }

  private buildCourtyard(maxAniso: number): void {
    const grassTex = createGrassTexture(maxAniso)
    const stoneTex = createStoneTexture(maxAniso)
    const wallTex = createWallMasonryTexture(maxAniso)
    this.textures.push(grassTex, stoneTex, wallTex)

    // Outer continuous meadow so the arena never floats in a void
    const outerGrassGeo = new THREE.CircleGeometry(180, 48)
    outerGrassGeo.rotateX(-Math.PI / 2)
    const outerGrassMat = new THREE.MeshStandardMaterial({
      color: 0x55753e,
      roughness: 0.92,
      metalness: 0
    })
    const outerMeadow = new THREE.Mesh(outerGrassGeo, outerGrassMat)
    outerMeadow.position.y = -0.06
    outerMeadow.receiveShadow = false
    this.scene.add(outerMeadow)
    this.geometries.push(outerGrassGeo)
    this.materials.push(outerGrassMat)

    // Main circular courtyard lawn
    const lawnGeo = new THREE.CircleGeometry(ARENA_RADIUS + 0.4, 72)
    lawnGeo.rotateX(-Math.PI / 2)
    const lawnMat = new THREE.MeshStandardMaterial({
      map: grassTex,
      roughness: 0.88,
      metalness: 0.02
    })
    const lawn = new THREE.Mesh(lawnGeo, lawnMat)
    lawn.position.y = 0
    lawn.receiveShadow = true
    this.scene.add(lawn)
    this.geometries.push(lawnGeo)
    this.materials.push(lawnMat)

    // Stone tile paths (InstancedMesh): inner promenade, outer walk, 4 cardinal paths
    const tilePositions: Array<{ x: number; z: number; rot: number; sx: number; sz: number }> = []

    // Inner ring promenade around fountain
    for (let ring = 0; ring < 2; ring += 1) {
      const r = PATH_INNER_RADIUS - 1.5 + ring * 1.45
      const count = Math.round((2 * Math.PI * r) / 1.65)
      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * Math.PI * 2
        tilePositions.push({
          x: Math.cos(a) * r,
          z: Math.sin(a) * r,
          rot: -a,
          sx: 0.94,
          sz: 1.02
        })
      }
    }

    // Outer perimeter walk inside the stone wall
    for (let ring = 0; ring < 2; ring += 1) {
      const r = ARENA_RADIUS - 3.6 + ring * 1.55
      const count = Math.round((2 * Math.PI * r) / 1.75)
      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * Math.PI * 2
        tilePositions.push({
          x: Math.cos(a) * r,
          z: Math.sin(a) * r,
          rot: -a,
          sx: 1.0,
          sz: 1.05
        })
      }
    }

    // 4 cardinal stone avenues
    const cardinalAngles = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]
    for (const a of cardinalAngles) {
      const cos = Math.cos(a)
      const sin = Math.sin(a)
      const perpX = -sin
      const perpZ = cos
      for (let r = PATH_INNER_RADIUS + 1.4; r <= ARENA_RADIUS - 5.2; r += 1.55) {
        for (const lane of [-0.78, 0.78]) {
          tilePositions.push({
            x: cos * r + perpX * lane,
            z: sin * r + perpZ * lane,
            rot: -a,
            sx: 0.96,
            sz: 0.98
          })
        }
      }
    }

    const tileGeo = new THREE.BoxGeometry(1.36, 0.08, 1.44)
    const tileMat = new THREE.MeshStandardMaterial({
      map: stoneTex,
      roughness: 0.78,
      metalness: 0.03
    })
    const tileInst = new THREE.InstancedMesh(tileGeo, tileMat, tilePositions.length)
    tileInst.receiveShadow = true
    tileInst.castShadow = false

    let seed = 707
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }

    for (let i = 0; i < tilePositions.length; i += 1) {
      const t = tilePositions[i]
      _dummy.position.set(t.x, 0.02 + (rand() - 0.5) * 0.014, t.z)
      _dummy.rotation.set(0, t.rot + (rand() - 0.5) * 0.04, 0)
      _dummy.scale.set(t.sx, 1, t.sz)
      _dummy.updateMatrix()
      tileInst.setMatrixAt(i, _dummy.matrix)

      const v = 0.91 + rand() * 0.14
      _color.setRGB(v, v * 0.98, v * 0.93)
      tileInst.setColorAt(i, _color)
    }
    tileInst.instanceMatrix.needsUpdate = true
    if (tileInst.instanceColor) tileInst.instanceColor.needsUpdate = true
    tileInst.computeBoundingSphere()
    this.scene.add(tileInst)
    this.geometries.push(tileGeo)
    this.materials.push(tileMat)

    // Grass tufts (InstancedMesh), avoiding paths and fountain
    const tuftGeo = buildGrassTuftGeometry()
    const tuftMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.01
    })
    const tuftCoords: Array<{ x: number; z: number; s: number; rot: number }> = []
    for (let i = 0; i < 950; i += 1) {
      const theta = rand() * Math.PI * 2
      const rad = FOUNTAIN_RADIUS + 4.4 + Math.sqrt(rand()) * (ARENA_RADIUS - FOUNTAIN_RADIUS - 9.2)
      const gx = Math.cos(theta) * rad
      const gz = Math.sin(theta) * rad
      // Skip stone avenues
      if (Math.abs(gx) < 2.2 || Math.abs(gz) < 2.2) continue
      tuftCoords.push({
        x: gx,
        z: gz,
        s: 0.72 + rand() * 0.68,
        rot: rand() * Math.PI * 2
      })
      if (tuftCoords.length >= 640) break
    }

    const grassInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCoords.length)
    grassInst.receiveShadow = true
    grassInst.castShadow = false
    for (let i = 0; i < tuftCoords.length; i += 1) {
      const g = tuftCoords[i]
      _dummy.position.set(g.x, 0, g.z)
      _dummy.rotation.set(0, g.rot, 0)
      _dummy.scale.setScalar(g.s)
      _dummy.updateMatrix()
      grassInst.setMatrixAt(i, _dummy.matrix)

      const shade = 0.82 + rand() * 0.3
      _color.setRGB(0.34 * shade, 0.52 * shade, 0.23 * shade)
      grassInst.setColorAt(i, _color)
    }
    grassInst.instanceMatrix.needsUpdate = true
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true
    grassInst.computeBoundingSphere()
    this.scene.add(grassInst)
    this.grassMesh = grassInst
    this.totalGrassCount = tuftCoords.length
    this.geometries.push(tuftGeo)
    this.materials.push(tuftMat)

    // Low stone perimeter wall (inner radius = ARENA_RADIUS)
    const wallRadius = ARENA_RADIUS + 0.85
    const wallHeight = 2.35
    const wallShape = new THREE.Shape()
    wallShape.absarc(0, 0, wallRadius + 0.85, 0, Math.PI * 2, false)
    const wallHole = new THREE.Path()
    wallHole.absarc(0, 0, ARENA_RADIUS, 0, Math.PI * 2, true)
    wallShape.holes.push(wallHole)

    const wallGeo = new THREE.ExtrudeGeometry(wallShape, {
      depth: wallHeight,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 2,
      curveSegments: 64
    })
    wallGeo.rotateX(-Math.PI / 2)

    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.82,
      metalness: 0.03
    })
    const wallMesh = new THREE.Mesh(wallGeo, wallMat)
    wallMesh.castShadow = true
    wallMesh.receiveShadow = true
    this.scene.add(wallMesh)
    this.geometries.push(wallGeo)
    this.materials.push(wallMat)

    // Coping cap ring on top of the stone wall
    const copingShape = new THREE.Shape()
    copingShape.absarc(0, 0, wallRadius + 1.0, 0, Math.PI * 2, false)
    const copingHole = new THREE.Path()
    copingHole.absarc(0, 0, ARENA_RADIUS - 0.16, 0, Math.PI * 2, true)
    copingShape.holes.push(copingHole)
    const copingGeo = new THREE.ExtrudeGeometry(copingShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 1,
      curveSegments: 64
    })
    copingGeo.rotateX(-Math.PI / 2)
    const copingMat = new THREE.MeshStandardMaterial({
      map: stoneTex,
      color: 0xe3dac7,
      roughness: 0.68,
      metalness: 0.04
    })
    const copingMesh = new THREE.Mesh(copingGeo, copingMat)
    copingMesh.position.y = wallHeight
    copingMesh.castShadow = true
    copingMesh.receiveShadow = true
    this.scene.add(copingMesh)
    this.geometries.push(copingGeo)
    this.materials.push(copingMat)

    // 12 stone pillars along the perimeter wall
    const pillarGeo = new THREE.BoxGeometry(2.1, 3.1, 2.1)
    const pillarCapGeo = new THREE.SphereGeometry(0.58, 12, 8)
    const pillarInst = new THREE.InstancedMesh(pillarGeo, copingMat, 12)
    const capInst = new THREE.InstancedMesh(pillarCapGeo, copingMat, 12)
    pillarInst.castShadow = true
    pillarInst.receiveShadow = true
    capInst.castShadow = true

    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2
      const px = Math.cos(a) * (ARENA_RADIUS + 0.85)
      const pz = Math.sin(a) * (ARENA_RADIUS + 0.85)
      _dummy.position.set(px, 1.55, pz)
      _dummy.rotation.set(0, -a, 0)
      _dummy.scale.set(1, 1, 1)
      _dummy.updateMatrix()
      pillarInst.setMatrixAt(i, _dummy.matrix)

      _dummy.position.set(px, 3.45, pz)
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.set(1, 1.1, 1)
      _dummy.updateMatrix()
      capInst.setMatrixAt(i, _dummy.matrix)
    }
    pillarInst.instanceMatrix.needsUpdate = true
    capInst.instanceMatrix.needsUpdate = true
    pillarInst.computeBoundingSphere()
    capInst.computeBoundingSphere()
    this.scene.add(pillarInst, capInst)
    this.geometries.push(pillarGeo, pillarCapGeo)

    // Clipped boxwood hedges outside the stone wall + flanking corner planters
    const hedgeBlockGeo = new THREE.BoxGeometry(3.2, 2.5, 1.8)
    const hedgeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0
    })
    const hedgePositions: Array<{ x: number; y: number; z: number; rot: number; sx: number; sy: number; sz: number }> = []

    const outerHedgeCount = 72
    for (let i = 0; i < outerHedgeCount; i += 1) {
      const a = (i / outerHedgeCount) * Math.PI * 2
      const r = ARENA_RADIUS + 2.85
      hedgePositions.push({
        x: Math.cos(a) * r,
        y: 1.25,
        z: Math.sin(a) * r,
        rot: -a + Math.PI / 2,
        sx: 1.55,
        sy: 0.95 + rand() * 0.2,
        sz: 1.15
      })
    }

    // Inner manicured corner shrubs near perimeter promenade
    for (let i = 0; i < 8; i += 1) {
      const a = ((i + 0.5) / 8) * Math.PI * 2
      const r = ARENA_RADIUS - 1.35
      hedgePositions.push({
        x: Math.cos(a) * r,
        y: 0.72,
        z: Math.sin(a) * r,
        rot: -a + Math.PI / 2,
        sx: 1.2,
        sy: 0.58,
        sz: 0.72
      })
    }

    const hedgeInst = new THREE.InstancedMesh(hedgeBlockGeo, hedgeMat, hedgePositions.length)
    hedgeInst.castShadow = true
    hedgeInst.receiveShadow = true
    for (let i = 0; i < hedgePositions.length; i += 1) {
      const h = hedgePositions[i]
      _dummy.position.set(h.x, h.y, h.z)
      _dummy.rotation.set(0, h.rot, 0)
      _dummy.scale.set(h.sx, h.sy, h.sz)
      _dummy.updateMatrix()
      hedgeInst.setMatrixAt(i, _dummy.matrix)

      const t = 0.85 + rand() * 0.28
      _color.setRGB(0.18 * t, 0.34 * t, 0.16 * t)
      hedgeInst.setColorAt(i, _color)
    }
    hedgeInst.instanceMatrix.needsUpdate = true
    if (hedgeInst.instanceColor) hedgeInst.instanceColor.needsUpdate = true
    hedgeInst.computeBoundingSphere()
    this.scene.add(hedgeInst)
    this.geometries.push(hedgeBlockGeo)
    this.materials.push(hedgeMat)

    // Distant cypress trees outside courtyard wall for warm afternoon horizon silhouette
    const cypressGeo = new THREE.ConeGeometry(2.1, 13.5, 9)
    cypressGeo.translate(0, 6.75, 0)
    const cypressMat = new THREE.MeshStandardMaterial({
      color: 0x35512d,
      roughness: 0.88,
      metalness: 0
    })
    const cypressCount = 22
    const cypressInst = new THREE.InstancedMesh(cypressGeo, cypressMat, cypressCount)
    cypressInst.castShadow = false
    cypressInst.receiveShadow = false
    for (let i = 0; i < cypressCount; i += 1) {
      const a = (i / cypressCount) * Math.PI * 2 + (rand() - 0.5) * 0.14
      const r = ARENA_RADIUS + 8 + rand() * 24
      _dummy.position.set(Math.cos(a) * r, 0, Math.sin(a) * r)
      _dummy.rotation.set(0, rand() * Math.PI * 2, 0)
      const sc = 0.8 + rand() * 0.55
      _dummy.scale.set(sc, 0.85 + rand() * 0.45, sc)
      _dummy.updateMatrix()
      cypressInst.setMatrixAt(i, _dummy.matrix)
    }
    cypressInst.instanceMatrix.needsUpdate = true
    cypressInst.computeBoundingSphere()
    this.scene.add(cypressInst)
    this.geometries.push(cypressGeo)
    this.materials.push(cypressMat)
  }

  private buildFountain(maxAniso: number): void {
    const fountain = new THREE.Group()
    const stoneTex = createStoneTexture(maxAniso)
    const waterTex = createWaterTexture(maxAniso)
    this.textures.push(stoneTex, waterTex)
    this.waterTex = waterTex

    const stoneMat = new THREE.MeshStandardMaterial({
      map: stoneTex,
      color: 0xe4dccb,
      roughness: 0.66,
      metalness: 0.04
    })
    this.materials.push(stoneMat)

    // Lathe profile for stepped stone plinth + sculpted basin rim
    const basinProfile = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(FOUNTAIN_RADIUS + 0.45, 0),
      new THREE.Vector2(FOUNTAIN_RADIUS + 0.45, 0.28),
      new THREE.Vector2(FOUNTAIN_RADIUS + 0.1, 0.28),
      new THREE.Vector2(FOUNTAIN_RADIUS + 0.1, 0.55),
      new THREE.Vector2(FOUNTAIN_RADIUS - 0.05, 1.38),
      new THREE.Vector2(FOUNTAIN_RADIUS + 0.14, 1.54),
      new THREE.Vector2(FOUNTAIN_RADIUS - 0.52, 1.54),
      new THREE.Vector2(FOUNTAIN_RADIUS - 0.68, 1.38),
      new THREE.Vector2(FOUNTAIN_RADIUS - 0.72, 0.48),
      new THREE.Vector2(0, 0.48)
    ]
    const basinGeo = new THREE.LatheGeometry(basinProfile, 40)
    basinGeo.computeVertexNormals()
    const basinMesh = new THREE.Mesh(basinGeo, stoneMat)
    basinMesh.castShadow = true
    basinMesh.receiveShadow = true
    fountain.add(basinMesh)
    this.geometries.push(basinGeo)

    // Central tiered pedestal & upper bowl
    const spireProfile = [
      new THREE.Vector2(0, 0.45),
      new THREE.Vector2(1.55, 0.45),
      new THREE.Vector2(1.3, 1.4),
      new THREE.Vector2(0.85, 2.3),
      new THREE.Vector2(2.35, 2.85),
      new THREE.Vector2(2.45, 3.15),
      new THREE.Vector2(2.15, 3.15),
      new THREE.Vector2(1.9, 2.9),
      new THREE.Vector2(0.75, 2.85),
      new THREE.Vector2(0.55, 4.15),
      new THREE.Vector2(0.95, 4.45),
      new THREE.Vector2(0.45, 4.85),
      new THREE.Vector2(0.18, 5.35),
      new THREE.Vector2(0, 5.55)
    ]
    const spireGeo = new THREE.LatheGeometry(spireProfile, 28)
    spireGeo.computeVertexNormals()
    const spireMesh = new THREE.Mesh(spireGeo, stoneMat)
    spireMesh.castShadow = true
    spireMesh.receiveShadow = true
    fountain.add(spireMesh)
    this.geometries.push(spireGeo)

    // Basin water surface
    const waterGeo = new THREE.CircleGeometry(FOUNTAIN_RADIUS - 0.68, 40)
    waterGeo.rotateX(-Math.PI / 2)
    const waterMat = new THREE.MeshPhysicalMaterial({
      map: waterTex,
      color: 0x8cc2bf,
      roughness: 0.14,
      metalness: 0.06,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.9
    })
    const water = new THREE.Mesh(waterGeo, waterMat)
    water.position.y = 1.18
    water.receiveShadow = true
    fountain.add(water)
    this.waterMesh = water
    this.geometries.push(waterGeo)
    this.materials.push(waterMat)

    // Subtle animated concentric surface ripples
    const rippleMat = new THREE.MeshBasicMaterial({
      color: 0xe6f6f5,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    })
    this.materials.push(rippleMat)
    for (let i = 0; i < 3; i += 1) {
      const rGeo = new THREE.RingGeometry(0.95, 1.06, 32)
      rGeo.rotateX(-Math.PI / 2)
      const rMesh = new THREE.Mesh(rGeo, rippleMat)
      rMesh.position.y = 1.2
      fountain.add(rMesh)
      this.rippleRings.push(rMesh)
      this.geometries.push(rGeo)
    }

    // Gentle fountain water droplets arching from upper tier
    const dropGeo = new THREE.SphereGeometry(0.09, 6, 5)
    const dropMat = new THREE.MeshStandardMaterial({
      color: 0xdff4f3,
      roughness: 0.15,
      metalness: 0.05,
      transparent: true,
      opacity: 0.78
    })
    const drops = new THREE.InstancedMesh(dropGeo, dropMat, WATER_DROP_COUNT)
    drops.castShadow = false
    drops.frustumCulled = false
    fountain.add(drops)
    this.dropMesh = drops
    this.geometries.push(dropGeo)
    this.materials.push(dropMat)

    this.scene.add(fountain)
  }

  private buildFruitMeshes(): Record<FruitKind, THREE.InstancedMesh> {
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.36,
      metalness: 0.04
    })
    this.materials.push(mat)

    const kinds: FruitKind[] = ['apple', 'orange', 'plum', 'cherry']
    const result = {} as Record<FruitKind, THREE.InstancedMesh>

    for (const kind of kinds) {
      const geo = buildFruitGeometry(kind)
      this.geometries.push(geo)
      const mesh = new THREE.InstancedMesh(geo, mat, MAX_FRUIT_COUNT)
      mesh.count = 0
      mesh.castShadow = true
      mesh.receiveShadow = false
      mesh.frustumCulled = false
      this.scene.add(mesh)
      result[kind] = mesh
    }

    return result
  }

  private createSnakeVisual(pose: SnakeRenderPose): SnakeVisual {
    const palIdx = pose.colorIndex % SNAKE_PALETTES.length
    const pal = SNAKE_PALETTES[palIdx]
    const root = new THREE.Group()

    const bodyGeo = createBodyTubeGeometry()
    const bodyMat = this.snakeMatTemplates[palIdx].clone()
    bodyMat.transparent = true
    this.materials.push(bodyMat)
    this.geometries.push(bodyGeo)

    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat)
    bodyMesh.castShadow = true
    bodyMesh.receiveShadow = true
    bodyMesh.frustumCulled = false
    root.add(bodyMesh)

    // Composite 6-part sculpted head (+X forward)
    const headGroup = new THREE.Group()
    const headBodyMat = this.headMaterials.body[palIdx]
    const headBellyMat = this.headMaterials.belly[palIdx]

    const skullGeo = new THREE.SphereGeometry(0.62, 14, 10)
    skullGeo.scale(1.22, 0.78, 0.96)
    const skull = new THREE.Mesh(skullGeo, headBodyMat)
    skull.castShadow = true
    headGroup.add(skull)

    const snoutGeo = new THREE.SphereGeometry(0.46, 12, 8)
    snoutGeo.scale(1.18, 0.62, 0.84)
    const snout = new THREE.Mesh(snoutGeo, headBodyMat)
    snout.position.set(0.46, -0.05, 0)
    snout.castShadow = true
    headGroup.add(snout)

    const jawGeo = new THREE.SphereGeometry(0.48, 10, 8)
    jawGeo.scale(1.3, 0.32, 0.82)
    const jaw = new THREE.Mesh(jawGeo, headBellyMat)
    jaw.position.set(0.24, -0.24, 0)
    headGroup.add(jaw)

    const eyeScleraGeo = new THREE.SphereGeometry(0.16, 10, 8)
    const pupilGeo = new THREE.SphereGeometry(0.095, 8, 6)
    this.geometries.push(skullGeo, snoutGeo, jawGeo, eyeScleraGeo, pupilGeo)

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeScleraGeo, this.headMaterials.sclera)
      eye.position.set(0.32, 0.24, side * 0.34)
      headGroup.add(eye)

      const pupil = new THREE.Mesh(pupilGeo, this.headMaterials.pupil)
      pupil.position.set(0.41, 0.26, side * 0.39)
      headGroup.add(pupil)
    }

    root.add(headGroup)

    // Name sprite above head
    const labelData = createNameLabelTexture(pose.name, pal.hudHex)
    this.textures.push(labelData.texture)
    const spriteMat = new THREE.SpriteMaterial({
      map: labelData.texture,
      transparent: true,
      depthTest: false,
      depthWrite: false
    })
    this.materials.push(spriteMat)
    const nameSprite = new THREE.Sprite(spriteMat)
    nameSprite.scale.set(1.25 * labelData.aspect, 1.25, 1)
    nameSprite.renderOrder = 20
    root.add(nameSprite)

    this.scene.add(root)
    return {
      id: pose.id,
      colorIndex: palIdx,
      root,
      bodyMesh,
      bodyGeo,
      headGroup,
      nameSprite,
      nameTexture: labelData.texture,
      nameText: pose.name,
      bodyMat
    }
  }

  private updateSnakeVisual(visual: SnakeVisual, pose: SnakeRenderPose): void {
    if (!pose.alive || pose.spine.length < 2) {
      visual.root.visible = false
      return
    }
    visual.root.visible = true
    visual.bodyMat.opacity = pose.shielded ? 0.56 : 1.0

    // Update name sprite if player renamed
    if (visual.nameText !== pose.name) {
      const pal = SNAKE_PALETTES[pose.colorIndex]
      const next = createNameLabelTexture(pose.name, pal.hudHex)
      const mat = visual.nameSprite.material as THREE.SpriteMaterial
      mat.map = next.texture
      mat.needsUpdate = true
      visual.nameTexture.dispose()
      visual.nameTexture = next.texture
      visual.nameText = pose.name
      visual.nameSprite.scale.set(1.25 * next.aspect, 1.25, 1)
    }

    const r = pose.radius
    // Position head
    visual.headGroup.position.set(pose.headX, r * 0.9 + 0.06, pose.headZ)
    visual.headGroup.rotation.y = -pose.angle
    visual.headGroup.scale.setScalar(r / 0.5)

    // Position name label smoothly above head
    visual.nameSprite.position.set(pose.headX, r * 1.9 + 1.45, pose.headZ)

    // Build smooth spline points
    const ptsCount = pose.spine.length
    while (this.curvePointsPool.length < ptsCount) {
      this.curvePointsPool.push(new THREE.Vector3())
    }
    for (let i = 0; i < ptsCount; i += 1) {
      const p = pose.spine[i]
      this.curvePointsPool[i].set(p.x, 0, p.z)
    }
    this.curve.points = this.curvePointsPool.slice(0, ptsCount)

    const activeRings = Math.min(MAX_BODY_RINGS, Math.max(12, ptsCount + 6))
    const posAttr = visual.bodyGeo.attributes.position as THREE.BufferAttribute
    const normAttr = visual.bodyGeo.attributes.normal as THREE.BufferAttribute
    const uvAttr = visual.bodyGeo.attributes.uv as THREE.BufferAttribute
    const posArr = posAttr.array as Float32Array
    const normArr = normAttr.array as Float32Array
    const uvArr = uvAttr.array as Float32Array

    let accumArc = 0
    let prevX = pose.headX
    let prevZ = pose.headZ

    for (let ring = 0; ring <= activeRings; ring += 1) {
      const u = ring / activeRings
      this.curve.getPoint(u, _vA)

      if (ring > 0) {
        accumArc += Math.hypot(_vA.x - prevX, _vA.z - prevZ)
      }
      prevX = _vA.x
      prevZ = _vA.z

      // Tangent via central difference for stability
      const uPrev = Math.max(0, u - 0.015)
      const uNext = Math.min(1, u + 0.015)
      this.curve.getPoint(uPrev, _vB)
      this.curve.getPoint(uNext, _tangent)
      _tangent.sub(_vB)
      _tangent.y = 0
      if (_tangent.lengthSq() < 1e-6) {
        _tangent.set(-Math.cos(pose.angle), 0, -Math.sin(pose.angle))
      } else {
        _tangent.normalize()
      }

      // Horizontal side vector perpendicular to tangent
      _side.set(-_tangent.z, 0, _tangent.x).normalize()

      // Taper profile: slight swell behind neck, steady trunk, graceful tail taper
      let taper = 1
      if (u < 0.08) {
        taper = 0.88 + (u / 0.08) * 0.12
      } else if (u > 0.62) {
        const tailT = (u - 0.62) / 0.38
        taper = Math.max(0.06, Math.pow(1 - tailT, 0.72))
      }

      const ringRadius = r * taper
      const centerY = ringRadius * 0.92 + 0.05
      const texU = accumArc / Math.max(0.6, r * 4.4)

      for (let s = 0; s <= RADIAL_SEGS; s += 1) {
        const vFrac = s / RADIAL_SEGS
        // Angle theta: 0 is bottom (-Y), PI is top (+Y) so v=0.5 is dorsal ridge
        const theta = vFrac * Math.PI * 2
        const cosT = Math.cos(theta)
        const sinT = Math.sin(theta)

        // Normal: bottom is (0, -1, 0), top is (0, +1, 0)
        _normal.set(
          _side.x * sinT,
          -cosT,
          _side.z * sinT
        )

        const idx = ring * VERTS_PER_RING + s
        const pOff = idx * 3
        posArr[pOff] = _vA.x + _normal.x * ringRadius
        posArr[pOff + 1] = centerY + _normal.y * ringRadius * 0.92
        posArr[pOff + 2] = _vA.z + _normal.z * ringRadius

        normArr[pOff] = _normal.x
        normArr[pOff + 1] = _normal.y
        normArr[pOff + 2] = _normal.z

        const uOff = idx * 2
        uvArr[uOff] = texU
        uvArr[uOff + 1] = vFrac
      }
    }

    posAttr.needsUpdate = true
    normAttr.needsUpdate = true
    uvAttr.needsUpdate = true
    visual.bodyGeo.setDrawRange(0, activeRings * RADIAL_SEGS * 6)
  }

  private updateFruits(fruits: readonly FruitItem[], elapsed: number): void {
    const counts: Record<FruitKind, number> = {
      apple: 0,
      orange: 0,
      plum: 0,
      cherry: 0
    }

    for (let i = 0; i < fruits.length; i += 1) {
      const f = fruits[i]
      const idx = counts[f.kind]
      if (idx >= MAX_FRUIT_COUNT) continue

      const bob = this.reducedMotion ? 0 : Math.sin(elapsed * 2.2 + f.phase) * 0.09
      const spin = this.reducedMotion ? f.phase : elapsed * 0.65 + f.phase
      const scale = f.isDrop ? 1.12 : 0.96

      _dummy.position.set(f.x, 0.04 + bob, f.z)
      _dummy.rotation.set(0, spin, 0)
      _dummy.scale.setScalar(scale)
      _dummy.updateMatrix()

      this.fruitMeshes[f.kind].setMatrixAt(idx, _dummy.matrix)
      counts[f.kind] = idx + 1
    }

    for (const kind of ['apple', 'orange', 'plum', 'cherry'] as const) {
      const mesh = this.fruitMeshes[kind]
      mesh.count = counts[kind]
      mesh.instanceMatrix.needsUpdate = true
    }
  }

  private updateWater(elapsed: number): void {
    if (this.reducedMotion || this.quality === 'low') {
      for (const ring of this.rippleRings) ring.visible = false
      if (this.dropMesh) this.dropMesh.visible = false
      return
    }

    if (this.waterTex) {
      this.waterTex.rotation = elapsed * 0.04
    }

    for (let i = 0; i < this.rippleRings.length; i += 1) {
      const ring = this.rippleRings[i]
      ring.visible = true
      const cycle = ((elapsed * 0.28 + i / this.rippleRings.length) % 1)
      const scale = 1.6 + cycle * (FOUNTAIN_RADIUS - 2.6)
      ring.scale.setScalar(scale)
      const mat = ring.material as THREE.MeshBasicMaterial
      mat.opacity = (1 - cycle) * 0.24
    }

    if (this.dropMesh) {
      const showDrops = this.quality === 'high'
      this.dropMesh.visible = showDrops
      if (showDrops) {
        for (let i = 0; i < WATER_DROP_COUNT; i += 1) {
          const arm = i % 7
          const streamT = ((elapsed * 0.95 + i * 0.14) % 1)
          const angle = (arm / 7) * Math.PI * 2 + elapsed * 0.15
          const r = 0.75 + streamT * 2.55
          const y = 4.65 + Math.sin(streamT * Math.PI) * 0.85 - streamT * streamT * 2.2
          _dummy.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r)
          _dummy.rotation.set(0, 0, 0)
          _dummy.scale.setScalar(0.85 + Math.sin(streamT * Math.PI) * 0.45)
          _dummy.updateMatrix()
          this.dropMesh.setMatrixAt(i, _dummy.matrix)
        }
        this.dropMesh.instanceMatrix.needsUpdate = true
      }
    }
  }

  private updateCamera(
    localPose: SnakeRenderPose | undefined,
    dt: number
  ): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt))

    let goalX = this.camTargetX
    let goalZ = this.camTargetZ
    let goalZoom = 1
    let goalFov = 45

    if (localPose && localPose.alive) {
      const lead = 1.8
      goalX = localPose.headX + Math.cos(localPose.angle) * lead
      goalZ = localPose.headZ + Math.sin(localPose.angle) * lead
      const extraLen = Math.max(0, localPose.length - 16)
      goalZoom = 1 + Math.min(0.82, Math.sqrt(extraLen) * 0.058)
      if (localPose.boosting && !this.reducedMotion) {
        goalFov = 50.5
      }
    }

    // Damped spring easing for smooth weight
    const stiffness = 68
    const damping = 14.5

    const ax = (goalX - this.camTargetX) * stiffness - this.camVelX * damping
    const az = (goalZ - this.camTargetZ) * stiffness - this.camVelZ * damping
    this.camVelX += ax * safeDt
    this.camVelZ += az * safeDt
    this.camTargetX += this.camVelX * safeDt
    this.camTargetZ += this.camVelZ * safeDt

    const aZoom = (goalZoom - this.camZoom) * 32 - this.camZoomVel * 11
    this.camZoomVel += aZoom * safeDt
    this.camZoom += this.camZoomVel * safeDt

    if (!this.reducedMotion) {
      this.camFov = THREE.MathUtils.damp(this.camFov, goalFov, 7, safeDt)
    } else {
      this.camFov = 45
    }

    if (Math.abs(this.camera.fov - this.camFov) > 0.02) {
      this.camera.fov = this.camFov
      this.camera.updateProjectionMatrix()
    }

    const camHeight = 19.5 * this.camZoom
    const camBack = 16.5 * this.camZoom
    this.camera.position.set(this.camTargetX, camHeight, this.camTargetZ + camBack)
    this.camera.lookAt(this.camTargetX, 0.3, this.camTargetZ)

    // Keep shadow frustum snapped cleanly around the camera focus
    if (this.dirLight.castShadow) {
      const snap = 1.5
      const fx = Math.round(this.camTargetX / snap) * snap
      const fz = Math.round(this.camTargetZ / snap) * snap
      this.dirLight.target.position.set(fx, 0, fz)
      this.dirLight.position.set(fx + 42, 34, fz + 26)
      this.dirLight.target.updateMatrixWorld()
    }
  }

  private monitorPerformance(dt: number): void {
    if (this.isSoftwareGl || this.quality === 'low') return
    if (dt <= 0 || dt > 0.12) return

    const fps = 1 / dt
    this.fpsSamples.push(fps)
    if (this.fpsSamples.length > 45) this.fpsSamples.shift()

    if (this.fpsSamples.length < 25) return
    let sum = 0
    for (let i = 0; i < this.fpsSamples.length; i += 1) sum += this.fpsSamples[i]
    const avg = sum / this.fpsSamples.length

    if (avg < 45) {
      this.lowFpsDuration += dt
      if (this.lowFpsDuration >= 2.4) {
        this.lowFpsDuration = 0
        this.fpsSamples.length = 0
        this.stepDownQuality()
      }
    } else {
      this.lowFpsDuration = Math.max(0, this.lowFpsDuration - dt * 0.6)
    }
  }

  private stepDownQuality(): void {
    if (this.quality === 'high') {
      this.setQuality('medium')
    } else if (this.quality === 'medium') {
      this.setQuality('low')
    }
  }

  setQuality(tier: QualityTier): void {
    if (this.quality === tier) return
    this.quality = tier

    if (tier === 'high') {
      this.renderer.shadowMap.enabled = !this.isSoftwareGl
      this.dirLight.castShadow = !this.isSoftwareGl
      if (this.dirLight.shadow.mapSize.x !== 1024) {
        this.dirLight.shadow.mapSize.set(1024, 1024)
        this.dirLight.shadow.map?.dispose()
        this.dirLight.shadow.map = null
      }
      if (this.grassMesh) {
        this.grassMesh.visible = true
        this.grassMesh.count = this.totalGrassCount
      }
    } else if (tier === 'medium') {
      this.renderer.shadowMap.enabled = !this.isSoftwareGl
      this.dirLight.castShadow = !this.isSoftwareGl
      if (this.dirLight.shadow.mapSize.x !== 512) {
        this.dirLight.shadow.mapSize.set(512, 512)
        this.dirLight.shadow.map?.dispose()
        this.dirLight.shadow.map = null
      }
      if (this.grassMesh) {
        this.grassMesh.visible = true
        this.grassMesh.count = Math.floor(this.totalGrassCount * 0.45)
      }
    } else {
      this.renderer.shadowMap.enabled = false
      this.dirLight.castShadow = false
      if (this.grassMesh) {
        this.grassMesh.visible = false
      }
    }

    this.onQualityChange?.(tier)
  }

  getQuality(): QualityTier {
    return this.quality
  }

  renderFrame(
    poses: readonly SnakeRenderPose[],
    localPlayerId: string,
    fruits: readonly FruitItem[],
    elapsed: number,
    frameDt: number
  ): void {
    if (this.disposed) return

    this.monitorPerformance(frameDt)

    const seenIds = new Set<string>()
    let localPose: SnakeRenderPose | undefined

    for (let i = 0; i < poses.length; i += 1) {
      const pose = poses[i]
      seenIds.add(pose.id)
      if (pose.id === localPlayerId) localPose = pose

      let visual = this.snakes.get(pose.id)
      if (!visual) {
        visual = this.createSnakeVisual(pose)
        this.snakes.set(pose.id, visual)
      }
      this.updateSnakeVisual(visual, pose)
    }

    for (const [id, visual] of this.snakes) {
      if (!seenIds.has(id)) {
        this.scene.remove(visual.root)
        visual.nameTexture.dispose()
        this.snakes.delete(id)
      }
    }

    this.updateFruits(fruits, elapsed)
    this.updateWater(elapsed)
    this.updateCamera(localPose, frameDt)

    this.renderer.render(this.scene, this.camera)
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvas
  }

  scheduleNextFrame(cb: (now: number) => void): () => void {
    if (!this.isSoftwareGl) {
      const rafId = window.requestAnimationFrame(cb)
      return () => window.cancelAnimationFrame(rafId)
    }

    let timerId = 0
    let cancelled = false
    const gl = this.renderer.getContext() as WebGL2RenderingContext | null

    if (!gl || typeof gl.fenceSync !== 'function') {
      timerId = window.setTimeout(() => {
        if (!cancelled) cb(performance.now())
      }, 80)
      return () => {
        cancelled = true
        window.clearTimeout(timerId)
      }
    }

    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.flush()
    const poll = () => {
      if (cancelled) {
        if (sync) gl.deleteSync(sync)
        return
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED
      if (status === gl.UNSIGNALED) {
        timerId = window.setTimeout(poll, 5)
      } else {
        if (sync) gl.deleteSync(sync)
        timerId = window.setTimeout(() => {
          if (!cancelled) cb(performance.now())
        }, 80)
      }
    }
    timerId = window.setTimeout(poll, 5)

    return () => {
      cancelled = true
      window.clearTimeout(timerId)
      if (sync) gl.deleteSync(sync)
    }
  }

  resize(): void {
    if (this.disposed) return
    const w = this.container.clientWidth || window.innerWidth
    const h = this.container.clientHeight || window.innerHeight
    this.camera.aspect = w / Math.max(1, h)
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
    )
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true

    this.ro.disconnect()
    this.mq?.removeEventListener?.('change', this.onMqChange)

    for (const visual of this.snakes.values()) {
      this.scene.remove(visual.root)
      visual.nameTexture.dispose()
    }
    this.snakes.clear()

    for (const geo of this.geometries) geo.dispose()
    for (const mat of this.materials) mat.dispose()
    for (const tex of this.textures) tex.dispose()
    if (this.envTex) this.envTex.dispose()

    this.renderer.dispose()
    if (this.canvas.parentElement === this.container) {
      this.container.removeChild(this.canvas)
    }
  }
}
