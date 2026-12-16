import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  createArcade,
  type ArcadeController,
  type ArcadeMode,
  type ArcadeSnapshot,
  type CoinSide,
  type NetsBallResult,
} from '../lib/arcade/game';
import { fireConfetti } from '../lib/cube/confetti';
import {
  DotDisplay,
  STAGE_BACKGROUND,
  STAGE_DISPLAY,
  STAGE_SANS,
  StageBtn,
  StageIcon,
  StageIconBtn,
  stagePillClass,
} from '../components/stage/StageControls';

const MODES: { id: ArcadeMode; to: string; label: string }[] = [
  { id: 'toss', to: '/toss', label: 'Toss' },
  { id: 'nets', to: '/nets', label: 'Nets' },
  { id: 'rally', to: '/rally', label: 'Rally' },
];

const TITLES: Record<ArcadeMode, string> = {
  toss: 'Toss',
  nets: 'Nets',
  rally: 'Rally',
};

const COIN_SIDES: CoinSide[] = ['Heads', 'Tails'];

function emptySnapshot(mode: ArcadeMode): ArcadeSnapshot {
  return {
    mode,
    display: mode === 'toss' ? 'CALL IT' : '0',
    hint: '',
    sub: '',
    busy: false,
    canAct: true,
    actionLabel: mode === 'toss' ? 'Flip' : mode === 'nets' ? 'Start over' : 'Serve',
    call: 'Heads',
    history: [],
    balls: [],
    runs: 0,
    overActive: false,
    score: 0,
    best: 0,
  };
}

const noopSubscribe = () => () => {};

function ballChipStyle(res: NetsBallResult | undefined): string {
  if (res === undefined) return 'border border-[#F0F2EE]/15 text-[#F0F2EE]/30';
  if (res === 'W') return 'border border-[#E55353]/60 bg-[#E55353]/20 text-[#F7B4B4]';
  if (res === 6) return 'bg-[#047554] text-[#F0F2EE]';
  if (res === 4) return 'border border-[#A5CF8E]/50 bg-[#A5CF8E]/18 text-[#D8EFCF]';
  if (res === 0) return 'border border-[#F0F2EE]/20 bg-[#F0F2EE]/6 text-[#F0F2EE]/65';
  return 'border border-[#F0F2EE]/25 bg-[#F0F2EE]/10 text-[#F0F2EE]';
}

export default function ArcadePage({ mode }: { mode: ArcadeMode }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const confettiRef = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<ArcadeController | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fallbackRef = useRef<ArcadeSnapshot>(emptySnapshot(mode));

  if (fallbackRef.current.mode !== mode) {
    fallbackRef.current = emptySnapshot(mode);
  }

  const snap = useSyncExternalStore(
    game ? game.subscribe : noopSubscribe,
    game ? game.getSnapshot : () => fallbackRef.current,
    () => fallbackRef.current,
  );

  // Keep page out of search indexes and disable pull-to-refresh/overscroll on touch devices.
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    const prevTitle = document.title;
    document.title = TITLES[mode];
    const root = document.documentElement;
    const prevOverscroll = root.style.overscrollBehavior;
    root.style.overscrollBehavior = 'none';
    return () => {
      meta.remove();
      document.title = prevTitle;
      root.style.overscrollBehavior = prevOverscroll;
    };
  }, [mode]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    setError(null);
    let ctrl: ArcadeController | null = null;
    try {
      ctrl = createArcade(host, mode, () => {
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (!reduce && confettiRef.current) fireConfetti(confettiRef.current);
      });
      setGame(ctrl);
    } catch (e) {
      console.error(e);
      setError('This browser cannot run 3D graphics (WebGL). Try Chrome or Safari with hardware acceleration on.');
    }
    return () => {
      ctrl?.dispose();
      setGame(null);
    };
  }, [mode]);

  const primaryIcon =
    mode === 'toss' ? StageIcon.coin : mode === 'nets' ? StageIcon.bat : StageIcon.ball;
  const dotCell = snap.display.length >= 6 ? 5 : 6;

  return (
    <div
      className="fixed inset-0 z-[100] select-none overflow-hidden bg-[#0B0B0B] text-[#F0F2EE]"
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
        <nav className="pointer-events-auto flex gap-1.5" aria-label="Arcade games">
          {MODES.map((m) => {
            const active = m.id === mode;
            return (
              <Link
                key={m.id}
                to={m.to}
                aria-current={active ? 'page' : undefined}
                className={stagePillClass(active)}
                style={{ fontFamily: STAGE_DISPLAY, fontWeight: 700 }}
              >
                {m.label}
              </Link>
            );
          })}
        </nav>

        <div className="pointer-events-auto flex flex-wrap justify-end gap-1.5">
          <StageBtn
            primary
            label={snap.actionLabel}
            icon={primaryIcon}
            disabled={!game || !snap.canAct}
            onClick={() => game?.act()}
          />
          <StageBtn
            label="Reset"
            icon={StageIcon.reset}
            disabled={!game || snap.busy}
            onClick={() => game?.reset()}
          />
        </div>
      </div>

      {/* view controls */}
      <div
        className="absolute left-4 flex flex-col gap-1.5"
        style={{ bottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
      >
        <StageIconBtn label="Reset view" icon={StageIcon.view} disabled={!game} onClick={() => game?.resetView()} />
        <StageIconBtn label="Zoom in" icon={StageIcon.plus} disabled={!game} onClick={() => game?.zoomBy(1 / 1.18)} />
        <StageIconBtn label="Zoom out" icon={StageIcon.minus} disabled={!game} onClick={() => game?.zoomBy(1.18)} />
      </div>

      {/* bottom readout */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2.5 px-16 sm:px-6"
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
      >
        {/* Toss: Heads / Tails call toggles & last 5 results */}
        {mode === 'toss' && (
          <div className="pointer-events-auto flex flex-col items-center gap-2">
            <div className="flex items-center gap-1.5" role="group" aria-label="Call coin side">
              {COIN_SIDES.map((side) => {
                const active = snap.call === side;
                return (
                  <motion.button
                    key={side}
                    type="button"
                    disabled={!game || snap.busy}
                    onClick={() => game?.setCall(side)}
                    whileTap={snap.busy ? undefined : { scale: 0.95 }}
                    aria-pressed={active}
                    className={[
                      'inline-flex min-h-10 items-center justify-center rounded-full px-4 text-sm font-medium transition-colors',
                      'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A5CF8E]',
                      active
                        ? 'bg-[#F0F2EE] text-[#0B0B0B]'
                        : 'border border-[#F0F2EE]/15 text-[#F0F2EE] enabled:hover:bg-[#F0F2EE]/8',
                      snap.busy ? 'cursor-not-allowed opacity-40' : '',
                    ].join(' ')}
                    style={{ fontFamily: STAGE_SANS }}
                  >
                    {side}
                  </motion.button>
                );
              })}
            </div>

            {snap.history.length > 0 && (
              <div className="flex items-center gap-1.5" aria-label="Last five flips">
                {snap.history.map((res, idx) => (
                  <span
                    key={`${idx}-${res}`}
                    title={res}
                    className={[
                      'inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold',
                      idx === 0
                        ? res === 'Heads'
                          ? 'bg-[#DFAD45] text-[#0B0B0B]'
                          : 'bg-[#047554] text-[#F0F2EE]'
                        : 'border border-[#F0F2EE]/15 bg-[#F0F2EE]/6 text-[#F0F2EE]/75',
                    ].join(' ')}
                    style={{ fontFamily: STAGE_DISPLAY }}
                  >
                    {res[0]}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Nets: Six ball indicators */}
        {mode === 'nets' && (
          <div className="flex items-center gap-1.5" aria-label="Over ball results">
            {Array.from({ length: 6 }, (_, i) => {
              const res = snap.balls[i];
              return (
                <span
                  key={i}
                  className={[
                    'inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold transition-colors',
                    ballChipStyle(res),
                  ].join(' ')}
                  style={{ fontFamily: STAGE_DISPLAY }}
                >
                  {res === undefined ? '·' : res === 0 ? '0' : String(res)}
                </span>
              );
            })}
          </div>
        )}

        <DotDisplay text={snap.display} cell={dotCell} />

        <div className="min-h-5 text-center text-sm text-[#F0F2EE]/70" style={{ fontFamily: STAGE_SANS }} aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={error ? 'err' : snap.hint}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="inline-block"
            >
              {error ?? snap.hint}
            </motion.span>
          </AnimatePresence>
        </div>

        {mode !== 'toss' && (
          <div className="h-4 text-xs text-[#F0F2EE]/45" style={{ fontFamily: STAGE_SANS }}>
            {snap.sub}
          </div>
        )}
      </div>
    </div>
  );
}
