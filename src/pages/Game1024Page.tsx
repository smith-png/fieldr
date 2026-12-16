import { useCallback, useEffect, useRef, useState } from 'react';
import '@fontsource/syne/latin-400.css';
import { AnimatePresence, motion } from 'motion/react';
import { DotDisplay, STAGE_BACKGROUND, StageBtn, StageIcon, StageIconBtn } from '../components/stage/StageControls';
import { useTheme } from '../lib/theme';
import { fireConfetti } from '../lib/cube/confetti';
import { canMove, hasWon, newBoard, slide, spawn, type Board, type Dir, type Tile } from '../lib/game1024/engine';
import { GAME1024_FONT_FAMILY, Game1024Scene, tileColors, type SyncOptions } from '../lib/game1024/scene';

const KEY = 'fieldr-1024';
const HISTORY = 20;

interface State {
  board: Board;
  ghosts: Tile[];
  mergedIds: number[];
  syncMode: NonNullable<SyncOptions['mode']>;
  history: Board[];
  best: number;
  keepGoing: boolean;
}

const fresh = (best = 0, syncMode: State['syncMode'] = 'reset'): State => ({
  board: newBoard(),
  ghosts: [],
  mergedIds: [],
  syncMode,
  history: [],
  best,
  keepGoing: false,
});

function load(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    const ok = s?.board?.tiles?.length && s.board.tiles.every((t: Tile) => t.v >= 2 && t.r >= 0 && t.r < 4 && t.c >= 0 && t.c < 4);
    if (ok) return { ...fresh(0, 'snap'), board: s.board, best: Number(s.best) || 0, keepGoing: !!s.keepGoing };
    return fresh(Number(s?.best) || 0, 'snap');
  } catch {
    return fresh(0, 'snap');
  }
}

/* Shrinks the number as it gains digits so it stays inside the fallback tile. */
const fallbackFontSize = (v: number) => `${[12.5, 12, 10.5, 8.8, 7.2, 6.0][Math.min(String(v).length - 1, 5)]}cqw`;

const KEYS: Record<string, Dir> = {
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
  arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
};

function FallbackBoard({
  board,
  ghosts,
  dark,
  onMove,
}: {
  board: Board;
  ghosts: Tile[];
  dark: boolean;
  onMove: (dir: Dir) => void;
}) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const shown = [...ghosts.map((t) => ({ t, ghost: true })), ...board.tiles.map((t) => ({ t, ghost: false }))].sort(
    (a, b) => a.t.id - b.t.id,
  );

  return (
    <div
      className="flex flex-1 items-center justify-center p-4"
      onPointerDown={(e) => {
        if (!(e.target as HTMLElement).closest('button')) start.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        const from = start.current;
        start.current = null;
        if (!from) return;
        const dx = e.clientX - from.x;
        const dy = e.clientY - from.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
        onMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
      }}
      onPointerCancel={() => (start.current = null)}
    >
      <div
        className="relative aspect-square w-[min(92vw,100dvh-16rem,34rem)] rounded-2xl"
        style={{ containerType: 'size', background: dark ? '#0C110D' : '#C4CEC3' }}
      >
        <div className="absolute inset-[2cqw]">
          {Array.from({ length: 16 }, (_, i) => (
            <div
              key={i}
              className="absolute h-1/4 w-1/4 p-[1.2cqw]"
              style={{ transform: `translate(${(i % 4) * 100}%, ${Math.floor(i / 4) * 100}%)` }}
            >
              <div className="h-full w-full rounded-[3cqw]" style={{ background: dark ? '#070A08' : '#B0BCB0' }} />
            </div>
          ))}
          {shown.map(({ t, ghost }) => {
            const [bg, fg] = tileColors(t.v);
            return (
              <div
                key={t.id}
                className="absolute h-1/4 w-1/4 p-[1.2cqw] transition-transform duration-100 ease-out"
                style={{ transform: `translate(${t.c * 100}%, ${t.r * 100}%)`, zIndex: ghost ? 1 : 2 }}
              >
                <div
                  className="flex h-full w-full items-center justify-center rounded-[3cqw]"
                  style={{
                    background: bg,
                    color: fg,
                    border: t.v === 2 && !dark ? '1px solid #9AA899' : undefined,
                    fontFamily: GAME1024_FONT_FAMILY,
                    fontWeight: 400,
                    fontSize: fallbackFontSize(t.v),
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
  );
}

export default function Game1024Page() {
  const [state, setState] = useState(load);
  const { resolvedTheme, setPreference } = useTheme();
  const dark = resolvedTheme === 'dark';

  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<Game1024Scene | null>(null);
  const confettiRef = useRef<HTMLCanvasElement>(null);

  const [webglFailed, setWebglFailed] = useState(false);
  const [winReady, setWinReady] = useState(false);

  const { board, ghosts, mergedIds, syncMode, history, best, keepGoing } = state;
  const won = hasWon(board) && !keepGoing;
  const over = !won && !canMove(board);

  const latestRef = useRef({ board, dark });
  latestRef.current = { board, dark };

  const move = useCallback((dir: Dir) => {
    setState((s) => {
      if (hasWon(s.board) && !s.keepGoing) return s;
      const out = slide(s.board, dir);
      if (!out) return s;
      const next = spawn(out);
      return {
        ...s,
        board: { tiles: next.tiles, score: next.score, nextId: next.nextId },
        ghosts: out.ghosts,
        mergedIds: out.mergedIds,
        syncMode: 'move',
        history: [...s.history, s.board].slice(-HISTORY),
        best: Math.max(s.best, next.score),
      };
    });
  }, []);

  const newGame = () => {
    sceneRef.current?.cancelWinWave();
    setWinReady(false);
    setState((s) => fresh(s.best, 'reset'));
  };

  const undo = () => {
    sceneRef.current?.cancelWinWave();
    setWinReady(false);
    setState((s) =>
      s.history.length
        ? {
            ...s,
            board: s.history[s.history.length - 1],
            history: s.history.slice(0, -1),
            ghosts: [],
            mergedIds: [],
            syncMode: 'snap',
          }
        : s,
    );
  };

  // Mount 3D scene once; fall back to flat 2D board if WebGL fails.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let s: Game1024Scene | null = null;
    try {
      s = new Game1024Scene(host, {
        dark: latestRef.current.dark,
        onMove: move,
      });
      s.syncState(latestRef.current.board, { mode: 'snap' });
      sceneRef.current = s;
      setWebglFailed(false);
    } catch (err) {
      console.error(err);
      setWebglFailed(true);
    }
    return () => {
      sceneRef.current = null;
      s?.dispose();
    };
  }, [move]);

  // Keep 3D board synced with state updates.
  useEffect(() => {
    sceneRef.current?.syncState(board, { ghosts, mergedIds, mode: syncMode });
  }, [board, ghosts, mergedIds, syncMode]);

  // Keep 3D tile materials synced with light/dark theme.
  useEffect(() => {
    sceneRef.current?.setTheme(dark);
  }, [dark]);

  // Persist board and best score.
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ board, best, keepGoing }));
    } catch {
      /* storage is optional */
    }
  }, [board, best, keepGoing]);

  // On reaching 1024: hop tiles in a wave, then fire confetti and reveal overlay.
  useEffect(() => {
    if (!won) {
      setWinReady(false);
      return;
    }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || webglFailed || !sceneRef.current) {
      setWinReady(true);
      if (!reduce && confettiRef.current) fireConfetti(confettiRef.current);
      return;
    }
    setWinReady(false);
    const scene = sceneRef.current;
    scene.playWinWave(() => {
      if (confettiRef.current) fireConfetti(confettiRef.current);
      setWinReady(true);
    });
    return () => {
      scene.cancelWinWave();
    };
  }, [won, webglFailed]);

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

  const showOverlay = (won && winReady) || over;

  return (
    <div
      className="fixed inset-0 z-[100] flex touch-none select-none flex-col overflow-hidden bg-[var(--st-bg)] text-[var(--st-ink)]"
      style={{
        background: STAGE_BACKGROUND,
        fontFamily: GAME1024_FONT_FAMILY,
        fontWeight: 400,
        overscrollBehavior: 'none',
      }}
    >
      {!webglFailed ? (
        <div ref={hostRef} className="absolute inset-0" />
      ) : (
        <FallbackBoard board={board} ghosts={ghosts} dark={dark} onMove={move} />
      )}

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

      {/* view controls & theme */}
      <div
        className="absolute left-4 z-10 flex flex-col gap-1.5"
        style={{ bottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
      >
        {!webglFailed && (
          <>
            <StageIconBtn tone="sage" label="Straighten view" icon={StageIcon.straight} onClick={() => sceneRef.current?.straighten()} />
            <StageIconBtn tone="sage" label="Zoom in" icon={StageIcon.plus} onClick={() => sceneRef.current?.zoomBy(1 / 1.18)} />
            <StageIconBtn tone="sage" label="Zoom out" icon={StageIcon.minus} onClick={() => sceneRef.current?.zoomBy(1.18)} />
          </>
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
