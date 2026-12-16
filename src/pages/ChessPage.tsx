import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import '@fontsource/syne/latin-400.css';
import '@fontsource/syne/latin-500.css';
import '@fontsource/syne/latin-700.css';
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  CrosshairSimple,
  Flag,
  ListBullets,
  Minus,
  Moon,
  Plus,
  Robot,
  Shuffle,
  Sun,
  User,
  X,
} from '@phosphor-icons/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChessPieceSvg } from '../components/chess/ChessPieceSvg';
import { STAGE_BACKGROUND, STAGE_DISPLAY, STAGE_SANS } from '../components/stage/StageControls';
import { ChessBoardScene } from '../lib/chess/boardScene';
import { ComputerOpponent } from '../lib/chess/computerOpponent';
import {
  CHESS_STORAGE_KEY,
  ChessGameState,
  formatOutcomeMessage,
} from '../lib/chess/gameState';
import type {
  ChessMoveInput,
  ChessSnapshot,
  ColorPreference,
  Difficulty,
  LegalTarget,
  PieceColor,
  PromotionPiece,
  Square,
} from '../lib/chess/types';
import { fireConfetti } from '../lib/cube/confetti';
import { useTheme } from '../lib/theme';

const CHESS_STARTED_KEY = 'fieldr-chess-started-v1';

const DIFFICULTIES: readonly { id: Difficulty; label: string }[] = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
];

const SIDE_OPTIONS: readonly { id: ColorPreference; label: string }[] = [
  { id: 'w', label: 'White' },
  { id: 'b', label: 'Black' },
  { id: 'random', label: 'Random' },
];

const PROMO_OPTIONS: readonly { piece: PromotionPiece; label: string }[] = [
  { piece: 'q', label: 'Queen' },
  { piece: 'r', label: 'Rook' },
  { piece: 'b', label: 'Bishop' },
  { piece: 'n', label: 'Knight' },
];

function hasSavedSession(): boolean {
  try {
    return localStorage.getItem(CHESS_STORAGE_KEY) !== null || localStorage.getItem(CHESS_STARTED_KEY) === '1';
  } catch {
    return false;
  }
}

function markSessionStarted() {
  try {
    localStorage.setItem(CHESS_STARTED_KEY, '1');
  } catch {
    /* storage is optional */
  }
}

function ChessBtn({
  label,
  icon,
  onClick,
  disabled,
  primary,
  active,
  title,
  alwaysShowLabel,
  reducedMotion,
}: {
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
  active?: boolean;
  title?: string;
  alwaysShowLabel?: boolean;
  reducedMotion?: boolean;
}) {
  const toneClass = primary
    ? 'bg-[#047554] text-[#F0F2EE] enabled:hover:bg-[#056b4e]'
    : active
      ? 'bg-[var(--st-ink)] text-[var(--st-bg)]'
      : 'border border-[var(--st-ink)]/15 text-[var(--st-ink)] enabled:hover:bg-[var(--st-ink)]/8';

  return (
    <motion.button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title ?? label}
      aria-label={label}
      aria-pressed={active}
      whileTap={disabled || reducedMotion ? undefined : { scale: 0.95 }}
      className={[
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium transition-colors',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A5CF8E]',
        toneClass,
        disabled ? 'cursor-not-allowed opacity-35' : '',
      ].join(' ')}
      style={{ fontFamily: STAGE_SANS }}
    >
      {icon}
      <span className={alwaysShowLabel || !icon ? '' : 'hidden sm:inline'}>{label}</span>
    </motion.button>
  );
}

function ChessIconBtn({
  label,
  icon,
  onClick,
  active,
  disabled,
  reducedMotion,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  reducedMotion?: boolean;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      aria-pressed={active}
      whileTap={disabled || reducedMotion ? undefined : { scale: 0.92 }}
      className={[
        'inline-flex h-11 w-11 items-center justify-center rounded-full border transition-colors',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A5CF8E]',
        active
          ? 'border-[var(--st-ink)]/40 bg-[var(--st-ink)]/14 text-[var(--st-ink)]'
          : 'border-[var(--st-ink)]/15 text-[var(--st-ink)] enabled:hover:bg-[var(--st-ink)]/8',
        disabled ? 'cursor-not-allowed opacity-35' : '',
      ].join(' ')}
    >
      {icon}
    </motion.button>
  );
}

function CapturedRow({
  label,
  pieces,
  colorOfCaptured,
  advantage,
}: {
  label: string;
  pieces: ChessSnapshot['captured']['byWhite'];
  colorOfCaptured: PieceColor;
  advantage: number;
}) {
  return (
    <div className="flex min-h-6 items-center gap-1.5 text-xs text-[var(--st-ink)]/75">
      <span className="shrink-0 font-medium text-[var(--st-ink)]/55">{label}</span>
      <div className="flex flex-wrap items-center gap-0.5">
        {pieces.map((p, i) => (
          <ChessPieceSvg key={`${p}-${i}`} type={p} color={colorOfCaptured} size={17} />
        ))}
      </div>
      {advantage > 0 && (
        <span className="ml-0.5 font-semibold text-[#C88B0F]">+{advantage}</span>
      )}
    </div>
  );
}

export default function ChessPage() {
  const hostRef = useRef<HTMLDivElement>(null);
  const confettiRef = useRef<HTMLCanvasElement>(null);
  const moveListEndRef = useRef<HTMLDivElement>(null);

  const [gameState] = useState(() => ChessGameState.restoreFromStorage());
  const snap = useSyncExternalStore(gameState.subscribe, gameState.getSnapshot, gameState.getSnapshot);

  const { resolvedTheme, setPreference } = useTheme();
  const dark = resolvedTheme === 'dark';
  const reducedMotion = useReducedMotion() ?? false;

  const [sceneError, setSceneError] = useState<string | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [legalTargets, setLegalTargets] = useState<LegalTarget[]>([]);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const [computerThinking, setComputerThinking] = useState(false);
  const [showMoves, setShowMoves] = useState(false);
  const [sessionStarted, setSessionStarted] = useState(() => hasSavedSession());
  const [showNewGameModal, setShowNewGameModal] = useState(() => !hasSavedSession());
  const [setupSide, setSetupSide] = useState<ColorPreference>(() => gameState.getSnapshot().colorPreference);
  const [setupDiff, setSetupDiff] = useState<Difficulty>(() => gameState.getSnapshot().difficulty);

  const sceneRef = useRef<ChessBoardScene | null>(null);
  const opponentRef = useRef<ComputerOpponent | null>(null);
  const aiTimerRef = useRef<number | null>(null);
  const aiInFlightRef = useRef(false);
  const selectedRef = useRef<Square | null>(null);
  selectedRef.current = selectedSquare;
  const legalRef = useRef<LegalTarget[]>([]);
  legalRef.current = legalTargets;
  const thinkingRef = useRef(computerThinking);
  thinkingRef.current = computerThinking;
  const newGameOpenRef = useRef(showNewGameModal);
  newGameOpenRef.current = showNewGameModal;
  const prevOutcomeStatusRef = useRef(snap.outcome.status);

  // Page title, noindex meta, and overscroll lock (matching /cube and /1024)
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    const prevTitle = document.title;
    document.title = 'Chess';
    const root = document.documentElement;
    const prevOverscroll = root.style.overscrollBehavior;
    root.style.overscrollBehavior = 'none';
    return () => {
      meta.remove();
      document.title = prevTitle;
      root.style.overscrollBehavior = prevOverscroll;
    };
  }, []);

  // Persist current game in localStorage once a session has started
  useEffect(() => {
    if (sessionStarted) {
      gameState.saveToStorage();
    }
  }, [gameState, snap, sessionStarted]);

  // Prevent browser scroll / pull-to-refresh while touching the 3D board stage
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
    };
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => el.removeEventListener('touchmove', onTouchMove);
  }, []);

  // Scroll move list to newest move when opened or updated
  useEffect(() => {
    if (showMoves) {
      moveListEndRef.current?.scrollIntoView({ block: 'end' });
    }
  }, [showMoves, snap.plyCount]);

  // Confetti on player win by checkmate (respects reduced motion)
  useEffect(() => {
    const prev = prevOutcomeStatusRef.current;
    prevOutcomeStatusRef.current = snap.outcome.status;
    if (
      prev === 'playing' &&
      snap.outcome.status === 'checkmate' &&
      snap.outcome.winner === snap.playerColor
    ) {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (!reduce && confettiRef.current) {
        fireConfetti(confettiRef.current);
      }
    }
  }, [snap.outcome, snap.playerColor]);

  const clearSelection = useCallback(() => {
    setSelectedSquare(null);
    setLegalTargets([]);
  }, []);

  const executePlayerMove = useCallback(
    (input: ChessMoveInput) => {
      const record = gameState.makeMove(input);
      if (!record) return false;
      markSessionStarted();
      setSessionStarted(true);
      clearSelection();
      setPendingPromotion(null);
      sceneRef.current?.syncBoard(gameState.getSnapshot().pieces, record);
      return true;
    },
    [clearSelection, gameState],
  );

  const handleSquareTap = useCallback(
    (square: Square) => {
      if (newGameOpenRef.current || thinkingRef.current || pendingPromotion) return;
      const current = gameState.getSnapshot();
      if (!current.isPlayerTurn || current.outcome.status !== 'playing') return;

      const tappedOwnPiece = current.pieces.find(
        (p) => p.square === square && p.color === current.playerColor,
      );
      const currentSelected = selectedRef.current;

      if (currentSelected === square) {
        clearSelection();
        return;
      }

      if (currentSelected) {
        const isLegal = legalRef.current.some((t) => t.to === square);
        if (isLegal) {
          if (gameState.isPromotionMove(currentSelected, square)) {
            setPendingPromotion({ from: currentSelected, to: square });
            return;
          }
          executePlayerMove({ from: currentSelected, to: square });
          return;
        }
      }

      if (tappedOwnPiece) {
        setSelectedSquare(square);
        setLegalTargets(gameState.getLegalTargets(square));
      } else {
        clearSelection();
      }
    },
    [clearSelection, executePlayerMove, gameState, pendingPromotion],
  );

  const handleSquareTapRef = useRef(handleSquareTap);
  handleSquareTapRef.current = handleSquareTap;

  // Initialize Three.js scene and Web Worker opponent once
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const opponent = new ComputerOpponent();
    opponentRef.current = opponent;

    let scene: ChessBoardScene | null = null;
    try {
      scene = new ChessBoardScene(host, {
        onSquareTap: (sq) => handleSquareTapRef.current(sq),
      });
      sceneRef.current = scene;
      const initial = gameState.getSnapshot();
      scene.setOrientation(initial.playerColor, false);
      scene.syncBoard(initial.pieces);
      scene.setHighlights({
        selectedSquare: null,
        legalTargets: [],
        lastMove: initial.lastMove,
        checkedKingSquare: initial.checkedKingSquare,
      });
    } catch (err) {
      console.error(err);
      setSceneError('This browser cannot run 3D graphics (WebGL). Try Chrome or Safari with hardware acceleration on.');
    }

    return () => {
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
      opponent.dispose();
      opponentRef.current = null;
      scene?.dispose();
      sceneRef.current = null;
    };
  }, [gameState]);

  // Sync light/dark theme to 3D board
  useEffect(() => {
    sceneRef.current?.setLight(!dark);
  }, [dark]);

  // Sync board highlights whenever selection or game state changes
  useEffect(() => {
    sceneRef.current?.setHighlights({
      selectedSquare,
      legalTargets,
      lastMove: snap.lastMove,
      checkedKingSquare: snap.checkedKingSquare,
    });
  }, [selectedSquare, legalTargets, snap.lastMove, snap.checkedKingSquare]);

  // Trigger computer move automatically when it is the computer's turn (and setup modal is closed)
  useEffect(() => {
    if (showNewGameModal) return;
    if (snap.outcome.status !== 'playing') return;
    if (snap.turn === snap.playerColor) return;
    if (aiInFlightRef.current) return;

    const opponent = opponentRef.current;
    if (!opponent) return;

    aiInFlightRef.current = true;
    setComputerThinking(true);

    const requestFen = snap.fen;
    const requestDiff = snap.difficulty;
    const minPauseMs = reducedMotion ? 0 : 240;
    const startedAt = performance.now();

    opponent
      .requestMove({ fen: requestFen, difficulty: requestDiff })
      .then((move) => {
        if (!move) {
          aiInFlightRef.current = false;
          setComputerThinking(false);
          return;
        }
        const elapsed = performance.now() - startedAt;
        const waitMs = Math.max(0, minPauseMs - elapsed);

        const applyReply = () => {
          aiTimerRef.current = null;
          aiInFlightRef.current = false;
          setComputerThinking(false);

          const latest = gameState.getSnapshot();
          if (latest.fen !== requestFen || latest.outcome.status !== 'playing') return;

          const record = gameState.makeMove(move);
          if (record) {
            markSessionStarted();
            setSessionStarted(true);
            sceneRef.current?.syncBoard(gameState.getSnapshot().pieces, record);
          }
        };

        if (waitMs > 0) {
          aiTimerRef.current = window.setTimeout(applyReply, waitMs);
        } else {
          applyReply();
        }
      })
      .catch(() => {
        aiInFlightRef.current = false;
        setComputerThinking(false);
      });
  }, [
    showNewGameModal,
    snap.fen,
    snap.turn,
    snap.playerColor,
    snap.difficulty,
    snap.outcome.status,
    gameState,
    reducedMotion,
  ]);

  const cancelAiTurn = useCallback(() => {
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    opponentRef.current?.cancelPending();
    aiInFlightRef.current = false;
    setComputerThinking(false);
  }, []);

  const handleStartNewGame = (side: ColorPreference, diff: Difficulty) => {
    cancelAiTurn();
    clearSelection();
    setPendingPromotion(null);
    gameState.newGame({ colorPreference: side, difficulty: diff });
    markSessionStarted();
    setSessionStarted(true);
    const next = gameState.getSnapshot();
    sceneRef.current?.setOrientation(next.playerColor, false);
    sceneRef.current?.syncBoard(next.pieces);
    setShowNewGameModal(false);
  };

  const handleUndo = () => {
    cancelAiTurn();
    clearSelection();
    setPendingPromotion(null);
    const undone = gameState.undoPlayerTurn();
    if (undone > 0) {
      sceneRef.current?.syncBoard(gameState.getSnapshot().pieces);
    }
  };

  const handleResign = () => {
    cancelAiTurn();
    clearSelection();
    setPendingPromotion(null);
    gameState.resign();
  };

  const surfaceStyle: React.CSSProperties = {
    backgroundColor: dark ? 'rgba(22, 26, 23, 0.94)' : 'rgba(244, 245, 241, 0.95)',
    border: dark ? '1px solid rgba(240, 242, 238, 0.14)' : '1px solid rgba(17, 17, 17, 0.14)',
    boxShadow: dark
      ? '0 16px 36px -14px rgba(0, 0, 0, 0.72)'
      : '0 16px 36px -14px rgba(17, 17, 17, 0.18)',
  };

  const computerColor: PieceColor = snap.playerColor === 'w' ? 'b' : 'w';
  const advForPlayer =
    snap.playerColor === 'w' ? snap.captured.advantageWhite : -snap.captured.advantageWhite;
  const advForComputer = -advForPlayer;

  const playerCaptured =
    snap.playerColor === 'w' ? snap.captured.byWhite : snap.captured.byBlack;
  const computerCaptured =
    snap.playerColor === 'w' ? snap.captured.byBlack : snap.captured.byWhite;

  const isGameOver = snap.outcome.status !== 'playing';
  const outcomeMsg = formatOutcomeMessage(snap.outcome, snap.playerColor);

  const statusText = (() => {
    if (sceneError) return sceneError;
    if (isGameOver) return outcomeMsg;
    if (computerThinking) return 'Computer is thinking';
    if (snap.inCheck) {
      return snap.isPlayerTurn ? 'Check. Your turn.' : 'Check.';
    }
    return snap.isPlayerTurn ? 'Your turn. Tap a piece, then a square.' : 'Computer turn';
  })();

  const difficultyLabel =
    DIFFICULTIES.find((d) => d.id === snap.difficulty)?.label ?? 'Medium';

  return (
    <div
      className="fixed inset-0 z-[100] select-none overflow-hidden bg-[var(--st-bg)] text-[var(--st-ink)]"
      style={{
        fontFamily: STAGE_SANS,
        background: STAGE_BACKGROUND,
        overscrollBehavior: 'none',
      }}
    >
      {/* 3D WebGL board stage */}
      <div
        ref={hostRef}
        className="absolute inset-0 touch-none"
        style={{ touchAction: 'none' }}
      />

      <canvas
        ref={confettiRef}
        className="pointer-events-none absolute inset-0 z-20 h-full w-full"
        aria-hidden="true"
      />

      {/* Top HUD bar */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 px-4 pb-3"
        style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
      >
        {/* Left: Title + Player/Computer badges + captured pieces */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <h1
              className="text-lg font-bold tracking-tight text-[var(--st-ink)] sm:text-xl"
              style={{ fontFamily: STAGE_DISPLAY }}
            >
              Chess
            </h1>
            <span className="rounded-full border border-[var(--st-ink)]/15 px-2.5 py-0.5 text-xs font-medium text-[var(--st-ink)]/75">
              {snap.playerColor === 'w' ? 'White' : 'Black'} vs {difficultyLabel}
            </span>
          </div>

          <div className="hidden flex-col gap-0.5 sm:flex">
            <CapturedRow
              label="You"
              pieces={playerCaptured}
              colorOfCaptured={computerColor}
              advantage={advForPlayer}
            />
            <CapturedRow
              label="CPU"
              pieces={computerCaptured}
              colorOfCaptured={snap.playerColor}
              advantage={advForComputer}
            />
          </div>
        </div>

        {/* Right: Primary game actions */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
          <ChessBtn
            primary
            label="New game"
            icon={<ArrowsClockwise size={18} weight="bold" />}
            reducedMotion={reducedMotion}
            onClick={() => {
              setSetupSide(snap.colorPreference);
              setSetupDiff(snap.difficulty);
              setShowNewGameModal(true);
            }}
          />
          <ChessBtn
            label="Undo"
            icon={<ArrowCounterClockwise size={18} />}
            disabled={!snap.canUndo}
            reducedMotion={reducedMotion}
            onClick={handleUndo}
          />
          <ChessBtn
            label="Resign"
            icon={<Flag size={18} />}
            disabled={!snap.canResign}
            reducedMotion={reducedMotion}
            onClick={handleResign}
          />
          <ChessBtn
            label="Moves"
            icon={<ListBullets size={18} />}
            active={showMoves}
            reducedMotion={reducedMotion}
            onClick={() => setShowMoves((v) => !v)}
          />
        </div>
      </div>

      {/* Left view & theme controls (matching /cube layout; 2x2 on short landscape phones) */}
      <div
        className="absolute left-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 flex flex-col gap-1.5 sm:bottom-[max(1.25rem,env(safe-area-inset-bottom))] [@media(max-height:480px)]:grid [@media(max-height:480px)]:grid-cols-2"
      >
        <ChessIconBtn
          label="Reset view"
          icon={<CrosshairSimple size={18} />}
          reducedMotion={reducedMotion}
          onClick={() => sceneRef.current?.resetView()}
        />
        <ChessIconBtn
          label="Zoom in"
          icon={<Plus size={18} weight="bold" />}
          reducedMotion={reducedMotion}
          onClick={() => sceneRef.current?.zoomBy(1 / 1.18)}
        />
        <ChessIconBtn
          label="Zoom out"
          icon={<Minus size={18} weight="bold" />}
          reducedMotion={reducedMotion}
          onClick={() => sceneRef.current?.zoomBy(1.18)}
        />
        <ChessIconBtn
          label={dark ? 'Light mode' : 'Dark mode'}
          icon={dark ? <Sun size={18} /> : <Moon size={18} />}
          reducedMotion={reducedMotion}
          onClick={() => setPreference(dark ? 'light' : 'dark')}
        />
      </div>

      {/* Compact mobile captured readout above bottom status */}
      {(playerCaptured.length > 0 || computerCaptured.length > 0) && (
        <div
          className="pointer-events-none absolute inset-x-16 bottom-[calc(3.25rem+env(safe-area-inset-bottom))] z-10 flex flex-wrap items-center justify-center gap-x-4 gap-y-0.5 sm:hidden"
        >
          <CapturedRow
            label="You"
            pieces={playerCaptured}
            colorOfCaptured={computerColor}
            advantage={advForPlayer}
          />
          <CapturedRow
            label="CPU"
            pieces={computerCaptured}
            colorOfCaptured={snap.playerColor}
            advantage={advForComputer}
          />
        </div>
      )}

      {/* Bottom status bar */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-1.5 px-4"
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
      >
        <div
          className="min-h-5 text-center text-sm font-medium"
          style={{
            color: snap.inCheck && !isGameOver ? '#E5322D' : undefined,
          }}
          aria-live="polite"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={
                sceneError
                  ? 'err'
                  : isGameOver
                    ? `over-${snap.outcome.status}`
                    : computerThinking
                      ? 'thinking'
                      : snap.inCheck
                        ? 'check'
                        : snap.turn
              }
              initial={reducedMotion ? undefined : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: reducedMotion ? 0 : 0.16 }}
              className={
                snap.inCheck && !isGameOver
                  ? 'inline-block text-[#DC2626]'
                  : 'inline-block text-[var(--st-ink)]/75'
              }
            >
              {statusText}
            </motion.span>
          </AnimatePresence>
        </div>
        <div className="hidden text-xs text-[var(--st-ink)]/45 sm:block">
          Drag empty space to rotate · Pinch or scroll to zoom
        </div>
      </div>

      {/* Collapsible Move List drawer/panel */}
      <AnimatePresence>
        {showMoves && (
          <motion.aside
            initial={reducedMotion ? undefined : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: 12 }}
            transition={{ duration: reducedMotion ? 0 : 0.16 }}
            aria-label="Move list"
            className="absolute right-4 top-[calc(4.5rem+env(safe-area-inset-top))] z-20 flex max-h-[min(55dvh,22rem)] w-[min(17.5rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl p-3.5"
            style={surfaceStyle}
          >
            <div className="mb-2 flex items-center justify-between border-b border-[var(--st-ink)]/10 pb-2">
              <span
                className="text-sm font-bold text-[var(--st-ink)]"
                style={{ fontFamily: STAGE_DISPLAY }}
              >
                Moves
              </span>
              <button
                type="button"
                onClick={() => setShowMoves(false)}
                aria-label="Close move list"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--st-ink)]/70 hover:bg-[var(--st-ink)]/10 hover:text-[var(--st-ink)]"
              >
                <X size={16} />
              </button>
            </div>
            <div className="thin-scrollbar flex-1 overflow-y-auto pr-1 text-sm">
              {snap.movePairs.length === 0 ? (
                <p className="py-4 text-center text-xs text-[var(--st-ink)]/50">
                  No moves yet
                </p>
              ) : (
                <div className="grid grid-cols-[2.2rem_1fr_1fr] gap-y-1 text-xs">
                  {snap.movePairs.map((pair) => (
                    <div key={pair.moveNumber} className="contents">
                      <span className="py-0.5 text-[var(--st-ink)]/45">{pair.moveNumber}.</span>
                      <span className="py-0.5 font-medium text-[var(--st-ink)]">{pair.white ?? ''}</span>
                      <span className="py-0.5 font-medium text-[var(--st-ink)]/85">{pair.black ?? ''}</span>
                    </div>
                  ))}
                  <div ref={moveListEndRef} />
                </div>
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Promotion Picker Modal */}
      <AnimatePresence>
        {pendingPromotion && (
          <motion.div
            initial={reducedMotion ? undefined : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.14 }}
            className="absolute inset-0 z-30 flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.45)' }}
            role="dialog"
            aria-modal="true"
            aria-label="Choose promotion piece"
          >
            <div
              className="flex w-full max-w-xs flex-col items-center gap-4 rounded-2xl p-5 text-center"
              style={surfaceStyle}
            >
              <h2
                className="text-base font-bold text-[var(--st-ink)]"
                style={{ fontFamily: STAGE_DISPLAY }}
              >
                Promote pawn
              </h2>
              <div className="grid w-full grid-cols-2 gap-2">
                {PROMO_OPTIONS.map(({ piece, label }) => (
                  <button
                    key={piece}
                    type="button"
                    onClick={() => {
                      executePlayerMove({
                        from: pendingPromotion.from,
                        to: pendingPromotion.to,
                        promotion: piece,
                      });
                    }}
                    className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[var(--st-ink)]/15 px-3 py-2 text-sm font-medium text-[var(--st-ink)] transition-colors hover:border-[#C88B0F] hover:bg-[#C88B0F]/15"
                  >
                    <ChessPieceSvg type={piece} color={snap.playerColor} size={24} />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingPromotion(null);
                  clearSelection();
                }}
                className="text-xs font-medium text-[var(--st-ink)]/60 hover:text-[var(--st-ink)]"
              >
                Cancel
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Game Over Result Banner / Overlay (compact, non-blocking after dismissal or centered action card) */}
      <AnimatePresence>
        {isGameOver && !showNewGameModal && (
          <motion.div
            initial={reducedMotion ? undefined : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: 12 }}
            transition={{ duration: reducedMotion ? 0 : 0.18 }}
            role="status"
            className="pointer-events-auto absolute bottom-[calc(3.5rem+env(safe-area-inset-bottom))] left-1/2 z-20 flex w-[min(22rem,calc(100vw-2rem))] -translate-x-1/2 flex-col items-center gap-3 rounded-2xl px-5 py-4 text-center"
            style={surfaceStyle}
          >
            <p
              className="text-base font-bold text-[var(--st-ink)]"
              style={{ fontFamily: STAGE_DISPLAY }}
            >
              {outcomeMsg}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <ChessBtn
                primary
                alwaysShowLabel
                label="New game"
                icon={<ArrowsClockwise size={17} weight="bold" />}
                reducedMotion={reducedMotion}
                onClick={() => {
                  setSetupSide(snap.colorPreference);
                  setSetupDiff(snap.difficulty);
                  setShowNewGameModal(true);
                }}
              />
              {snap.canUndo && (
                <ChessBtn
                  alwaysShowLabel
                  label="Undo"
                  icon={<ArrowCounterClockwise size={17} />}
                  reducedMotion={reducedMotion}
                  onClick={handleUndo}
                />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* New Game / Setup Modal: Choose White, Black, or Random + Difficulty */}
      <AnimatePresence>
        {showNewGameModal && (
          <motion.div
            initial={reducedMotion ? undefined : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.16 }}
            className="absolute inset-0 z-40 flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.45)' }}
            role="dialog"
            aria-modal="true"
            aria-label="New chess game setup"
          >
            <div
              className="flex w-full max-w-sm flex-col gap-5 rounded-2xl p-6"
              style={surfaceStyle}
            >
              <div className="flex items-center justify-between">
                <h2
                  className="text-xl font-bold text-[var(--st-ink)]"
                  style={{ fontFamily: STAGE_DISPLAY }}
                >
                  New game
                </h2>
                {sessionStarted && (
                  <button
                    type="button"
                    onClick={() => setShowNewGameModal(false)}
                    aria-label="Close setup"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--st-ink)]/70 hover:bg-[var(--st-ink)]/10 hover:text-[var(--st-ink)]"
                  >
                    <X size={18} />
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--st-ink)]/65">
                  <User size={14} />
                  Play as
                </span>
                <div className="grid grid-cols-3 gap-2" role="group" aria-label="Choose color">
                  {SIDE_OPTIONS.map((opt) => {
                    const active = setupSide === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSetupSide(opt.id)}
                        className={[
                          'flex min-h-11 items-center justify-center gap-1.5 rounded-full border text-sm font-medium transition-colors',
                          active
                            ? 'border-[var(--st-ink)] bg-[var(--st-ink)] text-[var(--st-bg)]'
                            : 'border-[var(--st-ink)]/15 text-[var(--st-ink)] hover:bg-[var(--st-ink)]/8',
                        ].join(' ')}
                        style={{ fontFamily: STAGE_DISPLAY, fontWeight: 700 }}
                      >
                        {opt.id === 'random' && <Shuffle size={15} />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--st-ink)]/65">
                  <Robot size={14} />
                  Computer strength
                </span>
                <div className="grid grid-cols-3 gap-2" role="group" aria-label="Choose difficulty">
                  {DIFFICULTIES.map((opt) => {
                    const active = setupDiff === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSetupDiff(opt.id)}
                        className={[
                          'flex min-h-11 items-center justify-center rounded-full border text-sm font-medium transition-colors',
                          active
                            ? 'border-[#047554] bg-[#047554] text-[#F0F2EE]'
                            : 'border-[var(--st-ink)]/15 text-[var(--st-ink)] hover:bg-[var(--st-ink)]/8',
                        ].join(' ')}
                        style={{ fontFamily: STAGE_DISPLAY, fontWeight: 700 }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                {sessionStarted && (
                  <ChessBtn
                    alwaysShowLabel
                    label="Resume"
                    reducedMotion={reducedMotion}
                    onClick={() => setShowNewGameModal(false)}
                  />
                )}
                <ChessBtn
                  primary
                  alwaysShowLabel
                  label="Start game"
                  reducedMotion={reducedMotion}
                  onClick={() => handleStartNewGame(setupSide, setupDiff)}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
