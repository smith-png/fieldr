import { useCallback, useEffect, useRef, useState } from 'react';
import { DotDisplay, STAGE_BACKGROUND, STAGE_DISPLAY, STAGE_SANS, StageBtn, StageIcon, StageIconBtn } from '../components/stage/StageControls';
import { useTheme } from '../lib/theme';
import { fireConfetti } from '../lib/cube/confetti';
import { canMove, hasWon, newBoard, slide, spawn, type Board, type Dir, type Tile } from '../lib/game1024/engine';

const KEY = 'fieldr-1024';
const HISTORY = 20;

interface State {
  board: Board;
  ghosts: Tile[];
  mergedIds: number[];
  history: Board[];
  best: number;
  keepGoing: boolean;
}

const fresh = (best = 0): State => ({ board: newBoard(), ghosts: [], mergedIds: [], history: [], best, keepGoing: false });

function load(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    const ok = s?.board?.tiles?.length && s.board.tiles.every((t: Tile) => t.v >= 2 && t.r >= 0 && t.r < 4 && t.c >= 0 && t.c < 4);
    if (ok) return { ...fresh(), board: s.board, best: Number(s.best) || 0, keepGoing: !!s.keepGoing };
    return fresh(Number(s?.best) || 0);
  } catch {
    return fresh();
  }
}

/* Sage for the small tiles, amber from 128, cream for the goal, then a new colour per step. */
const COLOURS: Record<number, [string, string]> = {
  2: ['var(--g-2)', 'var(--st-ink)'],
  4: ['var(--g-4)', 'var(--st-ink)'],
  8: ['var(--g-8)', 'var(--st-ink)'],
  16: ['#395F3D', '#FFFFFF'],
  32: ['#2F6B48', '#FFFFFF'],
  64: ['#047554', '#FFFFFF'],
  128: ['#7A5A14', '#FFFFFF'],
  256: ['#9C700F', '#FFFFFF'],
  512: ['#C88B0F', '#111111'],
  1024: ['var(--st-ink)', 'var(--st-bg)'],
  2048: ['#FFD36B', '#111111'],
  4096: ['#E8833A', '#111111'],
  8192: ['#B91C1C', '#FFFFFF'],
  16384: ['#8E2457', '#FFFFFF'],
  32768: ['#5B2A86', '#FFFFFF'],
  65536: ['#2A3F9D', '#FFFFFF'],
  131072: ['#0E7C86', '#FFFFFF'],
};

/* Shrinks the number as it gains digits so it stays inside the tile. */
const fontSize = (v: number) => `${[9, 9, 9, 7, 5.6, 4.6][String(v).length - 1]}cqw`;

const KEYS: Record<string, Dir> = {
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
  arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
};

const CSS = `
:root{--g-2:#FFFFFF;--g-4:#DDE4DC;--g-8:#BBCDB9}
[data-theme="dark"]{--g-2:#1C241E;--g-4:#243328;--g-8:#2E4532}
.g-board{--s:min(100vw - 2rem, 100dvh - 15rem, 34rem);width:var(--s);height:var(--s);container-type:size}
.g-cell{position:absolute;width:25%;height:25%;padding:1.2cqw;transition:transform .11s ease-in-out}
.g-face{display:flex;width:100%;height:100%;align-items:center;justify-content:center;border-radius:3cqw}
.g-new{animation:g-in .16s .1s backwards}
.g-merge{animation:g-pop .18s .1s backwards}
@keyframes g-in{from{opacity:0;transform:scale(.4)}}
@keyframes g-pop{0%{opacity:0;transform:scale(.8)}60%{opacity:1;transform:scale(1.12)}}
@media (orientation:landscape) and (max-height:600px){
  .g-main{flex-direction:row}
  .g-board{--s:min(100dvh - 2rem, 60vw)}
}
@media (prefers-reduced-motion:reduce){.g-cell{transition:none}.g-new,.g-merge{animation:none}}
`;

export default function Game1024Page() {
  const [state, setState] = useState(load);
  const { resolvedTheme, setPreference } = useTheme();
  const dark = resolvedTheme === 'dark';
  const confettiRef = useRef<HTMLCanvasElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);

  const { board, ghosts, mergedIds, history, best, keepGoing } = state;
  const won = hasWon(board) && !keepGoing;
  const over = !won && !canMove(board);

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
        history: [...s.history, s.board].slice(-HISTORY),
        best: Math.max(s.best, next.score),
      };
    });
  }, []);

  const undo = () =>
    setState((s) =>
      s.history.length
        ? { ...s, board: s.history[s.history.length - 1], history: s.history.slice(0, -1), ghosts: [], mergedIds: [] }
        : s,
    );

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ board, best, keepGoing }));
    } catch {
      /* storage is optional */
    }
  }, [board, best, keepGoing]);

  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (won && !reduce && confettiRef.current) fireConfetti(confettiRef.current);
  }, [won]);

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

  // Rendered in id order so React never reorders DOM nodes, which would cancel the slide.
  const shown = [...ghosts.map((t) => ({ t, ghost: true })), ...board.tiles.map((t) => ({ t, ghost: false }))].sort(
    (a, b) => a.t.id - b.t.id,
  );

  return (
    <div
      className="fixed inset-0 z-[100] flex touch-none select-none flex-col overflow-hidden text-[var(--st-ink)]"
      style={{ background: STAGE_BACKGROUND, fontFamily: STAGE_SANS }}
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
        move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
      }}
      onPointerCancel={() => (start.current = null)}
    >
      <style>{CSS}</style>
      <div className="g-main flex flex-1 flex-col items-center justify-center gap-5 p-4">
        <div className="flex flex-col items-center gap-3">
          <DotDisplay text={String(board.score)} cell={6} />
          <p className="text-xs text-[var(--st-ink)]/45">Best {best}</p>
          <div className="flex gap-1.5">
            <StageBtn primary alwaysShowLabel label="New game" icon={StageIcon.reset} onClick={() => setState((s) => fresh(s.best))} />
            <StageBtn alwaysShowLabel label="Undo" icon={StageIcon.undo} disabled={!history.length} onClick={undo} />
            <StageIconBtn label={dark ? 'Light mode' : 'Dark mode'} icon={dark ? StageIcon.sun : StageIcon.moon} onClick={() => setPreference(dark ? 'light' : 'dark')} />
          </div>
        </div>

        <div className="g-board relative shrink-0 rounded-2xl bg-[var(--st-ink)]/5">
          <div className="absolute inset-[1.2cqw]">
            {Array.from({ length: 16 }, (_, i) => (
              <div key={i} className="g-cell" style={{ transform: `translate(${(i % 4) * 100}%, ${Math.floor(i / 4) * 100}%)` }}>
                <div className="g-face bg-[var(--st-ink)]/[0.04]" />
              </div>
            ))}
            {shown.map(({ t, ghost }) => {
              const [bg, fg] = COLOURS[t.v] ?? COLOURS[131072];
              return (
                <div key={t.id} className="g-cell" style={{ transform: `translate(${t.c * 100}%, ${t.r * 100}%)`, zIndex: ghost ? 1 : 2 }}>
                  <div
                    className={`g-face ${ghost ? '' : mergedIds.includes(t.id) ? 'g-merge' : 'g-new'}`}
                    style={{ background: bg, color: fg, fontFamily: STAGE_DISPLAY, fontWeight: 700, fontSize: fontSize(t.v) }}
                  >
                    {t.v}
                  </div>
                </div>
              );
            })}
          </div>

          {(won || over) && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 rounded-2xl bg-[var(--st-bg)]/85" role="status">
              <p className="text-2xl" style={{ fontFamily: STAGE_DISPLAY, fontWeight: 800 }}>
                {won ? 'You made 1024' : 'No moves left'}
              </p>
              <div className="flex gap-1.5">
                {won ? (
                  <StageBtn primary label="Keep going" onClick={() => setState((s) => ({ ...s, keepGoing: true }))} />
                ) : (
                  <StageBtn primary label="New game" onClick={() => setState((s) => fresh(s.best))} />
                )}
                {over && <StageBtn label="Undo" disabled={!history.length} onClick={undo} />}
              </div>
            </div>
          )}
        </div>
      </div>
      <canvas ref={confettiRef} className="pointer-events-none absolute inset-0 z-20 h-full w-full" aria-hidden="true" />
    </div>
  );
}
