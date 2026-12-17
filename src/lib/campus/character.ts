import * as THREE from 'three'

export const PELVIS_BASE_Y = 0.84

export interface StudentJoints {
  root: THREE.Group
  pelvis: THREE.Group
  torso: THREE.Group
  head: THREE.Group
  coatLeftPanel: THREE.Group
  coatRightPanel: THREE.Group
  coatBackPanel: THREE.Group
  backpack: THREE.Group
  leftShoulder: THREE.Group
  leftElbow: THREE.Group
  rightShoulder: THREE.Group
  rightElbow: THREE.Group
  leftHip: THREE.Group
  leftKnee: THREE.Group
  rightHip: THREE.Group
  rightKnee: THREE.Group
}

export interface StudentCharacter {
  joints: StudentJoints
  dispose: () => void
}

const COLORS = {
  skin: 0xe6b48e,
  skinShade: 0xd59b72,
  hair: 0x241d1a,
  eyebrow: 0x221b18,
  sclera: 0xfbfaf6,
  iris: 0x1a1e26,
  mouth: 0xb46d58,
  shirt: 0x2d685b,
  shirtCollar: 0x26584d,
  coat: 0xffffff,
  coatShade: 0xf1f4f8,
  coatButton: 0xcbd3dc,
  trousers: 0x232a36,
  shoeUpper: 0x323b4a,
  shoeAccent: 0x455166,
  shoeSole: 0xf2f2ec,
  backpackMain: 0xd46238,
  backpackFlap: 0xb54c26,
  backpackPocket: 0xe17b54,
  backpackStrap: 0x39414f
} as const

export function createStudentCharacter(): StudentCharacter {
  const geometries: THREE.BufferGeometry[] = []
  const materials: THREE.Material[] = []

  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    geometries.push(geo)
    return geo
  }

  const makeMat = (
    color: number,
    roughness = 0.82,
    extra: Partial<THREE.MeshStandardMaterialParameters> = {}
  ): THREE.MeshStandardMaterial => {
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness: 0.02,
      flatShading: false,
      ...extra
    })
    materials.push(mat)
    return mat
  }

  // Shared materials
  const skinMat = makeMat(COLORS.skin, 0.74)
  const skinShadeMat = makeMat(COLORS.skinShade, 0.76)
  const hairMat = makeMat(COLORS.hair, 0.84)
  const eyebrowMat = makeMat(COLORS.eyebrow, 0.86)
  const scleraMat = makeMat(COLORS.sclera, 0.45, {
    emissive: COLORS.sclera,
    emissiveIntensity: 0.08
  })
  const irisMat = makeMat(COLORS.iris, 0.25)
  const mouthMat = makeMat(COLORS.mouth, 0.78)
  const shirtMat = makeMat(COLORS.shirt, 0.84)
  const shirtCollarMat = makeMat(COLORS.shirtCollar, 0.84)
  const coatMat = makeMat(COLORS.coat, 0.72, {
    metalness: 0.0,
    emissive: COLORS.coat,
    emissiveIntensity: 0.08
  })
  const coatPanelMat = makeMat(COLORS.coat, 0.72, {
    metalness: 0.0,
    emissive: COLORS.coat,
    emissiveIntensity: 0.08,
    side: THREE.DoubleSide
  })
  const coatShadeMat = makeMat(COLORS.coatShade, 0.74, {
    emissive: COLORS.coatShade,
    emissiveIntensity: 0.06
  })
  const buttonMat = makeMat(COLORS.coatButton, 0.55)
  const trousersMat = makeMat(COLORS.trousers, 0.85)
  const shoeUpperMat = makeMat(COLORS.shoeUpper, 0.64)
  const shoeAccentMat = makeMat(COLORS.shoeAccent, 0.62)
  const shoeSoleMat = makeMat(COLORS.shoeSole, 0.72)
  const packMainMat = makeMat(COLORS.backpackMain, 0.72)
  const packFlapMat = makeMat(COLORS.backpackFlap, 0.74)
  const packPocketMat = makeMat(COLORS.backpackPocket, 0.72)
  const strapMat = makeMat(COLORS.backpackStrap, 0.8)

  const placeMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    sx = 1,
    sy = 1,
    sz = 1
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    mesh.rotation.set(rx, ry, rz)
    mesh.scale.set(sx, sy, sz)
    parent.add(mesh)
    return mesh
  }

  // Shared symmetrical geometries for lightweight mobile performance
  const hipJointGeo = trackGeo(new THREE.SphereGeometry(0.087, 10, 8))
  const thighGeo = trackGeo(new THREE.CylinderGeometry(0.088, 0.062, 0.4, 10))
  const kneeJointGeo = trackGeo(new THREE.SphereGeometry(0.061, 10, 8))
  const shinGeo = trackGeo(new THREE.CylinderGeometry(0.059, 0.042, 0.355, 10))
  const ankleCollarGeo = trackGeo(new THREE.CylinderGeometry(0.046, 0.052, 0.046, 10))

  // Shaped sneaker geometries (pre-oriented along Z so scales align cleanly to parent X, Y, Z)
  const shoeSoleGeo = trackGeo(new THREE.CapsuleGeometry(0.046, 0.12, 4, 10))
  shoeSoleGeo.rotateX(Math.PI / 2)
  const shoeMidGeo = trackGeo(new THREE.CapsuleGeometry(0.046, 0.105, 4, 10))
  shoeMidGeo.rotateX(Math.PI / 2)
  const shoeToeGeo = trackGeo(new THREE.SphereGeometry(0.048, 10, 8))
  const shoeHeelGeo = trackGeo(new THREE.SphereGeometry(0.048, 10, 8))
  const shoeTongueGeo = trackGeo(new THREE.CapsuleGeometry(0.025, 0.042, 3, 8))

  // Shared arm & hand geometries
  const shoulderJointGeo = trackGeo(new THREE.SphereGeometry(0.062, 10, 8))
  const upperSleeveGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.05, 0.25, 10))
  const elbowJointGeo = trackGeo(new THREE.SphereGeometry(0.05, 10, 8))
  const forearmSleeveGeo = trackGeo(new THREE.CylinderGeometry(0.049, 0.041, 0.21, 10))
  const sleeveCuffGeo = trackGeo(new THREE.CylinderGeometry(0.044, 0.044, 0.026, 10))
  const wristGeo = trackGeo(new THREE.SphereGeometry(0.03, 8, 6))
  const palmGeo = trackGeo(new THREE.CapsuleGeometry(0.028, 0.044, 4, 8))
  const thumbGeo = trackGeo(new THREE.CapsuleGeometry(0.012, 0.026, 4, 6))

  // Shared facial/pocket geometries
  const earGeo = trackGeo(new THREE.SphereGeometry(0.026, 8, 8))
  const eyebrowGeo = trackGeo(new THREE.CapsuleGeometry(0.006, 0.024, 3, 6))
  eyebrowGeo.rotateZ(Math.PI / 2)
  const scleraGeo = trackGeo(new THREE.SphereGeometry(0.016, 8, 8))
  const irisGeo = trackGeo(new THREE.SphereGeometry(0.009, 8, 8))
  const coatButtonGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 8))
  coatButtonGeo.rotateX(Math.PI / 2)
  const coatPocketGeo = trackGeo(new THREE.CapsuleGeometry(0.044, 0.034, 4, 8))
  const coatPocketTrimGeo = trackGeo(new THREE.CapsuleGeometry(0.008, 0.072, 3, 6))
  coatPocketTrimGeo.rotateZ(Math.PI / 2)

  const root = new THREE.Group()
  root.name = 'student-root'

  // Pelvis at y = 0.84m so extended adult-ratio legs + sneakers rest cleanly at y = 0.00m
  const pelvis = new THREE.Group()
  pelvis.name = 'pelvis'
  pelvis.position.set(0, PELVIS_BASE_Y, 0)
  root.add(pelvis)

  // Rounded pelvis volume in dark trousers
  placeMesh(
    pelvis,
    trackGeo(new THREE.SphereGeometry(0.145, 12, 10)),
    trousersMat,
    0,
    0.01,
    0,
    0,
    0,
    0,
    1.1,
    0.66,
    0.76
  )

  const buildLeg = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group()
    hip.name = side < 0 ? 'left-hip' : 'right-hip'
    hip.position.set(side * 0.095, -0.01, 0)
    pelvis.add(hip)

    // Hip joint sphere eliminates gap during stride
    placeMesh(hip, hipJointGeo, trousersMat, 0, 0, 0)
    // Thick tapered thigh (0 to -0.40)
    placeMesh(hip, thighGeo, trousersMat, 0, -0.2, 0)

    const knee = new THREE.Group()
    knee.name = side < 0 ? 'left-knee' : 'right-knee'
    knee.position.set(0, -0.4, 0)
    hip.add(knee)

    // Knee joint sphere covers deep sprint bends cleanly
    placeMesh(knee, kneeJointGeo, trousersMat, 0, 0, 0)
    // Tapered lower leg / calf (0 to -0.355)
    placeMesh(knee, shinGeo, trousersMat, 0, -0.1775, 0)
    // Ankle cuff
    placeMesh(knee, ankleCollarGeo, shoeAccentMat, 0, -0.352, 0)

    // Shaped sneaker ending precisely at y = -0.430 relative to knee (world y = 0.000)
    // Outsole radius = 0.046 * 0.38 = 0.01748 => center at -0.430 + 0.01748 = -0.41252
    placeMesh(knee, shoeSoleGeo, shoeSoleMat, 0, -0.41252, 0.036, 0, 0, 0, 1.15, 0.38, 1.04)
    placeMesh(knee, shoeMidGeo, shoeUpperMat, 0, -0.382, 0.03, 0, 0, 0, 1.06, 0.72, 1.0)
    placeMesh(knee, shoeToeGeo, shoeUpperMat, 0, -0.384, 0.088, 0, 0, 0, 1.02, 0.62, 1.12)
    placeMesh(knee, shoeHeelGeo, shoeAccentMat, 0, -0.376, -0.028, 0, 0, 0, 1.02, 0.8, 0.96)
    placeMesh(knee, shoeTongueGeo, shoeAccentMat, 0, -0.356, 0.044, -0.52, 0, 0, 1.1, 1.0, 0.7)

    return { hip, knee }
  }

  const leftLeg = buildLeg(-1)
  const rightLeg = buildLeg(1)

  // Articulated knee-length lab coat lower panels attached to pelvis (y = 0.05 => 0.89m world, length 0.43m => 0.46m hem)
  const buildCoatLowerPanel = (
    name: string,
    thetaStart: number,
    thetaLength: number,
    pocketSide: -1 | 0 | 1
  ): THREE.Group => {
    const panel = new THREE.Group()
    panel.name = name
    panel.position.set(0, 0.05, 0)
    pelvis.add(panel)

    const panelGeo = trackGeo(
      new THREE.CylinderGeometry(0.16, 0.205, 0.43, 10, 1, true, thetaStart, thetaLength)
    )
    placeMesh(panel, panelGeo, coatPanelMat, 0, -0.215, 0, 0, 0, 0, 1.18, 1.0, 0.82)

    if (pocketSide !== 0) {
      const px = pocketSide * 0.162
      const pz = 0.095
      const pry = pocketSide * 0.64
      placeMesh(
        panel,
        coatPocketGeo,
        coatShadeMat,
        px,
        -0.215,
        pz,
        -0.1,
        pry,
        0,
        0.95,
        0.9,
        0.24
      )
      placeMesh(
        panel,
        coatPocketTrimGeo,
        coatMat,
        px + pocketSide * 0.004,
        -0.162,
        pz + 0.004,
        -0.1,
        pry,
        0,
        1.0,
        1.0,
        1.0
      )
    }

    return panel
  }

  const coatRightPanel = buildCoatLowerPanel('coat-right-panel', 0.24, 0.58 * Math.PI, 1)
  const coatLeftPanel = buildCoatLowerPanel('coat-left-panel', 1.344 * Math.PI, 0.58 * Math.PI, -1)
  const coatBackPanel = buildCoatLowerPanel('coat-back-panel', 2.0, 2.28, 0)

  // Torso at y = 0.04 above pelvis (world y = 0.88m)
  const torso = new THREE.Group()
  torso.name = 'torso'
  torso.position.set(0, 0.04, 0)
  pelvis.add(torso)

  // Inner tapered shirt visible through the open front of the lab coat
  placeMesh(
    torso,
    trackGeo(new THREE.CylinderGeometry(0.158, 0.132, 0.43, 12)),
    shirtMat,
    0,
    0.215,
    0,
    0,
    0,
    0,
    1.18,
    1.0,
    0.72
  )
  // Shirt collar ring
  placeMesh(
    torso,
    trackGeo(new THREE.CylinderGeometry(0.068, 0.088, 0.055, 10)),
    shirtCollarMat,
    0,
    0.44,
    0.006,
    0.1,
    0,
    0,
    1.05,
    1.0,
    0.92
  )

  // Upper white lab coat shell (open front gap centered at +Z)
  placeMesh(
    torso,
    trackGeo(new THREE.CylinderGeometry(0.172, 0.152, 0.425, 14, 1, true, 0.28, Math.PI * 2 - 0.56)),
    coatPanelMat,
    0,
    0.21,
    0,
    0,
    0,
    0,
    1.21,
    1.0,
    0.78
  )

  // Rounded upper coat shoulder yoke bridging torso & wide shoulders cleanly
  placeMesh(
    torso,
    trackGeo(new THREE.SphereGeometry(0.168, 12, 10)),
    coatMat,
    0,
    0.375,
    -0.006,
    0,
    0,
    0,
    1.34,
    0.46,
    0.76
  )

  // Lab coat collar wrapping the back of the neck
  const coatCollarGeo = trackGeo(new THREE.TorusGeometry(0.088, 0.022, 6, 12, Math.PI * 1.45))
  placeMesh(
    torso,
    coatCollarGeo,
    coatMat,
    0,
    0.43,
    -0.008,
    Math.PI / 2 + 0.16,
    0,
    Math.PI * 0.775,
    1.12,
    1.0,
    1.0
  )

  // Front coat opening edges & folded notched lapels + buttons
  const lapelGeo = trackGeo(new THREE.CapsuleGeometry(0.02, 0.145, 4, 8))
  const placketGeo = trackGeo(new THREE.CapsuleGeometry(0.017, 0.25, 4, 8))
  for (const side of [-1, 1] as const) {
    // Vertical open coat placket below the V-neck
    placeMesh(
      torso,
      placketGeo,
      coatMat,
      side * 0.044,
      0.135,
      0.114,
      0,
      side * 0.18,
      0,
      1.1,
      1.0,
      0.55
    )
    // Folded lapel framing the shirt chest
    placeMesh(
      torso,
      lapelGeo,
      coatShadeMat,
      side * 0.066,
      0.345,
      0.106,
      0.16,
      side * 0.22,
      -side * 0.34,
      1.15,
      1.0,
      0.55
    )
  }

  // Three subtle coat buttons down the right placket
  for (const by of [0.225, 0.145, 0.065]) {
    placeMesh(torso, coatButtonGeo, buttonMat, 0.046, by, 0.126, 0.05, 0, 0)
  }

  // Smaller compact backpack on upper-mid back so coat collar, shoulders & back tails stay visible
  const backpack = new THREE.Group()
  backpack.name = 'backpack'
  backpack.position.set(0, 0.24, -0.142)
  torso.add(backpack)

  placeMesh(
    backpack,
    trackGeo(new THREE.CapsuleGeometry(0.088, 0.105, 5, 10)),
    packMainMat,
    0,
    0,
    0,
    0,
    0,
    0,
    1.18,
    1.0,
    0.58
  )
  placeMesh(
    backpack,
    trackGeo(new THREE.SphereGeometry(0.086, 10, 8)),
    packFlapMat,
    0,
    0.086,
    -0.004,
    0,
    0,
    0,
    1.22,
    0.5,
    0.66
  )
  placeMesh(
    backpack,
    trackGeo(new THREE.CapsuleGeometry(0.052, 0.04, 4, 8)),
    packPocketMat,
    0,
    -0.052,
    -0.042,
    0,
    0,
    0,
    1.3,
    0.9,
    0.45
  )
  const strapGeo = trackGeo(new THREE.CapsuleGeometry(0.014, 0.22, 4, 6))
  for (const side of [-1, 1] as const) {
    placeMesh(backpack, strapGeo, strapMat, side * 0.085, 0.03, 0.085, 0.34, 0, side * 0.08, 1, 1, 0.5)
  }

  // Head pivot at y = 0.48 above torso (world y = 1.36m); head height ~0.26m = 1/6.5 of 1.70m
  const head = new THREE.Group()
  head.name = 'head'
  head.position.set(0, 0.48, 0)
  torso.add(head)

  // Visible neck bridging shirt/coat collar to skull
  placeMesh(head, trackGeo(new THREE.CylinderGeometry(0.049, 0.058, 0.105, 10)), skinShadeMat, 0, 0.04, 0)

  // Rounded adult-proportioned skull (radius 0.130 => 0.260m vertical height = 1/6.5 of 1.70m)
  const skullMesh = placeMesh(
    head,
    trackGeo(new THREE.SphereGeometry(0.13, 14, 12)),
    skinMat,
    0,
    0.208,
    0.004,
    0,
    0,
    0,
    0.88,
    1.0,
    0.94
  )
  skullMesh.name = 'head-skull'

  // Skull-hugging hair cap + nape + swept fringe
  placeMesh(
    head,
    trackGeo(new THREE.SphereGeometry(0.136, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    hairMat,
    0,
    0.214,
    -0.004,
    -0.18,
    0,
    0,
    0.89,
    0.98,
    0.95
  )
  placeMesh(
    head,
    trackGeo(new THREE.SphereGeometry(0.134, 12, 8, Math.PI * 0.55, Math.PI * 0.9, Math.PI * 0.32, Math.PI * 0.45)),
    hairMat,
    0,
    0.205,
    -0.004,
    0,
    0,
    0,
    0.89,
    1.0,
    0.96
  )
  // Swept front hair tufts following forehead curvature
  placeMesh(
    head,
    trackGeo(new THREE.CapsuleGeometry(0.028, 0.085, 4, 8)),
    hairMat,
    -0.028,
    0.302,
    0.082,
    0.38,
    -0.15,
    1.28,
    1.0,
    1.0,
    0.72
  )
  placeMesh(
    head,
    trackGeo(new THREE.CapsuleGeometry(0.024, 0.068, 4, 8)),
    hairMat,
    0.056,
    0.294,
    0.072,
    0.35,
    0.24,
    -1.15,
    1.0,
    1.0,
    0.72
  )

  // Ears
  for (const side of [-1, 1] as const) {
    placeMesh(head, earGeo, skinShadeMat, side * 0.114, 0.204, -0.006, 0, 0, 0, 0.48, 1.0, 0.78)
  }

  // Eyes with sclera whites & dark iris, plus eyebrows
  for (const side of [-1, 1] as const) {
    placeMesh(head, scleraGeo, scleraMat, side * 0.044, 0.214, 0.112, 0, side * 0.18, 0, 1.15, 0.95, 0.52)
    placeMesh(head, irisGeo, irisMat, side * 0.045, 0.214, 0.121, 0, side * 0.18, 0, 1.0, 1.0, 0.6)
    placeMesh(head, eyebrowGeo, eyebrowMat, side * 0.045, 0.242, 0.116, 0.08, side * 0.16, -side * 0.08)
  }

  // Subtle sculpted nose and simple mouth
  placeMesh(
    head,
    trackGeo(new THREE.CapsuleGeometry(0.011, 0.026, 4, 8)),
    skinShadeMat,
    0,
    0.19,
    0.124,
    -0.28,
    0,
    0
  )
  placeMesh(
    head,
    trackGeo(new THREE.CapsuleGeometry(0.006, 0.028, 3, 8)),
    mouthMat,
    0,
    0.146,
    0.115,
    0,
    0,
    Math.PI / 2,
    0.8,
    1.0,
    0.6
  )

  // Jointed arms with full white lab coat sleeves, wrist cuffs, and hands with thumbs
  const buildArm = (side: -1 | 1): { shoulder: THREE.Group; elbow: THREE.Group } => {
    const shoulder = new THREE.Group()
    shoulder.name = side < 0 ? 'left-shoulder' : 'right-shoulder'
    shoulder.position.set(side * 0.215, 0.39, 0)
    torso.add(shoulder)

    // Shoulder joint sphere + tapered upper sleeve (0 to -0.25)
    placeMesh(shoulder, shoulderJointGeo, coatMat, 0, 0, 0)
    placeMesh(shoulder, upperSleeveGeo, coatMat, 0, -0.125, 0)

    const elbow = new THREE.Group()
    elbow.name = side < 0 ? 'left-elbow' : 'right-elbow'
    elbow.position.set(0, -0.25, 0)
    shoulder.add(elbow)

    // Elbow joint sphere + tapered forearm sleeve + cuff (0 to -0.21)
    placeMesh(elbow, elbowJointGeo, coatMat, 0, 0, 0)
    placeMesh(elbow, forearmSleeveGeo, coatMat, 0, -0.105, 0)
    placeMesh(elbow, sleeveCuffGeo, coatShadeMat, 0, -0.205, 0)

    // Wrist + sculpted palm + thumb on inner forward side
    placeMesh(elbow, wristGeo, skinShadeMat, 0, -0.225, 0)
    placeMesh(elbow, palmGeo, skinMat, 0, -0.27, 0.004, 0, 0, 0, 0.72, 1.0, 1.04)
    placeMesh(
      elbow,
      thumbGeo,
      skinShadeMat,
      -side * 0.015,
      -0.252,
      0.032,
      0.56,
      0,
      side * 0.28
    )

    return { shoulder, elbow }
  }

  const leftArm = buildArm(-1)
  const rightArm = buildArm(1)

  const dispose = () => {
    for (const geo of geometries) geo.dispose()
    for (const mat of materials) mat.dispose()
  }

  return {
    joints: {
      root,
      pelvis,
      torso,
      head,
      coatLeftPanel,
      coatRightPanel,
      coatBackPanel,
      backpack,
      leftShoulder: leftArm.shoulder,
      leftElbow: leftArm.elbow,
      rightShoulder: rightArm.shoulder,
      rightElbow: rightArm.elbow,
      leftHip: leftLeg.hip,
      leftKnee: leftLeg.knee,
      rightHip: rightLeg.hip,
      rightKnee: rightLeg.knee
    },
    dispose
  }
}
