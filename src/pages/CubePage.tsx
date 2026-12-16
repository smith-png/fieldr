import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CubeGame, type GameSnapshot } from '../lib/cube/game';
import { useTheme } from '../lib/theme';
import { fireConfetti } from '../lib/cube/confetti';
import { formatTime } from '../lib/cube/dotmatrix';
import {
  DotDisplay,
  STAGE_BACKGROUND,
  STAGE_DISPLAY,
  STAGE_SANS,
  StageBtn,
  StageIcon,
  StageIconBtn,
} from '../components/stage/StageControls';

const SIZES = [3, 4, 5];

const EMPTY: GameSnapshot = {
  size: 3,
  phase: 'idle',
  moves: 0,
  startedAt: null,
  finalMs: null,
  best: null,
  canUndo: false,
  canExport: false,
  solves: 0,
  busy: false,
  palette: 'classic',
  guide: false,
  hint: null,
  assisted: false,
};
const noopSubscribe = () => () => {};

function Timer({ snap }: { snap: GameSnapshot }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (snap.startedAt == null) return;
    const id = window.setInterval(() => setNow(performance.now()), 47);
    return () => window.clearInterval(id);
  }, [snap.startedAt]);
  let ms = 0;
  if (snap.phase === 'solving' && snap.startedAt != null) ms = Math.max(0, now - snap.startedAt);
  else if (snap.phase === 'solved' && snap.finalMs != null) ms = snap.finalMs;
  return <DotDisplay text={formatTime(ms)} cell={6} />;
}

/** Rejects if a promise has not settled in time, so a stalled download shows the failed message instead of "Building" forever. */
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = window.setTimeout(() => reject(new Error('Report build timed out')), ms);
    p.then(
      (v) => { window.clearTimeout(id); resolve(v); },
      (e) => { window.clearTimeout(id); reject(e); },
    );
  });
}

function statusText(s: GameSnapshot): string {
  if (s.guide && s.hint) {
    const next = `Next: ${s.hint.notation}`;
    if (s.phase === 'solving') {
      return `${next} · ${s.moves} ${s.moves === 1 ? 'move' : 'moves'}`;
    }
    return next;
  }
  switch (s.phase) {
    case 'idle':
      return 'Drag a layer to turn it. Drag empty space to spin the cube.';
    case 'scrambling':
      return 'Scrambling';
    case 'ready':
      return 'Your first move starts the clock.';
    case 'solving':
      return `${s.moves} ${s.moves === 1 ? 'move' : 'moves'}`;
    case 'solved':
      return `Solved in ${s.moves} ${s.moves === 1 ? 'move' : 'moves'}${s.assisted ? ' with guidance' : ''}`;
  }
}

export default function CubePage() {
  const hostRef = useRef<HTMLDivElement>(null);
  const confettiRef = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<CubeGame | null>(null);
  const { resolvedTheme, setPreference } = useTheme();
  const dark = resolvedTheme === 'dark';
  const [error, setError] = useState<string | null>(null);
  const [exportState, setExportState] = useState<'idle' | 'working' | 'failed'>('idle');

  const snap = useSyncExternalStore(
    game ? game.subscribe : noopSubscribe,
    game ? game.getSnapshot : () => EMPTY,
    () => EMPTY,
  );

  // Keep the page out of search results and stop the tablet scrolling behind the cube.
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    const prevTitle = document.title;
    document.title = 'Cube';
    const root = document.documentElement;
    const prevOverscroll = root.style.overscrollBehavior;
    root.style.overscrollBehavior = 'none';
    return () => {
      meta.remove();
      document.title = prevTitle;
      root.style.overscrollBehavior = prevOverscroll;
    };
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let g: CubeGame | null = null;
    try {
      g = new CubeGame(host, () => {
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (!reduce && confettiRef.current) fireConfetti(confettiRef.current);
      });
      setGame(g);
    } catch (e) {
      console.error(e);
      setError('This browser cannot run 3D graphics (WebGL). Try Chrome or Safari with hardware acceleration on.');
    }
    return () => {
      g?.dispose();
      setGame(null);
    };
  }, []);

  useEffect(() => {
    game?.setLight(!dark);
  }, [game, dark]);

  // After the first solve, quietly fetch the PDF library and fonts once per visit so Export report does not wait on the network.
  const warmedRef = useRef(false);
  useEffect(() => {
    if (!snap.canExport || warmedRef.current) return;
    const warm = () => {
      warmedRef.current = true;
      import('../lib/cube/report').then((m) => m.warmReport()).catch(() => undefined);
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(warm, { timeout: 4000 });
      return () => w.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(warm, 2500);
    return () => window.clearTimeout(id);
  }, [snap.canExport]);

  const doExport = async () => {
    if (!game || exportState === 'working') return;
    setExportState('working');
    try {
      const { buildReport, reportFileName } = await import('../lib/cube/report');
      const now = Date.now();
      const doc = await withTimeout(
        buildReport({
          sessionStartedAt: game.session.startedAt,
          exportedAt: now,
          attempts: game.session.attempts,
          net: game.netGrids,
          netSize: game.cubeSize,
          palette: game.paletteHex,
        }),
        25000,
      );
      doc.save(reportFileName(now));
      setExportState('idle');
    } catch (e) {
      console.error(e);
      setExportState('failed');
      window.setTimeout(() => setExportState('idle'), 4000);
    }
  };

  const scrambling = snap.busy;

  return (
    <div
      className="fixed inset-0 z-[100] select-none overflow-hidden bg-[var(--st-bg)] text-[var(--st-ink)]"
      style={{
        fontFamily: STAGE_SANS,
        background: STAGE_BACKGROUND,
        overscrollBehavior: 'none',
      }}
    >
      <div ref={hostRef} className="absolute inset-0" />
      <canvas ref={confettiRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" />

      {/* top bar */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 px-4 pb-3"
        style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
      >
        <div className="pointer-events-auto flex gap-1.5" role="group" aria-label="Cube size">
          {SIZES.map((n) => {
            const active = snap.size === n;
            return (
              <motion.button
                key={n}
                type="button"
                disabled={scrambling || !game}
                onClick={() => game?.setSize(n)}
                whileTap={{ scale: 0.94 }}
                aria-pressed={active}
                className={[
                  'min-h-11 min-w-11 rounded-full px-3 text-sm font-medium transition-colors',
                  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A5CF8E]',
                  active ? 'bg-[var(--st-ink)] text-[var(--st-bg)]' : 'border border-[var(--st-ink)]/15 text-[var(--st-ink)] enabled:hover:bg-[var(--st-ink)]/8',
                  scrambling ? 'opacity-40' : '',
                ].join(' ')}
                style={{ fontFamily: STAGE_DISPLAY, fontWeight: 700 }}
              >
                {n}x{n}
              </motion.button>
            );
          })}
        </div>
        <div className="pointer-events-auto flex flex-wrap justify-end gap-1.5">
          <StageBtn
            primary
            label={snap.phase === 'solved' ? 'Scramble again' : 'Scramble'}
            icon={StageIcon.shuffle}
            disabled={!game || scrambling}
            onClick={() => game?.scramble()}
          />
          <StageBtn label="Undo" icon={StageIcon.undo} disabled={!snap.canUndo} onClick={() => game?.undo()} />
          <StageBtn
            label="Solutions"
            icon={StageIcon.bulb}
            active={snap.guide}
            disabled={!game || scrambling || snap.phase === 'solved'}
            title="Highlights the next turn to make"
            onClick={() => game?.toggleGuide()}
          />
          <StageBtn label="Reset" icon={StageIcon.reset} disabled={!game || scrambling} onClick={() => game?.reset()} />
          <StageBtn
            label={exportState === 'working' ? 'Building' : 'Export report'}
            icon={StageIcon.download}
            disabled={!snap.canExport || exportState === 'working'}
            title={snap.canExport ? 'Export session report (PDF)' : 'Available right after you finish a solve'}
            onClick={doExport}
          />
        </div>
      </div>

      {/* view controls */}
      <div
        className="absolute left-4 bottom-[calc(8.5rem+env(safe-area-inset-bottom))] flex flex-col gap-1.5 sm:bottom-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <StageIconBtn
          label={snap.palette === 'classic' ? 'Switch to green colours' : 'Switch to classic colours'}
          icon={StageIcon.palette}
          active={snap.palette === 'green'}
          onClick={() => game?.setPalette(snap.palette === 'classic' ? 'green' : 'classic')}
        />
        <StageIconBtn label="Straighten view" icon={StageIcon.straight} onClick={() => game?.straighten()} />
        <StageIconBtn label="Reset view" icon={StageIcon.view} onClick={() => game?.resetView()} />
        <StageIconBtn label="Zoom in" icon={StageIcon.plus} onClick={() => game?.zoomBy(1 / 1.18)} />
        <StageIconBtn label="Zoom out" icon={StageIcon.minus} onClick={() => game?.zoomBy(1.18)} />
        <StageIconBtn label={dark ? 'Light mode' : 'Dark mode'} icon={dark ? StageIcon.sun : StageIcon.moon} onClick={() => setPreference(dark ? 'light' : 'dark')} />
      </div>

      {/* bottom readout */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 px-4"
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
      >
        <Timer snap={snap} />
        <div className="h-5 text-center text-sm text-[var(--st-ink)]/70" style={{ fontFamily: STAGE_SANS }} aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={
                error
                  ? 'err'
                  : exportState === 'failed'
                    ? 'fail'
                    : snap.guide && snap.hint
                      ? 'hint'
                      : snap.phase === 'solving'
                        ? 'solving'
                        : snap.phase
              }
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="inline-block"
            >
              {error ?? (exportState === 'failed' ? 'The report could not be built. Try again.' : statusText(snap))}
            </motion.span>
          </AnimatePresence>
        </div>
        <div className="h-4 text-xs text-[var(--st-ink)]/45" style={{ fontFamily: STAGE_SANS }}>
          {snap.best != null ? `Best on ${snap.size}x${snap.size} this visit: ${formatTime(snap.best)}` : ''}
        </div>
      </div>
    </div>
  );
}
