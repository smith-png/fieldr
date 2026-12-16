import { useCallback, useEffect, useRef, useState } from 'react';
import '@fontsource/syne/latin-400.css';
import '@fontsource/syne/latin-500.css';
import { Vibrate } from '@phosphor-icons/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { DotDisplay, STAGE_BACKGROUND, StageIcon } from '../components/stage/StageControls';
import { useTheme } from '../lib/theme';
import { fireConfetti } from '../lib/cube/confetti';
import { canMove, hasWon, newBoard, slide, spawn, type Board, type Dir, type Tile } from '../lib/game1024/engine';

const KEY = 'fieldr-1024';
const HAPTICS_KEY = 'game1024_haptics';
const SWIPE_MIN_PX = 30;
const HOLD_MOVE_MAX_PX = 10;
const CHEAT_HOLD_MS = 2000;
const CHEAT_TOAST_MS = 1500;
const RETURN_ANIM_MS = 180;
const MIN_ZOOM = 0.76;
const MAX_ZOOM = 1.24;
const ZOOM_STEP = 0.12;

export const GAME1024_FONT_FAMILY = "'Syne', sans-serif";

export const TILE_COLOURS: Record<number, [string, string]> = {
  2: ['#F0F2EE', '#111111'],
  4: ['#A5CF8E', '#111111'],
  8: ['#2FBF71', '#0B0B0B'],
  16: ['#047554', '#FFFFFF'],
  32: ['#00A6A6', '#0B0B0B'],
  64: ['#2563EB', '#FFFFFF'],
  128: ['#FFC233', '#111111'],
  256: ['#C88B0F', '#111111'],
  512: ['#F26B1D', '#111111'],
  1024: ['#E5322D', '#FFFFFF'],
  2048: ['#B91C1C', '#FFFFFF'],
  4096: ['#C2257A', '#FFFFFF'],
  8192: ['#7C3AED', '#FFFFFF'],
  16384: ['#4F46E5', '#FFFFFF'],
  32768: ['#0369A1', '#FFFFFF'],
  65536: ['#0F766E', '#FFFFFF'],
  131072: ['#1E293B', '#FFFFFF'],
};

export function tileColors(v: number): [string, string] {
  return TILE_COLOURS[v] ?? TILE_COLOURS[131072];
}

export function hapticDurationForMergedValues(values: number[]): number | null {
  let max = 0;
  for (const v of values) {
    if (v > max) max = v;
  }
  if (max < 64) return null;
  return max >= 1024 ? 14 : 10;
}

export type CheatDropOutcome =
  | {
      kind: 'merge';
      board: Board;
      ghosts: Tile[];
      mergedIds: number[];
      mergedValue: number;
    }
  | {
      kind: 'move';
      board: Board;
      movedTileId: number;
    };

export function applyCheatDrop(
  board: Board,
  draggedTileId: number,
  targetR: number,
  targetC: number,
): CheatDropOutcome | null {
  if (targetR < 0 || targetR >= 4 || targetC < 0 || targetC >= 4) return null;
  const dragged = board.tiles.find((t) => t.id === draggedTileId);
  if (!dragged) return null;
  if (dragged.r === targetR && dragged.c === targetC) return null;

  const occupant = board.tiles.find((t) => t.r === targetR && t.c === targetC);
  if (!occupant) {
    return {
      kind: 'move',
      movedTileId: dragged.id,
      board: {
        ...board,
        tiles: board.tiles.map((t) => (t.id === dragged.id ? { ...t, r: targetR, c: targetC } : t)),
      },
    };
  }

  if (occupant.v !== dragged.v) return null;

  const mergedValue = dragged.v * 2;
  const mergedId = board.nextId;
  return {
    kind: 'merge',
    mergedValue,
    mergedIds: [mergedId],
    ghosts: [
      { ...dragged, r: targetR, c: targetC },
      { ...occupant, r: targetR, c: targetC },
    ],
    board: {
      tiles: [
        ...board.tiles.filter((t) => t.id !== dragged.id && t.id !== occupant.id),
        { id: mergedId, v: mergedValue, r: targetR, c: targetC },
      ],
      score: board.score + mergedValue,
      nextId: board.nextId + 1,
    },
  };
}

export function shouldUpdateBest(cheated: boolean, cheatMode: boolean): boolean {
  return !cheated && !cheatMode;
}

interface State {
  board: Board;
  ghosts: Tile[];
  mergedIds: number[];
  newIds: number[];
  history: Board[];
  best: number;
  keepGoing: boolean;
  cheated: boolean;
  moveSeq: number;
  moveHapticMs: number | null;
}

const fresh = (best = 0, animateNew = true): State => {
  const board = newBoard();
  return {
    board,
    ghosts: [],
    mergedIds: [],
    newIds: animateNew ? board.tiles.map((t) => t.id) : [],
    history: [],
    best,
    keepGoing: false,
    cheated: false,
    moveSeq: 0,
    moveHapticMs: null,
  };
};

function load(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    const ok =
      Array.isArray(s?.board?.tiles) &&
      s.board.tiles.length > 0 &&
      s.board.tiles.every((t: Tile) => t.v >= 2 && t.r >= 0 && t.r < 4 && t.c >= 0 && t.c < 4);
    if (ok) {
      return {
        ...fresh(0, false),
        board: s.board,
        best: Number(s.best) || 0,
        keepGoing: !!s.keepGoing,
        cheated: !!s.cheated,
      };
    }
    return fresh(Number(s?.best) || 0, false);
  } catch {
    return fresh(0, false);
  }
}

function loadHaptics(): boolean {
  try {
    const raw = localStorage.getItem(HAPTICS_KEY);
    if (raw === 'false' || raw === '0') return false;
    if (raw === 'true' || raw === '1') return true;
    return true;
  } catch {
    return true;
  }
}

function systemPrefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/* ~40% larger numbers sized to stay legible inside each tile up to 6 digits. */
const tileFontSize = (v: number) => `${[12.5, 11.8, 10.2, 8.4, 7.0, 5.8][Math.min(String(v).length - 1, 5)]}cqw`;

const KEYS: Record<string, Dir> = {
  arrowleft: 'left',
  a: 'left',
  arrowright: 'right',
  d: 'right',
  arrowup: 'up',
  w: 'up',
  arrowdown: 'down',
  s: 'down',
};

const CSS = `
.g1024-cell{position:absolute;width:25%;height:25%;padding:1.4cqw;transition:left 115ms cubic-bezier(.22,1,.36,1),top 115ms cubic-bezier(.22,1,.36,1)}
.g1024-new{animation:g1024-in 165ms 75ms backwards cubic-bezier(.22,1,.36,1)}
.g1024-merge{animation:g1024-pop 190ms 75ms backwards cubic-bezier(.22,1,.36,1)}
.g1024-hop{animation:g1024-hop 360ms ease-in-out both}
@keyframes g1024-in{from{opacity:0;transform:scale(.45)}to{opacity:1;transform:scale(1)}}
@keyframes g1024-pop{0%{opacity:0;transform:scale(.76)}58%{opacity:1;transform:scale(1.11)}100%{opacity:1;transform:scale(1)}}
@keyframes g1024-hop{0%,100%{transform:translateY(0)}45%{transform:translateY(-14%)}}
@media (prefers-reduced-motion:reduce){.g1024-cell{transition:none}.g1024-new,.g1024-merge,.g1024-hop{animation:none!important}}
`;

function VibrateControlIcon({ off }: { off: boolean }) {
  return (
    <span className="relative inline-flex h-[18px] w-[18px] items-center justify-center" aria-hidden="true">
      <Vibrate size={18} />
      {off && (
        <svg viewBox="0 0 20 20" width="18" height="18" className="pointer-events-none absolute inset-0" aria-hidden="true">
          <line x1="3" y1="3" x2="17" y2="17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      )}
    </span>
  );
}

export const GAME1024_OUTLINE_BTN_CLASS =
  'inline-flex items-center justify-center rounded-full border-[1.5px] border-[#047554] bg-transparent text-[var(--st-ink)] transition-colors enabled:hover:bg-[#047554]/14 enabled:active:bg-[#047554] enabled:active:text-[#FFFFFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A5CF8E] disabled:cursor-not-allowed disabled:opacity-35';

function Game1024Btn({
  label,
  icon,
  onClick,
  disabled,
  iconOnly,
  reducedMotion,
}: {
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  iconOnly?: boolean;
  reducedMotion?: boolean;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      whileTap={disabled || reducedMotion ? undefined : { scale: 0.94 }}
      className={[
        GAME1024_OUTLINE_BTN_CLASS,
        iconOnly ? 'h-11 w-11' : 'min-h-11 gap-2 px-4 text-sm',
      ].join(' ')}
      style={{ fontFamily: GAME1024_FONT_FAMILY, fontWeight: 400 }}
    >
      {icon}
      {!iconOnly && <span>{label}</span>}
    </motion.button>
  );
}

interface DragState {
  tileId: number;
  value: number;
  originR: number;
  originC: number;
  pointerId: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  hoverCell: { r: number; c: number } | null;
  returning: boolean;
}

export default function Game1024Page() {
  const [state, setState] = useState(load);
  const { resolvedTheme, setPreference } = useTheme();
  const dark = resolvedTheme === 'dark';
  const reducedMotion = useReducedMotion() ?? false;

  const [zoom, setZoom] = useState(1);
  const [haptics, setHaptics] = useState(loadHaptics);
  const [winReady, setWinReady] = useState(false);
  const [cheatMode, setCheatMode] = useState(false);
  const [cheatToast, setCheatToast] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [justDroppedId, setJustDroppedId] = useState<number | null>(null);

  const supportsHaptics = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

  const canvasRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const confettiRef = useRef<HTMLCanvasElement>(null);

  const activePointers = useRef<Set<number>>(new Set());
  const swipeStart = useRef<{ id: number; x: number; y: number } | null>(null);
  const multiTouchCancelled = useRef(false);
  const lastVibratedSeq = useRef(0);
  const gameOverVibratedRef = useRef(false);

  const cheatModeRef = useRef(cheatMode);
  cheatModeRef.current = cheatMode;
  const boardRef = useRef(state.board);
  boardRef.current = state.board;
  const dragRef = useRef(dragState);
  dragRef.current = dragState;

  const scoreHoldRef = useRef<{ id: number; x: number; y: number; timer: number } | null>(null);
  const cheatToastTimerRef = useRef<number | null>(null);
  const returnTimerRef = useRef<number | null>(null);

  const { board, ghosts, mergedIds, newIds, history, best, keepGoing, cheated, moveSeq, moveHapticMs } = state;
  const won = hasWon(board) && !keepGoing;
  const over = !won && !canMove(board) && !cheatMode;

  const vibrate = useCallback(
    (ms: number) => {
      if (!haptics || !supportsHaptics || systemPrefersReducedMotion()) return;
      try {
        navigator.vibrate(ms);
      } catch {
        /* ignore vibration errors */
      }
    },
    [haptics, supportsHaptics],
  );
  const vibrateRef = useRef(vibrate);
  vibrateRef.current = vibrate;

  const clearScoreHold = useCallback(() => {
    if (scoreHoldRef.current) {
      window.clearTimeout(scoreHoldRef.current.timer);
      scoreHoldRef.current = null;
    }
  }, []);

  const clearReturnTimer = useCallback(() => {
    if (returnTimerRef.current != null) {
      window.clearTimeout(returnTimerRef.current);
      returnTimerRef.current = null;
    }
  }, []);

  const clearDrag = useCallback(() => {
    clearReturnTimer();
    dragRef.current = null;
    setDragState(null);
  }, [clearReturnTimer]);

  const showCheatToast = useCallback((message: string) => {
    if (cheatToastTimerRef.current != null) {
      window.clearTimeout(cheatToastTimerRef.current);
    }
    setCheatToast(message);
    cheatToastTimerRef.current = window.setTimeout(() => {
      cheatToastTimerRef.current = null;
      setCheatToast(null);
    }, CHEAT_TOAST_MS);
  }, []);

  useEffect(() => {
    return () => {
      clearScoreHold();
      clearReturnTimer();
      if (cheatToastTimerRef.current != null) {
        window.clearTimeout(cheatToastTimerRef.current);
      }
    };
  }, [clearScoreHold, clearReturnTimer]);

  useEffect(() => {
    if (justDroppedId == null) return;
    const raf = window.requestAnimationFrame(() => {
      setJustDroppedId(null);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [justDroppedId]);

  const getCellAtPoint = useCallback((clientX: number, clientY: number): { r: number; c: number } | null => {
    const grid = gridRef.current;
    if (!grid) return null;
    const rect = grid.getBoundingClientRect();
    if (
      rect.width <= 0 ||
      rect.height <= 0 ||
      clientX < rect.left ||
      clientX >= rect.right ||
      clientY < rect.top ||
      clientY >= rect.bottom
    ) {
      return null;
    }
    const c = Math.min(3, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 4)));
    const r = Math.min(3, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 4)));
    return { r, c };
  }, []);

  const startReturnGlide = useCallback(() => {
    const current = dragRef.current;
    if (!current) return;
    clearReturnTimer();
    if (systemPrefersReducedMotion()) {
      clearDrag();
      return;
    }
    const returningDrag: DragState = { ...current, dx: 0, dy: 0, hoverCell: null, returning: true };
    dragRef.current = returningDrag;
    setDragState(returningDrag);
    returnTimerRef.current = window.setTimeout(() => {
      returnTimerRef.current = null;
      dragRef.current = null;
      setDragState(null);
    }, RETURN_ANIM_MS);
  }, [clearDrag, clearReturnTimer]);

  const move = useCallback(
    (dir: Dir) => {
      clearDrag();
      setState((s) => {
        if (hasWon(s.board) && !s.keepGoing) return s;
        const out = slide(s.board, dir);
        if (!out) return s;
        const next = spawn(out);
        const mergedValues = out.mergedIds.map((id) => out.tiles.find((t) => t.id === id)?.v ?? 0);
        const spawnedId = next.nextId > out.nextId ? next.nextId - 1 : null;
        const isCheatActive = cheatModeRef.current;
        const fair = shouldUpdateBest(s.cheated, isCheatActive);
        return {
          ...s,
          board: { tiles: next.tiles, score: next.score, nextId: next.nextId },
          ghosts: out.ghosts,
          mergedIds: out.mergedIds,
          newIds: spawnedId != null ? [spawnedId] : [],
          history: [...s.history, s.board],
          best: fair ? Math.max(s.best, next.score) : s.best,
          cheated: s.cheated || isCheatActive,
          moveSeq: s.moveSeq + 1,
          moveHapticMs: hapticDurationForMergedValues(mergedValues),
        };
      });
    },
    [clearDrag],
  );

  const newGame = () => {
    clearDrag();
    setWinReady(false);
    setState((s) => fresh(s.best, true));
  };

  const undo = () => {
    clearDrag();
    setWinReady(false);
    setState((s) =>
      s.history.length
        ? {
            ...s,
            board: s.history[s.history.length - 1],
            history: s.history.slice(0, -1),
            ghosts: [],
            mergedIds: [],
            newIds: [],
            moveHapticMs: null,
          }
        : s,
    );
  };

  const toggleHaptics = () => {
    setHaptics((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(HAPTICS_KEY, String(next));
      } catch {
        /* storage is optional */
      }
      return next;
    });
  };

  const adjustZoom = (delta: number) => {
    setZoom((z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round((z + delta) * 100) / 100)));
  };

  // Persist board and best score (never persist cheatMode itself).
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ board, best, keepGoing, cheated }));
    } catch {
      /* storage is optional */
    }
  }, [board, best, keepGoing, cheated]);

  // Trigger slight haptic at most once per move when a merge creates >= 64.
  useEffect(() => {
    if (moveSeq === 0 || moveSeq === lastVibratedSeq.current) return;
    lastVibratedSeq.current = moveSeq;
    if (moveHapticMs == null) return;
    vibrateRef.current(moveHapticMs);
  }, [moveSeq, moveHapticMs]);

  // Trigger slight haptic once when the game-over overlay appears (not in cheat mode).
  useEffect(() => {
    if (!over) {
      gameOverVibratedRef.current = false;
      return;
    }
    if (gameOverVibratedRef.current) return;
    gameOverVibratedRef.current = true;
    vibrateRef.current(20);
  }, [over]);

  // On reaching 1024: hop tiles in a wave, then fire confetti and reveal overlay.
  useEffect(() => {
    if (!won) {
      setWinReady(false);
      return;
    }
    if (systemPrefersReducedMotion()) {
      setWinReady(true);
      return;
    }
    setWinReady(false);
    const id = window.setTimeout(() => {
      if (confettiRef.current) fireConfetti(confettiRef.current);
      setWinReady(true);
    }, 820);
    return () => window.clearTimeout(id);
  }, [won]);

  // Prevent browser scroll / pull-to-refresh while swiping or dragging on touch devices.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onTouchMove = (e: TouchEvent) => {
      if (swipeStart.current || dragRef.current || scoreHoldRef.current || activePointers.current.size > 0) {
        e.preventDefault();
      }
    };
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => el.removeEventListener('touchmove', onTouchMove);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const dir = KEYS[e.key.toLowerCase()];
      if (!dir || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      move(dir);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move]);

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    const prevTitle = document.title;
    document.title = '1024';
    const root = document.documentElement;
    const prevOverscroll = root.style.overscrollBehavior;
    root.style.overscrollBehavior = 'none';
    return () => {
      meta.remove();
      document.title = prevTitle;
      root.style.overscrollBehavior = prevOverscroll;
    };
  }, []);

  const handleScorePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (activePointers.current.size > 0) {
      clearScoreHold();
      return;
    }
    clearScoreHold();
    const x = e.clientX;
    const y = e.clientY;
    const pointerId = e.pointerId;
    const timer = window.setTimeout(() => {
      scoreHoldRef.current = null;
      const next = !cheatModeRef.current;
      cheatModeRef.current = next;
      setCheatMode(next);
      if (!next) {
        clearDrag();
      }
      vibrateRef.current(10);
      showCheatToast(next ? 'Cheat mode on' : 'Cheat mode off');
    }, CHEAT_HOLD_MS);
    scoreHoldRef.current = { id: pointerId, x, y, timer };
  };

  const handleTilePointerDown = (t: Tile, e: React.PointerEvent<HTMLDivElement>) => {
    if (!cheatModeRef.current || won) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    activePointers.current.add(e.pointerId);
    e.stopPropagation();

    if (activePointers.current.size > 1) {
      multiTouchCancelled.current = true;
      swipeStart.current = null;
      clearScoreHold();
      startReturnGlide();
      return;
    }

    clearReturnTimer();
    multiTouchCancelled.current = false;
    swipeStart.current = null;
    e.preventDefault();

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore synthetic pointer capture failures */
    }

    const nextDrag: DragState = {
      tileId: t.id,
      value: t.v,
      originR: t.r,
      originC: t.c,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      dy: 0,
      hoverCell: getCellAtPoint(e.clientX, e.clientY) ?? { r: t.r, c: t.c },
      returning: false,
    };
    dragRef.current = nextDrag;
    setDragState(nextDrag);
  };

  const handleTilePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const current = dragRef.current;
    if (!current || current.returning || current.pointerId !== e.pointerId) return;
    e.stopPropagation();
    e.preventDefault();

    const updated: DragState = {
      ...current,
      dx: e.clientX - current.startX,
      dy: e.clientY - current.startY,
      hoverCell: getCellAtPoint(e.clientX, e.clientY),
    };
    dragRef.current = updated;
    setDragState(updated);
  };

  const handleTilePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const current = dragRef.current;
    if (!current || current.pointerId !== e.pointerId) return;

    e.stopPropagation();
    activePointers.current.delete(e.pointerId);

    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      /* ignore */
    }

    const wasMultiTouch = multiTouchCancelled.current;
    if (activePointers.current.size === 0) {
      multiTouchCancelled.current = false;
    }

    if (current.returning) return;
    if (wasMultiTouch || !cheatModeRef.current || won) {
      startReturnGlide();
      return;
    }

    const dropCell = getCellAtPoint(e.clientX, e.clientY);
    if (!dropCell) {
      startReturnGlide();
      return;
    }

    const outcome = applyCheatDrop(boardRef.current, current.tileId, dropCell.r, dropCell.c);
    if (!outcome) {
      startReturnGlide();
      return;
    }

    clearDrag();
    setJustDroppedId(current.tileId);

    setState((s) => {
      if (hasWon(s.board) && !s.keepGoing) return s;
      const recheck = applyCheatDrop(s.board, current.tileId, dropCell.r, dropCell.c);
      if (!recheck) return s;
      if (recheck.kind === 'move') {
        return {
          ...s,
          board: recheck.board,
          ghosts: [],
          mergedIds: [],
          newIds: [],
          history: [...s.history, s.board],
          cheated: true,
          moveHapticMs: null,
        };
      }
      return {
        ...s,
        board: recheck.board,
        ghosts: recheck.ghosts,
        mergedIds: recheck.mergedIds,
        newIds: [],
        history: [...s.history, s.board],
        cheated: true,
        moveSeq: s.moveSeq + 1,
        moveHapticMs: hapticDurationForMergedValues([recheck.mergedValue]),
      };
    });
  };

  const handleTilePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const current = dragRef.current;
    if (!current || current.pointerId !== e.pointerId) return;

    e.stopPropagation();
    activePointers.current.delete(e.pointerId);
    if (activePointers.current.size === 0) {
      multiTouchCancelled.current = false;
    }
    startReturnGlide();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    activePointers.current.add(e.pointerId);

    if (activePointers.current.size > 1) {
      multiTouchCancelled.current = true;
      swipeStart.current = null;
      clearScoreHold();
      if (dragRef.current && !dragRef.current.returning) {
        startReturnGlide();
      }
      return;
    }

    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('[data-overlay]')) {
      swipeStart.current = null;
      return;
    }

    if (target.closest('[data-score-hold]')) {
      swipeStart.current = null;
      e.preventDefault();
      return;
    }

    if (cheatModeRef.current && target.closest('[data-tile-id]')) {
      swipeStart.current = null;
      return;
    }

    multiTouchCancelled.current = false;
    swipeStart.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore synthetic pointer capture failures */
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (scoreHoldRef.current?.id === e.pointerId) {
      if (Math.hypot(e.clientX - scoreHoldRef.current.x, e.clientY - scoreHoldRef.current.y) >= HOLD_MOVE_MAX_PX) {
        clearScoreHold();
      }
      e.preventDefault();
      return;
    }
    if (swipeStart.current?.id === e.pointerId) {
      e.preventDefault();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointers.current.delete(e.pointerId);
    if (scoreHoldRef.current?.id === e.pointerId) {
      clearScoreHold();
    }

    const from = swipeStart.current;
    if (from?.id === e.pointerId) swipeStart.current = null;

    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      /* ignore */
    }

    const wasMultiTouch = multiTouchCancelled.current;
    if (activePointers.current.size === 0) {
      multiTouchCancelled.current = false;
    }

    if (wasMultiTouch || !from || from.id !== e.pointerId) return;

    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN_PX) return;

    move(Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointers.current.delete(e.pointerId);
    if (scoreHoldRef.current?.id === e.pointerId) clearScoreHold();
    if (swipeStart.current?.id === e.pointerId) swipeStart.current = null;
    if (activePointers.current.size === 0) multiTouchCancelled.current = false;
  };

  // Render in id order so React preserves DOM nodes for smooth sliding transitions.
  const shown = [...ghosts.map((t) => ({ t, ghost: true })), ...board.tiles.map((t) => ({ t, ghost: false }))].sort(
    (a, b) => a.t.id - b.t.id,
  );

  const showOverlay = (won && winReady) || over;
  const activeDrag = dragState && !dragState.returning ? dragState : null;

  const boardStyle = {
    '--g-zoom': zoom,
    containerType: 'size',
    backgroundColor: dark ? '#1A1D1A' : '#DCE2DA',
    border: dark ? '1px solid rgba(240, 242, 238, 0.12)' : '1px solid rgba(17, 17, 17, 0.14)',
    boxShadow: dark
      ? 'inset 0 2px 10px rgba(0, 0, 0, 0.45), 0 18px 40px -24px rgba(0, 0, 0, 0.7)'
      : 'inset 0 2px 8px rgba(17, 17, 17, 0.10), 0 14px 32px -20px rgba(17, 17, 17, 0.18)',
  } as React.CSSProperties;

  const baseEmptyCellStyle: React.CSSProperties = {
    backgroundColor: dark ? '#262A26' : '#C7CFC5',
    border: dark ? '1px solid rgba(240, 242, 238, 0.08)' : '1px solid rgba(17, 17, 17, 0.09)',
    boxShadow: dark ? 'inset 0 2px 5px rgba(0, 0, 0, 0.35)' : 'inset 0 2px 4px rgba(17, 17, 17, 0.08)',
  };

  return (
    <div
      ref={canvasRef}
      className="fixed inset-0 z-[100] flex touch-none select-none flex-col overflow-hidden bg-[var(--st-bg)] text-[var(--st-ink)]"
      style={{
        background: STAGE_BACKGROUND,
        fontFamily: GAME1024_FONT_FAMILY,
        fontWeight: 400,
        touchAction: 'none',
        overscrollBehavior: 'none',
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
    >
      <style>{CSS}</style>

      {/* main upright board stage */}
      <div className="flex flex-1 items-center justify-center px-3 pt-16 pb-[13.5rem] sm:pb-24">
        <div
          className="relative aspect-square w-[min(94vw,calc(min(92vw,100dvh-17.5rem,34rem)*var(--g-zoom)),calc(100dvh-17rem))] shrink-0 rounded-[1.25rem] transition-[width] duration-150 ease-out sm:w-[min(84vw,calc(min(84vw,100dvh-10.5rem,34rem)*var(--g-zoom)),calc(100dvh-10rem),42rem)]"
          style={boardStyle}
        >
          <div ref={gridRef} className="absolute inset-[2cqw]">
            {Array.from({ length: 16 }, (_, i) => {
              const r = Math.floor(i / 4);
              const c = i % 4;
              const occupant = activeDrag
                ? board.tiles.find((t) => t.id !== activeDrag.tileId && t.r === r && t.c === c)
                : undefined;
              const isOrigin = activeDrag ? r === activeDrag.originR && c === activeDrag.originC : false;
              const isValidEmpty = activeDrag != null && !occupant && !isOrigin;
              const isHovered = activeDrag?.hoverCell?.r === r && activeDrag?.hoverCell?.c === c;

              let cellStyle: React.CSSProperties = baseEmptyCellStyle;
              if (activeDrag) {
                if (isValidEmpty) {
                  cellStyle = {
                    ...baseEmptyCellStyle,
                    backgroundColor: isHovered
                      ? dark
                        ? '#2A3A30'
                        : '#B4D5C2'
                      : baseEmptyCellStyle.backgroundColor,
                    border: isHovered ? '1.5px solid #2FBF71' : '1.5px solid #047554',
                  };
                } else if (isOrigin) {
                  cellStyle = {
                    ...baseEmptyCellStyle,
                    border: isHovered
                      ? dark
                        ? '1.5px solid rgba(240, 242, 238, 0.28)'
                        : '1.5px solid rgba(17, 17, 17, 0.28)'
                      : baseEmptyCellStyle.border,
                    opacity: 0.72,
                  };
                } else if (occupant && occupant.v !== activeDrag.value) {
                  cellStyle = {
                    ...baseEmptyCellStyle,
                    opacity: isHovered ? 0.85 : 0.6,
                  };
                }
              }

              return (
                <div
                  key={i}
                  className="g1024-cell"
                  style={{ left: `${c * 25}%`, top: `${r * 25}%` }}
                >
                  <div className="h-full w-full rounded-[3cqw] transition-[border-color,opacity,background-color] duration-100" style={cellStyle} />
                </div>
              );
            })}
            {shown.map(({ t, ghost }) => {
              const [bg, fg] = tileColors(t.v);
              const isMerged = !ghost && mergedIds.includes(t.id);
              const isNew = !ghost && !isMerged && newIds.includes(t.id);
              const animClass = won ? 'g1024-hop' : isMerged ? 'g1024-merge' : isNew ? 'g1024-new' : '';

              const isDragged = !ghost && dragState?.tileId === t.id;
              const isReturning = isDragged && dragState?.returning;
              const isOtherDuringDrag = !ghost && activeDrag != null && activeDrag.tileId !== t.id;
              const isValidMergeTarget = isOtherDuringDrag && t.v === activeDrag.value;
              const isHoveredTarget =
                isOtherDuringDrag && activeDrag.hoverCell?.r === t.r && activeDrag.hoverCell?.c === t.c;

              const outerStyle: React.CSSProperties = {
                left: `${t.c * 25}%`,
                top: `${t.r * 25}%`,
                zIndex: isDragged ? 10 : ghost ? 1 : 2,
                touchAction: 'none',
                ...(ghost && dragState ? { visibility: 'hidden' } : {}),
              };

              if (isDragged && dragState) {
                const dragScale = isReturning || reducedMotion ? 1 : 1.06;
                outerStyle.transform = `translate3d(${dragState.dx}px, ${dragState.dy}px, 0) scale(${dragScale})`;
                outerStyle.transition = isReturning
                  ? reducedMotion
                    ? 'none'
                    : `transform ${RETURN_ANIM_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
                  : 'none';
              } else if (justDroppedId === t.id) {
                outerStyle.transition = 'none';
              }

              const tileStyle: React.CSSProperties = {
                backgroundColor: bg,
                color: fg,
                border:
                  t.v === 2 && !dark
                    ? '1px solid rgba(17, 17, 17, 0.16)'
                    : '1px solid rgba(255, 255, 255, 0.08)',
                animationDelay: won ? `${(t.r + t.c) * 70}ms` : undefined,
                fontFamily: GAME1024_FONT_FAMILY,
                fontWeight: 400,
                fontSize: tileFontSize(t.v),
              };

              if (isDragged && !isReturning) {
                tileStyle.boxShadow = '0 14px 28px -6px rgba(0, 0, 0, 0.55)';
              } else if (isOtherDuringDrag) {
                if (isValidMergeTarget) {
                  tileStyle.outline = isHoveredTarget ? '2px solid #A5CF8E' : '1.5px solid #2FBF71';
                  tileStyle.outlineOffset = '1px';
                  if (isHoveredTarget) {
                    tileStyle.boxShadow = '0 0 0 3px rgba(47, 191, 113, 0.25)';
                  }
                } else {
                  tileStyle.opacity = isHoveredTarget ? 0.58 : 0.42;
                  if (isHoveredTarget) {
                    tileStyle.outline = dark
                      ? '1.5px solid rgba(240, 242, 238, 0.35)'
                      : '1.5px solid rgba(17, 17, 17, 0.35)';
                    tileStyle.outlineOffset = '1px';
                  }
                }
              }

              return (
                <div
                  key={t.id}
                  data-tile-id={ghost ? undefined : t.id}
                  className={`g1024-cell touch-none${ghost ? ' pointer-events-none' : ''}`}
                  style={outerStyle}
                  onPointerDown={ghost ? undefined : (e) => handleTilePointerDown(t, e)}
                  onPointerMove={ghost ? undefined : handleTilePointerMove}
                  onPointerUp={ghost ? undefined : handleTilePointerUp}
                  onPointerCancel={ghost ? undefined : handleTilePointerCancel}
                >
                  <div
                    className={`flex h-full w-full items-center justify-center rounded-[3cqw] transition-opacity duration-100 ${animClass}`}
                    style={tileStyle}
                  >
                    {t.v}
                  </div>
                </div>
              );
            })}
          </div>

          {/* win / game over overlay centered over the board */}
          <AnimatePresence>
            {showOverlay && (
              <motion.div
                key={won ? 'won' : 'over'}
                data-overlay="true"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: reducedMotion ? 0 : 0.2, ease: 'linear' }}
                className="absolute inset-0 z-10 flex items-center justify-center rounded-[1.25rem] p-4"
                style={{ backgroundColor: 'rgba(0, 0, 0, 0.45)' }}
                role="status"
              >
                <div
                  className="flex max-w-full flex-col items-center gap-4 rounded-[1.25rem] px-6 py-5 text-center"
                  style={{
                    backgroundColor: dark ? '#1A1D1A' : '#DCE2DA',
                    border: dark ? '1px solid rgba(240, 242, 238, 0.12)' : '1px solid rgba(17, 17, 17, 0.14)',
                    boxShadow: dark
                      ? '0 12px 30px -10px rgba(0, 0, 0, 0.55)'
                      : '0 12px 26px -10px rgba(17, 17, 17, 0.20)',
                  }}
                >
                  <p
                    className="text-lg"
                    style={{
                      fontFamily: GAME1024_FONT_FAMILY,
                      fontWeight: 500,
                      color: dark ? '#F0F2EE' : '#111111',
                    }}
                  >
                    {won ? 'You made 1024' : 'No moves left'}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {won ? (
                      <Game1024Btn
                        label="Keep going"
                        reducedMotion={reducedMotion}
                        onClick={() => setState((s) => ({ ...s, keepGoing: true }))}
                      />
                    ) : (
                      <Game1024Btn
                        label="New game"
                        icon={StageIcon.reset}
                        reducedMotion={reducedMotion}
                        onClick={newGame}
                      />
                    )}
                    {over && (
                      <Game1024Btn
                        label="Undo"
                        icon={StageIcon.undo}
                        disabled={!history.length}
                        reducedMotion={reducedMotion}
                        onClick={undo}
                      />
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <canvas ref={confettiRef} className="pointer-events-none absolute inset-0 z-20 h-full w-full" aria-hidden="true" />

      {/* top bar */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-end gap-1.5 px-4 pb-3"
        style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
      >
        <div className="pointer-events-auto flex flex-wrap justify-end gap-1.5">
          <Game1024Btn
            label="New game"
            icon={StageIcon.reset}
            reducedMotion={reducedMotion}
            onClick={newGame}
          />
          <Game1024Btn
            label="Undo"
            icon={StageIcon.undo}
            disabled={!history.length}
            reducedMotion={reducedMotion}
            onClick={undo}
          />
        </div>
      </div>

      {/* left controls: zoom, haptics, theme */}
      <div
        className="absolute left-4 z-10 flex flex-col gap-1.5"
        style={{ bottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
      >
        <Game1024Btn
          iconOnly
          label="Zoom in"
          icon={StageIcon.plus}
          disabled={zoom >= MAX_ZOOM}
          reducedMotion={reducedMotion}
          onClick={() => adjustZoom(ZOOM_STEP)}
        />
        <Game1024Btn
          iconOnly
          label="Zoom out"
          icon={StageIcon.minus}
          disabled={zoom <= MIN_ZOOM}
          reducedMotion={reducedMotion}
          onClick={() => adjustZoom(-ZOOM_STEP)}
        />
        {supportsHaptics && (
          <Game1024Btn
            iconOnly
            label={haptics ? 'Haptics on' : 'Haptics off'}
            icon={<VibrateControlIcon off={!haptics} />}
            reducedMotion={reducedMotion}
            onClick={toggleHaptics}
          />
        )}
        <Game1024Btn
          iconOnly
          label={dark ? 'Light mode' : 'Dark mode'}
          icon={dark ? StageIcon.sun : StageIcon.moon}
          reducedMotion={reducedMotion}
          onClick={() => setPreference(dark ? 'light' : 'dark')}
        />
      </div>

      {/* bottom readout */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-2 px-4"
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
      >
        <div
          data-score-hold="true"
          className="pointer-events-auto touch-none select-none"
          onPointerDown={handleScorePointerDown}
          onContextMenu={(e) => e.preventDefault()}
        >
          <DotDisplay text={String(board.score)} cell={6} />
        </div>
        {(cheatMode || cheatToast) && (
          <div className="flex flex-col items-center gap-1">
            {cheatMode && (
              <span className="inline-flex items-center rounded-full border-[1.5px] border-[#047554] px-2.5 py-1">
                <DotDisplay text="Cheat" cell={2} />
              </span>
            )}
            {cheatToast && (
              <p className="text-xs text-[var(--st-ink)]/70" style={{ fontFamily: GAME1024_FONT_FAMILY, fontWeight: 400 }}>
                {cheatToast}
              </p>
            )}
          </div>
        )}
        <p className="text-xs text-[var(--st-ink)]/45" style={{ fontFamily: GAME1024_FONT_FAMILY, fontWeight: 400 }}>
          Best {best}
        </p>
      </div>
    </div>
  );
}
