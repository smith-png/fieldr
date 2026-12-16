import {
  PALETTES,
  SCRAMBLE_LENGTH,
  generateScramble,
  inverse,
  moveNotation,
  type Move,
  type PaletteId,
} from './engine';
import { nextHint, pushHistory } from './guide';
import { CubeScene } from './scene';
import { Session, type Attempt, type MoveRec } from './session';

export type Phase = 'idle' | 'scrambling' | 'ready' | 'solving' | 'solved';

export interface GameSnapshot {
  size: number;
  phase: Phase;
  moves: number;
  /** performance.now() of the first move while solving, else null. */
  startedAt: number | null;
  /** Final time of the last solve (ms) while phase is solved. */
  finalMs: number | null;
  best: number | null;
  canUndo: boolean;
  canExport: boolean;
  solves: number;
  busy: boolean;
  palette: PaletteId;
  guide: boolean;
  hint: { notation: string } | null;
  assisted: boolean;
}

interface Current {
  scramble: Move[];
  readyAt: number;
  startPerf: number | null;
  startEpoch: number;
  moves: MoveRec[];
  assisted: boolean;
}

export class CubeGame {
  readonly session = new Session();
  private scene: CubeScene;
  private listeners = new Set<() => void>();
  private snap: GameSnapshot;
  private phase: Phase = 'idle';
  private size = 3;
  private cur: Current | null = null;
  private undoStack: Move[] = [];
  private history: Move[] = [];
  private finalMs: number | null = null;
  /** Move count of the last solve. `cur` is cleared after a solve, so the solved subtitle reads this instead. */
  private finalMoves: number | null = null;
  private finalAssisted = false;
  private guide = false;
  private disposed = false;
  private animating = false;
  private palette: PaletteId = 'classic';

  constructor(container: HTMLElement, private onSolved: (ms: number, moves: number, size: number) => void) {
    this.scene = new CubeScene(container, this.size, {
      onUserTurn: (m, t) => this.userTurn(m, t),
      onTurnDone: (m, src, t) => this.turnDone(m, src, t),
      onInteract: () => this.emit(),
    });
    this.snap = this.makeSnap(null);
    this.verifyReferenceFrame();
  }

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  getSnapshot = () => this.snap;

  private currentHint(): Move | null {
    if (!this.guide) return null;
    if (this.phase !== 'idle' && this.phase !== 'ready' && this.phase !== 'solving') return null;
    return nextHint(this.history);
  }

  private makeSnap(hintMove: Move | null): GameSnapshot {
    const moves = this.phase === 'solved' ? this.finalMoves ?? 0 : this.cur?.moves.length ?? 0;
    return {
      size: this.size,
      phase: this.phase,
      moves,
      startedAt: this.phase === 'solving' ? this.cur?.startPerf ?? null : null,
      finalMs: this.phase === 'solved' ? this.finalMs : null,
      best: this.session.best(this.size),
      canUndo: this.undoStack.length > 0 && this.phase !== 'scrambling' && this.phase !== 'solved' && !this.animating,
      canExport: this.phase === 'solved',
      solves: this.session.solvedCount,
      busy: this.phase === 'scrambling' || this.animating,
      palette: this.palette,
      guide: this.guide,
      hint: hintMove ? { notation: moveNotation(this.size, hintMove) } : null,
      assisted: this.phase === 'solved' ? this.finalAssisted : this.cur?.assisted ?? false,
    };
  }

  private emit() {
    if (this.disposed) return;
    const hintMove = this.currentHint();
    this.snap = this.makeSnap(hintMove);
    this.scene.setIdleDrift(this.phase === 'idle' || this.phase === 'solved');
    this.scene.setHint(hintMove);
    this.listeners.forEach((l) => l());
  }

  /** Cube state for the report's unfolded net. */
  get netGrids(): number[][][] {
    return [0, 1, 2, 3, 4, 5].map((f) => this.scene.cube.faceGrid(f));
  }
  get paletteHex(): string[] {
    return PALETTES[this.palette];
  }
  setLight(light: boolean) {
    this.scene.setLight(light);
  }

  setPalette(id: PaletteId) {
    if (id === this.palette) return;
    this.palette = id;
    this.scene.setPalette(PALETTES[id]);
    this.emit();
  }
  zoomBy(factor: number) {
    this.scene.zoomBy(factor);
  }
  resetView() {
    this.scene.resetView();
  }
  straighten() {
    this.scene.straighten();
  }
  toggleGuide() {
    if (this.phase === 'scrambling' || this.phase === 'solved') return;
    this.guide = !this.guide;
    if (this.guide && this.cur && (this.phase === 'ready' || this.phase === 'solving')) {
      this.cur.assisted = true;
    }
    this.emit();
  }
  get cubeSize() {
    return this.size;
  }

  // ---- turns ---------------------------------------------------------------

  private userTurn(m: Move, t: number) {
    if (this.phase === 'ready' || this.phase === 'solving') {
      const cur = this.cur!;
      if (this.phase === 'ready') {
        this.phase = 'solving';
        cur.startPerf = t;
        cur.startEpoch = Date.now();
      }
      cur.moves.push({ m, t: t - cur.startPerf!, undo: false });
    }
    this.undoStack.push(m);
    if (this.undoStack.length > 400) this.undoStack.shift();
    this.emit();
  }

  private verifyReferenceFrame(): boolean {
    if (this.scene.cube.hasValidReferenceFrame()) return true;
    console.error(`Cube reference frame invalid on ${this.size}x${this.size}; resetting to solved state.`);
    this.undoStack = [];
    this.history = [];
    this.cur = null;
    this.finalMs = null;
    this.finalMoves = null;
    this.finalAssisted = false;
    this.phase = 'idle';
    this.animating = false;
    this.scene.inputLocked = false;
    void this.scene.resetSolved(false);
    this.scene.resetView();
    this.emit();
    return false;
  }

  private turnDone(m: Move, _source: 'user' | 'queue', t: number) {
    if (import.meta.env?.DEV && !this.verifyReferenceFrame()) return;
    this.history = pushHistory(this.history, m);
    const solved = this.scene.cube.isSolved();
    if (solved) this.history = [];
    if (this.phase === 'solving' && solved) {
      this.finish('solved', t);
    } else {
      this.emit();
    }
  }

  private finish(result: 'solved' | 'abandoned', t: number) {
    const cur = this.cur;
    if (!cur || cur.startPerf == null) return;
    const durationMs = t - cur.startPerf;
    const attempt: Omit<Attempt, 'id'> = {
      size: this.size,
      scramble: cur.scramble,
      moves: cur.moves,
      startedAt: cur.startEpoch,
      endedAt: Date.now(),
      durationMs,
      inspectionMs: cur.startPerf - cur.readyAt,
      result,
      assisted: cur.assisted,
    };
    this.session.add(attempt);
    if (result === 'solved') {
      this.finalMs = durationMs;
      this.finalMoves = cur.moves.length;
      this.finalAssisted = cur.assisted;
      this.phase = 'solved';
      this.undoStack = [];
      this.history = [];
      this.cur = null;
      this.scene.celebrate();
      this.emit();
      this.onSolved(durationMs, cur.moves.length, this.size);
      return;
    }
    this.cur = null;
  }

  private abandonIfNeeded() {
    if (this.phase === 'solving' && this.cur && this.cur.moves.length > 0) {
      this.finish('abandoned', performance.now());
    }
    this.cur = null;
  }

  // ---- actions -------------------------------------------------------------

  async scramble() {
    if (this.phase === 'scrambling' || this.animating || this.scene.busy) return;
    this.abandonIfNeeded();
    this.phase = 'scrambling';
    this.undoStack = [];
    this.history = [];
    this.finalMs = null;
    this.finalMoves = null;
    this.finalAssisted = false;
    this.scene.inputLocked = true;
    this.emit();
    // A cube that is not solved breaks apart and rebuilds first.
    if (!this.scene.cube.isSolved()) await this.scene.resetSolved(true);
    if (this.disposed) return;
    this.history = [];
    const moves = generateScramble(this.size, SCRAMBLE_LENGTH[this.size] ?? 20);
    await this.scene.playMoves(moves, 75);
    if (this.disposed || this.phase !== 'scrambling') return;
    if (!this.verifyReferenceFrame()) return;
    this.scene.inputLocked = false;
    this.cur = {
      scramble: moves,
      readyAt: performance.now(),
      startPerf: null,
      startEpoch: Date.now(),
      moves: [],
      assisted: this.guide,
    };
    this.phase = 'ready';
    this.emit();
  }

  async reset() {
    if (this.phase === 'scrambling' || this.animating || this.scene.busy) return;
    this.abandonIfNeeded();
    this.phase = 'idle';
    this.undoStack = [];
    this.history = [];
    this.finalMs = null;
    this.finalMoves = null;
    this.finalAssisted = false;
    this.animating = true;
    this.scene.inputLocked = true;
    this.emit();
    await this.scene.resetSolved(true);
    if (this.disposed) return;
    this.scene.inputLocked = false;
    this.animating = false;
    this.verifyReferenceFrame();
    this.emit();
  }

  async setSize(n: number) {
    if (n === this.size || this.phase === 'scrambling' || this.animating || this.scene.busy) return;
    this.abandonIfNeeded();
    this.size = n;
    this.phase = 'idle';
    this.undoStack = [];
    this.history = [];
    this.finalMs = null;
    this.finalMoves = null;
    this.finalAssisted = false;
    this.animating = true;
    this.scene.inputLocked = true;
    this.emit();
    await this.scene.setSize(n);
    if (this.disposed) return;
    this.scene.inputLocked = false;
    this.animating = false;
    this.verifyReferenceFrame();
    this.emit();
  }

  async undo() {
    if (this.scene.busy || this.animating || this.phase === 'scrambling' || this.phase === 'solved') return;
    const last = this.undoStack.pop();
    if (!last) return;
    const inv = inverse(last);
    if (this.phase === 'solving' && this.cur && this.cur.startPerf != null) {
      this.cur.moves.push({ m: inv, t: performance.now() - this.cur.startPerf, undo: true });
    }
    this.emit();
    await this.scene.playMoves([inv], 140);
    if (this.phase === 'solving' && this.scene.cube.isSolved()) this.finish('solved', performance.now());
  }

  dispose() {
    this.disposed = true;
    this.scene.dispose();
    this.listeners.clear();
  }
}
