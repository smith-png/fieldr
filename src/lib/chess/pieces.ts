import * as THREE from 'three';
import type { PieceSymbol } from './types';

export interface PieceGeometrySet {
  pawn: THREE.BufferGeometry[];
  rook: THREE.BufferGeometry[];
  knight: THREE.BufferGeometry[];
  bishop: THREE.BufferGeometry[];
  queen: THREE.BufferGeometry[];
  king: THREE.BufferGeometry[];
  dispose(): void;
}

function latheFromProfile(profile: Array<[number, number]>, segments = 26): THREE.LatheGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Lightweight closed rounded Staunton bishop miter with a recessed diagonal cleft/slit.
 * Single BufferGeometry (~1,000 triangles) for smooth 60 fps tablet performance.
 */
function buildBishopMiterWithSlit(radialSegments = 26, heightSteps = 18): THREE.BufferGeometry {
  const y0 = 0.67;
  const y1 = 1.03;
  const slitAngle = Math.PI * 0.28; // angled cleanly across front-right view

  const positions: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= heightSteps; iy++) {
    const v = iy / heightSteps;
    const y = y0 + (y1 - y0) * v;
    const belly = Math.sin(Math.pow(v, 0.72) * Math.PI);
    const baseR = iy === heightSteps ? 0 : (1 - v) * 0.102 + belly * 0.106;

    for (let ix = 0; ix <= radialSegments; ix++) {
      const theta = (ix / radialSegments) * Math.PI * 2;
      const align = Math.cos(theta - slitAngle);
      const cutDist = v - 0.56 - 0.28 * align;

      let r = baseR;
      if (iy > 0 && iy < heightSteps && align > -0.18 && Math.abs(cutDist) < 0.105) {
        const sideMask = smoothstep(-0.18, 0.22, align);
        const band = 1 - Math.abs(cutDist) / 0.105;
        const notch = sideMask * band * band;
        r = baseR * (1 - 0.64 * notch);
      }

      positions.push(r * Math.sin(theta), y, r * Math.cos(theta));
    }
  }

  const stride = radialSegments + 1;
  for (let iy = 0; iy < heightSteps; iy++) {
    for (let ix = 0; ix < radialSegments; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = (iy + 1) * stride + ix + 1;
      const d = (iy + 1) * stride + ix;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildPawnGeometries(): THREE.BufferGeometry[] {
  const body = latheFromProfile([
    [0.0, 0.0],
    [0.305, 0.0],
    [0.305, 0.042],
    [0.265, 0.085],
    [0.285, 0.115],
    [0.215, 0.165],
    [0.135, 0.34],
    [0.098, 0.50],
    [0.168, 0.528],
    [0.168, 0.558],
    [0.092, 0.58],
    [0.0, 0.59],
  ]);

  const head = new THREE.SphereGeometry(0.142, 22, 16);
  head.translate(0, 0.715, 0);

  return [body, head];
}

function buildRookGeometries(): THREE.BufferGeometry[] {
  const body = latheFromProfile([
    [0.0, 0.0],
    [0.335, 0.0],
    [0.335, 0.048],
    [0.285, 0.09],
    [0.305, 0.12],
    [0.225, 0.18],
    [0.175, 0.44],
    [0.165, 0.62],
    [0.238, 0.68],
    [0.248, 0.79],
    [0.188, 0.79],
    [0.188, 0.735],
    [0.0, 0.735],
  ]);

  const geos: THREE.BufferGeometry[] = [body];

  // 6 crisp crenellated battlements around the turret rim
  const merlonCount = 6;
  const radius = 0.214;
  for (let i = 0; i < merlonCount; i++) {
    const angle = (i / merlonCount) * Math.PI * 2;
    const merlon = new THREE.BoxGeometry(0.106, 0.108, 0.072);
    merlon.rotateY(-angle);
    merlon.translate(Math.sin(angle) * radius, 0.844, Math.cos(angle) * radius);
    geos.push(merlon);
  }

  return geos;
}

function buildBishopGeometries(): THREE.BufferGeometry[] {
  const body = latheFromProfile([
    [0.0, 0.0],
    [0.325, 0.0],
    [0.325, 0.048],
    [0.275, 0.09],
    [0.295, 0.12],
    [0.205, 0.18],
    [0.128, 0.46],
    [0.102, 0.60],
    [0.185, 0.632],
    [0.185, 0.66],
    [0.102, 0.675],
    [0.0, 0.675],
  ]);

  const collar = new THREE.TorusGeometry(0.132, 0.022, 10, 24);
  collar.rotateX(Math.PI / 2);
  collar.translate(0, 0.646, 0);

  const miter = buildBishopMiterWithSlit(26, 18);

  const finial = new THREE.SphereGeometry(0.052, 16, 12);
  finial.translate(0, 1.068, 0);

  return [body, collar, miter, finial];
}

function buildKnightGeometries(): THREE.BufferGeometry[] {
  const pedestal = latheFromProfile([
    [0.0, 0.0],
    [0.335, 0.0],
    [0.335, 0.048],
    [0.285, 0.09],
    [0.305, 0.12],
    [0.215, 0.18],
    [0.185, 0.275],
    [0.0, 0.275],
  ]);

  // Sculpted Staunton horse head/neck profile facing -Z for White after Y-rotation
  const shape = new THREE.Shape();
  shape.moveTo(-0.15, 0.25);
  shape.lineTo(0.15, 0.25);
  shape.quadraticCurveTo(0.185, 0.36, 0.105, 0.48);
  shape.quadraticCurveTo(0.055, 0.565, 0.165, 0.645);
  // Muzzle & nose bridge
  shape.lineTo(0.245, 0.632);
  shape.quadraticCurveTo(0.275, 0.67, 0.252, 0.725);
  shape.lineTo(0.122, 0.845);
  // Forehead & ear tip
  shape.lineTo(0.072, 0.945);
  shape.lineTo(0.012, 0.975);
  shape.lineTo(-0.042, 0.892);
  // Arched mane down back
  shape.quadraticCurveTo(-0.165, 0.785, -0.192, 0.585);
  shape.quadraticCurveTo(-0.198, 0.40, -0.15, 0.25);

  const head = new THREE.ExtrudeGeometry(shape, {
    depth: 0.155,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 10,
  });
  head.translate(0, 0, -0.0775);
  head.rotateY(Math.PI / 2);
  head.computeVertexNormals();

  const earL = new THREE.ConeGeometry(0.034, 0.105, 8);
  earL.rotateX(-0.18);
  earL.translate(-0.048, 0.935, 0.01);

  const earR = new THREE.ConeGeometry(0.034, 0.105, 8);
  earR.rotateX(-0.18);
  earR.translate(0.048, 0.935, 0.01);

  return [pedestal, head, earL, earR];
}

function buildQueenGeometries(): THREE.BufferGeometry[] {
  const body = latheFromProfile([
    [0.0, 0.0],
    [0.355, 0.0],
    [0.355, 0.05],
    [0.305, 0.10],
    [0.325, 0.13],
    [0.225, 0.20],
    [0.148, 0.48],
    [0.118, 0.70],
    [0.205, 0.74],
    [0.205, 0.77],
    [0.128, 0.80],
    [0.215, 0.98],
    [0.175, 1.01],
    [0.118, 1.03],
    [0.0, 1.04],
  ]);

  const geos: THREE.BufferGeometry[] = [body];

  const points = 8;
  const ringR = 0.192;
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * Math.PI * 2;
    const pearl = new THREE.SphereGeometry(0.036, 10, 8);
    pearl.translate(Math.sin(angle) * ringR, 1.03, Math.cos(angle) * ringR);
    geos.push(pearl);
  }

  const dome = new THREE.SphereGeometry(0.108, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.6);
  dome.translate(0, 0.99, 0);
  geos.push(dome);

  const finial = new THREE.SphereGeometry(0.048, 14, 10);
  finial.translate(0, 1.14, 0);
  geos.push(finial);

  return geos;
}

function buildKingGeometries(): THREE.BufferGeometry[] {
  const body = latheFromProfile([
    [0.0, 0.0],
    [0.365, 0.0],
    [0.365, 0.05],
    [0.315, 0.10],
    [0.335, 0.13],
    [0.235, 0.21],
    [0.158, 0.52],
    [0.128, 0.74],
    [0.215, 0.78],
    [0.215, 0.81],
    [0.138, 0.84],
    [0.205, 1.04],
    [0.158, 1.08],
    [0.0, 1.10],
  ]);

  const collar = new THREE.TorusGeometry(0.162, 0.024, 10, 24);
  collar.rotateX(Math.PI / 2);
  collar.translate(0, 0.795, 0);

  const crossV = new THREE.BoxGeometry(0.054, 0.19, 0.054);
  crossV.translate(0, 1.19, 0);

  const crossH = new THREE.BoxGeometry(0.14, 0.052, 0.054);
  crossH.translate(0, 1.21, 0);

  return [body, collar, crossV, crossH];
}

export function createPieceGeometrySet(): PieceGeometrySet {
  const pawn = buildPawnGeometries();
  const rook = buildRookGeometries();
  const knight = buildKnightGeometries();
  const bishop = buildBishopGeometries();
  const queen = buildQueenGeometries();
  const king = buildKingGeometries();

  return {
    pawn,
    rook,
    knight,
    bishop,
    queen,
    king,
    dispose() {
      for (const list of [pawn, rook, knight, bishop, queen, king]) {
        for (const g of list) g.dispose();
      }
    },
  };
}

export function geometriesForPiece(set: PieceGeometrySet, type: PieceSymbol): THREE.BufferGeometry[] {
  switch (type) {
    case 'p': return set.pawn;
    case 'r': return set.rook;
    case 'n': return set.knight;
    case 'b': return set.bishop;
    case 'q': return set.queen;
    case 'k': return set.king;
  }
}
