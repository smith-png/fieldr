import type { Move } from './engine';

// Everything lives in memory for the current visit only. Nothing is stored.

export interface MoveRec {
  m: Move;
  t: number; // ms since the first move of the attempt
  undo: boolean;
}

export interface Attempt {
  id: number;
  size: number;
  scramble: Move[];
  moves: MoveRec[];
  startedAt: number; // epoch ms of the first move
  endedAt: number; // epoch ms
  durationMs: number; // first move to solve (or to abandon)
  inspectionMs: number; // scramble finished to first move
  result: 'solved' | 'abandoned';
  assisted?: boolean;
}

export interface SizeStats {
  size: number;
  attempts: number;
  solved: number;
  assisted: number;
  abandoned: number;
  best: number | null;
  mean: number | null;
  worst: number | null;
  bestAo5: number | null;
  currentAo5: number | null;
  bestAo12: number | null;
  currentAo12: number | null;
  avgMoves: number | null;
  avgTps: number | null;
  avgInspection: number | null;
}

export class Session {
  readonly startedAt = Date.now();
  attempts: Attempt[] = [];
  private nextId = 1;

  add(a: Omit<Attempt, 'id'>): Attempt {
    const full = { ...a, id: this.nextId++ };
    this.attempts.push(full);
    return full;
  }

  solvedTimes(size: number): number[] {
    return this.attempts
      .filter((a) => a.size === size && a.result === 'solved' && !a.assisted)
      .map((a) => a.durationMs);
  }

  best(size: number): number | null {
    const t = this.solvedTimes(size);
    return t.length ? Math.min(...t) : null;
  }

  get solvedCount(): number {
    return this.attempts.filter((a) => a.result === 'solved').length;
  }
}

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);

/** Average of N: drop the single best and worst, mean the rest. */
export function averageOfN(times: number[], n: number): number | null {
  if (times.length < n) return null;
  const w = times.slice(times.length - n).sort((a, b) => a - b);
  return mean(w.slice(1, -1));
}

export function slidingAverages(times: number[], n: number): number[] {
  const out: number[] = [];
  for (let i = n; i <= times.length; i++) {
    const v = averageOfN(times.slice(0, i), n);
    if (v != null) out.push(v);
  }
  return out;
}

export function longestPauseMs(a: Attempt): number {
  let best = 0;
  for (let i = 1; i < a.moves.length; i++) best = Math.max(best, a.moves[i].t - a.moves[i - 1].t);
  return best;
}

export function attemptTps(a: Attempt): number | null {
  return a.durationMs > 0 ? a.moves.length / (a.durationMs / 1000) : null;
}

export function computeSizeStats(attempts: Attempt[], size: number): SizeStats {
  const mine = attempts.filter((a) => a.size === size);
  const solvedAtt = mine.filter((a) => a.result === 'solved' && !a.assisted);
  const assistedCount = mine.filter((a) => a.result === 'solved' && a.assisted).length;
  const abandonedCount = mine.filter((a) => a.result === 'abandoned').length;
  const times = solvedAtt.map((a) => a.durationMs);
  const ao5 = slidingAverages(times, 5);
  const ao12 = slidingAverages(times, 12);
  const tps = solvedAtt.map(attemptTps).filter((v): v is number => v != null);
  return {
    size,
    attempts: mine.length,
    solved: solvedAtt.length,
    assisted: assistedCount,
    abandoned: abandonedCount,
    best: times.length ? Math.min(...times) : null,
    mean: mean(times),
    worst: times.length ? Math.max(...times) : null,
    bestAo5: ao5.length ? Math.min(...ao5) : null,
    currentAo5: averageOfN(times, 5),
    bestAo12: ao12.length ? Math.min(...ao12) : null,
    currentAo12: averageOfN(times, 12),
    avgMoves: mean(solvedAtt.map((a) => a.moves.length)),
    avgTps: mean(tps),
    avgInspection: mean(mine.map((a) => a.inspectionMs)),
  };
}
