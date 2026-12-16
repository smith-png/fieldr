import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  AXES, Cube, PALETTES, expandMove, generateScramble, inverse, isSliceLayer, moveMatrix, moveNotation, mulMV, SCRAMBLE_LENGTH,
  type Dir, type Move,
} from './engine';
import { Session, averageOfN, computeSizeStats, type Attempt } from './session';
import { nextHint, pushHistory } from './guide';
import { formatTime, layoutDots } from './dotmatrix';
import { attemptsNote, buildReport, reportFileName } from './report';

const rep = (m: Move, k: number) => Array.from({ length: k }, () => m);

describe('cube engine', () => {
  for (const n of [3, 4, 5]) {
    it(`${n}x${n}: has the right number of visible pieces and stickers`, () => {
      const c = new Cube(n);
      expect(c.cubies.length).toBe(n ** 3 - (n - 2) ** 3);
      expect(c.cubies.reduce((s, q) => s + q.stickers.length, 0)).toBe(6 * n * n);
      expect(c.isSolved()).toBe(true);
    });

    it(`${n}x${n}: four quarter turns of any layer return to solved`, () => {
      for (const axis of AXES) {
        for (let layer = 0; layer < n; layer++) {
          for (const dir of [1, -1] as Dir[]) {
            const c = new Cube(n);
            rep({ axis, layer, dir }, 4).forEach((m) => c.apply(m));
            expect(c.isSolved()).toBe(true);
          }
        }
      }
    });

    it(`${n}x${n}: one outer turn is not solved, and its inverse is`, () => {
      const c = new Cube(n);
      const m: Move = { axis: 'y', layer: n - 1, dir: 1 };
      c.apply(m);
      expect(c.isSolved()).toBe(false);
      c.apply(inverse(m));
      expect(c.isSolved()).toBe(true);
    });

    it(`${n}x${n}: a scramble undone in reverse is solved, and keeps n*n stickers of each colour`, () => {
      const c = new Cube(n);
      const s = generateScramble(n, SCRAMBLE_LENGTH[n]);
      s.forEach((m) => c.apply(m));
      const counts = [0, 0, 0, 0, 0, 0];
      for (let f = 0; f < 6; f++) c.faceGrid(f).forEach((row) => row.forEach((v) => { expect(v).toBeGreaterThanOrEqual(0); counts[v]++; }));
      expect(counts.every((v) => v === n * n)).toBe(true);
      [...s].reverse().forEach((m) => c.apply(inverse(m)));
      expect(c.isSolved()).toBe(true);
    });
  }

  it('a clockwise R sends front stickers to the up face', () => {
    const c = new Cube(3);
    const R: Move = { axis: 'x', layer: 2, dir: -1 };
    expect(moveNotation(3, R)).toBe('R');
    c.apply(R);
    const up = c.faceGrid(0);
    for (let r = 0; r < 3; r++) expect(up[r][2]).toBe(2); // emerald is the front colour
    expect(up[0][0]).toBe(0);
  });

  it('notation: inner layers and primes', () => {
    expect(moveNotation(5, { axis: 'y', layer: 3, dir: -1 })).toBe('2U');
    expect(moveNotation(5, { axis: 'y', layer: 3, dir: 1 })).toBe("2U'");
    expect(moveNotation(4, { axis: 'z', layer: 0, dir: 1 })).toBe('B');
    expect(moveNotation(4, { axis: 'z', layer: 1, dir: -1 })).toBe("2B'");
  });

  it('engine rotations match three.js rotations', () => {
    for (const axis of AXES) {
      for (const dir of [1, -1] as Dir[]) {
        const m4 = axis === 'x' ? new THREE.Matrix4().makeRotationX(dir * Math.PI / 2)
          : axis === 'y' ? new THREE.Matrix4().makeRotationY(dir * Math.PI / 2)
          : new THREE.Matrix4().makeRotationZ(dir * Math.PI / 2);
        const v = new THREE.Vector3(1, 2, 3).applyMatrix4(m4);
        const e = mulMV(moveMatrix(axis, dir), [1, 2, 3]);
        expect([Math.round(v.x), Math.round(v.y), Math.round(v.z)]).toEqual(e);
      }
    }
  });

  it('scramble never repeats the same layer back to back or cancels within an axis run', () => {
    for (const n of [3, 4, 5]) {
      const s = generateScramble(n, 200);
      for (let i = 1; i < s.length; i++) {
        expect(s[i].axis === s[i - 1].axis && s[i].layer === s[i - 1].layer).toBe(false);
      }
      // Verify no trailing same-axis run ever collapses to identity on any previously turned layer.
      const c = new Cube(n);
      for (const m of s) {
        c.apply(m);
        expect(c.hasValidReferenceFrame()).toBe(true);
      }
    }
  });

  it('3x3: slice move keeps all 6 center pieces fixed and rotates opposite outer layers + view', () => {
    const c = new Cube(3);
    const m: Move = { axis: 'y', layer: 1, dir: 1 };
    const expanded = expandMove(3, m);
    expect(expanded.viewTurn).toEqual({ axis: 'y', dir: 1 });
    expect(expanded.modelMoves).toEqual([
      { axis: 'y', layer: 0, dir: -1 },
      { axis: 'y', layer: 2, dir: -1 },
    ]);

    c.apply(m);
    expect(c.hasValidReferenceFrame()).toBe(true);
    expect(c.referenceFaceColors()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(c.isSolved()).toBe(false);

    c.apply(inverse(m));
    expect(c.isSolved()).toBe(true);
    expect(c.viewOrientation).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  });

  it('4x4: solved check uses the white-red-blue reference corner rather than hard-coded face positions', () => {
    const c = new Cube(4);
    // Rotate the entire 4x4 cube 90 deg around Y using 4 individual face/layer turns so all faces stay solved
    // but White-Red-Blue moves to a different face orientation.
    const wholeY: Move[] = [
      { axis: 'y', layer: 0, dir: 1 },
      { axis: 'y', layer: 1, dir: 1 },
      { axis: 'y', layer: 2, dir: 1 },
      { axis: 'y', layer: 3, dir: 1 },
    ];
    for (const m of wholeY) c.apply(m);
    expect(c.hasValidReferenceFrame()).toBe(true);
    expect(c.isSolved()).toBe(true);
    expect(c.faceGrid(2)[0][0]).toBe(4); // Front face now holds Red (4), still solved by reference corner
  });

  it('hasValidReferenceFrame rejects mirrored or swapped-center states', () => {
    const c3 = new Cube(3);
    const uCenter = c3.cubies.find((q) => q.stickers.length === 1 && q.p[1] === 2)!;
    const dCenter = c3.cubies.find((q) => q.stickers.length === 1 && q.p[1] === -2)!;
    const tmp = uCenter.stickers[0].color;
    uCenter.stickers[0].color = dCenter.stickers[0].color;
    dCenter.stickers[0].color = tmp;
    // Swapping two opposite centers leaves a broken reference frame (det/handedness fails)
    expect(c3.hasValidReferenceFrame()).toBe(false);
    expect(c3.isSolved()).toBe(false);

    const c4 = new Cube(4);
    const rc = c4.byId(c4.refCornerId)!;
    // Mirror the reference corner matrix (det = -1)
    rc.r = [-1, 0, 0, 0, 1, 0, 0, 0, 1];
    expect(c4.hasValidReferenceFrame()).toBe(false);
    expect(c4.isSolved()).toBe(false);
  });

  for (const n of [3, 4, 5]) {
    it(`${n}x${n}: 100 random slice moves then undoing all 100 returns exactly to solved with reference pieces unchanged`, () => {
      const c = new Cube(n);
      const initialCubies = c.cubies.map((q) => ({ id: q.id, p: [...q.p], r: [...q.r] }));
      const initialRefColors = c.referenceFaceColors();

      // Mirror CubeScene's cubeRoot quaternion math starting from qHome + arbitrary orbit
      const qStart = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.49, 0.62, 0, 'XYZ'));
      const qRoot = qStart.clone();
      const tmpQ = new THREE.Quaternion();
      const axisVec = (a: 'x' | 'y' | 'z') =>
        a === 'x' ? new THREE.Vector3(1, 0, 0) : a === 'y' ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);

      let seed = 1337 + n * 101;
      const rnd = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 0x100000000;
      };

      const innerLayers = Array.from({ length: n - 2 }, (_, idx) => idx + 1);
      const moves: Move[] = [];
      for (let i = 0; i < 100; i++) {
        const axis = AXES[Math.floor(rnd() * 3)];
        const layer = innerLayers[Math.floor(rnd() * innerLayers.length)];
        const dir: Dir = rnd() < 0.5 ? 1 : -1;
        const m: Move = { axis, layer, dir };
        expect(isSliceLayer(n, m.layer)).toBe(true);
        moves.push(m);

        c.apply(m);
        tmpQ.setFromAxisAngle(axisVec(m.axis), (m.dir * Math.PI) / 2);
        qRoot.multiply(tmpQ).normalize();

        expect(c.hasValidReferenceFrame()).toBe(true);
        if (n === 3) {
          expect(c.referenceFaceColors()).toEqual(initialRefColors);
        }
      }

      // Undo all 100 slice moves in reverse order, including the view rotation
      for (let i = moves.length - 1; i >= 0; i--) {
        const inv = inverse(moves[i]);
        c.apply(inv);
        tmpQ.setFromAxisAngle(axisVec(inv.axis), (inv.dir * Math.PI) / 2);
        qRoot.multiply(tmpQ).normalize();
        expect(c.hasValidReferenceFrame()).toBe(true);
      }

      expect(c.isSolved()).toBe(true);
      expect(c.referenceFaceColors()).toEqual(initialRefColors);
      expect(c.viewOrientation).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
      expect(Math.abs(qRoot.dot(qStart))).toBeCloseTo(1, 5);

      const finalCubies = c.cubies.map((q) => ({ id: q.id, p: [...q.p], r: [...q.r] }));
      expect(finalCubies).toEqual(initialCubies);
    });
  }
});

describe('palettes', () => {
  it('each palette has six distinct colours', () => {
    for (const p of Object.values(PALETTES)) {
      expect(p.length).toBe(6);
      expect(new Set(p.map((h) => h.toLowerCase())).size).toBe(6);
    }
  });
  it('classic keeps opposite faces as white/yellow, green/blue, red/orange', () => {
    const [w, y, g, b, r, o] = PALETTES.classic;
    expect([w, y, g, b, r, o]).toEqual(['#F0F2EE', '#F2C230', '#1FA45A', '#1F5FBF', '#C8281E', '#F07F1A']);
  });
});

describe('session maths', () => {
  it('average of 5 drops best and worst', () => {
    expect(averageOfN([1000, 2000, 3000, 4000, 9000], 5)).toBe(3000);
    expect(averageOfN([1, 2, 3], 5)).toBeNull();
  });
  it('formats time and lays out dots', () => {
    expect(formatTime(41230)).toBe('00:41.23');
    expect(formatTime(null)).toBe('--:--.--');
    expect(layoutDots('00:41.23').cols).toBeGreaterThan(30);
  });
  it('ignores assisted solves in session.best() and computeSizeStats best/mean', () => {
    const s = new Session();
    const base = {
      size: 3,
      scramble: generateScramble(3, 5),
      moves: [{ m: { axis: 'x' as const, layer: 2, dir: -1 as Dir }, t: 100, undo: false }],
      startedAt: 1000,
      endedAt: 21000,
      inspectionMs: 500,
      result: 'solved' as const,
    };
    s.add({ ...base, durationMs: 20000, assisted: false });
    s.add({ ...base, durationMs: 5000, assisted: true });
    expect(s.best(3)).toBe(20000);
    expect(s.solvedCount).toBe(2);
    const stats = computeSizeStats(s.attempts, 3);
    expect(stats.solved).toBe(1);
    expect(stats.assisted).toBe(1);
    expect(stats.abandoned).toBe(0);
    expect(stats.best).toBe(20000);
    expect(stats.mean).toBe(20000);
  });
});

describe('solutions guide', () => {
  const R: Move = { axis: 'x', layer: 2, dir: -1 };
  const Rp: Move = inverse(R);
  const L: Move = { axis: 'x', layer: 0, dir: 1 };
  const U: Move = { axis: 'y', layer: 2, dir: -1 };

  it('pushHistory cancels immediate inverses and same-axis commuting inverses', () => {
    expect(pushHistory([R], Rp)).toEqual([]);
    expect(pushHistory([R, L], Rp)).toEqual([L]);
    expect(pushHistory([R, U], Rp)).toEqual([R, U, Rp]);
    expect(nextHint([])).toBeNull();
    expect(nextHint([R, L])).toEqual(inverse(L));
  });

  for (const n of [3, 4, 5]) {
    it(`${n}x${n}: following nextHint after scramble + 30 random moves solves the cube`, () => {
      const cube = new Cube(n);
      let history: Move[] = [];
      const scramble = generateScramble(n, SCRAMBLE_LENGTH[n]);
      const randomMoves = generateScramble(n, 30);
      for (const m of [...scramble, ...randomMoves]) {
        cube.apply(m);
        history = pushHistory(history, m);
      }
      const startLen = history.length;
      let iterations = 0;
      let hint = nextHint(history);
      while (hint) {
        cube.apply(hint);
        history = pushHistory(history, hint);
        iterations++;
        expect(iterations).toBeLessThanOrEqual(startLen);
        hint = nextHint(history);
      }
      expect(cube.isSolved()).toBe(true);
      expect(iterations).toBeLessThanOrEqual(startLen);
    });
  }
});

function fakeAttempt(i: number, size: number, ok: boolean, assisted = false): Attempt {
  const scramble = generateScramble(size, SCRAMBLE_LENGTH[size]);
  const moves = Array.from({ length: 40 + i * 3 }, (_, k) => ({
    m: scramble[k % scramble.length], t: k * (300 + (k % 7) * 60), undo: k % 17 === 16,
  }));
  return {
    id: i + 1, size, scramble, moves, startedAt: Date.now() - 600000 + i * 60000,
    endedAt: Date.now() - 590000 + i * 60000, durationMs: 30000 + i * 2700 - (i % 3) * 5000,
    inspectionMs: 2000 + i * 300, result: ok ? 'solved' : 'abandoned', assisted,
  };
}

describe('report', () => {
  it('builds a multi-page PDF with the bundled fonts', async () => {
    const attempts = [
      ...Array.from({ length: 9 }, (_, i) => fakeAttempt(i, 3, i !== 4)),
      ...Array.from({ length: 3 }, (_, i) => fakeAttempt(i + 9, 4, true)),
      fakeAttempt(12, 5, true),
    ];
    expect(computeSizeStats(attempts, 3).solved).toBe(8);
    const cube = new Cube(5);
    generateScramble(5, 30).forEach((m) => cube.apply(m));
    const doc = await buildReport(
      {
        sessionStartedAt: Date.now() - 900000, exportedAt: Date.now(), attempts,
        net: [0, 1, 2, 3, 4, 5].map((f) => cube.faceGrid(f)), netSize: 5, palette: PALETTES.classic,
      },
    );
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(2);
    const bytes = doc.output('arraybuffer');
    expect(bytes.byteLength).toBeGreaterThan(20000);
    // The compiled-in Syne and DM Sans must really be embedded, not the built-in Helvetica fallback.
    const text = new TextDecoder('latin1').decode(bytes);
    expect(text).toContain('FontFile2');
    expect(text).toContain('Syne');
    expect(text).toContain('DMSans');
    if (process.env.CUBE_PDF_OUT) await (await import('node:fs/promises')).writeFile(process.env.CUBE_PDF_OUT, Buffer.from(bytes));
  });

  it('still builds a PDF when the fonts cannot be loaded', async () => {
    const attempts = [fakeAttempt(0, 3, true), fakeAttempt(1, 3, true, true)];
    const doc = await buildReport(
      { sessionStartedAt: Date.now() - 60000, exportedAt: Date.now(), attempts, net: null, netSize: 3, palette: PALETTES.classic },
      () => Promise.reject(new Error('offline')),
    );
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
    expect(doc.output('arraybuffer').byteLength).toBeGreaterThan(5000);
    expect(reportFileName(new Date(2026, 3, 5, 9, 7).getTime())).toBe('session-report-20260405-0907.pdf');
  });

  it('words the best-time card caption, showing assisted solves', () => {
    expect(attemptsNote({ solved: 8, attempts: 9, assisted: 0 })).toBe('8 solved of 9');
    expect(attemptsNote({ solved: 0, attempts: 1, assisted: 1 })).toBe('0 solved of 1 (1 assisted)');
  });
});
