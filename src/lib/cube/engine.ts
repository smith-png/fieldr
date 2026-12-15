// Pure NxN cube model. No rendering code here, so it is easy to test.
// Each visible cubie keeps an integer position (doubled coordinates, so even
// sizes work) and an integer 3x3 rotation matrix. Stickers remember the face
// they started on, which gives the colour; solved means "every current face
// shows one colour", so 4x4 and 5x5 (no fixed centres) work without extra rules.

export type Axis = 'x' | 'y' | 'z';
export type Dir = 1 | -1;
export interface Move {
  axis: Axis;
  layer: number; // 0..n-1 along the axis
  dir: Dir; // +1 = right-hand rotation about the positive axis (a quarter turn)
}
export type Vec3 = [number, number, number];
export type Mat3 = [number, number, number, number, number, number, number, number, number];

export const AXES: Axis[] = ['x', 'y', 'z'];
export const axisIndex = (a: Axis): 0 | 1 | 2 => (a === 'x' ? 0 : a === 'y' ? 1 : 2);

// Face order is shared by colours and the unfolded net: U D F B R L.
export const FACE_NORMALS: Vec3[] = [
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
  [1, 0, 0],
  [-1, 0, 0],
];
export const FACE_LETTER_BY_INDEX = ['U', 'D', 'F', 'B', 'R', 'L'];
// Colour id equals the face it starts on (U D F B R L).
export type PaletteId = 'classic' | 'green';
export const PALETTES: Record<PaletteId, string[]> = {
  // Standard cube: white opposite yellow, green opposite blue, red opposite orange.
  classic: ['#F0F2EE', '#F2C230', '#1FA45A', '#1F5FBF', '#C8281E', '#F07F1A'],
  // All greens plus one white face.
  green: ['#F0F2EE', '#C4DE3A', '#047554', '#1F4A2C', '#4FB04A', '#8FE3C0'],
};

const QUARTER: Record<Axis, Mat3> = {
  x: [1, 0, 0, 0, 0, -1, 0, 1, 0],
  y: [0, 0, 1, 0, 1, 0, -1, 0, 0],
  z: [0, -1, 0, 1, 0, 0, 0, 0, 1],
};

const transpose = (m: Mat3): Mat3 => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];

export function moveMatrix(axis: Axis, dir: Dir): Mat3 {
  return dir === 1 ? QUARTER[axis] : transpose(QUARTER[axis]);
}

export function mulMV(m: Mat3, v: Vec3): Vec3 {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2] || 0,
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2] || 0,
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2] || 0,
  ];
}

export function mulMM(a: Mat3, b: Mat3): Mat3 {
  const o = new Array(9).fill(0) as number[];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c] || 0;
    }
  }
  return o as Mat3;
}

export function faceOf(v: Vec3): number {
  for (let i = 0; i < 6; i++) {
    const n = FACE_NORMALS[i];
    if (n[0] === v[0] && n[1] === v[1] && n[2] === v[2]) return i;
  }
  return -1;
}

export interface Sticker {
  n: Vec3; // initial outward normal in the cubie's own frame
  color: number;
}
export interface Cubie {
  id: number;
  p: Vec3; // doubled coordinates: 2*index - (n-1)
  r: Mat3; // current orientation
  stickers: Sticker[];
}

export class Cube {
  readonly n: number;
  cubies: Cubie[] = [];

  constructor(n: number) {
    this.n = n;
    this.reset();
  }

  reset(): void {
    const n = this.n;
    this.cubies = [];
    let id = 0;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        for (let k = 0; k < n; k++) {
          const stickers: Sticker[] = [];
          if (j === n - 1) stickers.push({ n: [0, 1, 0], color: 0 });
          if (j === 0) stickers.push({ n: [0, -1, 0], color: 1 });
          if (k === n - 1) stickers.push({ n: [0, 0, 1], color: 2 });
          if (k === 0) stickers.push({ n: [0, 0, -1], color: 3 });
          if (i === n - 1) stickers.push({ n: [1, 0, 0], color: 4 });
          if (i === 0) stickers.push({ n: [-1, 0, 0], color: 5 });
          if (stickers.length === 0) continue; // hidden core pieces are never needed
          this.cubies.push({
            id: id++,
            p: [2 * i - (n - 1), 2 * j - (n - 1), 2 * k - (n - 1)],
            r: [1, 0, 0, 0, 1, 0, 0, 0, 1],
            stickers,
          });
        }
      }
    }
  }

  /** Index (0..n-1) of a cubie along an axis. */
  index(c: Cubie, axis: Axis): number {
    return (c.p[axisIndex(axis)] + this.n - 1) / 2;
  }

  layerCubies(axis: Axis, layer: number): Cubie[] {
    return this.cubies.filter((c) => this.index(c, axis) === layer);
  }

  byId(id: number): Cubie | undefined {
    return this.cubies.find((c) => c.id === id);
  }

  apply(m: Move): void {
    const mat = moveMatrix(m.axis, m.dir);
    for (const c of this.layerCubies(m.axis, m.layer)) {
      c.p = mulMV(mat, c.p);
      c.r = mulMM(mat, c.r);
    }
  }

  isSolved(): boolean {
    const first = [-1, -1, -1, -1, -1, -1];
    for (const c of this.cubies) {
      for (const s of c.stickers) {
        const f = faceOf(mulMV(c.r, s.n));
        if (first[f] === -1) first[f] = s.color;
        else if (first[f] !== s.color) return false;
      }
    }
    return true;
  }

  /** n x n colour ids for one face, laid out as in a standard unfolded net. */
  faceGrid(face: number): number[][] {
    const n = this.n;
    const map = new Map<string, Cubie>();
    for (const c of this.cubies) {
      map.set(c.p.join(','), c);
    }
    const target = FACE_NORMALS[face];
    const grid: number[][] = [];
    for (let r = 0; r < n; r++) {
      const row: number[] = [];
      for (let c = 0; c < n; c++) {
        const idx = gridIndex(face, r, c, n);
        const key = idx.map((v) => 2 * v - (n - 1)).join(',');
        const cubie = map.get(key);
        let color = -1;
        if (cubie) {
          for (const s of cubie.stickers) {
            const cur = mulMV(cubie.r, s.n);
            if (cur[0] === target[0] && cur[1] === target[1] && cur[2] === target[2]) color = s.color;
          }
        }
        row.push(color);
      }
      grid.push(row);
    }
    return grid;
  }
}

function gridIndex(face: number, r: number, c: number, n: number): Vec3 {
  switch (face) {
    case 0: return [c, n - 1, r]; // U
    case 1: return [c, 0, n - 1 - r]; // D
    case 2: return [c, n - 1 - r, n - 1]; // F
    case 3: return [n - 1 - c, n - 1 - r, 0]; // B
    case 4: return [n - 1, n - 1 - r, n - 1 - c]; // R
    default: return [0, n - 1 - r, c]; // L
  }
}

// ---- notation, scramble ----------------------------------------------------

const FACE_LETTERS: Record<Axis, [string, string]> = {
  x: ['L', 'R'],
  y: ['D', 'U'],
  z: ['B', 'F'],
};

export function moveFace(n: number, m: Move): { letter: string; depth: number; positive: boolean } {
  const positive = m.layer >= n / 2;
  const depth = positive ? n - m.layer : m.layer + 1;
  return { letter: FACE_LETTERS[m.axis][positive ? 1 : 0], depth, positive };
}

/** Standard-looking token: R, R', 2U, 3F' ... clockwise is judged from the named face. */
export function moveNotation(n: number, m: Move): string {
  const { letter, depth, positive } = moveFace(n, m);
  const s = positive ? 1 : -1;
  const clockwise = m.dir === -s;
  return `${depth > 1 ? depth : ''}${letter}${clockwise ? '' : "'"}`;
}

export const inverse = (m: Move): Move => ({ ...m, dir: (m.dir === 1 ? -1 : 1) as Dir });

export const SCRAMBLE_LENGTH: Record<number, number> = { 3: 20, 4: 40, 5: 60 };

export function generateScramble(n: number, length: number, rnd: () => number = Math.random): Move[] {
  const out: Move[] = [];
  let last: Move | null = null;
  while (out.length < length) {
    const axis = AXES[Math.floor(rnd() * 3)];
    const layer = Math.floor(rnd() * n);
    const dir: Dir = rnd() < 0.5 ? 1 : -1;
    if (last && last.axis === axis && last.layer === layer) continue;
    const m: Move = { axis, layer, dir };
    out.push(m);
    last = m;
  }
  return out;
}
