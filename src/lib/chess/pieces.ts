import * as THREE from 'three';
import type { PieceSymbol } from './types';

const EDGE_THRESHOLD_DEG = 30;

export interface PieceGeometryPart {
  meshGeo: THREE.BufferGeometry;
  edgeGeo: THREE.EdgesGeometry;
  center: THREE.Vector3;
  hullScale: number | null;
}

export interface PieceGeometrySet {
  pawn: THREE.BufferGeometry[];
  rook: THREE.BufferGeometry[];
  knight: THREE.BufferGeometry[];
  bishop: THREE.BufferGeometry[];
  queen: THREE.BufferGeometry[];
  king: THREE.BufferGeometry[];
  parts: Record<PieceSymbol, PieceGeometryPart[]>;
  dispose(): void;
}

function makePart(geo: THREE.BufferGeometry, hullScale: number | null): PieceGeometryPart {
  geo.computeBoundingBox();
  const center = new THREE.Vector3();
  geo.boundingBox?.getCenter(center);
  const edgeGeo = new THREE.EdgesGeometry(geo, EDGE_THRESHOLD_DEG);
  return {
    meshGeo: geo,
    edgeGeo,
    center,
    hullScale,
  };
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
  const y0 = 0.675;
  const y1 = 1.032;
  const slitAngle = Math.PI * 0.28; // angled cleanly across front-right view

  const positions: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= heightSteps; iy++) {
    const v = iy / heightSteps;
    const y = y0 + (y1 - y0) * v;
    const belly = Math.sin(Math.pow(v, 0.72) * Math.PI);
    const baseR = iy === heightSteps ? 0 : (1 - v) * 0.104 + belly * 0.108;

    for (let ix = 0; ix <= radialSegments; ix++) {
      const theta = (ix / radialSegments) * Math.PI * 2;
      const align = Math.cos(theta - slitAngle);
      const cutDist = v - 0.56 - 0.28 * align;

      let r = baseR;
      if (iy > 0 && iy < heightSteps && align > -0.18 && Math.abs(cutDist) < 0.115) {
        const sideMask = smoothstep(-0.18, 0.18, align);
        const band = 1 - Math.abs(cutDist) / 0.115;
        const notch = sideMask * Math.pow(band, 1.35);
        r = baseR * (1 - 0.72 * notch);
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

function buildPawnParts(): PieceGeometryPart[] {
  const body = latheFromProfile([
    [0.0, 0.0],
    [0.308, 0.0],
    [0.308, 0.036],
    [0.278, 0.044],
    [0.296, 0.064],
    [0.258, 0.086],
    [0.282, 0.116],
    [0.205, 0.168],
    [0.140, 0.295],
    // Raised waist band
    [0.158, 0.312],
    [0.158, 0.332],
    [0.128, 0.348],
    [0.098, 0.495],
    // Crisp Staunton collar ring + neck groove
    [0.174, 0.522],
    [0.174, 0.556],
    [0.104, 0.574],
    [0.092, 0.592],
    [0.0, 0.595],
  ]);

  const head = new THREE.SphereGeometry(0.142, 22, 16);
  head.translate(0, 0.718, 0);

  return [makePart(body, 1.016), makePart(head, 1.02)];
}

function buildRookParts(): PieceGeometryPart[] {
  const body = latheFromProfile([
    [0.0, 0.0],
    [0.338, 0.0],
    [0.338, 0.042],
    [0.304, 0.052],
    [0.324, 0.074],
    [0.278, 0.096],
    [0.302, 0.126],
    [0.220, 0.184],
    [0.186, 0.365],
    // Waist band
    [0.208, 0.382],
    [0.208, 0.404],
    [0.176, 0.422],
    [0.164, 0.608],
    // Crisp architectural band below battlements
    [0.214, 0.634],
    [0.194, 0.652],
    [0.246, 0.684],
    [0.252, 0.790],
    [0.188, 0.790],
    [0.188, 0.735],
    [0.0, 0.735],
  ]);

  const parts: PieceGeometryPart[] = [makePart(body, 1.016)];

  // 6 crisp crenellated battlements around the turret rim
  const merlonCount = 6;
  const radius = 0.214;
  for (let i = 0; i < merlonCount; i++) {
    const angle = (i / merlonCount) * Math.PI * 2;
    const merlon = new THREE.BoxGeometry(0.104, 0.112, 0.072);
    merlon.rotateY(-angle);
    merlon.translate(Math.sin(angle) * radius, 0.844, Math.cos(angle) * radius);
    parts.push(makePart(merlon, null));
  }

  return parts;
}

function buildBishopParts(): PieceGeometryPart[] {
  const body = latheFromProfile([
    [0.0, 0.0],
    [0.328, 0.0],
    [0.328, 0.042],
    [0.294, 0.052],
    [0.314, 0.074],
    [0.268, 0.096],
    [0.292, 0.126],
    [0.204, 0.184],
    [0.136, 0.345],
    // Waist band
    [0.156, 0.362],
    [0.156, 0.382],
    [0.126, 0.398],
    [0.102, 0.598],
    // Sharp collar flange
    [0.186, 0.626],
    [0.186, 0.658],
    [0.104, 0.675],
    [0.0, 0.678],
  ]);

  const collar = new THREE.TorusGeometry(0.136, 0.022, 14, 24);
  collar.rotateX(Math.PI / 2);
  collar.translate(0, 0.644, 0);

  const miter = buildBishopMiterWithSlit(26, 18);

  const finialCollar = new THREE.CylinderGeometry(0.038, 0.048, 0.022, 16);
  finialCollar.translate(0, 1.032, 0);

  const finial = new THREE.SphereGeometry(0.052, 16, 12);
  finial.translate(0, 1.074, 0);

  return [
    makePart(body, 1.016),
    makePart(collar, null),
    makePart(miter, 1.018),
    makePart(finialCollar, null),
    makePart(finial, 1.02),
  ];
}

function buildKnightParts(): PieceGeometryPart[] {
  const pedestal = latheFromProfile([
    [0.0, 0.0],
    [0.338, 0.0],
    [0.338, 0.042],
    [0.304, 0.052],
    [0.324, 0.074],
    [0.278, 0.096],
    [0.302, 0.126],
    [0.214, 0.184],
    [0.194, 0.240],
    // Upper pedestal collar band
    [0.216, 0.258],
    [0.216, 0.278],
    [0.182, 0.285],
    [0.0, 0.285],
  ]);

  // Sculpted Staunton horse head/neck profile facing -Z for White after Y-rotation
  const shape = new THREE.Shape();
  shape.moveTo(-0.15, 0.26);
  shape.lineTo(0.15, 0.26);
  shape.quadraticCurveTo(0.185, 0.365, 0.105, 0.485);
  shape.quadraticCurveTo(0.055, 0.568, 0.165, 0.648);
  // Muzzle & nose bridge
  shape.lineTo(0.245, 0.634);
  shape.quadraticCurveTo(0.275, 0.672, 0.252, 0.728);
  shape.lineTo(0.122, 0.846);
  // Forehead & ear tip
  shape.lineTo(0.072, 0.945);
  shape.lineTo(0.012, 0.975);
  shape.lineTo(-0.042, 0.892);
  // Arched mane down back
  shape.quadraticCurveTo(-0.165, 0.785, -0.192, 0.585);
  shape.quadraticCurveTo(-0.198, 0.40, -0.15, 0.26);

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

  // Raised serrated mane ridge running down the back of the horse neck (+Z after rotateY)
  const maneShape = new THREE.Shape();
  maneShape.moveTo(-0.135, 0.31);
  maneShape.lineTo(-0.196, 0.34);
  maneShape.lineTo(-0.214, 0.44);
  maneShape.lineTo(-0.196, 0.49);
  maneShape.lineTo(-0.222, 0.57);
  maneShape.lineTo(-0.196, 0.64);
  maneShape.lineTo(-0.210, 0.72);
  maneShape.lineTo(-0.162, 0.79);
  maneShape.lineTo(-0.135, 0.85);
  maneShape.lineTo(-0.048, 0.90);
  maneShape.lineTo(-0.030, 0.86);
  maneShape.quadraticCurveTo(-0.148, 0.755, -0.172, 0.585);
  maneShape.quadraticCurveTo(-0.176, 0.42, -0.135, 0.31);

  const maneRidge = new THREE.ExtrudeGeometry(maneShape, {
    depth: 0.044,
    bevelEnabled: false,
    curveSegments: 6,
  });
  maneRidge.translate(0, 0, -0.022);
  maneRidge.rotateY(Math.PI / 2);
  maneRidge.computeVertexNormals();

  const earL = new THREE.ConeGeometry(0.034, 0.105, 12);
  earL.rotateX(-0.18);
  earL.translate(-0.048, 0.935, 0.01);

  const earR = new THREE.ConeGeometry(0.034, 0.105, 12);
  earR.rotateX(-0.18);
  earR.translate(0.048, 0.935, 0.01);

  // Subtle circular eye relief buttons on both cheeks (sharp circular rims catch EdgesGeometry)
  const eyeL = new THREE.CylinderGeometry(0.021, 0.023, 0.020, 14);
  eyeL.rotateZ(Math.PI / 2);
  eyeL.translate(-0.106, 0.772, -0.115);

  const eyeR = new THREE.CylinderGeometry(0.021, 0.023, 0.020, 14);
  eyeR.rotateZ(Math.PI / 2);
  eyeR.translate(0.106, 0.772, -0.115);

  // Subtle nostril accents on both sides of the muzzle
  const nostrilL = new THREE.CylinderGeometry(0.013, 0.015, 0.016, 12);
  nostrilL.rotateZ(Math.PI / 2);
  nostrilL.translate(-0.102, 0.692, -0.228);

  const nostrilR = new THREE.CylinderGeometry(0.013, 0.015, 0.016, 12);
  nostrilR.rotateZ(Math.PI / 2);
  nostrilR.translate(0.102, 0.692, -0.228);

  return [
    makePart(pedestal, 1.016),
    makePart(head, 1.015),
    makePart(maneRidge, null),
    makePart(earL, null),
    makePart(earR, null),
    makePart(eyeL, null),
    makePart(eyeR, null),
    makePart(nostrilL, null),
    makePart(nostrilR, null),
  ];
}

function buildQueenParts(): PieceGeometryPart[] {
  const body = latheFromProfile([
    [0.0, 0.0],
    [0.358, 0.0],
    [0.358, 0.044],
    [0.320, 0.056],
    [0.340, 0.080],
    [0.294, 0.104],
    [0.322, 0.134],
    [0.222, 0.200],
    [0.154, 0.405],
    // Waist band
    [0.174, 0.422],
    [0.174, 0.445],
    [0.144, 0.464],
    [0.118, 0.695],
    // Sharp collar ring
    [0.206, 0.735],
    [0.206, 0.770],
    [0.130, 0.798],
    [0.214, 0.968],
    [0.175, 1.005],
    [0.118, 1.028],
    [0.0, 1.038],
  ]);

  const parts: PieceGeometryPart[] = [makePart(body, 1.016)];

  // 8 pointed coronet spikes with spherical orbs
  const points = 8;
  const spikeR = 0.194;
  const orbR = 0.204;
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * Math.PI * 2;
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);

    const spike = new THREE.ConeGeometry(0.036, 0.095, 4);
    spike.rotateY(angle + Math.PI / 4);
    spike.translate(sinA * spikeR, 1.006, cosA * spikeR);
    parts.push(makePart(spike, null));

    const pearl = new THREE.SphereGeometry(0.034, 14, 10);
    pearl.translate(sinA * orbR, 1.058, cosA * orbR);
    parts.push(makePart(pearl, null));
  }

  const dome = new THREE.SphereGeometry(0.108, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.6);
  dome.translate(0, 0.992, 0);
  parts.push(makePart(dome, 1.016));

  const finial = new THREE.SphereGeometry(0.046, 14, 10);
  finial.translate(0, 1.138, 0);
  parts.push(makePart(finial, 1.02));

  return parts;
}

function buildKingParts(): PieceGeometryPart[] {
  const body = latheFromProfile([
    [0.0, 0.0],
    [0.368, 0.0],
    [0.368, 0.044],
    [0.330, 0.056],
    [0.350, 0.080],
    [0.304, 0.104],
    [0.332, 0.134],
    [0.232, 0.210],
    [0.164, 0.430],
    // Waist band
    [0.184, 0.448],
    [0.184, 0.472],
    [0.154, 0.492],
    [0.128, 0.735],
    // Crisp collar ring
    [0.218, 0.774],
    [0.218, 0.808],
    [0.138, 0.836],
    // Flared royal crown + sculpted crown band
    [0.194, 0.962],
    [0.222, 0.978],
    [0.222, 1.012],
    [0.198, 1.028],
    [0.160, 1.080],
    [0.0, 1.100],
  ]);

  const collar = new THREE.TorusGeometry(0.162, 0.022, 14, 24);
  collar.rotateX(Math.PI / 2);
  collar.translate(0, 0.792, 0);

  const crossBase = new THREE.CylinderGeometry(0.054, 0.072, 0.032, 14);
  crossBase.translate(0, 1.112, 0);

  const crossV = new THREE.BoxGeometry(0.058, 0.204, 0.056);
  crossV.translate(0, 1.212, 0);

  const crossH = new THREE.BoxGeometry(0.156, 0.056, 0.056);
  crossH.translate(0, 1.232, 0);

  return [
    makePart(body, 1.016),
    makePart(collar, null),
    makePart(crossBase, null),
    makePart(crossV, null),
    makePart(crossH, null),
  ];
}

export function createPieceGeometrySet(): PieceGeometrySet {
  const parts: Record<PieceSymbol, PieceGeometryPart[]> = {
    p: buildPawnParts(),
    r: buildRookParts(),
    n: buildKnightParts(),
    b: buildBishopParts(),
    q: buildQueenParts(),
    k: buildKingParts(),
  };

  const pawn = parts.p.map((pt) => pt.meshGeo);
  const rook = parts.r.map((pt) => pt.meshGeo);
  const knight = parts.n.map((pt) => pt.meshGeo);
  const bishop = parts.b.map((pt) => pt.meshGeo);
  const queen = parts.q.map((pt) => pt.meshGeo);
  const king = parts.k.map((pt) => pt.meshGeo);

  return {
    pawn,
    rook,
    knight,
    bishop,
    queen,
    king,
    parts,
    dispose() {
      for (const type of ['p', 'r', 'n', 'b', 'q', 'k'] as const) {
        for (const pt of parts[type]) {
          pt.meshGeo.dispose();
          pt.edgeGeo.dispose();
        }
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

export function piecePartsForType(set: PieceGeometrySet, type: PieceSymbol): PieceGeometryPart[] {
  return set.parts[type];
}
