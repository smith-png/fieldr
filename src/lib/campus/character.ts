import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { relaxFingerAnimationClips } from './animation'
import { CHARACTER_HEIGHT } from './types'

export const CAMPUS_MODELS_BASE = '/models/campus/'
export const BODY_MODEL_FILE = 'Superhero_Male_FullBody.gltf'
export const HAIR_MODEL_FILE = 'Hair_SimpleParted.gltf'
export const ANIMATIONS_MODEL_FILE = 'UAL1_Standard.glb'

export const EXISTING_CAMPUS_TEXTURES = new Set([
  'T_Eye_Brown.png',
  'T_Hair_1_BaseColor.png',
  'T_Superhero_Male_Dark.png',
])

export type GarmentZone = 'skin' | 'tshirt' | 'jeans' | 'sneakers'

const TSHIRT_BONES = new Set([
  'spine_01',
  'spine_02',
  'spine_03',
  'clavicle_l',
  'clavicle_r',
  'upperarm_l',
  'upperarm_r',
])

const JEANS_BONES = new Set([
  'pelvis',
  'thigh_l',
  'thigh_r',
  'calf_l',
  'calf_r',
])

const SNEAKER_BONES = new Set([
  'foot_l',
  'ball_l',
  'ball_leaf_l',
  'foot_r',
  'ball_r',
  'ball_leaf_r',
])

const TORSO_SLIM_BONES = new Set([
  'spine_01',
  'spine_02',
  'spine_03',
  'clavicle_l',
  'clavicle_r',
])
const UPPERARM_L_BONES = new Set(['upperarm_l'])
const UPPERARM_R_BONES = new Set(['upperarm_r'])
const LOWERARM_L_BONES = new Set(['lowerarm_l'])
const LOWERARM_R_BONES = new Set(['lowerarm_r'])
const THIGH_BONES = new Set(['thigh_l', 'thigh_r'])

// Bind-pose garment cut planes (raw model units, raw height ~1.82 -> scaled 1.7m)
const TSHIRT_HEM_Y = 0.975
const TSHIRT_SLEEVE_X = 0.345
const JEANS_WAIST_Y = 1.045
const JEANS_ANKLE_Y = 0.08

interface GltfImageDef {
  uri?: string
  [key: string]: unknown
}

interface GltfTextureDef {
  source?: number
  [key: string]: unknown
}

interface GltfMaterialDef {
  normalTexture?: unknown
  occlusionTexture?: unknown
  emissiveTexture?: unknown
  pbrMetallicRoughness?: {
    baseColorTexture?: { index?: number; [key: string]: unknown }
    metallicRoughnessTexture?: unknown
    metallicFactor?: number
    roughnessFactor?: number
    [key: string]: unknown
  }
  [key: string]: unknown
}

export interface RawGltfJson {
  images?: GltfImageDef[]
  textures?: GltfTextureDef[]
  materials?: GltfMaterialDef[]
  [key: string]: unknown
}

/**
 * Strips missing normal/roughness map references and filters image/texture
 * tables to files that actually exist in /public/models/campus/.
 */
export function sanitizeCampusGltfJson<T extends RawGltfJson>(
  raw: T,
  existingTextures: ReadonlySet<string> = EXISTING_CAMPUS_TEXTURES,
): T {
  const clone = JSON.parse(JSON.stringify(raw)) as T
  const oldImages = Array.isArray(clone.images) ? clone.images : []
  const oldTextures = Array.isArray(clone.textures) ? clone.textures : []

  const keptImageMap = new Map<number, number>()
  const keptImages: GltfImageDef[] = []

  oldImages.forEach((img, idx) => {
    const uri = typeof img.uri === 'string' ? img.uri : ''
    const fileName = uri.split('/').pop() ?? ''
    if (existingTextures.has(fileName)) {
      keptImageMap.set(idx, keptImages.length)
      keptImages.push({ ...img, uri: fileName })
    }
  })

  const keptTextureMap = new Map<number, number>()
  const keptTextures: GltfTextureDef[] = []

  oldTextures.forEach((tex, idx) => {
    if (typeof tex.source === 'number' && keptImageMap.has(tex.source)) {
      keptTextureMap.set(idx, keptTextures.length)
      keptTextures.push({ ...tex, source: keptImageMap.get(tex.source) })
    }
  })

  if (oldImages.length > 0) clone.images = keptImages
  if (oldTextures.length > 0) clone.textures = keptTextures

  if (Array.isArray(clone.materials)) {
    for (const mat of clone.materials) {
      delete mat.normalTexture
      delete mat.occlusionTexture
      delete mat.emissiveTexture
      const pbr = mat.pbrMetallicRoughness
      if (pbr) {
        delete pbr.metallicRoughnessTexture
        pbr.metallicFactor = 0
        pbr.roughnessFactor = 0.9
        if (
          pbr.baseColorTexture &&
          typeof pbr.baseColorTexture.index === 'number'
        ) {
          const mapped = keptTextureMap.get(pbr.baseColorTexture.index)
          if (mapped === undefined) {
            delete pbr.baseColorTexture
          } else {
            pbr.baseColorTexture.index = mapped
          }
        }
      }
    }
  }

  return clone
}

export function classifyBoneToZone(boneName: string): GarmentZone {
  if (TSHIRT_BONES.has(boneName)) return 'tshirt'
  if (JEANS_BONES.has(boneName)) return 'jeans'
  if (SNEAKER_BONES.has(boneName)) return 'sneakers'
  return 'skin'
}

function sumBoneSetWeight(
  skinIndices: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  skinWeights: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  vertexIndex: number,
  boneNames: string[],
  targetSet: ReadonlySet<string>,
): number {
  let total = 0
  const j = [
    Math.round(skinIndices.getX(vertexIndex)),
    Math.round(skinIndices.getY(vertexIndex)),
    Math.round(skinIndices.getZ(vertexIndex)),
    Math.round(skinIndices.getW(vertexIndex)),
  ]
  const w = [
    skinWeights.getX(vertexIndex),
    skinWeights.getY(vertexIndex),
    skinWeights.getZ(vertexIndex),
    skinWeights.getW(vertexIndex),
  ]
  for (let k = 0; k < 4; k++) {
    if (w[k] > 0 && targetSet.has(boneNames[j[k]] ?? '')) {
      total += w[k]
    }
  }
  return total
}

function positionKey(x: number, y: number, z: number): string {
  return `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`
}

/**
 * Smooth crew-neck collar height in bind pose (higher at nape, curved down in front,
 * lifting safely clear of shoulder tops so deltoid seams stay intact).
 */
export function crewCollarHeightAt(x: number, z: number): number {
  const tFront = THREE.MathUtils.smoothstep(z, -0.06, 0.055)
  const frontCurve = Math.exp(-(x * x) / (0.092 * 0.092))
  const shoulderGuard =
    0.09 * THREE.MathUtils.smoothstep(Math.abs(x), 0.085, 0.148)
  return 1.506 - 0.044 * tFront * frontCurve + shoulderGuard
}

/**
 * Reduces superhero chest, shoulder width, upper arm, and thigh bulk in bind pose
 * while preserving bone pivots and joint mobility.
 */
export function slimStudentBodyGeometry(
  sourceGeo: THREE.BufferGeometry,
  boneNames: string[],
): THREE.BufferGeometry {
  const geo = sourceGeo.clone()
  geo.deleteAttribute('color')
  geo.deleteAttribute('color_1')

  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute
  const skinIndexAttr = geo.getAttribute('skinIndex') as THREE.BufferAttribute
  const skinWeightAttr = geo.getAttribute('skinWeight') as THREE.BufferAttribute

  for (let v = 0; v < posAttr.count; v++) {
    let x = posAttr.getX(v)
    let y = posAttr.getY(v)
    let z = posAttr.getZ(v)

    const wTorso = sumBoneSetWeight(
      skinIndexAttr,
      skinWeightAttr,
      v,
      boneNames,
      TORSO_SLIM_BONES,
    )
    const wArmL =
      sumBoneSetWeight(
        skinIndexAttr,
        skinWeightAttr,
        v,
        boneNames,
        UPPERARM_L_BONES,
      ) +
      sumBoneSetWeight(
        skinIndexAttr,
        skinWeightAttr,
        v,
        boneNames,
        LOWERARM_L_BONES,
      )
    const wArmR =
      sumBoneSetWeight(
        skinIndexAttr,
        skinWeightAttr,
        v,
        boneNames,
        UPPERARM_R_BONES,
      ) +
      sumBoneSetWeight(
        skinIndexAttr,
        skinWeightAttr,
        v,
        boneNames,
        LOWERARM_R_BONES,
      )
    const wUA =
      sumBoneSetWeight(
        skinIndexAttr,
        skinWeightAttr,
        v,
        boneNames,
        UPPERARM_L_BONES,
      ) +
      sumBoneSetWeight(
        skinIndexAttr,
        skinWeightAttr,
        v,
        boneNames,
        UPPERARM_R_BONES,
      )
    const wThigh = sumBoneSetWeight(
      skinIndexAttr,
      skinWeightAttr,
      v,
      boneNames,
      THIGH_BONES,
    )

    // 1. Slim chest breadth, flatten heroic pectorals, and soften high trapezius ridge
    if (wTorso > 0) {
      const neckFade = THREE.MathUtils.clamp((1.535 - y) / 0.1, 0, 1)
      const hipFade = THREE.MathUtils.clamp((y - 0.94) / 0.14, 0, 1)
      const f = wTorso * neckFade
      x *= 1 - (0.145 + 0.025 * (1 - hipFade * 0.4)) * f
      if (z > -0.015) {
        z -= (z + 0.015) * 0.25 * f
      }
      if (y > 1.455) {
        y -= (y - 1.455) * 0.14 * f
      }
    }

    // 2. Slim shoulder/deltoid width & upper arm thickness, fading to zero at wrists
    const wArm = x >= 0 ? wArmL : wArmR
    if (wArm > 0 && Math.abs(x) > 0.15 && Math.abs(x) < 0.68) {
      const wristFade = 1 - THREE.MathUtils.smoothstep(Math.abs(x), 0.54, 0.68)
      const elbowFactor = THREE.MathUtils.smoothstep(Math.abs(x), 0.22, 0.46)
      const radialSlim =
        0.27 * (1 - 0.52 * elbowFactor) * Math.min(1, wArm) * wristFade
      const tAlongArm = THREE.MathUtils.clamp((Math.abs(x) - 0.18) / 0.5, 0, 1)
      const yAxis = 1.452 - 0.008 * tAlongArm
      const zAxis = -0.072 - 0.004 * tAlongArm
      y = yAxis + (y - yAxis) * (1 - radialSlim)
      z = zAxis + (z - zAxis) * (1 - radialSlim)

      const shoulderPull =
        0.018 *
        (1 - THREE.MathUtils.smoothstep(Math.abs(x), 0.2, 0.4)) *
        Math.min(1, wUA)
      x -= Math.sign(x) * shoulderPull
    }

    // 3. Slim muscular thighs while preserving pelvis & knee transitions
    if (wThigh > 0 && y > 0.5 && y < 0.96) {
      const hipFade = 1 - THREE.MathUtils.smoothstep(y, 0.84, 0.96)
      const kneeFade = THREE.MathUtils.smoothstep(y, 0.5, 0.6)
      const thSlim = 0.22 * Math.min(1, wThigh) * hipFade * kneeFade
      const cx = (x >= 0 ? 1 : -1) * 0.108
      const cz = -0.036
      x = cx + (x - cx) * (1 - thSlim)
      z = cz + (z - cz) * (1 - thSlim)
    }

    posAttr.setXYZ(v, x, y, z)
  }

  posAttr.needsUpdate = true
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}

function blendTop4SkinWeights(
  jA: [number, number, number, number],
  wA: [number, number, number, number],
  jB: [number, number, number, number],
  wB: [number, number, number, number],
  t: number,
): {
  joints: [number, number, number, number]
  weights: [number, number, number, number]
} {
  const combined = new Map<number, number>()
  const w0 = 1 - t
  for (let k = 0; k < 4; k++) {
    if (wA[k] > 0) {
      combined.set(jA[k], (combined.get(jA[k]) ?? 0) + wA[k] * w0)
    }
    if (wB[k] > 0) {
      combined.set(jB[k], (combined.get(jB[k]) ?? 0) + wB[k] * t)
    }
  }

  const sorted = Array.from(combined.entries()).sort((a, b) => b[1] - a[1])
  const joints: [number, number, number, number] = [0, 0, 0, 0]
  const weights: [number, number, number, number] = [0, 0, 0, 0]
  let total = 0
  for (let k = 0; k < 4 && k < sorted.length; k++) {
    joints[k] = sorted[k][0]
    weights[k] = sorted[k][1]
    total += sorted[k][1]
  }
  if (total > 0) {
    for (let k = 0; k < 4; k++) weights[k] /= total
  } else {
    weights[0] = 1
  }
  return { joints, weights }
}

/**
 * Exact triangle-plane/surface clipper along scalar field f(x, y, z) >= 0.
 * Splits crossed edges seamlessly and blends UVs and top-4 bone weights.
 */
export function clipSkinnedGeometryByField(
  sourceGeo: THREE.BufferGeometry,
  fieldFn: (x: number, y: number, z: number) => number,
): THREE.BufferGeometry {
  const posAttr = sourceGeo.getAttribute('position') as THREE.BufferAttribute
  const uvAttr = sourceGeo.getAttribute('uv') as
    THREE.BufferAttribute | undefined
  const skinIndexAttr = sourceGeo.getAttribute(
    'skinIndex',
  ) as THREE.BufferAttribute
  const skinWeightAttr = sourceGeo.getAttribute(
    'skinWeight',
  ) as THREE.BufferAttribute
  const indexAttr = sourceGeo.getIndex()

  const vertCount = posAttr.count
  const fieldVals = new Float32Array(vertCount)
  for (let v = 0; v < vertCount; v++) {
    fieldVals[v] = fieldFn(posAttr.getX(v), posAttr.getY(v), posAttr.getZ(v))
  }

  const outPos: number[] = []
  const outUv: number[] = []
  const outJoints: number[] = []
  const outWeights: number[] = []
  const outIndices: number[] = []

  const origCopyMap = new Map<number, number>()
  const edgeSplitMap = new Map<string, number>()

  const pushOrig = (v: number): number => {
    const cached = origCopyMap.get(v)
    if (cached !== undefined) return cached
    const id = outPos.length / 3
    outPos.push(posAttr.getX(v), posAttr.getY(v), posAttr.getZ(v))
    outUv.push(uvAttr ? uvAttr.getX(v) : 0, uvAttr ? uvAttr.getY(v) : 0)
    outJoints.push(
      skinIndexAttr.getX(v),
      skinIndexAttr.getY(v),
      skinIndexAttr.getZ(v),
      skinIndexAttr.getW(v),
    )
    outWeights.push(
      skinWeightAttr.getX(v),
      skinWeightAttr.getY(v),
      skinWeightAttr.getZ(v),
      skinWeightAttr.getW(v),
    )
    origCopyMap.set(v, id)
    return id
  }

  const splitEdge = (a: number, b: number): number => {
    const ek = a < b ? `${a}|${b}` : `${b}|${a}`
    const cached = edgeSplitMap.get(ek)
    if (cached !== undefined) return cached

    const fa = fieldVals[a]
    const fb = fieldVals[b]
    const denom = fa - fb
    const t =
      Math.abs(denom) > 1e-8 ? THREE.MathUtils.clamp(fa / denom, 0, 1) : 0.5

    const id = outPos.length / 3
    outPos.push(
      THREE.MathUtils.lerp(posAttr.getX(a), posAttr.getX(b), t),
      THREE.MathUtils.lerp(posAttr.getY(a), posAttr.getY(b), t),
      THREE.MathUtils.lerp(posAttr.getZ(a), posAttr.getZ(b), t),
    )
    outUv.push(
      uvAttr ? THREE.MathUtils.lerp(uvAttr.getX(a), uvAttr.getX(b), t) : 0,
      uvAttr ? THREE.MathUtils.lerp(uvAttr.getY(a), uvAttr.getY(b), t) : 0,
    )

    const jA: [number, number, number, number] = [
      Math.round(skinIndexAttr.getX(a)),
      Math.round(skinIndexAttr.getY(a)),
      Math.round(skinIndexAttr.getZ(a)),
      Math.round(skinIndexAttr.getW(a)),
    ]
    const wA: [number, number, number, number] = [
      skinWeightAttr.getX(a),
      skinWeightAttr.getY(a),
      skinWeightAttr.getZ(a),
      skinWeightAttr.getW(a),
    ]
    const jB: [number, number, number, number] = [
      Math.round(skinIndexAttr.getX(b)),
      Math.round(skinIndexAttr.getY(b)),
      Math.round(skinIndexAttr.getZ(b)),
      Math.round(skinIndexAttr.getW(b)),
    ]
    const wB: [number, number, number, number] = [
      skinWeightAttr.getX(b),
      skinWeightAttr.getY(b),
      skinWeightAttr.getZ(b),
      skinWeightAttr.getW(b),
    ]
    const blended = blendTop4SkinWeights(jA, wA, jB, wB, t)
    outJoints.push(...blended.joints)
    outWeights.push(...blended.weights)

    edgeSplitMap.set(ek, id)
    return id
  }

  const triCount = indexAttr
    ? Math.floor(indexAttr.count / 3)
    : Math.floor(vertCount / 3)

  for (let t = 0; t < triCount; t++) {
    const tri = indexAttr
      ? [
          indexAttr.getX(t * 3),
          indexAttr.getX(t * 3 + 1),
          indexAttr.getX(t * 3 + 2),
        ]
      : [t * 3, t * 3 + 1, t * 3 + 2]

    const inside = [
      fieldVals[tri[0]] >= 0,
      fieldVals[tri[1]] >= 0,
      fieldVals[tri[2]] >= 0,
    ]
    const inCount =
      (inside[0] ? 1 : 0) + (inside[1] ? 1 : 0) + (inside[2] ? 1 : 0)
    if (inCount === 0) continue

    if (inCount === 3) {
      outIndices.push(pushOrig(tri[0]), pushOrig(tri[1]), pushOrig(tri[2]))
      continue
    }

    if (inCount === 1) {
      const i0 = inside[0] ? 0 : inside[1] ? 1 : 2
      const vIn = tri[i0]
      const vOut1 = tri[(i0 + 1) % 3]
      const vOut2 = tri[(i0 + 2) % 3]
      outIndices.push(
        pushOrig(vIn),
        splitEdge(vIn, vOut1),
        splitEdge(vIn, vOut2),
      )
    } else {
      const o0 = !inside[0] ? 0 : !inside[1] ? 1 : 2
      const vOut = tri[o0]
      const vIn1 = tri[(o0 + 1) % 3]
      const vIn2 = tri[(o0 + 2) % 3]
      const p1 = splitEdge(vIn1, vOut)
      const p2 = splitEdge(vIn2, vOut)
      const k1 = pushOrig(vIn1)
      const k2 = pushOrig(vIn2)
      outIndices.push(k1, k2, p2, k1, p2, p1)
    }
  }

  const res = new THREE.BufferGeometry()
  res.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3))
  res.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2))
  res.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(outJoints, 4))
  res.setAttribute(
    'skinWeight',
    new THREE.Float32BufferAttribute(outWeights, 4),
  )
  res.setIndex(outIndices)
  res.computeVertexNormals()
  res.computeBoundingSphere()
  return res
}

function mergeSkinnedGeometries(
  geos: THREE.BufferGeometry[],
): THREE.BufferGeometry {
  const pos: number[] = []
  const uv: number[] = []
  const joints: number[] = []
  const weights: number[] = []
  const indices: number[] = []

  for (const g of geos) {
    const base = pos.length / 3
    const pAttr = g.getAttribute('position') as THREE.BufferAttribute
    const uvAttr = g.getAttribute('uv') as THREE.BufferAttribute | undefined
    const jAttr = g.getAttribute('skinIndex') as THREE.BufferAttribute
    const wAttr = g.getAttribute('skinWeight') as THREE.BufferAttribute
    const iAttr = g.getIndex()

    for (let v = 0; v < pAttr.count; v++) {
      pos.push(pAttr.getX(v), pAttr.getY(v), pAttr.getZ(v))
      uv.push(uvAttr ? uvAttr.getX(v) : 0, uvAttr ? uvAttr.getY(v) : 0)
      joints.push(jAttr.getX(v), jAttr.getY(v), jAttr.getZ(v), jAttr.getW(v))
      weights.push(wAttr.getX(v), wAttr.getY(v), wAttr.getZ(v), wAttr.getW(v))
    }

    if (iAttr) {
      for (let i = 0; i < iAttr.count; i++) indices.push(base + iAttr.getX(i))
    } else {
      for (let v = 0; v < pAttr.count; v++) indices.push(base + v)
    }
  }

  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4))
  out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4))
  out.setIndex(indices)
  out.computeVertexNormals()
  out.computeBoundingSphere()
  return out
}

interface WeldedGraph {
  groupCount: number
  vertToGroup: Int32Array
  groupVerts: number[][]
  groupPos: Float32Array
  neighbors: number[][]
  boundaryEdges: Array<{ a: number; b: number; ga: number; gb: number }>
  groupIsBoundary: Uint8Array
}

function buildWeldedGraph(geo: THREE.BufferGeometry): WeldedGraph {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute
  const indexAttr = geo.getIndex()!
  const vCount = posAttr.count

  const keyToGroup = new Map<string, number>()
  const vertToGroup = new Int32Array(vCount)
  const groupVerts: number[][] = []
  const groupPosArr: number[] = []

  for (let v = 0; v < vCount; v++) {
    const x = posAttr.getX(v)
    const y = posAttr.getY(v)
    const z = posAttr.getZ(v)
    const k = positionKey(x, y, z)
    let gid = keyToGroup.get(k)
    if (gid === undefined) {
      gid = groupVerts.length
      keyToGroup.set(k, gid)
      groupVerts.push([])
      groupPosArr.push(x, y, z)
    }
    vertToGroup[v] = gid
    groupVerts[gid].push(v)
  }

  const groupCount = groupVerts.length
  const neighborSets: Array<Set<number>> = Array.from(
    { length: groupCount },
    () => new Set<number>(),
  )
  const edgeIncidence = new Map<
    string,
    Array<{ a: number; b: number; ga: number; gb: number }>
  >()

  for (let t = 0; t < indexAttr.count; t += 3) {
    const tri = [
      indexAttr.getX(t),
      indexAttr.getX(t + 1),
      indexAttr.getX(t + 2),
    ]
    for (let e = 0; e < 3; e++) {
      const a = tri[e]
      const b = tri[(e + 1) % 3]
      const ga = vertToGroup[a]
      const gb = vertToGroup[b]
      if (ga === gb) continue
      neighborSets[ga].add(gb)
      neighborSets[gb].add(ga)

      const ek = ga < gb ? `${ga}|${gb}` : `${gb}|${ga}`
      let list = edgeIncidence.get(ek)
      if (!list) {
        list = []
        edgeIncidence.set(ek, list)
      }
      list.push({ a, b, ga, gb })
    }
  }

  const groupIsBoundary = new Uint8Array(groupCount)
  const boundaryEdges: Array<{ a: number; b: number; ga: number; gb: number }> =
    []

  for (const list of edgeIncidence.values()) {
    if (list.length === 1) {
      const edge = list[0]
      boundaryEdges.push(edge)
      groupIsBoundary[edge.ga] = 1
      groupIsBoundary[edge.gb] = 1
    }
  }

  return {
    groupCount,
    vertToGroup,
    groupVerts,
    groupPos: new Float32Array(groupPosArr),
    neighbors: neighborSets.map((s) => Array.from(s)),
    boundaryEdges,
    groupIsBoundary,
  }
}

function taubinSmoothWelded(
  graph: WeldedGraph,
  iterations: number,
  lambda = 0.48,
  mu = -0.44,
  weightByGroup?: (gid: number, x: number, y: number, z: number) => number,
): void {
  const n = graph.groupCount
  const cur = graph.groupPos
  const next = new Float32Array(cur.length)

  const step = (factor: number) => {
    for (let g = 0; g < n; g++) {
      const x = cur[g * 3]
      const y = cur[g * 3 + 1]
      const z = cur[g * 3 + 2]
      const nbrs = graph.neighbors[g]
      const w = weightByGroup
        ? weightByGroup(g, x, y, z)
        : graph.groupIsBoundary[g]
          ? 0.25
          : 1
      if (nbrs.length === 0 || w <= 0) {
        next[g * 3] = x
        next[g * 3 + 1] = y
        next[g * 3 + 2] = z
        continue
      }
      let sx = 0
      let sy = 0
      let sz = 0
      for (let k = 0; k < nbrs.length; k++) {
        const nb = nbrs[k]
        sx += cur[nb * 3]
        sy += cur[nb * 3 + 1]
        sz += cur[nb * 3 + 2]
      }
      const inv = 1 / nbrs.length
      next[g * 3] = x + (sx * inv - x) * factor * w
      next[g * 3 + 1] = y + (sy * inv - y) * factor * w
      next[g * 3 + 2] = z + (sz * inv - z) * factor * w
    }
    cur.set(next)
  }

  for (let i = 0; i < iterations; i++) {
    step(lambda)
    step(mu)
  }
}

function writeGraphPositions(
  geo: THREE.BufferGeometry,
  graph: WeldedGraph,
): Float32Array {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute
  for (let g = 0; g < graph.groupCount; g++) {
    const x = graph.groupPos[g * 3]
    const y = graph.groupPos[g * 3 + 1]
    const z = graph.groupPos[g * 3 + 2]
    for (const v of graph.groupVerts[g]) {
      posAttr.setXYZ(v, x, y, z)
    }
  }
  posAttr.needsUpdate = true
  geo.computeVertexNormals()

  // Return seam-averaged normals per spatial group
  const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute
  const groupNorm = new Float32Array(graph.groupCount * 3)
  for (let g = 0; g < graph.groupCount; g++) {
    let nx = 0
    let ny = 0
    let nz = 0
    for (const v of graph.groupVerts[g]) {
      nx += normAttr.getX(v)
      ny += normAttr.getY(v)
      nz += normAttr.getZ(v)
    }
    const len = Math.hypot(nx, ny, nz) || 1
    groupNorm[g * 3] = nx / len
    groupNorm[g * 3 + 1] = ny / len
    groupNorm[g * 3 + 2] = nz / len
    for (const v of graph.groupVerts[g]) {
      normAttr.setXYZ(
        v,
        groupNorm[g * 3],
        groupNorm[g * 3 + 1],
        groupNorm[g * 3 + 2],
      )
    }
  }
  normAttr.needsUpdate = true
  return groupNorm
}

/**
 * Adds solid 3D turned-in fabric rims along clean cut boundary loops
 * so collars, cuffs, hems, and ankles look tailored rather than paper-thin.
 */
function finalizeGarmentWithInnerHem(
  geo: THREE.BufferGeometry,
  graph: WeldedGraph,
  groupNorm: Float32Array,
  hemInset: number,
  filterEdge?: (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
  ) => boolean,
): THREE.BufferGeometry {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute
  const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute
  const uvAttr = geo.getAttribute('uv') as THREE.BufferAttribute
  const jAttr = geo.getAttribute('skinIndex') as THREE.BufferAttribute
  const wAttr = geo.getAttribute('skinWeight') as THREE.BufferAttribute
  const srcIndex = geo.getIndex()!

  const outPos = Array.from(posAttr.array as Float32Array)
  const outNorm = Array.from(normAttr.array as Float32Array)
  const outUv = Array.from(uvAttr.array as Float32Array)
  const outJoints = Array.from(jAttr.array as Uint16Array)
  const outWeights = Array.from(wAttr.array as Float32Array)

  const outerIndices = Array.from(srcIndex.array as ArrayLike<number>)
  const hemIndices: number[] = []
  const innerCopyByVert = new Map<number, number>()

  const getInner = (v: number): number => {
    const cached = innerCopyByVert.get(v)
    if (cached !== undefined) return cached
    const g = graph.vertToGroup[v]
    const px = posAttr.getX(v) - groupNorm[g * 3] * hemInset
    const py = posAttr.getY(v) - groupNorm[g * 3 + 1] * hemInset
    const pz = posAttr.getZ(v) - groupNorm[g * 3 + 2] * hemInset

    const id = outPos.length / 3
    outPos.push(px, py, pz)
    outNorm.push(
      -groupNorm[g * 3],
      -groupNorm[g * 3 + 1],
      -groupNorm[g * 3 + 2],
    )
    outUv.push(uvAttr.getX(v), uvAttr.getY(v))
    outJoints.push(jAttr.getX(v), jAttr.getY(v), jAttr.getZ(v), jAttr.getW(v))
    outWeights.push(wAttr.getX(v), wAttr.getY(v), wAttr.getZ(v), wAttr.getW(v))
    innerCopyByVert.set(v, id)
    return id
  }

  for (const edge of graph.boundaryEdges) {
    if (
      filterEdge &&
      !filterEdge(
        posAttr.getX(edge.a),
        posAttr.getY(edge.a),
        posAttr.getZ(edge.a),
        posAttr.getX(edge.b),
        posAttr.getY(edge.b),
        posAttr.getZ(edge.b),
      )
    ) {
      continue
    }
    const aIn = getInner(edge.a)
    const bIn = getInner(edge.b)
    hemIndices.push(edge.b, edge.a, aIn, edge.b, aIn, bIn)
  }

  const res = new THREE.BufferGeometry()
  res.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3))
  res.setAttribute('normal', new THREE.Float32BufferAttribute(outNorm, 3))
  res.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2))
  res.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(outJoints, 4))
  res.setAttribute(
    'skinWeight',
    new THREE.Float32BufferAttribute(outWeights, 4),
  )

  const allIdx = outerIndices.concat(hemIndices)
  res.setIndex(allIdx)
  res.addGroup(0, outerIndices.length, 0)
  res.addGroup(outerIndices.length, hemIndices.length, 1)
  res.computeBoundingSphere()
  return res
}

/**
 * Builds the separate loose T-shirt SkinnedMesh from the slimmed bind-pose body:
 * ~2 cm outward offset, smoothed across chest/abs/back, straight sleeves & hem.
 */
export function buildLooseTshirtGeometry(
  slimBodyGeo: THREE.BufferGeometry,
): THREE.BufferGeometry {
  const hemClipped = clipSkinnedGeometryByField(
    slimBodyGeo,
    (_x, y) => y - TSHIRT_HEM_Y,
  )
  const sleeveClipped = clipSkinnedGeometryByField(
    hemClipped,
    (x) => TSHIRT_SLEEVE_X - Math.abs(x),
  )
  const collarClipped = clipSkinnedGeometryByField(sleeveClipped, (x, y, z) =>
    y < 1.38 ? 1 : crewCollarHeightAt(x, z) - y,
  )
  hemClipped.dispose()
  sleeveClipped.dispose()

  const graph = buildWeldedGraph(collarClipped)
  const gp = graph.groupPos

  // Bridge chest/abs/lower-back concavities & relax waist drape before smoothing
  for (let g = 0; g < graph.groupCount; g++) {
    let x = gp[g * 3]
    const y = gp[g * 3 + 1]
    let z = gp[g * 3 + 2]

    if (Math.abs(x) < 0.21 && y >= TSHIRT_HEM_Y && y <= 1.48) {
      // Smooth front sternum/ab hollows toward gentle cotton drape
      if (z > 0.005 && Math.abs(x) < 0.13) {
        const chestDrop = THREE.MathUtils.clamp((1.34 - y) / 0.36, 0, 1)
        const targetMinZ =
          (0.098 - 0.012 * chestDrop) * Math.exp(-(x * x) / 0.025)
        if (z < targetMinZ) {
          z = THREE.MathUtils.lerp(z, targetMinZ, 0.72)
        }
      }
      // Bridge lower-back lordosis spine hollow so shirt hangs straight down
      if (z < -0.04 && y < 1.38 && Math.abs(x) < 0.125) {
        const latFade = Math.exp(-(x * x) / (0.1 * 0.1))
        const targetBackZ = -0.134 * latFade - 0.04 * (1 - latFade)
        if (z > targetBackZ) {
          z = THREE.MathUtils.lerp(z, targetBackZ, 0.8)
        }
      }
      // Straighten narrow waist pinch so hem falls smoothly over jeans
      const waistBand = Math.exp(-Math.pow((y - 1.13) / 0.14, 2))
      if (Math.abs(x) > 0.075 && waistBand > 0.05) {
        const minSideX = 0.148
        if (Math.abs(x) < minSideX) {
          x =
            Math.sign(x) *
            THREE.MathUtils.lerp(Math.abs(x), minSideX, waistBand * 0.75)
        }
      }
    }

    // Round sleeve fabric loosely around slimmed arm axis
    if (Math.abs(x) > 0.23 && y > 1.33) {
      const armT = THREE.MathUtils.smoothstep(
        Math.abs(x),
        0.23,
        TSHIRT_SLEEVE_X,
      )
      const yAxis = 1.448
      const zAxis = -0.073
      const dy = y - yAxis
      const dz = z - zAxis
      const r = Math.hypot(dy, dz)
      if (r > 0.015 && r < 0.068) {
        const scaleR = THREE.MathUtils.lerp(r, 0.068, 0.45 * armT) / r
        gp[g * 3 + 1] = yAxis + dy * scaleR
        z = zAxis + dz * scaleR
      }
    }

    gp[g * 3] = x
    gp[g * 3 + 2] = z
  }

  taubinSmoothWelded(graph, 10, 0.5, -0.44, (g, x, y) => {
    if (graph.groupIsBoundary[g]) {
      // Allow collar boundary to smooth softly, keep cut hem & sleeves dead-straight
      return Math.abs(y - TSHIRT_HEM_Y) < 0.004 ||
        Math.abs(Math.abs(x) - TSHIRT_SLEEVE_X) < 0.004
        ? 0
        : 0.35
    }
    return 1
  })

  // Snap straight boundary rings before computing outward offset
  for (let g = 0; g < graph.groupCount; g++) {
    if (!graph.groupIsBoundary[g]) continue
    const x = gp[g * 3]
    const y = gp[g * 3 + 1]
    if (Math.abs(y - TSHIRT_HEM_Y) < 0.005) gp[g * 3 + 1] = TSHIRT_HEM_Y
    if (Math.abs(Math.abs(x) - TSHIRT_SLEEVE_X) < 0.005) {
      gp[g * 3] = Math.sign(x) * TSHIRT_SLEEVE_X
    }
  }

  const smoothNorms = writeGraphPositions(collarClipped, graph)

  // Offset outward ~2 cm (0.0215 raw units) while keeping crew neckline tailored
  for (let g = 0; g < graph.groupCount; g++) {
    const x = gp[g * 3]
    const y = gp[g * 3 + 1]
    const z = gp[g * 3 + 2]
    const nx = smoothNorms[g * 3]
    const ny = smoothNorms[g * 3 + 1]
    const nz = smoothNorms[g * 3 + 2]

    const isHemEdge = Math.abs(y - TSHIRT_HEM_Y) < 0.004
    const isSleeveEdge = Math.abs(Math.abs(x) - TSHIRT_SLEEVE_X) < 0.004
    const collarY = crewCollarHeightAt(x, z)
    const collarDist =
      Math.abs(x) < 0.125 && y > 1.4 ? Math.max(0, collarY - y) : 1
    const collarTaper = THREE.MathUtils.smoothstep(collarDist, 0, 0.04)

    const hemEase =
      1 + 0.14 * (1 - THREE.MathUtils.smoothstep(y, TSHIRT_HEM_Y, 1.12))
    const offset = 0.0085 + (0.0215 * hemEase - 0.0085) * collarTaper

    // Keep straight hem Y and sleeve X planes razor-clean while offsetting radially
    gp[g * 3] = isSleeveEdge ? x : x + nx * offset
    gp[g * 3 + 1] = isHemEdge ? TSHIRT_HEM_Y : y + ny * offset
    gp[g * 3 + 2] = z + nz * offset
  }

  const finalNorms = writeGraphPositions(collarClipped, graph)
  const finalShirt = finalizeGarmentWithInnerHem(
    collarClipped,
    graph,
    finalNorms,
    0.0055,
  )
  collarClipped.dispose()
  return finalShirt
}

function legCenterAtY(sideSign: number, y: number): { cx: number; cz: number } {
  const t = THREE.MathUtils.clamp((0.97 - y) / 0.89, 0, 1)
  return {
    cx: sideSign * THREE.MathUtils.lerp(0.106, 0.124, t),
    cz: THREE.MathUtils.lerp(-0.036, -0.076, t),
  }
}

/**
 * Builds the separate straight-fit jeans SkinnedMesh from slimmed bind-pose body:
 * ~1.5 cm offset at hips smoothed over buttocks, straight wide cut at calves and ankles.
 */
export function buildStraightJeansGeometry(
  slimBodyGeo: THREE.BufferGeometry,
): THREE.BufferGeometry {
  const waistClipped = clipSkinnedGeometryByField(
    slimBodyGeo,
    (_x, y) => JEANS_WAIST_Y - y,
  )
  const ankleClipped = clipSkinnedGeometryByField(
    waistClipped,
    (_x, y) => y - JEANS_ANKLE_Y,
  )
  waistClipped.dispose()

  const graph = buildWeldedGraph(ankleClipped)
  const gp = graph.groupPos

  // Smooth buttocks & hips and enforce straight-fit leg radii before normal offset
  for (let g = 0; g < graph.groupCount; g++) {
    let x = gp[g * 3]
    const y = gp[g * 3 + 1]
    let z = gp[g * 3 + 2]

    // Bridge gluteal cleft smoothly so jeans drape cleanly over buttocks
    if (y >= 0.83 && y <= JEANS_WAIST_Y && z < -0.035 && Math.abs(x) < 0.085) {
      const cleftFade = Math.exp(-(x * x) / (0.068 * 0.068))
      const yFade =
        THREE.MathUtils.smoothstep(y, 0.83, 0.91) *
        (1 - THREE.MathUtils.smoothstep(y, 1.0, JEANS_WAIST_Y) * 0.25)
      const bridgeZ = -0.14
      if (z > bridgeZ) {
        z = THREE.MathUtils.lerp(z, bridgeZ, cleftFade * yFade * 0.85)
      }
    }

    // Straight-fit denim leg silhouette (wider at knees, calves, and ankles)
    if (y < 0.82 && Math.abs(x) > 0.005) {
      const side = x >= 0 ? 1 : -1
      const { cx, cz } = legCenterAtY(side, y)
      const dx = x - cx
      const dz = z - cz
      const r = Math.hypot(dx, dz)
      if (r > 0.005) {
        const legBlend = THREE.MathUtils.smoothstep(0.82 - y, 0, 0.14)
        const tDown = THREE.MathUtils.clamp(
          (0.82 - y) / (0.82 - JEANS_ANKLE_Y),
          0,
          1,
        )
        const targetStraightR = THREE.MathUtils.lerp(0.084, 0.075, tDown)
        const desiredR = Math.max(
          r + 0.016,
          THREE.MathUtils.lerp(r, targetStraightR, 0.82),
        )
        const finalR = THREE.MathUtils.lerp(r, desiredR, legBlend)
        const scale = finalR / r
        x = cx + dx * scale
        z = cz + dz * scale
      }
    }

    gp[g * 3] = x
    gp[g * 3 + 2] = z
  }

  taubinSmoothWelded(graph, 8, 0.48, -0.44, (g, _x, y) => {
    if (
      graph.groupIsBoundary[g] &&
      (Math.abs(y - JEANS_WAIST_Y) < 0.004 ||
        Math.abs(y - JEANS_ANKLE_Y) < 0.004)
    ) {
      return 0
    }
    return 1
  })

  // Snap straight ankle & waist boundary rings
  for (let g = 0; g < graph.groupCount; g++) {
    if (!graph.groupIsBoundary[g]) continue
    const y = gp[g * 3 + 1]
    if (Math.abs(y - JEANS_WAIST_Y) < 0.005) gp[g * 3 + 1] = JEANS_WAIST_Y
    if (Math.abs(y - JEANS_ANKLE_Y) < 0.005) gp[g * 3 + 1] = JEANS_ANKLE_Y
  }

  const smoothNorms = writeGraphPositions(ankleClipped, graph)

  // Offset hips ~1.5 cm (0.0165 raw) smoothly widening at calves/ankles
  for (let g = 0; g < graph.groupCount; g++) {
    const x = gp[g * 3]
    const y = gp[g * 3 + 1]
    const z = gp[g * 3 + 2]
    const nx = smoothNorms[g * 3]
    const ny = smoothNorms[g * 3 + 1]
    const nz = smoothNorms[g * 3 + 2]

    const isHorizontalRim =
      Math.abs(y - JEANS_WAIST_Y) < 0.004 || Math.abs(y - JEANS_ANKLE_Y) < 0.004
    const calfBoost = THREE.MathUtils.smoothstep(0.65 - y, 0, 0.55)
    const offset = 0.0165 + 0.008 * calfBoost

    gp[g * 3] = x + nx * offset
    gp[g * 3 + 1] = isHorizontalRim ? y : y + ny * offset
    gp[g * 3 + 2] = z + nz * offset
  }

  const finalNorms = writeGraphPositions(ankleClipped, graph)
  const finalJeans = finalizeGarmentWithInnerHem(
    ankleClipped,
    graph,
    finalNorms,
    0.006,
  )
  ankleClipped.dispose()
  return finalJeans
}

/**
 * Clips away torso, shoulders, upper arms, hips, legs, and feet under clothes so
 * only exposed skin (plus tiny ~2.5 cm tucked collars at neck, cuffs, and ankles) renders.
 */
export function clipSkinBodyUnderClothes(
  slimBodyGeo: THREE.BufferGeometry,
): THREE.BufferGeometry {
  const headNeck = clipSkinnedGeometryByField(slimBodyGeo, (x, y, z) =>
    Math.abs(x) > 0.14 ? -1 : y - (crewCollarHeightAt(x, z) - 0.025),
  )

  const armL = clipSkinnedGeometryByField(slimBodyGeo, (x, y) =>
    y < 1.2 ? -1 : x - (TSHIRT_SLEEVE_X - 0.028),
  )
  const armR = clipSkinnedGeometryByField(slimBodyGeo, (x, y) =>
    y < 1.2 ? -1 : -x - (TSHIRT_SLEEVE_X - 0.028),
  )

  // Tiny tucked ankle skin ring only between sneaker collar (0.068) and jeans hem (0.102)
  const ankleTop = clipSkinnedGeometryByField(slimBodyGeo, (_x, y) => 0.102 - y)
  const ankles = clipSkinnedGeometryByField(ankleTop, (_x, y) => y - 0.068)
  ankleTop.dispose()

  const aPos = ankles.getAttribute('position') as THREE.BufferAttribute
  for (let v = 0; v < aPos.count; v++) {
    const x = aPos.getX(v)
    const z = aPos.getZ(v)
    const side = x >= 0 ? 1 : -1
    const cx = side * 0.12
    const cz = -0.075
    aPos.setX(v, cx + (x - cx) * 0.88)
    aPos.setZ(v, cz + (z - cz) * 0.88)
  }

  const combined = mergeSkinnedGeometries([headNeck, armL, armR, ankles])
  headNeck.dispose()
  armL.dispose()
  armR.dispose()
  ankles.dispose()
  return combined
}

/**
 * Builds structured low-top court sneakers (dark rubber outsole, dark toe cap + heel
 * stabilizer, matte off-white upper + lace bars) skinned to foot & ball bones.
 */
export function buildSneakerPairSkinnedGeometry(
  boneNames: string[],
): THREE.BufferGeometry {
  const pos: number[] = []
  const uv: number[] = []
  const joints: number[] = []
  const weights: number[] = []

  const soleIndices: number[] = []
  const capIndices: number[] = []
  const upperIndices: number[] = []

  const indexByName = new Map<string, number>()
  boneNames.forEach((name, idx) => indexByName.set(name, idx))

  const pushBox = (
    cx: number,
    cy: number,
    cz: number,
    wx: number,
    wy: number,
    wz: number,
    rx: number,
    footIdx: number,
    ballIdx: number,
    targetList: number[],
  ) => {
    const box = new THREE.BoxGeometry(wx, wy, wz, 2, 1, 2)
    box.rotateX(rx)
    box.translate(cx, cy, cz)
    const bPos = box.getAttribute('position') as THREE.BufferAttribute
    const bUv = box.getAttribute('uv') as THREE.BufferAttribute
    const bIdx = box.getIndex()!
    const base = pos.length / 3

    for (let v = 0; v < bPos.count; v++) {
      const vx = bPos.getX(v)
      const vy = bPos.getY(v)
      const vz = bPos.getZ(v)
      pos.push(vx, vy, vz)
      uv.push(bUv.getX(v), bUv.getY(v))
      const ballW = THREE.MathUtils.smoothstep(vz, 0.015, 0.068)
      joints.push(footIdx, ballIdx, 0, 0)
      weights.push(1 - ballW, ballW, 0, 0)
    }
    for (let i = 0; i < bIdx.count; i++) {
      targetList.push(base + bIdx.getX(i))
    }
    box.dispose()
  }

  for (const side of [-1, 1] as const) {
    const suffix = side > 0 ? 'l' : 'r'
    const footIdx = indexByName.get(`foot_${suffix}`) ?? 0
    const ballIdx = indexByName.get(`ball_${suffix}`) ?? footIdx

    const xCenter = side * 0.13
    const radialSegs = 20

    // Lofted sneaker cross-section profiles from heel (z=-0.148) to toe tip (z=+0.138)
    interface ShoeSection {
      z: number
      rx: number
      yBottom: number
      yTop: number
      flatness: number
      part: 'heel' | 'mid' | 'toe'
    }
    const upperSections: ShoeSection[] = [
      {
        z: -0.148,
        rx: 0.044,
        yBottom: 0.016,
        yTop: 0.08,
        flatness: 0.72,
        part: 'heel',
      },
      {
        z: -0.122,
        rx: 0.052,
        yBottom: 0.014,
        yTop: 0.084,
        flatness: 0.78,
        part: 'heel',
      },
      {
        z: -0.075,
        rx: 0.054,
        yBottom: 0.014,
        yTop: 0.082,
        flatness: 0.8,
        part: 'mid',
      },
      {
        z: -0.02,
        rx: 0.056,
        yBottom: 0.014,
        yTop: 0.08,
        flatness: 0.82,
        part: 'mid',
      },
      {
        z: 0.032,
        rx: 0.059,
        yBottom: 0.014,
        yTop: 0.068,
        flatness: 0.84,
        part: 'mid',
      },
      {
        z: 0.07,
        rx: 0.058,
        yBottom: 0.015,
        yTop: 0.056,
        flatness: 0.84,
        part: 'toe',
      },
      {
        z: 0.106,
        rx: 0.052,
        yBottom: 0.016,
        yTop: 0.045,
        flatness: 0.8,
        part: 'toe',
      },
      {
        z: 0.134,
        rx: 0.034,
        yBottom: 0.019,
        yTop: 0.034,
        flatness: 0.7,
        part: 'toe',
      },
      {
        z: 0.142,
        rx: 0.008,
        yBottom: 0.023,
        yTop: 0.027,
        flatness: 0.5,
        part: 'toe',
      },
    ]

    const buildLoftedHull = (
      sections: ShoeSection[],
      getList: (secIdx: number) => number[],
    ) => {
      const ringStarts: number[] = []
      for (let s = 0; s < sections.length; s++) {
        const sec = sections[s]
        ringStarts.push(pos.length / 3)
        const yc = (sec.yBottom + sec.yTop) * 0.5
        const ry = (sec.yTop - sec.yBottom) * 0.5
        const ballW = THREE.MathUtils.smoothstep(sec.z, 0.012, 0.068)

        for (let r = 0; r < radialSegs; r++) {
          const theta = (r / radialSegs) * Math.PI * 2
          const cosT = Math.cos(theta)
          const sinT = Math.sin(theta)
          // Slightly boxier lower sidewall, softly crowned upper vamp
          const exp = sinT < 0 ? sec.flatness : 1.0
          const sx = Math.sign(cosT) * Math.pow(Math.abs(cosT), exp)
          const sy = Math.sign(sinT) * Math.pow(Math.abs(sinT), exp * 0.85)
          const px = xCenter + sx * sec.rx
          const py = yc + sy * ry
          const pz = sec.z

          pos.push(px, py, pz)
          uv.push(r / radialSegs, s / (sections.length - 1))
          joints.push(footIdx, ballIdx, 0, 0)
          weights.push(1 - ballW, ballW, 0, 0)
        }
      }

      for (let s = 0; s < sections.length - 1; s++) {
        const r0 = ringStarts[s]
        const r1 = ringStarts[s + 1]
        const list = getList(s)
        for (let r = 0; r < radialSegs; r++) {
          const rNext = (r + 1) % radialSegs
          const a = r0 + r
          const b = r0 + rNext
          const c = r1 + r
          const d = r1 + rNext
          list.push(a, c, b, b, c, d)
        }
      }

      // Cap front & back poles cleanly
      const firstRing = ringStarts[0]
      const firstSec = sections[0]
      const backCenter = pos.length / 3
      pos.push(xCenter, (firstSec.yBottom + firstSec.yTop) * 0.5, firstSec.z)
      uv.push(0.5, 0)
      joints.push(footIdx, ballIdx, 0, 0)
      weights.push(1, 0, 0, 0)
      const firstList = getList(0)
      for (let r = 0; r < radialSegs; r++) {
        const rNext = (r + 1) % radialSegs
        firstList.push(backCenter, firstRing + r, firstRing + rNext)
      }

      const lastIdx = sections.length - 1
      const lastRing = ringStarts[lastIdx]
      const lastSec = sections[lastIdx]
      const frontCenter = pos.length / 3
      pos.push(
        xCenter,
        (lastSec.yBottom + lastSec.yTop) * 0.5,
        lastSec.z + 0.002,
      )
      uv.push(0.5, 1)
      joints.push(footIdx, ballIdx, 0, 0)
      weights.push(0, 1, 0, 0)
      const lastList = getList(lastIdx - 1)
      for (let r = 0; r < radialSegs; r++) {
        const rNext = (r + 1) % radialSegs
        lastList.push(frontCenter, lastRing + rNext, lastRing + r)
      }
    }

    // 1. Dark charcoal sole & midsole wrap (flat bottom resting cleanly on y=-0.010 -> ground 0)
    const soleSections: ShoeSection[] = [
      {
        z: -0.151,
        rx: 0.047,
        yBottom: -0.01,
        yTop: 0.02,
        flatness: 0.5,
        part: 'heel',
      },
      {
        z: -0.115,
        rx: 0.056,
        yBottom: -0.01,
        yTop: 0.022,
        flatness: 0.45,
        part: 'heel',
      },
      {
        z: -0.04,
        rx: 0.058,
        yBottom: -0.01,
        yTop: 0.022,
        flatness: 0.45,
        part: 'mid',
      },
      {
        z: 0.045,
        rx: 0.063,
        yBottom: -0.01,
        yTop: 0.023,
        flatness: 0.45,
        part: 'mid',
      },
      {
        z: 0.095,
        rx: 0.058,
        yBottom: -0.009,
        yTop: 0.024,
        flatness: 0.48,
        part: 'toe',
      },
      {
        z: 0.132,
        rx: 0.041,
        yBottom: -0.005,
        yTop: 0.024,
        flatness: 0.55,
        part: 'toe',
      },
      {
        z: 0.145,
        rx: 0.014,
        yBottom: 0.004,
        yTop: 0.022,
        flatness: 0.65,
        part: 'toe',
      },
    ]
    buildLoftedHull(soleSections, () => soleIndices)

    // 2. Sneaker upper with darker suede toe cap & heel bumper
    buildLoftedHull(upperSections, (s) => {
      const p = upperSections[s].part
      return p === 'toe' || p === 'heel' ? capIndices : upperIndices
    })

    // 3. Padded tongue & crisp sneaker lace bars across instep
    pushBox(
      xCenter,
      0.08,
      0.008,
      0.046,
      0.018,
      0.06,
      -0.34,
      footIdx,
      ballIdx,
      upperIndices,
    )
    for (let l = 0; l < 4; l++) {
      const tL = l / 3
      const lz = THREE.MathUtils.lerp(-0.014, 0.048, tL)
      const ly = THREE.MathUtils.lerp(0.081, 0.062, tL)
      pushBox(
        xCenter,
        ly,
        lz,
        0.054,
        0.007,
        0.009,
        0,
        footIdx,
        ballIdx,
        upperIndices,
      )
    }
  }

  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4))
  out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4))

  const allIdx = soleIndices.concat(capIndices, upperIndices)
  out.setIndex(allIdx)
  out.addGroup(0, soleIndices.length, 0)
  out.addGroup(soleIndices.length, capIndices.length, 1)
  out.addGroup(soleIndices.length + capIndices.length, upperIndices.length, 2)
  out.computeVertexNormals()
  out.computeBoundingSphere()
  return out
}

interface TshirtSurfaceSampler {
  backZAt: (x: number, y: number) => number
  frontZAt: (x: number, y: number) => number
  topYAt: (x: number, z: number) => number
}

function createTshirtSampler(
  tshirtGeo: THREE.BufferGeometry,
): TshirtSurfaceSampler {
  const pos = tshirtGeo.getAttribute('position') as THREE.BufferAttribute
  const verts: Array<{ x: number; y: number; z: number }> = []
  for (let v = 0; v < pos.count; v++) {
    verts.push({ x: pos.getX(v), y: pos.getY(v), z: pos.getZ(v) })
  }

  const sampleExtreme = (
    tx: number,
    ty: number,
    tz: number | null,
    mode: 'minZ' | 'maxZ' | 'maxY',
  ): number => {
    let best = mode === 'minZ' ? 1 : -2
    let found = false
    for (let i = 0; i < verts.length; i++) {
      const p = verts[i]
      if (Math.abs(p.x - tx) > 0.045) continue
      if (mode !== 'maxY' && Math.abs(p.y - ty) > 0.045) continue
      if (mode === 'maxY' && tz !== null && Math.abs(p.z - tz) > 0.05) continue
      if (mode === 'minZ' && p.z < 0 && (!found || p.z < best)) {
        best = p.z
        found = true
      } else if (mode === 'maxZ' && p.z > -0.04 && (!found || p.z > best)) {
        best = p.z
        found = true
      } else if (mode === 'maxY' && p.y > 1.38 && (!found || p.y > best)) {
        best = p.y
        found = true
      }
    }
    if (found) return best
    return mode === 'minZ' ? -0.155 : mode === 'maxZ' ? 0.115 : 1.505
  }

  return {
    backZAt: (x, y) => sampleExtreme(x, y, null, 'minZ'),
    frontZAt: (x, y) => sampleExtreme(x, y, null, 'maxZ'),
    topYAt: (x, z) => sampleExtreme(x, 1.48, z, 'maxY'),
  }
}

/**
 * Builds a ~40 cm tall x 30 cm wide college backpack sitting flush against the
 * back of the loose t-shirt (shoulder blades to lower back), with two front
 * shoulder straps curving over the shoulders and chest, skinned to torso bones.
 */
export function buildSkinnedBackpackGroup(
  tshirtGeo: THREE.BufferGeometry,
  boneNames: string[],
  skeleton: THREE.Skeleton,
  bindMatrix: THREE.Matrix4,
  modelScale: number,
  extraGeos: THREE.BufferGeometry[],
  extraMats: THREE.Material[],
): THREE.Group {
  const sampler = createTshirtSampler(tshirtGeo)

  // Target scaled dimensions: 0.40 m tall x 0.30 m wide
  const rawHeight = 0.4 / modelScale
  const rawWidth = 0.3 / modelScale
  const rawDepth = 0.125 / modelScale

  const packTopY = 1.478
  const packBotY = packTopY - rawHeight
  const packCenterY = (packTopY + packBotY) * 0.5
  const centerBackZ = sampler.backZAt(0, 1.3)

  const indexByName = new Map<string, number>()
  boneNames.forEach((name, idx) => indexByName.set(name, idx))
  const iSpine02 = indexByName.get('spine_02') ?? 0
  const iSpine03 = indexByName.get('spine_03') ?? iSpine02
  const iClavL = indexByName.get('clavicle_l') ?? iSpine03
  const iClavR = indexByName.get('clavicle_r') ?? iSpine03

  const skinBackpackPart = (
    geo: THREE.BufferGeometry,
    strapSide: -1 | 0 | 1,
  ) => {
    const pos = geo.getAttribute('position') as THREE.BufferAttribute
    const count = pos.count
    const joints = new Uint16Array(count * 4)
    const weights = new Float32Array(count * 4)

    for (let v = 0; v < count; v++) {
      const vx = pos.getX(v)
      const vy = pos.getY(v)
      const vz = pos.getZ(v)
      const wTop = THREE.MathUtils.smoothstep(vy, 1.13, 1.32)

      if (strapSide !== 0 && vy > 1.36 && vz > -0.1) {
        const clav = strapSide > 0 ? iClavL : iClavR
        const wClav =
          0.42 * THREE.MathUtils.smoothstep(Math.abs(vx), 0.06, 0.14)
        joints[v * 4] = iSpine03
        joints[v * 4 + 1] = clav
        weights[v * 4] = 1 - wClav
        weights[v * 4 + 1] = wClav
      } else {
        joints[v * 4] = iSpine03
        joints[v * 4 + 1] = iSpine02
        weights[v * 4] = wTop
        weights[v * 4 + 1] = 1 - wTop
      }
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4))
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4))
    extraGeos.push(geo)
    return geo
  }

  const makeMat = (color: number, roughness: number) => {
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness: 0,
      envMapIntensity: 0.28,
    })
    extraMats.push(m)
    return m
  }

  const bodyMat = makeMat(0xc75a36, 0.88)
  const flapMat = makeMat(0xa84522, 0.88)
  const pocketMat = makeMat(0xd46e48, 0.88)
  const trimMat = makeMat(0x2d333d, 0.91)

  const packGroup = new THREE.Group()
  packGroup.name = 'student-backpack'

  const makeSkinnedPart = (
    name: string,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
  ) => {
    const mesh = new THREE.SkinnedMesh(geo, mat)
    mesh.name = name
    mesh.castShadow = false
    mesh.receiveShadow = false
    mesh.frustumCulled = false
    mesh.bind(skeleton, bindMatrix.clone())
    packGroup.add(mesh)
    return mesh
  }

  // Build contoured rounded pack shell flush to shirt backZ(y)
  const mainGeo = new THREE.BoxGeometry(rawWidth, rawHeight, rawDepth, 6, 8, 4)
  const mPos = mainGeo.getAttribute('position') as THREE.BufferAttribute
  for (let v = 0; v < mPos.count; v++) {
    let lx = mPos.getX(v)
    const ly = mPos.getY(v)
    const lz = mPos.getZ(v)

    const nx = lx / (rawWidth * 0.5)
    const ny = ly / (rawHeight * 0.5)
    const nz = lz / (rawDepth * 0.5)

    // Softly bevel backpack corners and taper upper back toward shoulders
    const cornerSquish = 1 - 0.14 * Math.pow(Math.abs(nx * ny), 1.6)
    const topTaper = 1 - 0.08 * THREE.MathUtils.smoothstep(ny, 0.3, 1.0)
    lx *= cornerSquish * topTaper

    const worldY = packCenterY + ly
    const shirtBack = sampler.backZAt(lx * 0.85, worldY)
    const backTuck =
      nz > 0
        ? 0.003
        : -0.015 * Math.pow(Math.abs(nx), 1.6) -
          0.01 * Math.pow(Math.abs(ny), 2)
    // Front wall of pack rests right on shirt surface (shirtBack + 2mm)
    const zOffsetFromFront = (0.5 - nz * 0.5) * rawDepth
    const worldZ =
      shirtBack + 0.003 - zOffsetFromFront - backTuck * (nz < 0 ? 1 : 0)

    mPos.setXYZ(v, lx, worldY, worldZ)
  }
  mainGeo.computeVertexNormals()
  makeSkinnedPart('backpack-main', skinBackpackPart(mainGeo, 0), bodyMat)

  // Top flap overhang & dark reinforced lower base
  const flapGeo = new THREE.BoxGeometry(
    rawWidth * 0.96,
    rawHeight * 0.24,
    rawDepth * 1.06,
    4,
    3,
    3,
  )
  flapGeo.translate(
    0,
    packTopY - rawHeight * 0.1,
    centerBackZ - rawDepth * 0.52,
  )
  makeSkinnedPart('backpack-flap', skinBackpackPart(flapGeo, 0), flapMat)

  const baseGeo = new THREE.BoxGeometry(
    rawWidth * 0.94,
    rawHeight * 0.16,
    rawDepth * 0.98,
    4,
    2,
    2,
  )
  const baseBackZ = sampler.backZAt(0, packBotY + 0.04)
  baseGeo.translate(
    0,
    packBotY + rawHeight * 0.075,
    baseBackZ - rawDepth * 0.47,
  )
  makeSkinnedPart('backpack-base', skinBackpackPart(baseGeo, 0), trimMat)

  // Outer front storage pocket
  const pocketGeo = new THREE.BoxGeometry(
    rawWidth * 0.72,
    rawHeight * 0.42,
    rawDepth * 0.34,
    4,
    4,
    2,
  )
  const pBackZ = sampler.backZAt(0, packBotY + rawHeight * 0.27)
  pocketGeo.translate(0, packBotY + rawHeight * 0.27, pBackZ - rawDepth * 1.1)
  makeSkinnedPart('backpack-pocket', skinBackpackPart(pocketGeo, 0), pocketMat)

  // Top carry loop
  const loopCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.04, packTopY - 0.005, centerBackZ - rawDepth * 0.35),
    new THREE.Vector3(0, packTopY + 0.032, centerBackZ - rawDepth * 0.42),
    new THREE.Vector3(0.04, packTopY - 0.005, centerBackZ - rawDepth * 0.35),
  ])
  const loopGeo = new THREE.TubeGeometry(loopCurve, 10, 0.009, 6, false)
  makeSkinnedPart('backpack-handle', skinBackpackPart(loopGeo, 0), trimMat)

  // Two shoulder straps hugging smoothly over the shoulders and down the front chest
  for (const side of [-1, 1] as const) {
    const xBackTop = side * (rawWidth * 0.28)
    const xCrest = side * 0.105
    const xChest = side * 0.116
    const xRib = side * 0.152
    const xBotAttach = side * (rawWidth * 0.45)

    const yCrest = Math.max(sampler.topYAt(xCrest, -0.02), 1.5) + 0.008
    const zBackTop = sampler.backZAt(xBackTop, 1.43) - 0.004
    const zCollarFront = sampler.frontZAt(xChest, 1.46) + 0.007
    const zChestHigh = sampler.frontZAt(xChest, 1.38) + 0.007
    const zChestLow = sampler.frontZAt(xChest, 1.24) + 0.007
    const zRibSide = sampler.backZAt(side * 0.135, 1.14) - 0.004

    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(xBackTop, 1.43, zBackTop),
      new THREE.Vector3(xCrest, yCrest, -0.025),
      new THREE.Vector3(xChest, 1.465, zCollarFront),
      new THREE.Vector3(xChest, 1.39, zChestHigh),
      new THREE.Vector3(xChest, 1.25, zChestLow),
      new THREE.Vector3(xRib, 1.15, zRibSide * 0.45),
      new THREE.Vector3(xBotAttach, 1.11, zRibSide - 0.015),
    ])

    // Flattened ribbon-tube cross section so straps lie flat against shirt & chest
    const strapGeo = new THREE.TubeGeometry(path, 32, 0.018, 8, false)
    const stPos = strapGeo.getAttribute('position') as THREE.BufferAttribute
    const samplePt = new THREE.Vector3()
    const outward = new THREE.Vector3()

    for (let v = 0; v < stPos.count; v++) {
      const seg = Math.min(32, Math.floor(v / 9))
      path.getPointAt(seg / 32, samplePt)
      const vx = stPos.getX(v)
      const vy = stPos.getY(v)
      const vz = stPos.getZ(v)
      outward.set(vx - samplePt.x, vy - samplePt.y, vz - samplePt.z)
      // Compress radial thickness perpendicular to width so strap forms a flat padded band
      outward.y *= 0.42
      outward.z *= 0.42
      stPos.setXYZ(
        v,
        samplePt.x + outward.x,
        samplePt.y + outward.y,
        samplePt.z + outward.z,
      )
    }
    strapGeo.computeVertexNormals()
    makeSkinnedPart(
      side > 0 ? 'backpack-strap-l' : 'backpack-strap-r',
      skinBackpackPart(strapGeo, side),
      trimMat,
    )
  }

  return packGroup
}

function sanitizeExistingMaterial(
  mat: THREE.MeshStandardMaterial,
  options: { roughness: number; tintHex?: number; side?: THREE.Side },
): THREE.MeshStandardMaterial {
  mat.normalMap = null
  mat.roughnessMap = null
  mat.metalnessMap = null
  mat.aoMap = null
  mat.emissiveMap = null
  mat.vertexColors = false
  mat.metalness = 0
  mat.roughness = options.roughness
  mat.envMapIntensity = 0.32
  if (options.side !== undefined) {
    mat.side = options.side
  }
  if (options.tintHex !== undefined) {
    mat.color.setHex(options.tintHex)
  }
  if (mat.map) {
    mat.map.colorSpace = THREE.SRGBColorSpace
  }
  mat.needsUpdate = true
  return mat
}

function bindSkinnedMeshToSkeletonByName(
  mesh: THREE.SkinnedMesh,
  targetSkeleton: THREE.Skeleton,
  bindMatrix: THREE.Matrix4,
): void {
  const targetByName = new Map<string, THREE.Bone>()
  for (const bone of targetSkeleton.bones) {
    targetByName.set(bone.name, bone)
  }

  const reboundBones: THREE.Bone[] = []
  const boneInverses: THREE.Matrix4[] = []
  const srcSkeleton = mesh.skeleton

  srcSkeleton.bones.forEach((srcBone, idx) => {
    const matched = targetByName.get(srcBone.name)
    reboundBones.push(matched ?? srcBone)
    const inv = srcSkeleton.boneInverses[idx]
      ? srcSkeleton.boneInverses[idx].clone()
      : new THREE.Matrix4()
    boneInverses.push(inv)
  })

  const newSkeleton = new THREE.Skeleton(reboundBones, boneInverses)
  mesh.bind(newSkeleton, bindMatrix.clone())
}

export interface LoadedStudentCharacter {
  root: THREE.Group
  modelRoot: THREE.Group
  animationTarget: THREE.Object3D
  clips: THREE.AnimationClip[]
  modelScale: number
  backpack: THREE.Group
  dispose: () => void
}

async function loadSanitizedGltf(
  loader: GLTFLoader,
  fileName: string,
): Promise<GLTF> {
  const res = await fetch(`${CAMPUS_MODELS_BASE}${fileName}`)
  if (!res.ok) {
    throw new Error(`Failed to fetch ${fileName}: ${res.status}`)
  }
  const rawJson = (await res.json()) as RawGltfJson
  const sanitized = sanitizeCampusGltfJson(rawJson)
  return loader.parseAsync(JSON.stringify(sanitized), CAMPUS_MODELS_BASE)
}

export async function loadRiggedStudentCharacter(): Promise<LoadedStudentCharacter> {
  THREE.Cache.enabled = true
  const loader = new GLTFLoader()

  const [bodyGltf, hairGltf, animGltf] = await Promise.all([
    loadSanitizedGltf(loader, BODY_MODEL_FILE),
    loadSanitizedGltf(loader, HAIR_MODEL_FILE),
    loader.loadAsync(`${CAMPUS_MODELS_BASE}${ANIMATIONS_MODEL_FILE}`),
  ])

  const root = new THREE.Group()
  root.name = 'student-root'

  const modelRoot = bodyGltf.scene
  modelRoot.name = 'student-rig'
  root.add(modelRoot)

  const extraGeometries: THREE.BufferGeometry[] = []
  const extraMaterials: THREE.Material[] = []

  const bodyMesh = modelRoot.getObjectByName('SuperHero_Male') as
    THREE.SkinnedMesh | undefined
  if (!bodyMesh || !bodyMesh.skeleton) {
    throw new Error('Loaded body model is missing SuperHero_Male SkinnedMesh')
  }

  // Keep skin texture matte & clean; sanitize eyes & eyebrows
  const baseBodyMat = Array.isArray(bodyMesh.material)
    ? (bodyMesh.material[0] as THREE.MeshStandardMaterial)
    : (bodyMesh.material as THREE.MeshStandardMaterial)
  const skinMat = sanitizeExistingMaterial(baseBodyMat.clone(), {
    roughness: 0.88,
    side: THREE.FrontSide,
  })
  extraMaterials.push(skinMat)

  modelRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    obj.castShadow = false
    obj.receiveShadow = false
    if (obj === bodyMesh) return

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const mat of mats) {
      if (!(mat instanceof THREE.MeshStandardMaterial)) continue
      if (obj.name === 'Eyes') {
        sanitizeExistingMaterial(mat, { roughness: 0.72 })
      } else {
        sanitizeExistingMaterial(mat, { roughness: 0.9, tintHex: 0x463428 })
      }
    }
  })

  // 1. Slim body geometry cleanly in bind pose
  const boneNames = bodyMesh.skeleton.bones.map((b) => b.name)
  const slimGeo = slimStudentBodyGeometry(bodyMesh.geometry, boneNames)
  bodyMesh.geometry.dispose()

  // 2. Replace body with clipped skin-only mesh (nothing under clothes)
  bodyMesh.geometry = clipSkinBodyUnderClothes(slimGeo)
  bodyMesh.material = skinMat
  bodyMesh.frustumCulled = false
  baseBodyMat.dispose()

  const meshParent = bodyMesh.parent ?? modelRoot
  const sharedSkeleton = bodyMesh.skeleton
  const sharedBindMatrix = bodyMesh.bindMatrix

  // 3. Separate loose T-shirt SkinnedMesh
  const tshirtGeo = buildLooseTshirtGeometry(slimGeo)
  const tshirtOuterMat = new THREE.MeshStandardMaterial({
    color: 0x36685d,
    roughness: 0.93,
    metalness: 0,
    envMapIntensity: 0.28,
  })
  const tshirtTrimMat = new THREE.MeshStandardMaterial({
    color: 0x264b42,
    roughness: 0.94,
    metalness: 0,
    envMapIntensity: 0.22,
  })
  const tshirtMesh = new THREE.SkinnedMesh(tshirtGeo, [
    tshirtOuterMat,
    tshirtTrimMat,
  ])
  tshirtMesh.name = 'student-tshirt'
  tshirtMesh.castShadow = false
  tshirtMesh.receiveShadow = false
  tshirtMesh.frustumCulled = false
  tshirtMesh.bind(sharedSkeleton, sharedBindMatrix.clone())
  meshParent.add(tshirtMesh)
  extraGeometries.push(tshirtGeo)
  extraMaterials.push(tshirtOuterMat, tshirtTrimMat)

  // 4. Separate straight-fit Jeans SkinnedMesh
  const jeansGeo = buildStraightJeansGeometry(slimGeo)
  const jeansOuterMat = new THREE.MeshStandardMaterial({
    color: 0x233652,
    roughness: 0.94,
    metalness: 0,
    envMapIntensity: 0.25,
  })
  const jeansInnerMat = new THREE.MeshStandardMaterial({
    color: 0x18263b,
    roughness: 0.95,
    metalness: 0,
    envMapIntensity: 0.2,
  })
  const jeansMesh = new THREE.SkinnedMesh(jeansGeo, [
    jeansOuterMat,
    jeansInnerMat,
  ])
  jeansMesh.name = 'student-jeans'
  jeansMesh.castShadow = false
  jeansMesh.receiveShadow = false
  jeansMesh.frustumCulled = false
  jeansMesh.bind(sharedSkeleton, sharedBindMatrix.clone())
  meshParent.add(jeansMesh)
  extraGeometries.push(jeansGeo)
  extraMaterials.push(jeansOuterMat, jeansInnerMat)

  // 5. Real low-top court Sneakers SkinnedMesh
  const sneakersGeo = buildSneakerPairSkinnedGeometry(boneNames)
  const sneakerSoleMat = new THREE.MeshStandardMaterial({
    color: 0x252930,
    roughness: 0.87,
    metalness: 0,
    envMapIntensity: 0.26,
  })
  const sneakerCapMat = new THREE.MeshStandardMaterial({
    color: 0x3b424d,
    roughness: 0.9,
    metalness: 0,
    envMapIntensity: 0.25,
  })
  const sneakerUpperMat = new THREE.MeshStandardMaterial({
    color: 0xe5e3db,
    roughness: 0.85,
    metalness: 0,
    envMapIntensity: 0.3,
  })
  const sneakersMesh = new THREE.SkinnedMesh(sneakersGeo, [
    sneakerSoleMat,
    sneakerCapMat,
    sneakerUpperMat,
  ])
  sneakersMesh.name = 'student-sneakers'
  sneakersMesh.castShadow = false
  sneakersMesh.receiveShadow = false
  sneakersMesh.frustumCulled = false
  sneakersMesh.bind(sharedSkeleton, sharedBindMatrix.clone())
  meshParent.add(sneakersMesh)
  extraGeometries.push(sneakersGeo)
  extraMaterials.push(sneakerSoleMat, sneakerCapMat, sneakerUpperMat)

  slimGeo.dispose()

  // 6. Rebind Hair_SimpleParted SkinnedMesh by bone name
  const hairMesh = hairGltf.scene.getObjectByName('Hair_SimpleParted') as
    THREE.SkinnedMesh | undefined
  if (hairMesh && hairMesh.skeleton) {
    hairMesh.removeFromParent()
    meshParent.add(hairMesh)
    bindSkinnedMeshToSkeletonByName(hairMesh, sharedSkeleton, sharedBindMatrix)
    hairMesh.frustumCulled = false
    hairMesh.geometry.deleteAttribute('color')

    const hairMats = Array.isArray(hairMesh.material)
      ? hairMesh.material
      : [hairMesh.material]
    for (const mat of hairMats) {
      if (mat instanceof THREE.MeshStandardMaterial) {
        sanitizeExistingMaterial(mat, { roughness: 0.9, tintHex: 0x483528 })
      }
    }
  }

  // 7. Compute 1.7 m uniform scale cleanly
  modelRoot.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(modelRoot)
  const rawHeight = Math.max(box.max.y - box.min.y, 0.1)
  const modelScale = CHARACTER_HEIGHT / rawHeight

  // 8. Skinned ~40 cm x 30 cm backpack touching shirt back with two front straps
  const backpack = buildSkinnedBackpackGroup(
    tshirtGeo,
    boneNames,
    sharedSkeleton,
    sharedBindMatrix,
    modelScale,
    extraGeometries,
    extraMaterials,
  )
  meshParent.add(backpack)

  modelRoot.scale.setScalar(modelScale)
  modelRoot.position.y = -box.min.y * modelScale
  root.updateMatrixWorld(true)

  // 9. Strip root motion and relax clenched fists into slightly curled natural fingers
  const clips = relaxFingerAnimationClips(animGltf.animations, sharedSkeleton)

  const dispose = () => {
    const disposedTextures = new Set<THREE.Texture>()
    const disposedMaterials = new Set<THREE.Material>()
    const disposedGeos = new Set<THREE.BufferGeometry>()

    const disposeMat = (mat: THREE.Material) => {
      if (disposedMaterials.has(mat)) return
      disposedMaterials.add(mat)
      const std = mat as THREE.MeshStandardMaterial
      for (const tex of [
        std.map,
        std.normalMap,
        std.roughnessMap,
        std.metalnessMap,
      ]) {
        if (tex && !disposedTextures.has(tex)) {
          disposedTextures.add(tex)
          tex.dispose()
        }
      }
      mat.dispose()
    }

    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry && !disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry)
          obj.geometry.dispose()
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
        for (const m of mats) {
          if (m) disposeMat(m)
        }
      }
    })

    for (const g of extraGeometries) {
      if (!disposedGeos.has(g)) g.dispose()
    }
    for (const m of extraMaterials) {
      disposeMat(m)
    }
  }

  return {
    root,
    modelRoot,
    animationTarget: modelRoot,
    clips,
    modelScale,
    backpack,
    dispose,
  }
}
