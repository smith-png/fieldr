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

function latheFromProfile(profile: Array<[number, number]>, segments = 28): THREE.LatheGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

function buildPawnGeometries(): THREE.BufferGeometry[] {
  const body = latheFromProfile([
    [0.0, 0.0],
    [0.31, 0.0],
    [0.31, 0.04],
    [0.27, 0.08],
    [0.29, 0.11],
    [0.22, 0.16],
    [0.14, 0.34],
    [0.10, 0.50],
    [0.17, 0.53],
    [0.17, 0.56],
    [0.09, 0.58],
    [0.0, 0.59],
  ]);

  const head = new THREE.SphereGeometry(0.145, 24, 18);
  head.translate(0, 0.72, 0);

  return [body, head];
}

function buildRookGeometries(): THREE.BufferGeometry[] {
  const body = latheFromProfile([
    [0.0, 0.0],
    [0.34, 0.0],
    [0.34, 0.05],
    [0.29, 0.09],
    [0.31, 0.12],
    [0.23, 0.18],
    [0.18, 0.44],
    [0.17, 0.62],
    [0.24, 0.68],
    [0.25, 0.80],
    [0.19, 0.80],
    [0.19, 0.74],
    [0.0, 0.74],
  ]);

  const geos: THREE.BufferGeometry[] = [body];

  // 6 crenellated battlements around the turret top
  const merlonCount = 6;
  const radius = 0.215;
  for (let i = 0; i < merlonCount; i++) {
    const angle = (i / merlonCount) * Math.PI * 2;
    const merlon = new THREE.BoxGeometry(0.11, 0.11, 0.075);
    merlon.rotateY(-angle);
    merlon.translate(Math.sin(angle) * radius, 0.855, Math.cos(angle) * radius);
    geos.push(merlon);
  }

  return geos;
}

function buildBishopGeometries(): THREE.BufferGeometry[] {
  const body = latheFromProfile([
    [0.0, 0.0],
    [0.33, 0.0],
    [0.33, 0.05],
    [0.28, 0.09],
    [0.30, 0.12],
    [0.21, 0.18],
    [0.13, 0.46],
    [0.10, 0.60],
    [0.19, 0.63],
    [0.19, 0.66],
    [0.11, 0.68],
    [0.16, 0.78],
    [0.15, 0.88],
    [0.08, 0.99],
    [0.0, 1.03],
  ]);

  const collar = new THREE.TorusGeometry(0.135, 0.024, 12, 24);
  collar.rotateX(Math.PI / 2);
  collar.translate(0, 0.645, 0);

  const finial = new THREE.SphereGeometry(0.055, 18, 14);
  finial.translate(0, 1.07, 0);

  return [body, collar, finial];
}

function buildKnightGeometries(): THREE.BufferGeometry[] {
  const pedestal = latheFromProfile([
    [0.0, 0.0],
    [0.34, 0.0],
    [0.34, 0.05],
    [0.29, 0.09],
    [0.31, 0.12],
    [0.22, 0.18],
    [0.19, 0.27],
    [0.0, 0.27],
  ]);

  // Sculpted horse head/neck profile extruded in Z-forward orientation (+Z = forward, so rotate to face -Z for White)
  // Shape is defined in XY (x = forward-back along Z after rotation, y = height)
  const shape = new THREE.Shape();
  shape.moveTo(-0.15, 0.25);
  shape.lineTo(0.15, 0.25);
  shape.quadraticCurveTo(0.19, 0.36, 0.11, 0.48);
  shape.quadraticCurveTo(0.06, 0.56, 0.16, 0.64);
  // Chin & muzzle
  shape.lineTo(0.24, 0.63);
  shape.quadraticCurveTo(0.27, 0.67, 0.25, 0.72);
  shape.lineTo(0.12, 0.84);
  // Forehead & ear
  shape.lineTo(0.07, 0.94);
  shape.lineTo(0.01, 0.97);
  shape.lineTo(-0.04, 0.89);
  // Mane crest down the back
  shape.quadraticCurveTo(-0.16, 0.78, -0.19, 0.58);
  shape.quadraticCurveTo(-0.20, 0.40, -0.15, 0.25);

  const head = new THREE.ExtrudeGeometry(shape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.026,
    bevelSegments: 3,
    curveSegments: 12,
  });
  // Center extrusion along Z, then rotate -PI/2 on Y so profile's +X faces -Z (towards opponent)
  head.translate(0, 0, -0.08);
  head.rotateY(Math.PI / 2);
  head.computeVertexNormals();

  // Subtle second ear ridge for crisp 3D silhouette
  const earL = new THREE.ConeGeometry(0.036, 0.11, 8);
  earL.rotateX(-0.18);
  earL.translate(-0.05, 0.93, 0.01);

  const earR = new THREE.ConeGeometry(0.036, 0.11, 8);
  earR.rotateX(-0.18);
  earR.translate(0.05, 0.93, 0.01);

  return [pedestal, head, earL, earR];
}

function buildQueenGeometries(): THREE.BufferGeometry[] {
  const body = latheFromProfile([
    [0.0, 0.0],
    [0.36, 0.0],
    [0.36, 0.05],
    [0.31, 0.10],
    [0.33, 0.13],
    [0.23, 0.20],
    [0.15, 0.48],
    [0.12, 0.70],
    [0.21, 0.74],
    [0.21, 0.77],
    [0.13, 0.80],
    [0.22, 0.98],
    [0.18, 1.01],
    [0.12, 1.03],
    [0.0, 1.04],
  ]);

  const geos: THREE.BufferGeometry[] = [body];

  // Coronet points (8 spheres around the crown rim)
  const points = 8;
  const ringR = 0.195;
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * Math.PI * 2;
    const pearl = new THREE.SphereGeometry(0.038, 12, 10);
    pearl.translate(Math.sin(angle) * ringR, 1.03, Math.cos(angle) * ringR);
    geos.push(pearl);
  }

  const dome = new THREE.SphereGeometry(0.11, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.6);
  dome.translate(0, 0.99, 0);
  geos.push(dome);

  const finial = new THREE.SphereGeometry(0.05, 16, 12);
  finial.translate(0, 1.14, 0);
  geos.push(finial);

  return geos;
}

function buildKingGeometries(): THREE.BufferGeometry[] {
  const body = latheFromProfile([
    [0.0, 0.0],
    [0.37, 0.0],
    [0.37, 0.05],
    [0.32, 0.10],
    [0.34, 0.13],
    [0.24, 0.21],
    [0.16, 0.52],
    [0.13, 0.74],
    [0.22, 0.78],
    [0.22, 0.81],
    [0.14, 0.84],
    [0.21, 1.04],
    [0.16, 1.08],
    [0.0, 1.10],
  ]);

  const collar = new THREE.TorusGeometry(0.165, 0.025, 12, 24);
  collar.rotateX(Math.PI / 2);
  collar.translate(0, 0.795, 0);

  // Royal cross finial
  const crossV = new THREE.BoxGeometry(0.055, 0.19, 0.055);
  crossV.translate(0, 1.19, 0);

  const crossH = new THREE.BoxGeometry(0.14, 0.052, 0.055);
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
