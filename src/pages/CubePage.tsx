import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CubeGame, type GameSnapshot } from '../lib/cube/game';
import { fireConfetti } from '../lib/cube/confetti';
import { formatTime, layoutDots, DOT_ROWS } from '../lib/cube/dotmatrix';

const SIZES = [3, 4, 5];
const SANS = "'DM Sans', system-ui, sans-serif";
const DISPLAY = "'Syne', 'DM Sans', system-ui, sans-serif";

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

function DotDisplay({ text, cell, className }: { text: string; cell: number; className?: string }) {
  const { cols, dots } = layoutDots(text);
  return (
    <svg
      role="img"
      aria-label={text}
      className={className}
      width={cols * cell}
      height={DOT_ROWS * cell}
      viewBox={`0 0 ${cols} ${DOT_ROWS}`}
      style={{ display: 'block' }}
    >
      {dots.map((d, i) => (
        <circle
          key={i}
          cx={d.col + 0.5}
          cy={d.row + 0.5}
          r={d.on ? 0.38 : 0.2}
          fill={d.on ? '#F0F2EE' : 'rgba(240,242,238,0.09)'}
        />
      ))}
    </svg>
  );
}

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

const Icon = {
  shuffle: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h3.5c1.6 0 2.6.7 3.5 2l1.5 2.5c.9 1.3 1.9 2 3.5 2H17M3 14h3.5c1.6 0 2.6-.7 3.5-2M13.5 5H17M17 5l-2-2M17 5l-2 2M17 14.5l-2-2M17 14.5l-2 2" />
    </svg>
  ),
  undo: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7.5 5 3.5 9l4 4M4 9h8a4 4 0 0 1 0 8H8" />
    </svg>
  ),
  bulb: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7.5 14h5M8.2 16.5h3.6M10 3a4.8 4.8 0 0 0-3 8.5c.6.5 1 1.2 1 2h4c0-.8.4-1.5 1-2A4.8 4.8 0 0 0 10 3Z" />
    </svg>
  ),
  reset: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 10a6 6 0 1 1-1.9-4.4M16 3.5v3.2h-3.2" />
    </svg>
  ),
  palette: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 3a7 7 0 1 0 0 14c1.2 0 1.7-.8 1.4-1.7-.3-.9.2-1.8 1.2-1.8H14a3 3 0 0 0 3-3C17 5.8 13.9 3 10 3Z" />
      <circle cx="6.6" cy="9.4" r=".9" fill="currentColor" stroke="none" />
      <circle cx="9.2" cy="6.3" r=".9" fill="currentColor" stroke="none" />
      <circle cx="12.8" cy="7" r=".9" fill="currentColor" stroke="none" />
    </svg>
  ),
  view: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7V4h3M16 7V4h-3M4 13v3h3M16 13v3h-3" />
      <circle cx="10" cy="10" r="2" />
    </svg>
  ),
  straight: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4.5" y="4.5" width="11" height="11" rx="1.5" />
      <path d="M4.5 10h11M10 4.5v11" />
    </svg>
  ),
  plus: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M10 4.5v11M4.5 10h11" />
    </svg>
  ),
  minus: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M4.5 10h11" />
    </svg>
  ),
  download: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 3v9m0 0-3.5-3.5M10 12l3.5-3.5M4 15.5h12" />
    </svg>
  ),
};

function Btn({
  label,
  icon,
  onClick,
  disabled,
  primary,
  active,
  title,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
  active?: boolean;
  title?: string;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title ?? label}
      aria-label={label}
      aria-pressed={active}
      whileTap={disabled ? undefined : { scale: 0.95 }}
      className={[
        'inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A5CF8E]',
        primary
          ? 'bg-[#047554] text-[#F0F2EE] enabled:hover:bg-[#056b4e]'
          : active
            ? 'bg-[#F0F2EE] text-[#0B0B0B]'
            : 'border border-[#F0F2EE]/15 text-[#F0F2EE] enabled:hover:bg-[#F0F2EE]/8',
        disabled ? 'cursor-not-allowed opacity-35' : '',
      ].join(' ')}
      style={{ fontFamily: SANS }}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </motion.button>
  );
}

function IconBtn({ label, icon, onClick, active }: { label: string; icon: React.ReactNode; onClick: () => void; active?: boolean }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      whileTap={{ scale: 0.92 }}
      className={[
        'inline-flex h-11 w-11 items-center justify-center rounded-full border transition-colors',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A5CF8E]',
        active ? 'border-[#F0F2EE]/40 bg-[#F0F2EE]/12 text-[#F0F2EE]' : 'border-[#F0F2EE]/15 text-[#F0F2EE] hover:bg-[#F0F2EE]/8',
      ].join(' ')}
    >
      {icon}
    </motion.button>
  );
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
      className="fixed inset-0 z-[100] select-none overflow-hidden bg-[#0B0B0B] text-[#F0F2EE]"
      style={{
        fontFamily: SANS,
        background: 'radial-gradient(ellipse at 50% 46%, rgba(4,117,84,0.10) 0%, rgba(11,11,11,0) 62%), #0B0B0B',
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
                  active ? 'bg-[#F0F2EE] text-[#0B0B0B]' : 'border border-[#F0F2EE]/15 text-[#F0F2EE] enabled:hover:bg-[#F0F2EE]/8',
                  scrambling ? 'opacity-40' : '',
                ].join(' ')}
                style={{ fontFamily: DISPLAY, fontWeight: 700 }}
              >
                {n}x{n}
              </motion.button>
            );
          })}
        </div>
        <div className="pointer-events-auto flex flex-wrap justify-end gap-1.5">
          <Btn
            primary
            label={snap.phase === 'solved' ? 'Scramble again' : 'Scramble'}
            icon={Icon.shuffle}
            disabled={!game || scrambling}
            onClick={() => game?.scramble()}
          />
          <Btn label="Undo" icon={Icon.undo} disabled={!snap.canUndo} onClick={() => game?.undo()} />
          <Btn
            label="Solutions"
            icon={Icon.bulb}
            active={snap.guide}
            disabled={!game || scrambling || snap.phase === 'solved'}
            title="Highlights the next turn to make"
            onClick={() => game?.toggleGuide()}
          />
          <Btn label="Reset" icon={Icon.reset} disabled={!game || scrambling} onClick={() => game?.reset()} />
          <Btn
            label={exportState === 'working' ? 'Building' : 'Export report'}
            icon={Icon.download}
            disabled={!snap.canExport || exportState === 'working'}
            title={snap.canExport ? 'Export session report (PDF)' : 'Available right after you finish a solve'}
            onClick={doExport}
          />
        </div>
      </div>

      {/* view controls */}
      <div
        className="absolute left-4 flex flex-col gap-1.5"
        style={{ bottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
      >
        <IconBtn
          label={snap.palette === 'classic' ? 'Switch to green colours' : 'Switch to classic colours'}
          icon={Icon.palette}
          active={snap.palette === 'green'}
          onClick={() => game?.setPalette(snap.palette === 'classic' ? 'green' : 'classic')}
        />
        <IconBtn label="Straighten view" icon={Icon.straight} onClick={() => game?.straighten()} />
        <IconBtn label="Reset view" icon={Icon.view} onClick={() => game?.resetView()} />
        <IconBtn label="Zoom in" icon={Icon.plus} onClick={() => game?.zoomBy(1 / 1.18)} />
        <IconBtn label="Zoom out" icon={Icon.minus} onClick={() => game?.zoomBy(1.18)} />
      </div>

      {/* bottom readout */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 px-4"
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
      >
        <Timer snap={snap} />
        <div className="h-5 text-center text-sm text-[#F0F2EE]/70" style={{ fontFamily: SANS }} aria-live="polite">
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
        <div className="h-4 text-xs text-[#F0F2EE]/45" style={{ fontFamily: SANS }}>
          {snap.best != null ? `Best on ${snap.size}x${snap.size} this visit: ${formatTime(snap.best)}` : ''}
        </div>
      </div>
    </div>
  );
}
