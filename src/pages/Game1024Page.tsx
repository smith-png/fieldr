import { useCallback, useEffect, useRef, useState } from 'react';
import '@fontsource/syne/latin-400.css';
import { Vibrate } from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import { DotDisplay, STAGE_BACKGROUND, StageBtn, StageIcon, StageIconBtn } from '../components/stage/StageControls';
import { useTheme } from '../lib/theme';
import { fireConfetti } from '../lib/cube/confetti';
import { canMove, hasWon, newBoard, slide, spawn, type Board, type Dir, type Tile } from '../lib/game1024/engine';

const KEY = 'fieldr-1024';
const HAPTICS_KEY = 'game1024_haptics';
const HISTORY = 20;
const SWIPE_MIN_PX = 30;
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

interface State {
  board: Board;
  ghosts: Tile[];
  mergedIds: number[];
  newIds: number[];
  history: Board[];
  best: number;
  keepGoing: boolean;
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
    moveSeq: 0,
    moveHapticMs: null,
  };
};

function load(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    const ok = s?.board?.tiles?.length && s.board.tiles.every((t: Tile) => t.v >= 2 && t.r >= 0 && t.r < 4 && t.c >= 0 && t.c < 4);
    if (ok) {
      return {
        ...fresh(0, false),
        board: s.board,
        best: Number(s.best) || 0,
        keepGoing: !!s.keepGoing,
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

/* ~40% larger numbers sized to stay legible inside each tile up to 6 digits. */
const tileFontSize = (v: number) => `${[12.5, 11.8, 10.2, 8.4, 7.0, 5.8][Math.min(String(v).length - 1, 5)]}cqw`;

const KEYS: Record<string, Dir> = {
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
  arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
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

export default function Game1024Page() {
  const [state, setState] = useState(load);
  const { resolvedTheme, setPreference } = useTheme();
  const dark = resolvedTheme === 'dark';

  const [zoom, setZoom] = useState(1);
  const [haptics, setHaptics] = useState(loadHaptics);
  const [winReady, setWinReady] = useState(false);

  const supportsHaptics = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

  const canvasRef = useRef<HTMLDivElement>(null);
  const confettiRef = useRef<HTMLCanvasElement>(null);

  const activePointers = useRef<Set<number>>(new Set());
  const swipeStart = useRef<{ id: number; x: number; y: number } | null>(null);
  const multiTouchCancelled = useRef(false);
  const lastVibratedSeq = useRef(0);

  const { board, ghosts, mergedIds, newIds, history, best, keepGoing, moveSeq, moveHapticMs } = state;
  const won = hasWon(board) && !keepGoing;
  const over = !won && !canMove(board);

  const move = useCallback((dir: Dir) => {
    setState((s) => {
      if (hasWon(s.board) && !s.keepGoing) return s;
      const out = slide(s.board, dir);
      if (!out) return s;
      const next = spawn(out);
      const mergedValues = out.mergedIds.map((id) => out.tiles.find((t) => t.id === id)?.v ?? 0);
      const spawnedId = next.nextId > out.nextId ? next.nextId - 1 : null;
      return {
        ...s,
        board: { tiles: next.tiles, score: next.score, nextId: next.nextId },
        ghosts: out.ghosts,
        mergedIds: out.mergedIds,
        newIds: spawnedId != null ? [spawnedId] : [],
        history: [...s.history, s.board].slice(-HISTORY),
        best: Math.max(s.best, next.score),
        moveSeq: s.moveSeq + 1,
        moveHapticMs: hapticDurationForMergedValues(mergedValues),
      };
    });
  }, []);

  const newGame = () => {
    setWinReady(false);
    setState((s) => fresh(s.best, true));
  };

  const undo = () => {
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

  // Persist board and best score.
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ board, best, keepGoing }));
    } catch {
      /* storage is optional */
    }
  }, [board, best, keepGoing]);

  // Trigger slight haptic at most once per move when a merge creates >= 64.
  useEffect(() => {
    if (moveSeq === 0 || moveSeq === lastVibratedSeq.current) return;
    lastVibratedSeq.current = moveSeq;
    if (!haptics || moveHapticMs == null) return;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    try {
      navigator.vibrate(moveHapticMs);
    } catch {
      /* ignore vibration errors */
    }
  }, [moveSeq, moveHapticMs, haptics]);

  // On reaching 1024: hop tiles in a wave, then fire confetti and reveal overlay.
  useEffect(() => {
    if (!won) {
      setWinReady(false);
      return;
    }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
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

  // Prevent browser scroll / pull-to-refresh while swiping on touch devices.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onTouchMove = (e: TouchEvent) => {
      if (swipeStart.current || activePointers.current.size > 0) {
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

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    activePointers.current.add(e.pointerId);

    if (activePointers.current.size > 1) {
      multiTouchCancelled.current = true;
      swipeStart.current = null;
      return;
    }

    if ((e.target as HTMLElement).closest('button')) {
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
    if (swipeStart.current?.id === e.pointerId) {
      e.preventDefault();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointers.current.delete(e.pointerId);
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
    if (swipeStart.current?.id === e.pointerId) swipeStart.current = null;
    if (activePointers.current.size === 0) multiTouchCancelled.current = false;
  };

  // Render in id order so React preserves DOM nodes for smooth sliding transitions.
  const shown = [...ghosts.map((t) => ({ t, ghost: true })), ...board.tiles.map((t) => ({ t, ghost: false }))].sort(
    (a, b) => a.t.id - b.t.id,
  );

  const showOverlay = (won && winReady) || over;

  const boardStyle = {
    '--g-zoom': zoom,
    containerType: 'size',
    backgroundColor: dark ? '#1A1D1A' : '#DCE2DA',
    border: dark ? '1px solid rgba(240, 242, 238, 0.12)' : '1px solid rgba(17, 17, 17, 0.14)',
    boxShadow: dark
      ? 'inset 0 2px 10px rgba(0, 0, 0, 0.45), 0 18px 40px -24px rgba(0, 0, 0, 0.7)'
      : 'inset 0 2px 8px rgba(17, 17, 17, 0.10), 0 14px 32px -20px rgba(17, 17, 17, 0.18)',
  } as React.CSSProperties;

  const emptyCellStyle: React.CSSProperties = {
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
          <div className="absolute inset-[2cqw]">
            {Array.from({ length: 16 }, (_, i) => (
              <div
                key={i}
                className="g1024-cell"
                style={{ left: `${(i % 4) * 25}%`, top: `${Math.floor(i / 4) * 25}%` }}
              >
                <div className="h-full w-full rounded-[3cqw]" style={emptyCellStyle} />
              </div>
            ))}
            {shown.map(({ t, ghost }) => {
              const [bg, fg] = tileColors(t.v);
              const isMerged = !ghost && mergedIds.includes(t.id);
              const isNew = !ghost && !isMerged && newIds.includes(t.id);
              const animClass = won ? 'g1024-hop' : isMerged ? 'g1024-merge' : isNew ? 'g1024-new' : '';
              return (
                <div
                  key={t.id}
                  className="g1024-cell"
                  style={{ left: `${t.c * 25}%`, top: `${t.r * 25}%`, zIndex: ghost ? 1 : 2 }}
                >
                  <div
                    className={`flex h-full w-full items-center justify-center rounded-[3cqw] ${animClass}`}
                    style={{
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
                    }}
                  >
                    {t.v}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <canvas ref={confettiRef} className="pointer-events-none absolute inset-0 z-20 h-full w-full" aria-hidden="true" />

      {/* top bar */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-end gap-1.5 px-4 pb-3"
        style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
      >
        <div className="pointer-events-auto flex flex-wrap justify-end gap-1.5">
          <StageBtn
            tone="amber"
            alwaysShowLabel
            label="New game"
            icon={StageIcon.reset}
            fontFamily={GAME1024_FONT_FAMILY}
            fontWeight={400}
            onClick={newGame}
          />
          <StageBtn
            tone="sage"
            alwaysShowLabel
            label="Undo"
            icon={StageIcon.undo}
            disabled={!history.length}
            fontFamily={GAME1024_FONT_FAMILY}
            fontWeight={400}
            onClick={undo}
          />
        </div>
      </div>

      {/* left controls: zoom, haptics, theme */}
      <div
        className="absolute left-4 z-10 flex flex-col gap-1.5"
        style={{ bottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
      >
        <StageIconBtn
          tone="sage"
          label="Zoom in"
          icon={StageIcon.plus}
          disabled={zoom >= MAX_ZOOM}
          onClick={() => adjustZoom(ZOOM_STEP)}
        />
        <StageIconBtn
          tone="sage"
          label="Zoom out"
          icon={StageIcon.minus}
          disabled={zoom <= MIN_ZOOM}
          onClick={() => adjustZoom(-ZOOM_STEP)}
        />
        {supportsHaptics && (
          <StageIconBtn
            tone="sage"
            label={haptics ? 'Haptics on' : 'Haptics off'}
            icon={<VibrateControlIcon off={!haptics} />}
            onClick={toggleHaptics}
          />
        )}
        <StageIconBtn
          tone="sage"
          label={dark ? 'Light mode' : 'Dark mode'}
          icon={dark ? StageIcon.sun : StageIcon.moon}
          onClick={() => setPreference(dark ? 'light' : 'dark')}
        />
      </div>

      {/* bottom readout */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-2 px-4"
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
      >
        <DotDisplay text={String(board.score)} cell={6} />
        <p className="text-xs text-[var(--st-ink)]/45" style={{ fontFamily: GAME1024_FONT_FAMILY, fontWeight: 400 }}>
          Best {best}
        </p>
      </div>

      {/* win / game over overlay */}
      <AnimatePresence>
        {showOverlay && (
          <motion.div
            key={won ? 'won' : 'over'}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-6"
            role="status"
          >
            <div className="pointer-events-auto flex flex-col items-center gap-4 rounded-3xl border border-[var(--st-ink)]/12 bg-[var(--st-bg)]/88 px-8 py-6 text-center shadow-2xl backdrop-blur-md">
              <p className="text-2xl" style={{ fontFamily: GAME1024_FONT_FAMILY, fontWeight: 500 }}>
                {won ? 'You made 1024' : 'No moves left'}
              </p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {won ? (
                  <StageBtn
                    tone="amber"
                    alwaysShowLabel
                    label="Keep going"
                    fontFamily={GAME1024_FONT_FAMILY}
                    fontWeight={400}
                    onClick={() => setState((s) => ({ ...s, keepGoing: true }))}
                  />
                ) : (
                  <StageBtn
                    tone="amber"
                    alwaysShowLabel
                    label="New game"
                    fontFamily={GAME1024_FONT_FAMILY}
                    fontWeight={400}
                    onClick={newGame}
                  />
                )}
                {over && (
                  <StageBtn
                    tone="sage"
                    alwaysShowLabel
                    label="Undo"
                    disabled={!history.length}
                    fontFamily={GAME1024_FONT_FAMILY}
                    fontWeight={400}
                    onClick={undo}
                  />
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
