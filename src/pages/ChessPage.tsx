import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import '@fontsource/syne/latin-500.css';
import '@fontsource/syne/latin-600.css';
import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/dm-sans/latin-500.css';
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  Check,
  CrosshairSimple,
  DownloadSimple,
  Flag,
  Handshake,
  Lightbulb,
  List,
  Minus,
  Moon,
  Plus,
  SquaresFour,
  Sun,
  Trophy,
  Users,
  X,
} from '@phosphor-icons/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChessBoard2D } from '../components/chess/ChessBoard2D';
import { ChessOnlineModal } from '../components/chess/ChessOnlineModal';
import { ChessPieceSvg } from '../components/chess/ChessPieceSvg';
import { STAGE_DISPLAY, STAGE_SANS } from '../components/stage/StageControls';
import { ChessBoardScene } from '../lib/chess/boardScene';
import {
  CHESS_CLOCK_LOW_MS,
  type ChessClockState,
  advanceClockOnMove,
  computeLiveClockDisplay,
  createInitialClockState,
  formatClockMs,
  freezeClockAt,
  reconcileRemoteClock,
  verifyRemoteTimeout,
} from '../lib/chess/clock';
import { ComputerOpponent } from '../lib/chess/computerOpponent';
import {
  CHESS_STORAGE_KEY,
  ChessGameState,
  formatOutcomeMessage,
} from '../lib/chess/gameState';
import {
  buildHints,
  formatSpecialMoveAnnouncement,
  loadHintsModePreference,
  loadHintsOpenPreference,
  resolveCastleByRookTap,
  saveHintsModePreference,
  saveHintsOpenPreference,
  type ChessHintItem,
  type HintsMode,
} from '../lib/chess/hints';
import {
  ChessOnlineClient,
  type ConnectionState,
  type OnlineMatchDescriptor,
} from '../lib/chess/onlineClient';
import {
  CHESS_DISCONNECT_CLAIM_MS,
  CHESS_ONLINE_ENABLED,
} from '../lib/chess/onlineConfig';
import {
  type ChallengeOffer,
  type LobbyPlayer,
  type PersistedOnlineGame,
  type PlayMode,
  generateRandomId,
  loadOnlineSession,
  saveOnlineSession,
} from '../lib/chess/onlineLogic';
import { formatMoveNotation } from '../lib/chess/notation';
import type {
  ChessMoveInput,
  ChessMoveRecord,
  ChessSnapshot,
  ColorPreference,
  Difficulty,
  LegalTarget,
  PieceColor,
  PromotionPiece,
  Square,
} from '../lib/chess/types';
import {
  type ChessViewMode,
  loadChessViewPreference,
  saveChessViewPreference,
} from '../lib/chess/viewPreference';
import { useTheme } from '../lib/theme';

const CHESS_STARTED_KEY = 'fieldr-chess-started-v1';
const CHESS_STARTED_AT_KEY = 'fieldr-chess-started-at-v1';

const PROMO_OPTIONS: readonly { piece: PromotionPiece; label: string }[] = [
  { piece: 'q', label: 'Queen' },
  { piece: 'r', label: 'Rook' },
  { piece: 'b', label: 'Bishop' },
  { piece: 'n', label: 'Knight' },
];

const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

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

function readStoredStartedAt(): number {
  try {
    const raw = localStorage.getItem(CHESS_STARTED_AT_KEY);
    if (raw) {
      const n = Number(raw);
      if (Number.isFinite(n) && n > 0) return n;
    }
  } catch {
    /* storage is optional */
  }
  return Date.now();
}

function writeStoredStartedAt(ms: number) {
  try {
    localStorage.setItem(CHESS_STARTED_AT_KEY, String(ms));
  } catch {
    /* storage is optional */
  }
}

function fireMonochromeConfetti(canvas: HTMLCanvasElement, dark: boolean) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  const palette = dark
    ? ['#F0F2EE', '#FFFFFF', '#9EA19B', '#4A4D48']
    : ['#111111', '#2B2B2B', '#6B6E68', '#C4C7C0'];

  const pieces = Array.from({ length: Math.round(Math.min(130, 70 + w / 12)) }, (_, i) => {
    const fromLeft = i % 2 === 0;
    const angle = (fromLeft ? -0.95 : -(Math.PI - 0.95)) + (Math.random() - 0.5) * 0.7;
    const speed = 8.5 + Math.random() * 8;
    return {
      x: fromLeft ? w * 0.1 : w * 0.9,
      y: h * 0.78,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      pw: 5 + Math.random() * 5,
      ph: 8 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.28,
      flip: Math.random() * Math.PI * 2,
      vf: 0.12 + Math.random() * 0.16,
      color: palette[i % palette.length],
    };
  });

  const t0 = performance.now();
  let last = t0;
  const total = 3200;

  const frame = (now: number) => {
    const dt = Math.min(2, (now - last) / 16.67);
    last = now;
    const elapsed = now - t0;
    ctx.clearRect(0, 0, w, h);

    for (const p of pieces) {
      p.vx *= Math.pow(0.985, dt);
      p.vy = p.vy * Math.pow(0.985, dt) + 0.28 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.flip += p.vf * dt;
      const fade = elapsed > total - 800 ? Math.max(0, (total - elapsed) / 800) : 1;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(1, Math.cos(p.flip));
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.pw / 2, -p.ph / 2, p.pw, p.ph);
      ctx.restore();
    }

    if (elapsed < total) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, w, h);
  };
  requestAnimationFrame(frame);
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
    ? 'bg-[var(--st-ink)] text-[var(--st-bg)] enabled:hover:opacity-90'
    : active
      ? 'border border-[var(--st-ink)] bg-[var(--st-ink)] text-[var(--st-bg)]'
      : 'border border-[var(--st-ink)]/20 text-[var(--st-ink)] enabled:hover:bg-[var(--st-ink)]/8';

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
        'inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition-colors sm:px-4',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--st-ink)]',
        toneClass,
        disabled ? 'cursor-not-allowed opacity-35' : '',
      ].join(' ')}
      style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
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
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--st-ink)]',
        active
          ? 'border-[var(--st-ink)]/45 bg-[var(--st-ink)]/14 text-[var(--st-ink)]'
          : 'border-[var(--st-ink)]/20 text-[var(--st-ink)] enabled:hover:bg-[var(--st-ink)]/8',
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
  compact,
}: {
  label: string;
  pieces: ChessSnapshot['captured']['byWhite'];
  colorOfCaptured: PieceColor;
  advantage: number;
  compact?: boolean;
}) {
  return (
    <div
      className={[
        'flex items-center gap-1.5 text-xs text-[var(--st-ink)]/80',
        compact ? 'min-h-5' : 'min-h-6',
      ].join(' ')}
    >
      <span className="shrink-0 font-medium text-[var(--st-ink)]/55">{label}</span>
      <div className="flex flex-wrap items-center gap-0.5">
        {pieces.length === 0 ? (
          <span className="text-[11px] text-[var(--st-ink)]/35">-</span>
        ) : (
          pieces.map((p, i) => (
            <ChessPieceSvg
              key={`${p}-${i}`}
              type={p}
              color={colorOfCaptured}
              size={compact ? 15 : 17}
            />
          ))
        )}
      </div>
      {advantage > 0 && (
        <span className="ml-0.5 font-medium tabular-nums text-[var(--st-ink)]">
          +{advantage}
        </span>
      )}
    </div>
  );
}

function PlayerClockBadge({
  name,
  color,
  ms,
  active,
  compact,
}: {
  name: string;
  color: PieceColor;
  ms: number;
  active: boolean;
  compact?: boolean;
}) {
  const isLow = ms < CHESS_CLOCK_LOW_MS;
  return (
    <div
      className={[
        'inline-flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1 transition-colors',
        compact ? 'text-xs' : 'min-w-[10.5rem] text-xs',
        active
          ? 'border-[var(--st-ink)] bg-[var(--st-ink)]/10'
          : 'border-[var(--st-ink)]/15 bg-[var(--st-ink)]/[0.03] opacity-80',
      ].join(' ')}
    >
      <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-[var(--st-ink)]">
        <span
          className={[
            'h-2.5 w-2.5 shrink-0 rounded-full border',
            color === 'w'
              ? 'border-[#111111]/45 bg-[#F0F2EE]'
              : 'border-[#F0F2EE]/45 bg-[#111111]',
          ].join(' ')}
          aria-hidden="true"
        />
        <span className="max-w-[7.25rem] truncate">{name}</span>
      </span>
      <span
        className={[
          'shrink-0 font-medium tabular-nums tracking-tight',
          isLow ? 'text-[#B91C1C]' : 'text-[var(--st-ink)]',
        ].join(' ')}
      >
        {formatClockMs(ms)}
      </span>
    </div>
  );
}

export default function ChessPage() {
  const hostRef = useRef<HTMLDivElement>(null);
  const confettiRef = useRef<HTMLCanvasElement>(null);
  const moveListScrollRef = useRef<HTMLDivElement>(null);

  const [initialTabSession] = useState(() =>
    CHESS_ONLINE_ENABLED ? loadOnlineSession() : null,
  );
  const initialOnlineActive = Boolean(
    CHESS_ONLINE_ENABLED &&
      initialTabSession?.mode === 'online' &&
      initialTabSession.username &&
      initialTabSession.activeGame,
  );

  const [playMode, setPlayMode] = useState<PlayMode>(() =>
    CHESS_ONLINE_ENABLED && initialTabSession?.mode === 'online' ? 'online' : 'computer',
  );
  const [gameState] = useState(() => {
    if (initialOnlineActive && initialTabSession?.activeGame) {
      const g = initialTabSession.activeGame;
      return new ChessGameState({
        onlineMode: true,
        playerColor: g.playerColor,
        pgn: g.pgn,
        fen: g.fen,
        resignedBy: g.resignedBy,
        drawAgreed: g.drawAgreed,
        abandonedWinner: g.abandonedWinner,
        timedOutBy: g.timedOutBy,
        timeoutDraw: g.timeoutDraw,
      });
    }
    return ChessGameState.restoreFromStorage();
  });
  const snap = useSyncExternalStore(gameState.subscribe, gameState.getSnapshot, gameState.getSnapshot);

  const { resolvedTheme, setPreference } = useTheme();
  const dark = resolvedTheme === 'dark';
  const reducedMotion = useReducedMotion() ?? false;

  const [sceneError, setSceneError] = useState<string | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [legalTargets, setLegalTargets] = useState<LegalTarget[]>([]);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const [computerThinking, setComputerThinking] = useState(false);
  const [sessionStarted, setSessionStarted] = useState(() => hasSavedSession());
  const [showNewGameModal, setShowNewGameModal] = useState(() => {
    if (initialOnlineActive) return false;
    if (CHESS_ONLINE_ENABLED && initialTabSession?.mode === 'online') return true;
    return !hasSavedSession();
  });
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [exportingReport, setExportingReport] = useState(false);
  const [viewMode, setViewMode] = useState<ChessViewMode>(() => loadChessViewPreference());
  const [canvasSettled, setCanvasSettled] = useState(() => viewMode === '3d');
  const [lastMoveRecord, setLastMoveRecord] = useState<ChessMoveRecord | null>(null);
  const [setupSide, setSetupSide] = useState<ColorPreference>(() => gameState.getSnapshot().colorPreference);
  const [setupDiff, setSetupDiff] = useState<Difficulty>(() => gameState.getSnapshot().difficulty);

  // Non-invasive game duration tracking for Export Report
  const [gameStartedAtMs, setGameStartedAtMs] = useState<number>(() => readStoredStartedAt());
  const [gameEndedAtMs, setGameEndedAtMs] = useState<number | null>(() =>
    gameState.getSnapshot().outcome.status === 'playing' ? null : Date.now(),
  );

  // Online multiplayer state
  const [onlineSessionId] = useState(
    () => initialTabSession?.sessionId ?? generateRandomId(),
  );
  const [claimedUsername, setClaimedUsername] = useState<string | null>(
    () => (CHESS_ONLINE_ENABLED ? initialTabSession?.username ?? null : null),
  );
  const [claimedAt, setClaimedAt] = useState<number | null>(
    () => (CHESS_ONLINE_ENABLED ? initialTabSession?.claimedAt ?? null : null),
  );
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>('idle');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [lobbyPlayers, setLobbyPlayers] = useState<LobbyPlayer[]>([]);
  const [incomingChallenge, setIncomingChallenge] = useState<ChallengeOffer | null>(null);
  const [outgoingChallenge, setOutgoingChallenge] = useState<ChallengeOffer | null>(null);
  const [challengeFeedback, setChallengeFeedback] = useState<string | null>(null);
  const [activeMatch, setActiveMatch] = useState<OnlineMatchDescriptor | null>(() => {
    if (!initialOnlineActive || !initialTabSession?.activeGame) return null;
    const g = initialTabSession.activeGame;
    return {
      gameId: g.gameId,
      playerColor: g.playerColor,
      opponentSessionId: g.opponentSessionId,
      opponentUsername: g.opponentUsername,
    };
  });
  const [opponentConnected, setOpponentConnected] = useState(false);
  const [opponentDisconnectedAt, setOpponentDisconnectedAt] = useState<number | null>(null);
  const [disconnectNowMs, setDisconnectNowMs] = useState(() => Date.now());
  const [pendingDrawOfferBy, setPendingDrawOfferBy] = useState<PieceColor | null>(null);
  const [drawNotice, setDrawNotice] = useState<string | null>(null);
  const [rematchOfferSent, setRematchOfferSent] = useState<{
    nextGameId: string;
    nextWhiteSessionId: string;
  } | null>(null);
  const [incomingRematch, setIncomingRematch] = useState<{
    nextGameId: string;
    nextWhiteSessionId: string;
  } | null>(null);
  const [rematchDeclined, setRematchDeclined] = useState(false);
  const [specialMoveNotice, setSpecialMoveNotice] = useState<string | null>(null);
  const [hintsOpen, setHintsOpen] = useState<boolean>(() => loadHintsOpenPreference());
  const [hintsMode, setHintsMode] = useState<HintsMode>(() => loadHintsModePreference());
  const [hasUnreadHintAlert, setHasUnreadHintAlert] = useState(false);
  const seenHintAlertSigRef = useRef('');
  const [onlineClock, setOnlineClock] = useState<ChessClockState>(() => {
    if (initialOnlineActive && initialTabSession?.activeGame) {
      return {
        whiteMs: initialTabSession.activeGame.whiteMs,
        blackMs: initialTabSession.activeGame.blackMs,
        lastMoveAt: initialTabSession.activeGame.lastMoveAt,
      };
    }
    return createInitialClockState();
  });
  const [clockNowMs, setClockNowMs] = useState(() => Date.now());

  const sceneRef = useRef<ChessBoardScene | null>(null);
  const opponentRef = useRef<ComputerOpponent | null>(null);
  const onlineClientRef = useRef<ChessOnlineClient | null>(null);
  const aiTimerRef = useRef<number | null>(null);
  const specialNoticeTimerRef = useRef<number | null>(null);
  const aiInFlightRef = useRef(false);
  const selectedRef = useRef<Square | null>(null);
  selectedRef.current = selectedSquare;
  const legalRef = useRef<LegalTarget[]>([]);
  legalRef.current = legalTargets;
  const thinkingRef = useRef(computerThinking);
  thinkingRef.current = computerThinking;
  const modalOpenRef = useRef(showNewGameModal || showExportDialog);
  modalOpenRef.current = showNewGameModal || showExportDialog;
  const playModeRef = useRef(playMode);
  playModeRef.current = playMode;
  const activeMatchRef = useRef(activeMatch);
  activeMatchRef.current = activeMatch;
  const pendingDrawRef = useRef(pendingDrawOfferBy);
  pendingDrawRef.current = pendingDrawOfferBy;
  const rematchSentRef = useRef(rematchOfferSent);
  rematchSentRef.current = rematchOfferSent;
  const onlineClockRef = useRef<ChessClockState>(onlineClock);
  onlineClockRef.current = onlineClock;
  const timeoutSentKeyRef = useRef<string | null>(null);
  const prevOutcomeStatusRef = useRef(snap.outcome.status);
  const darkRef = useRef(dark);
  darkRef.current = dark;
  const viewModeRef = useRef(viewMode);
  viewModeRef.current = viewMode;

  // Page title, noindex meta, and overscroll lock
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

  // Clear transition/opacity/filter on the 3D canvas wrapper once settled in 3D view
  useEffect(() => {
    if (viewMode !== '3d') {
      setCanvasSettled(false);
      return;
    }
    if (reducedMotion) {
      setCanvasSettled(true);
      return;
    }
    const t = window.setTimeout(() => setCanvasSettled(true), 220);
    return () => window.clearTimeout(t);
  }, [viewMode, reducedMotion]);

  // Freeze end timestamp when game ends; clear when playing again (e.g. Undo)
  useEffect(() => {
    if (snap.outcome.status === 'playing') {
      setGameEndedAtMs(null);
    } else {
      setGameEndedAtMs((prev) => prev ?? Date.now());
    }
  }, [snap.outcome.status]);

  // Persist current COMPUTER game in localStorage once started
  useEffect(() => {
    if (playMode === 'computer' && sessionStarted) {
      gameState.saveToStorage();
    }
  }, [gameState, snap, sessionStarted, playMode]);

  // Persist current ONLINE session & game in sessionStorage
  useEffect(() => {
    if (!CHESS_ONLINE_ENABLED) return;
    let activeGame: PersistedOnlineGame | null = null;
    if (playMode === 'online' && activeMatch) {
      activeGame = {
        gameId: activeMatch.gameId,
        playerColor: activeMatch.playerColor,
        opponentSessionId: activeMatch.opponentSessionId,
        opponentUsername: activeMatch.opponentUsername,
        pgn: gameState.getPgn(),
        fen: snap.fen,
        plyCount: snap.plyCount,
        resignedBy: snap.outcome.status === 'resigned' ? snap.outcome.loser : null,
        drawAgreed: snap.outcome.status === 'draw' && snap.outcome.reason === 'agreement',
        abandonedWinner: snap.outcome.status === 'abandoned' ? snap.outcome.winner : null,
        timedOutBy: snap.outcome.status === 'timeout' ? snap.outcome.loser : null,
        timeoutDraw:
          snap.outcome.status === 'draw' &&
          snap.outcome.reason === 'insufficient' &&
          (onlineClock.whiteMs <= 0 || onlineClock.blackMs <= 0),
        whiteMs: onlineClock.whiteMs,
        blackMs: onlineClock.blackMs,
        lastMoveAt: onlineClock.lastMoveAt,
      };
    }
    saveOnlineSession({
      version: 1,
      mode: playMode,
      sessionId: onlineSessionId,
      username: claimedUsername,
      claimedAt,
      activeGame,
    });
  }, [
    playMode,
    onlineSessionId,
    claimedUsername,
    claimedAt,
    activeMatch,
    gameState,
    snap.fen,
    snap.plyCount,
    snap.outcome,
    onlineClock,
  ]);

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

  // Keep compact move list scrolled to newest move without scrolling the document
  useEffect(() => {
    const el = moveListScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [snap.plyCount]);

  // Tick 60s opponent disconnect countdown when peer is away during an active online game
  useEffect(() => {
    if (
      playMode !== 'online' ||
      !activeMatch ||
      opponentDisconnectedAt === null ||
      snap.outcome.status !== 'playing'
    ) {
      return;
    }
    setDisconnectNowMs(Date.now());
    const id = window.setInterval(() => setDisconnectNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [playMode, activeMatch, opponentDisconnectedAt, snap.outcome.status]);

  // Refresh online 10:00 display clock from timestamps (never counting ticks)
  useEffect(() => {
    if (
      playMode !== 'online' ||
      !activeMatch ||
      snap.outcome.status !== 'playing' ||
      snap.plyCount < 1 ||
      onlineClock.lastMoveAt === null
    ) {
      return;
    }
    setClockNowMs(Date.now());
    const id = window.setInterval(() => setClockNowMs(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [playMode, activeMatch, snap.outcome.status, snap.plyCount, onlineClock.lastMoveAt]);

  // Send timeout when the local player's own clock hits 0 in online mode
  useEffect(() => {
    if (
      playMode !== 'online' ||
      !activeMatch ||
      snap.outcome.status !== 'playing' ||
      snap.plyCount < 1 ||
      onlineClock.lastMoveAt === null ||
      snap.turn !== snap.playerColor
    ) {
      return;
    }
    const display = computeLiveClockDisplay({
      clock: onlineClock,
      activeTurn: snap.turn,
      plyCount: snap.plyCount,
      outcomeStatus: snap.outcome.status,
      nowMs: clockNowMs,
    });
    const myRemaining = snap.playerColor === 'w' ? display.whiteMs : display.blackMs;
    if (myRemaining > 0) return;

    const sentKey = `${activeMatch.gameId}:${snap.playerColor}`;
    if (timeoutSentKeyRef.current === sentKey) return;
    timeoutSentKeyRef.current = sentKey;

    const frozen: ChessClockState = {
      whiteMs: display.whiteMs,
      blackMs: display.blackMs,
      lastMoveAt: null,
    };
    onlineClockRef.current = frozen;
    setOnlineClock(frozen);
    gameState.applyTimeout(snap.playerColor);
    void onlineClientRef.current?.broadcastTimeout({
      timedOutColor: snap.playerColor,
      whiteMs: frozen.whiteMs,
      blackMs: frozen.blackMs,
      at: clockNowMs,
    });
  }, [
    playMode,
    activeMatch,
    snap.outcome.status,
    snap.plyCount,
    snap.turn,
    snap.playerColor,
    onlineClock,
    clockNowMs,
    gameState,
  ]);

  // Monochrome confetti on player win by checkmate (respects reduced motion)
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
        fireMonochromeConfetti(confettiRef.current, darkRef.current);
      }
    }
  }, [snap.outcome, snap.playerColor]);

  const clearSpecialNotice = useCallback(() => {
    if (specialNoticeTimerRef.current !== null) {
      window.clearTimeout(specialNoticeTimerRef.current);
      specialNoticeTimerRef.current = null;
    }
    setSpecialMoveNotice(null);
  }, []);

  const announceMoveIfSpecial = useCallback((record: ChessMoveRecord) => {
    const text = formatSpecialMoveAnnouncement(record);
    if (!text) return;
    if (specialNoticeTimerRef.current !== null) {
      window.clearTimeout(specialNoticeTimerRef.current);
    }
    setSpecialMoveNotice(text);
    specialNoticeTimerRef.current = window.setTimeout(() => {
      specialNoticeTimerRef.current = null;
      setSpecialMoveNotice(null);
    }, 2400);
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedSquare(null);
    setLegalTargets([]);
  }, []);

  const enterOnlineMatch = useCallback(
    (match: OnlineMatchDescriptor, resetBoard: boolean) => {
      clearSelection();
      clearSpecialNotice();
      setPendingPromotion(null);
      setPendingDrawOfferBy(null);
      setDrawNotice(null);
      setRematchOfferSent(null);
      setIncomingRematch(null);
      setRematchDeclined(false);
      setActiveMatch(match);
      setShowNewGameModal(false);

      if (resetBoard) {
        const now = Date.now();
        const freshClock = createInitialClockState();
        onlineClockRef.current = freshClock;
        timeoutSentKeyRef.current = null;
        setOnlineClock(freshClock);
        setClockNowMs(now);
        setGameStartedAtMs(now);
        setGameEndedAtMs(null);
        setLastMoveRecord(null);
        gameState.resetForOnlineMatch({ playerColor: match.playerColor });
        const next = gameState.getSnapshot();
        sceneRef.current?.setOrientation(next.playerColor, false);
        sceneRef.current?.syncBoard(next.pieces);
      }
    },
    [clearSelection, clearSpecialNotice, gameState],
  );

  const buildSyncPayload = useCallback(() => {
    const current = gameState.getSnapshot();
    const sent = rematchSentRef.current;
    const clk = onlineClockRef.current;
    return {
      pgn: gameState.getPgn(),
      fen: current.fen,
      plyCount: current.plyCount,
      resignedBy: current.outcome.status === 'resigned' ? current.outcome.loser : null,
      drawAgreed: current.outcome.status === 'draw' && current.outcome.reason === 'agreement',
      abandonedWinner: current.outcome.status === 'abandoned' ? current.outcome.winner : null,
      timedOutBy: current.outcome.status === 'timeout' ? current.outcome.loser : null,
      timeoutDraw:
        current.outcome.status === 'draw' &&
        current.outcome.reason === 'insufficient' &&
        (clk.whiteMs <= 0 || clk.blackMs <= 0),
      whiteMs: clk.whiteMs,
      blackMs: clk.blackMs,
      lastMoveAt: clk.lastMoveAt,
      pendingDrawOfferBy: pendingDrawRef.current,
      rematchOfferBy: sent ? current.playerColor : null,
      rematchGameId: sent ? sent.nextGameId : null,
      rematchWhiteSessionId: sent ? sent.nextWhiteSessionId : null,
    };
  }, [gameState]);

  const transitionToRematch = useCallback(
    (nextGameId: string, nextWhiteSessionId: string) => {
      const currentMatch = activeMatchRef.current;
      const client = onlineClientRef.current;
      if (!currentMatch || !client) return;

      const newColor: PieceColor = nextWhiteSessionId === onlineSessionId ? 'w' : 'b';
      const nextMatch: OnlineMatchDescriptor = {
        gameId: nextGameId,
        playerColor: newColor,
        opponentSessionId: currentMatch.opponentSessionId,
        opponentUsername: currentMatch.opponentUsername,
      };
      client.joinGameChannel(nextMatch);
      void client.updateLobbyStatus('playing', nextGameId);
      enterOnlineMatch(nextMatch, true);
    },
    [enterOnlineMatch, onlineSessionId],
  );

  // Initialize Supabase online coordinator (does NOT connect until Online is chosen)
  useEffect(() => {
    if (!CHESS_ONLINE_ENABLED) return;

    const client = new ChessOnlineClient(
      {
        sessionId: onlineSessionId,
        username: claimedUsername,
        claimedAt,
      },
      {
        onConnectionChange: (state, err) => {
          setConnectionState(state);
          setConnectionError(err);
        },
        onLobbyPlayersChange: (players) => {
          setLobbyPlayers(players);
        },
        onUsernameRevoked: (reason) => {
          setClaimedUsername(null);
          setClaimedAt(null);
          setUsernameError(reason);
          setActiveMatch(null);
          setShowNewGameModal(true);
        },
        onIncomingChallenge: (offer) => {
          setIncomingChallenge(offer);
        },
        onOutgoingChallenge: (offer) => {
          setOutgoingChallenge(offer);
        },
        onChallengeFeedback: (msg) => {
          setChallengeFeedback(msg);
        },
        onMatchStarted: (match) => {
          enterOnlineMatch(match, true);
        },
        onGamePresenceChange: ({ opponentConnected: conn, opponentDisconnectedAt: discAt }) => {
          setOpponentConnected(conn);
          setOpponentDisconnectedAt(discAt);
        },
        onGameSubscribed: () => {
          const cur = gameState.getSnapshot();
          void client.broadcastSyncRequest(cur.plyCount);
          if (cur.plyCount > 0 || cur.outcome.status !== 'playing' || pendingDrawRef.current || rematchSentRef.current) {
            void client.broadcastStateSync(buildSyncPayload());
          }
        },
        onRemoteMove: (payload) => {
          const prevSnap = gameState.getSnapshot();
          const res = gameState.applyRemoteMove({
            from: payload.from,
            to: payload.to,
            promotion: payload.promotion,
            moveNumber: payload.moveNumber,
          });
          if (res.ok) {
            const nowMs = Date.now();
            const nextSnap = gameState.getSnapshot();
            const fallbackClock = advanceClockOnMove({
              prevClock: onlineClockRef.current,
              moverColor: prevSnap.turn,
              prevPlyCount: prevSnap.plyCount,
              outcomeAfterMove: nextSnap.outcome,
              nowMs,
            });
            const reconciledClock = reconcileRemoteClock({
              localClock: fallbackClock,
              remoteWhiteMs: payload.whiteMs,
              remoteBlackMs: payload.blackMs,
              remoteLastMoveAt: payload.lastMoveAt,
              localPlyCount: prevSnap.plyCount,
              remotePlyCount: nextSnap.plyCount,
              outcomeStatus: nextSnap.outcome.status,
              nowMs,
            });
            onlineClockRef.current = reconciledClock;
            setOnlineClock(reconciledClock);
            setClockNowMs(nowMs);

            setPendingDrawOfferBy(null);
            setDrawNotice(null);
            setLastMoveRecord(res.record);
            announceMoveIfSpecial(res.record);
            sceneRef.current?.syncBoard(nextSnap.pieces, res.record);
          } else if (res.reason === 'gap-ply') {
            void client.broadcastSyncRequest(gameState.getSnapshot().plyCount);
          }
        },
        onSyncRequest: () => {
          void client.broadcastStateSync(buildSyncPayload());
        },
        onStateSync: (payload) => {
          const prevSnap = gameState.getSnapshot();
          const localPlyBefore = prevSnap.plyCount;
          const res = gameState.reconcileFromRemotePgn(payload.pgn, {
            resignedBy: payload.resignedBy,
            drawAgreed: payload.drawAgreed,
            abandonedWinner: payload.abandonedWinner,
            timedOutBy: payload.timedOutBy,
            timeoutDraw: payload.timeoutDraw,
          });
          const nextSnap = gameState.getSnapshot();
          if (res.valid) {
            const nowMs = Date.now();
            const reconciledClock = reconcileRemoteClock({
              localClock: onlineClockRef.current,
              remoteWhiteMs: payload.whiteMs,
              remoteBlackMs: payload.blackMs,
              remoteLastMoveAt: payload.lastMoveAt,
              localPlyCount: localPlyBefore,
              remotePlyCount: nextSnap.plyCount,
              outcomeStatus: nextSnap.outcome.status,
              nowMs,
            });
            onlineClockRef.current = reconciledClock;
            setOnlineClock(reconciledClock);
            setClockNowMs(nowMs);
          }
          if (res.updated) {
            setLastMoveRecord(null);
            sceneRef.current?.syncBoard(nextSnap.pieces);
          }
          if (payload.pendingDrawOfferBy && !pendingDrawRef.current) {
            setPendingDrawOfferBy(payload.pendingDrawOfferBy);
          }
          if (
            payload.rematchOfferBy &&
            payload.rematchGameId &&
            payload.rematchWhiteSessionId &&
            payload.rematchOfferBy !== nextSnap.playerColor
          ) {
            setIncomingRematch({
              nextGameId: payload.rematchGameId,
              nextWhiteSessionId: payload.rematchWhiteSessionId,
            });
          }
          if (localPlyBefore > payload.plyCount) {
            void client.broadcastStateSync(buildSyncPayload());
          }
        },
        onRemoteResign: (color) => {
          const cur = gameState.getSnapshot();
          const nowMs = Date.now();
          setPendingDrawOfferBy(null);
          if (gameState.resign(color)) {
            const frozen = freezeClockAt({
              clock: onlineClockRef.current,
              activeTurn: cur.turn,
              plyCount: cur.plyCount,
              nowMs,
            });
            onlineClockRef.current = frozen;
            setOnlineClock(frozen);
          }
        },
        onRemoteDrawOffer: (color) => {
          if (gameState.getSnapshot().outcome.status === 'playing') {
            setPendingDrawOfferBy(color);
            setDrawNotice(null);
          }
        },
        onRemoteDrawResponse: (accepted) => {
          const cur = gameState.getSnapshot();
          const nowMs = Date.now();
          setPendingDrawOfferBy(null);
          if (accepted) {
            if (gameState.acceptDraw()) {
              const frozen = freezeClockAt({
                clock: onlineClockRef.current,
                activeTurn: cur.turn,
                plyCount: cur.plyCount,
                nowMs,
              });
              onlineClockRef.current = frozen;
              setOnlineClock(frozen);
            }
          } else {
            setDrawNotice('Draw offer declined.');
          }
        },
        onRemoteClaimWin: (winner) => {
          const cur = gameState.getSnapshot();
          const nowMs = Date.now();
          if (gameState.claimAbandonment(winner)) {
            const frozen = freezeClockAt({
              clock: onlineClockRef.current,
              activeTurn: cur.turn,
              plyCount: cur.plyCount,
              nowMs,
            });
            onlineClockRef.current = frozen;
            setOnlineClock(frozen);
          }
        },
        onRemoteTimeout: (payload) => {
          const cur = gameState.getSnapshot();
          if (cur.outcome.status !== 'playing') return;
          const nowMs = Date.now();
          const verified = verifyRemoteTimeout({
            clock: onlineClockRef.current,
            timedOutColor: payload.timedOutColor,
            activeTurn: cur.turn,
            plyCount: cur.plyCount,
            nowMs,
          });
          if (!verified) return;
          const live = computeLiveClockDisplay({
            clock: onlineClockRef.current,
            activeTurn: cur.turn,
            plyCount: cur.plyCount,
            outcomeStatus: 'playing',
            nowMs,
          });
          const frozen: ChessClockState = {
            whiteMs: payload.timedOutColor === 'w' ? 0 : live.whiteMs,
            blackMs: payload.timedOutColor === 'b' ? 0 : live.blackMs,
            lastMoveAt: null,
          };
          onlineClockRef.current = frozen;
          setOnlineClock(frozen);
          setClockNowMs(nowMs);
          gameState.applyTimeout(payload.timedOutColor);
        },
        onRemoteRematchOffer: ({ nextGameId, nextWhiteSessionId }) => {
          const mine = rematchSentRef.current;
          if (mine) {
            const isPlayerWhite = gameState.getSnapshot().playerColor === 'w';
            const chosenGameId = isPlayerWhite ? mine.nextGameId : nextGameId;
            const chosenWhite = isPlayerWhite ? mine.nextWhiteSessionId : nextWhiteSessionId;
            if (!isPlayerWhite) {
              void client.broadcastRematchAccept(chosenGameId, chosenWhite);
            }
            transitionToRematch(chosenGameId, chosenWhite);
            return;
          }
          setIncomingRematch({ nextGameId, nextWhiteSessionId });
          setRematchDeclined(false);
        },
        onRemoteRematchAccept: ({ nextGameId, nextWhiteSessionId }) => {
          transitionToRematch(nextGameId, nextWhiteSessionId);
        },
        onRemoteRematchDecline: () => {
          setRematchOfferSent(null);
          setIncomingRematch(null);
          setRematchDeclined(true);
        },
      },
    );

    onlineClientRef.current = client;

    if (initialTabSession?.mode === 'online') {
      const resumeMatch: OnlineMatchDescriptor | null =
        initialTabSession.username && initialTabSession.activeGame
          ? {
              gameId: initialTabSession.activeGame.gameId,
              playerColor: initialTabSession.activeGame.playerColor,
              opponentSessionId: initialTabSession.activeGame.opponentSessionId,
              opponentUsername: initialTabSession.activeGame.opponentUsername,
            }
          : null;
      client.connectLobby(resumeMatch);
    }

    return () => {
      client.dispose();
      onlineClientRef.current = null;
    };
    // Run once for the lifetime of ChessPage
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const executePlayerMove = useCallback(
    (input: ChessMoveInput) => {
      const prevSnap = gameState.getSnapshot();
      const record = gameState.makeMove(input);
      if (!record) return false;
      clearSelection();
      setPendingPromotion(null);
      setLastMoveRecord(record);
      announceMoveIfSpecial(record);
      const nextSnap = gameState.getSnapshot();
      sceneRef.current?.syncBoard(nextSnap.pieces, record);

      if (playModeRef.current === 'online') {
        const nowMs = Date.now();
        const nextClock = advanceClockOnMove({
          prevClock: onlineClockRef.current,
          moverColor: prevSnap.turn,
          prevPlyCount: prevSnap.plyCount,
          outcomeAfterMove: nextSnap.outcome,
          nowMs,
        });
        onlineClockRef.current = nextClock;
        setOnlineClock(nextClock);
        setClockNowMs(nowMs);

        if (pendingDrawRef.current && pendingDrawRef.current !== nextSnap.playerColor) {
          setPendingDrawOfferBy(null);
        }
        setDrawNotice(null);
        void onlineClientRef.current?.broadcastMove({
          moveNumber: nextSnap.plyCount,
          input,
          pgn: gameState.getPgn(),
          fen: nextSnap.fen,
          whiteMs: nextClock.whiteMs,
          blackMs: nextClock.blackMs,
          lastMoveAt: nextClock.lastMoveAt,
        });
      } else {
        markSessionStarted();
        setSessionStarted(true);
      }
      return true;
    },
    [announceMoveIfSpecial, clearSelection, gameState],
  );

  const handleSquareTap = useCallback(
    (square: Square) => {
      if (modalOpenRef.current || pendingPromotion) return;
      if (playModeRef.current === 'computer' && thinkingRef.current) return;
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
        const castleMove = resolveCastleByRookTap({
          selectedSquare: currentSelected,
          tappedSquare: square,
          playerColor: current.playerColor,
          pieces: current.pieces,
          getLegalTargets: (sq) => gameState.getLegalTargets(sq),
        });
        if (castleMove) {
          executePlayerMove(castleMove);
          return;
        }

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
      if (viewModeRef.current === '2d') {
        scene.setPaused(true);
      }
    } catch (err) {
      console.error(err);
      setSceneError('This browser cannot run 3D graphics (WebGL). Try Chrome or Safari with hardware acceleration on.');
    }

    return () => {
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
      if (specialNoticeTimerRef.current !== null) {
        window.clearTimeout(specialNoticeTimerRef.current);
        specialNoticeTimerRef.current = null;
      }
      opponent.dispose();
      opponentRef.current = null;
      scene?.dispose();
      sceneRef.current = null;
    };
  }, [gameState]);

  // Pause 3D render loop when Top-down (2D) view is active and resume on return
  useEffect(() => {
    sceneRef.current?.setPaused(viewMode === '2d');
  }, [viewMode]);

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

  // Trigger computer move automatically when in Computer mode and it is Computer's turn
  useEffect(() => {
    if (playMode !== 'computer') return;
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

          if (playModeRef.current !== 'computer') return;
          const latest = gameState.getSnapshot();
          if (latest.fen !== requestFen || latest.outcome.status !== 'playing') return;

          const record = gameState.makeMove(move);
          if (record) {
            markSessionStarted();
            setSessionStarted(true);
            setLastMoveRecord(record);
            announceMoveIfSpecial(record);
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
    playMode,
    showNewGameModal,
    snap.fen,
    snap.turn,
    snap.playerColor,
    snap.difficulty,
    snap.outcome.status,
    gameState,
    reducedMotion,
    announceMoveIfSpecial,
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

  const handleSelectMode = (nextMode: PlayMode) => {
    if (!CHESS_ONLINE_ENABLED && nextMode === 'online') return;
    if (nextMode === playMode) return;

    if (nextMode === 'online') {
      cancelAiTurn();
      clearSelection();
      clearSpecialNotice();
      setPendingPromotion(null);
      setPlayMode('online');
      setChallengeFeedback(null);
      setUsernameError(null);
      onlineClientRef.current?.connectLobby(activeMatch);
    } else {
      onlineClientRef.current?.disconnectAll();
      clearSpecialNotice();
      setActiveMatch(null);
      setOpponentConnected(false);
      setOpponentDisconnectedAt(null);
      setPendingDrawOfferBy(null);
      setDrawNotice(null);
      setRematchOfferSent(null);
      setIncomingRematch(null);
      setRematchDeclined(false);
      setIncomingChallenge(null);
      setOutgoingChallenge(null);
      setChallengeFeedback(null);
      setConnectionState('idle');
      setConnectionError(null);

      const restored = ChessGameState.restoreFromStorage().toPersisted();
      gameState.newGame({ colorPreference: restored.colorPreference, difficulty: restored.difficulty });
      if (restored.pgn || restored.fen) {
        const tmp = ChessGameState.restoreFromStorage();
        const s = tmp.getSnapshot();
        gameState.resetForOnlineMatch({
          playerColor: s.playerColor,
          colorPreference: s.colorPreference,
          pgn: restored.pgn,
          fen: restored.fen,
          resignedBy: restored.resignedBy,
        });
        gameState.setOnlineMode(false);
      }
      setGameStartedAtMs(readStoredStartedAt());
      setGameEndedAtMs(gameState.getSnapshot().outcome.status === 'playing' ? null : Date.now());
      setLastMoveRecord(null);
      const next = gameState.getSnapshot();
      sceneRef.current?.setOrientation(next.playerColor, false);
      sceneRef.current?.syncBoard(next.pieces);
      setPlayMode('computer');
    }
  };

  const handleStartNewComputerGame = (side: ColorPreference, diff: Difficulty) => {
    cancelAiTurn();
    clearSelection();
    clearSpecialNotice();
    setPendingPromotion(null);
    setPlayMode('computer');
    const now = Date.now();
    setGameStartedAtMs(now);
    setGameEndedAtMs(null);
    setLastMoveRecord(null);
    writeStoredStartedAt(now);
    gameState.newGame({ colorPreference: side, difficulty: diff });
    markSessionStarted();
    setSessionStarted(true);
    const next = gameState.getSnapshot();
    sceneRef.current?.setOrientation(next.playerColor, false);
    sceneRef.current?.syncBoard(next.pieces);
    setShowNewGameModal(false);
  };

  const handleUndo = () => {
    if (playMode !== 'computer') return;
    cancelAiTurn();
    clearSelection();
    clearSpecialNotice();
    setPendingPromotion(null);
    const undone = gameState.undoPlayerTurn();
    if (undone > 0) {
      setLastMoveRecord(null);
      sceneRef.current?.syncBoard(gameState.getSnapshot().pieces);
    }
  };

  const handleChangeViewMode = useCallback((next: ChessViewMode) => {
    setLastMoveRecord(null);
    setViewMode(next);
    saveChessViewPreference(next);
  }, []);

  const handleResign = () => {
    cancelAiTurn();
    clearSelection();
    clearSpecialNotice();
    setPendingPromotion(null);
    const cur = gameState.getSnapshot();
    const resigned = gameState.resign(cur.playerColor);
    if (resigned && playMode === 'online') {
      const frozen = freezeClockAt({
        clock: onlineClockRef.current,
        activeTurn: cur.turn,
        plyCount: cur.plyCount,
        nowMs: Date.now(),
      });
      onlineClockRef.current = frozen;
      setOnlineClock(frozen);
      setPendingDrawOfferBy(null);
      void onlineClientRef.current?.broadcastResign();
    }
  };

  const handleOfferDraw = () => {
    if (playMode !== 'online' || snap.outcome.status !== 'playing' || pendingDrawOfferBy) return;
    setDrawNotice(null);
    setPendingDrawOfferBy(snap.playerColor);
    void onlineClientRef.current?.broadcastDrawOffer();
  };

  const handleRespondDraw = (accepted: boolean) => {
    if (playMode !== 'online') return;
    const cur = gameState.getSnapshot();
    setPendingDrawOfferBy(null);
    if (accepted) {
      if (gameState.acceptDraw()) {
        const frozen = freezeClockAt({
          clock: onlineClockRef.current,
          activeTurn: cur.turn,
          plyCount: cur.plyCount,
          nowMs: Date.now(),
        });
        onlineClockRef.current = frozen;
        setOnlineClock(frozen);
      }
    }
    void onlineClientRef.current?.broadcastDrawResponse(accepted);
  };

  const handleClaimWin = () => {
    if (playMode !== 'online' || snap.outcome.status !== 'playing') return;
    const cur = gameState.getSnapshot();
    if (gameState.claimAbandonment(cur.playerColor)) {
      const frozen = freezeClockAt({
        clock: onlineClockRef.current,
        activeTurn: cur.turn,
        plyCount: cur.plyCount,
        nowMs: Date.now(),
      });
      onlineClockRef.current = frozen;
      setOnlineClock(frozen);
      void onlineClientRef.current?.broadcastClaimWin();
    }
  };

  const handleOfferRematch = () => {
    if (playMode !== 'online' || !activeMatch || snap.outcome.status === 'playing') return;
    if (incomingRematch) {
      void onlineClientRef.current?.broadcastRematchAccept(
        incomingRematch.nextGameId,
        incomingRematch.nextWhiteSessionId,
      );
      transitionToRematch(incomingRematch.nextGameId, incomingRematch.nextWhiteSessionId);
      return;
    }
    const nextGameId = generateRandomId();
    const nextWhiteSessionId =
      snap.playerColor === 'w' ? activeMatch.opponentSessionId : onlineSessionId;
    setRematchOfferSent({ nextGameId, nextWhiteSessionId });
    setRematchDeclined(false);
    void onlineClientRef.current?.broadcastRematchOffer(nextGameId, nextWhiteSessionId);
  };

  const handleRespondRematch = (accepted: boolean) => {
    if (!incomingRematch) return;
    if (accepted) {
      void onlineClientRef.current?.broadcastRematchAccept(
        incomingRematch.nextGameId,
        incomingRematch.nextWhiteSessionId,
      );
      transitionToRematch(incomingRematch.nextGameId, incomingRematch.nextWhiteSessionId);
    } else {
      setIncomingRematch(null);
      void onlineClientRef.current?.broadcastRematchDecline();
    }
  };

  const handleReturnToLobby = () => {
    clearSelection();
    clearSpecialNotice();
    setPendingPromotion(null);
    setPendingDrawOfferBy(null);
    setDrawNotice(null);
    setRematchOfferSent(null);
    setIncomingRematch(null);
    setRematchDeclined(false);
    setActiveMatch(null);
    setOpponentConnected(false);
    setOpponentDisconnectedAt(null);
    onlineClientRef.current?.leaveGameToLobby();
    setShowNewGameModal(true);
  };

  const handleClaimUsername = async (
    rawName: string,
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    const client = onlineClientRef.current;
    if (!client) {
      return { ok: false, error: 'Online client unavailable.' };
    }
    const res = await client.claimUsername(rawName);
    if (res.ok) {
      setClaimedUsername(res.username);
      setClaimedAt(res.claimedAt);
      setUsernameError(null);
      return { ok: true };
    }
    return { ok: false, error: res.error };
  };

  const handleDownloadReportHtml = async () => {
    if (exportingReport) return;
    setExportingReport(true);
    try {
      const { downloadChessReportHtml } = await import('../lib/chess/report');
      const current = gameState.getSnapshot();
      const now = Date.now();
      const durationMs = Math.max(0, (gameEndedAtMs ?? now) - gameStartedAtMs);
      downloadChessReportHtml({
        exportedAt: now,
        durationMs,
        difficulty: current.difficulty,
        playMode,
        playerColor: current.playerColor,
        outcome: current.outcome,
        pieces: current.pieces,
        history: current.history,
        movePairs: current.movePairs,
        captured: current.captured,
        checkedKingSquare: current.checkedKingSquare,
      });
      setShowExportDialog(false);
    } finally {
      setExportingReport(false);
    }
  };

  const monochromeBg = dark
    ? 'radial-gradient(ellipse at 50% 48%, rgba(240, 242, 238, 0.04) 0%, transparent 62%), #0B0B0B'
    : 'radial-gradient(ellipse at 50% 48%, rgba(17, 17, 17, 0.03) 0%, transparent 62%), #F0F2EE';

  const surfaceStyle: React.CSSProperties = {
    backgroundColor: dark ? 'rgba(18, 18, 18, 0.96)' : 'rgba(240, 242, 238, 0.97)',
    border: dark ? '1px solid rgba(240, 242, 238, 0.16)' : '1px solid rgba(11, 11, 11, 0.16)',
    boxShadow: dark
      ? '0 18px 40px -14px rgba(0, 0, 0, 0.78)'
      : '0 18px 40px -14px rgba(11, 11, 11, 0.18)',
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
  const opponentName =
    playMode === 'online' ? activeMatch?.opponentUsername ?? 'Opponent' : 'Computer';
  const outcomeMsg = formatOutcomeMessage(snap.outcome, snap.playerColor, opponentName);

  const disconnectElapsed =
    opponentDisconnectedAt !== null ? disconnectNowMs - opponentDisconnectedAt : 0;
  const claimRemainingSec = Math.max(
    0,
    Math.ceil((CHESS_DISCONNECT_CLAIM_MS - disconnectElapsed) / 1000),
  );
  const canClaimWin =
    playMode === 'online' &&
    Boolean(activeMatch) &&
    !isGameOver &&
    opponentDisconnectedAt !== null &&
    disconnectElapsed >= CHESS_DISCONNECT_CLAIM_MS;

  const statusText = (() => {
    if (sceneError && viewMode === '3d') return sceneError;
    if (playMode === 'online' && !activeMatch) {
      return connectionState === 'error'
        ? connectionError ?? 'Connection failed.'
        : 'Online lobby';
    }
    if (isGameOver) return outcomeMsg;
    if (specialMoveNotice) {
      return snap.inCheck ? `${specialMoveNotice} · Check.` : specialMoveNotice;
    }
    if (playMode === 'computer' && computerThinking) return 'Computer is thinking';
    if (snap.inCheck) {
      return snap.isPlayerTurn
        ? 'Check. Your turn.'
        : playMode === 'online'
          ? `Check. Waiting for ${opponentName}.`
          : 'Check.';
    }
    return snap.isPlayerTurn
      ? 'Your turn. Tap a piece, then a square.'
      : playMode === 'online'
        ? `Waiting for ${opponentName}`
        : 'Computer turn';
  })();

  const difficultyLabel = DIFFICULTY_LABELS[snap.difficulty] ?? 'Medium';
  const opponentRowLabel = playMode === 'online' ? opponentName : 'CPU';
  const selfOnlineLabel = claimedUsername ?? 'You';
  const showOnlineClocks = playMode === 'online' && Boolean(activeMatch);
  const liveClock = computeLiveClockDisplay({
    clock: onlineClock,
    activeTurn: snap.turn,
    plyCount: snap.plyCount,
    outcomeStatus: snap.outcome.status,
    nowMs: clockNowMs,
  });
  const playerClockMs = snap.playerColor === 'w' ? liveClock.whiteMs : liveClock.blackMs;
  const opponentClockMs = computerColor === 'w' ? liveClock.whiteMs : liveClock.blackMs;
  const hintClockSecond = Math.floor(clockNowMs / 1000);
  const effectiveHintsMode: HintsMode = playMode === 'online' ? 'rules' : hintsMode;
  const hintsAvailable =
    !isGameOver && !(playMode === 'online' && !activeMatch);

  const hintClockSnapshot = useMemo(() => {
    if (!hintsAvailable || playMode !== 'online') return null;
    return computeLiveClockDisplay({
      clock: onlineClock,
      activeTurn: snap.turn,
      plyCount: snap.plyCount,
      outcomeStatus: snap.outcome.status,
      nowMs: hintClockSecond * 1000,
    });
  }, [
    hintsAvailable,
    playMode,
    onlineClock,
    snap.turn,
    snap.plyCount,
    snap.outcome.status,
    hintClockSecond,
  ]);

  const activeHints = useMemo<ChessHintItem[]>(() => {
    if (!hintsAvailable) return [];
    return buildHints({
      fen: snap.fen,
      playerColor: snap.playerColor,
      selectedSquare,
      legalTargets,
      lastMoveRecord: snap.history.length > 0 ? snap.history[snap.history.length - 1] : null,
      outcome: snap.outcome,
      playMode,
      clock: hintClockSnapshot,
      pendingPromotion,
      history: snap.history,
      hintsMode: effectiveHintsMode,
    });
  }, [
    hintsAvailable,
    snap.fen,
    snap.playerColor,
    selectedSquare,
    legalTargets,
    snap.history,
    snap.outcome,
    playMode,
    hintClockSnapshot,
    pendingPromotion,
    effectiveHintsMode,
  ]);

  const alertSignature = activeHints
    .filter((h) => h.severity === 'alert')
    .map((h) => `${h.id}:${h.text}`)
    .join('|');

  useEffect(() => {
    if (!hintsAvailable || !alertSignature) {
      seenHintAlertSigRef.current = '';
      setHasUnreadHintAlert(false);
      return;
    }
    if (hintsOpen) {
      seenHintAlertSigRef.current = alertSignature;
      setHasUnreadHintAlert(false);
      return;
    }
    if (alertSignature !== seenHintAlertSigRef.current) {
      seenHintAlertSigRef.current = alertSignature;
      setHasUnreadHintAlert(true);
    }
  }, [hintsAvailable, hintsOpen, alertSignature]);

  const toggleHintsOpen = () => {
    setHintsOpen((prev) => {
      const next = !prev;
      saveHintsOpenPreference(next);
      return next;
    });
  };

  const handleSelectHintsMode = (mode: HintsMode) => {
    setHintsMode(mode);
    saveHintsModePreference(mode);
  };

  const openMenu = () => {
    setSetupSide(snap.colorPreference);
    setSetupDiff(snap.difficulty);
    setShowNewGameModal(true);
  };

  return (
    <div
      className="fixed inset-0 z-[100] select-none overflow-hidden"
      style={{
        ['--st-bg' as string]: dark ? '#0B0B0B' : '#F0F2EE',
        ['--st-ink' as string]: dark ? '#F0F2EE' : '#0B0B0B',
        background: monochromeBg,
        color: 'var(--st-ink)',
        fontFamily: STAGE_SANS,
        overscrollBehavior: 'none',
      }}
    >
      {/* 3D WebGL board stage (crossfaded & paused when 2D view is active) */}
      <div
        ref={hostRef}
        aria-hidden={viewMode === '2d'}
        onTransitionEnd={(e) => {
          if (e.target === e.currentTarget && viewMode === '3d') {
            setCanvasSettled(true);
          }
        }}
        className={[
          'absolute inset-0 touch-none',
          viewMode === '3d' && canvasSettled
            ? 'opacity-100 pointer-events-auto'
            : [
                'transition-opacity',
                reducedMotion ? 'duration-0' : 'duration-200',
                viewMode === '3d'
                  ? 'opacity-100 pointer-events-auto'
                  : 'opacity-0 pointer-events-none',
              ].join(' '),
        ].join(' ')}
        style={
          viewMode === '3d' && canvasSettled
            ? { touchAction: 'none', filter: 'none', transition: 'none', opacity: 1 }
            : { touchAction: 'none', filter: 'none' }
        }
      />

      {/* Flat Top-down (2D) SVG board stage */}
      <AnimatePresence>
        {viewMode === '2d' && (
          <motion.div
            key="chess-board-2d"
            initial={reducedMotion ? undefined : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.18 }}
            className="absolute inset-0 z-0"
          >
            <ChessBoard2D
              pieces={snap.pieces}
              orientation={snap.playerColor}
              selectedSquare={selectedSquare}
              legalTargets={legalTargets}
              lastMove={snap.lastMove}
              lastMoveRecord={lastMoveRecord}
              checkedKingSquare={snap.checkedKingSquare}
              reducedMotion={reducedMotion}
              dark={dark}
              onSquareTap={handleSquareTap}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <canvas
        ref={confettiRef}
        className="pointer-events-none absolute inset-0 z-20 h-full w-full"
        aria-hidden="true"
      />

      {/* Top Header + Status just below header */}
      <header
        className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-1.5 px-4 pb-2"
        style={{ paddingTop: 'max(0.85rem, env(safe-area-inset-top))' }}
      >
        <div className="flex items-center justify-between gap-2">
          {/* Left: Title + clean unboxed match metadata */}
          <div className="pointer-events-auto flex flex-wrap items-baseline gap-2">
            <h1
              className="text-lg font-semibold tracking-[-0.025em] text-[var(--st-ink)] sm:text-xl"
              style={{ fontFamily: STAGE_DISPLAY }}
            >
              Chess
            </h1>
            <span className="text-xs font-medium text-[var(--st-ink)]/65">
              {playMode === 'online'
                ? activeMatch
                  ? `${snap.playerColor === 'w' ? 'White' : 'Black'} · vs ${opponentName}`
                  : claimedUsername ?? 'Online'
                : `${snap.playerColor === 'w' ? 'White' : 'Black'} · ${difficultyLabel}`}
            </span>
          </div>

          {/* Right: Primary game actions (New game, Undo, Resign, Menu) */}
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
            {playMode === 'computer' ? (
              <>
                <ChessBtn
                  primary
                  label="New game"
                  icon={<ArrowsClockwise size={17} weight="bold" />}
                  reducedMotion={reducedMotion}
                  onClick={openMenu}
                />
                <ChessBtn
                  label="Undo"
                  icon={<ArrowCounterClockwise size={17} />}
                  disabled={!snap.canUndo}
                  reducedMotion={reducedMotion}
                  onClick={handleUndo}
                />
                <ChessBtn
                  label="Resign"
                  icon={<Flag size={17} />}
                  disabled={!snap.canResign}
                  reducedMotion={reducedMotion}
                  onClick={handleResign}
                />
                <ChessBtn
                  label="Menu"
                  icon={<List size={17} />}
                  reducedMotion={reducedMotion}
                  onClick={openMenu}
                />
              </>
            ) : (
              <>
                {isGameOver || !activeMatch ? (
                  <ChessBtn
                    primary
                    label="Lobby"
                    icon={<Users size={17} weight="bold" />}
                    reducedMotion={reducedMotion}
                    onClick={handleReturnToLobby}
                  />
                ) : (
                  <>
                    <ChessBtn
                      label={
                        pendingDrawOfferBy === snap.playerColor ? 'Draw sent' : 'Offer draw'
                      }
                      icon={<Handshake size={17} />}
                      disabled={Boolean(pendingDrawOfferBy)}
                      reducedMotion={reducedMotion}
                      onClick={handleOfferDraw}
                    />
                    <ChessBtn
                      label="Resign"
                      icon={<Flag size={17} />}
                      disabled={!snap.canResign}
                      reducedMotion={reducedMotion}
                      onClick={handleResign}
                    />
                  </>
                )}
                <ChessBtn
                  label="Menu"
                  icon={<List size={17} />}
                  reducedMotion={reducedMotion}
                  onClick={openMenu}
                />
              </>
            )}
          </div>
        </div>

        {/* Status text directly under the header */}
        <div
          className="min-h-5 text-center text-sm font-medium"
          aria-live="polite"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={
                sceneError
                  ? 'err'
                  : isGameOver
                    ? `over-${snap.outcome.status}`
                    : specialMoveNotice
                      ? `special-${specialMoveNotice}`
                      : computerThinking
                        ? 'thinking'
                        : snap.inCheck
                          ? 'check'
                          : snap.turn
              }
              initial={reducedMotion ? undefined : { opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: -3 }}
              transition={{ duration: reducedMotion ? 0 : 0.14 }}
              className={
                snap.inCheck && !isGameOver
                  ? 'inline-block font-medium text-[#B91C1C]'
                  : 'inline-block font-normal text-[var(--st-ink)]/80'
              }
            >
              {statusText}
            </motion.span>
          </AnimatePresence>
        </div>

        {/* Mobile online clocks strip (< md) */}
        {showOnlineClocks && (
          <div className="flex flex-wrap items-center justify-center gap-2 md:hidden">
            <PlayerClockBadge
              compact
              name={opponentName}
              color={computerColor}
              ms={opponentClockMs}
              active={liveClock.runningColor === computerColor}
            />
            <PlayerClockBadge
              compact
              name={selfOnlineLabel}
              color={snap.playerColor}
              ms={playerClockMs}
              active={liveClock.runningColor === snap.playerColor}
            />
          </div>
        )}

        {/* Mobile compact captured pieces row (below status on < md) */}
        {(playerCaptured.length > 0 || computerCaptured.length > 0) && (
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-0.5 md:hidden">
            <CapturedRow
              compact
              label="You"
              pieces={playerCaptured}
              colorOfCaptured={computerColor}
              advantage={advForPlayer}
            />
            <CapturedRow
              compact
              label={opponentRowLabel}
              pieces={computerCaptured}
              colorOfCaptured={snap.playerColor}
              advantage={advForComputer}
            />
          </div>
        )}
      </header>

      {/* Clocks + Captured pieces beside the board (tablet portrait & desktop >= md) */}
      <div className="pointer-events-none absolute left-4 top-1/2 z-10 hidden -translate-y-1/2 flex-col gap-2.5 md:flex">
        {showOnlineClocks && (
          <PlayerClockBadge
            name={opponentName}
            color={computerColor}
            ms={opponentClockMs}
            active={liveClock.runningColor === computerColor}
          />
        )}
        <CapturedRow
          label={opponentRowLabel}
          pieces={computerCaptured}
          colorOfCaptured={snap.playerColor}
          advantage={advForComputer}
        />
        <CapturedRow
          label="You"
          pieces={playerCaptured}
          colorOfCaptured={computerColor}
          advantage={advForPlayer}
        />
        {showOnlineClocks && (
          <PlayerClockBadge
            name={selfOnlineLabel}
            color={snap.playerColor}
            ms={playerClockMs}
            active={liveClock.runningColor === snap.playerColor}
          />
        )}
      </div>

      {/* Online Mid-Game Alerts */}
      {playMode === 'online' && activeMatch && !isGameOver && !showNewGameModal && (
        <div
          className="pointer-events-none absolute inset-x-0 top-[calc(5.6rem+env(safe-area-inset-top))] z-20 flex flex-col items-center gap-2 px-4"
        >
          {pendingDrawOfferBy && pendingDrawOfferBy !== snap.playerColor && (
            <div
              className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 rounded-2xl px-4 py-2.5 text-xs"
              style={surfaceStyle}
            >
              <span className="font-medium text-[var(--st-ink)]">
                {opponentName} offered a draw
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleRespondDraw(false)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full border border-[var(--st-ink)]/22 px-3 font-medium text-[var(--st-ink)] hover:bg-[var(--st-ink)]/8"
                >
                  <X size={13} />
                  <span>Decline</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRespondDraw(true)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[var(--st-ink)] px-3 font-medium text-[var(--st-bg)] hover:opacity-90"
                >
                  <Check size={13} />
                  <span>Accept</span>
                </button>
              </div>
            </div>
          )}

          {drawNotice && !pendingDrawOfferBy && (
            <div
              className="pointer-events-auto rounded-full px-3.5 py-1.5 text-xs font-medium text-[var(--st-ink)]"
              style={surfaceStyle}
            >
              {drawNotice}
            </div>
          )}

          {connectionState === 'error' && (
            <div
              className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 rounded-2xl px-4 py-2 text-xs"
              style={surfaceStyle}
            >
              <span className="font-medium text-[#B91C1C]">
                {connectionError ?? 'Connection lost.'}
              </span>
              <button
                type="button"
                onClick={() => onlineClientRef.current?.connectLobby(activeMatch)}
                className="font-medium text-[var(--st-ink)] underline underline-offset-2"
              >
                Reconnect
              </button>
              <button
                type="button"
                onClick={() => handleSelectMode('computer')}
                className="font-medium text-[var(--st-ink)]/75 underline underline-offset-2"
              >
                Play Computer
              </button>
            </div>
          )}

          {opponentDisconnectedAt !== null && (
            <div
              className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 rounded-2xl px-4 py-2.5 text-xs"
              style={surfaceStyle}
            >
              <span className="font-medium tabular-nums text-[var(--st-ink)]">
                {canClaimWin
                  ? `${opponentName} disconnected`
                  : `${opponentName} disconnected · Claim win in ${claimRemainingSec}s`}
              </span>
              {canClaimWin && (
                <button
                  type="button"
                  onClick={handleClaimWin}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--st-ink)] px-3.5 font-medium text-[var(--st-bg)] hover:opacity-90"
                >
                  <Trophy size={14} />
                  <span>Claim win</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Left view, top-down toggle & theme controls */}
      <div
        className="absolute left-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-10 flex flex-col gap-1.5 [@media(max-height:480px)]:grid [@media(max-height:480px)]:grid-cols-2"
      >
        <ChessIconBtn
          label="Top-down view"
          icon={<SquaresFour size={18} weight={viewMode === '2d' ? 'fill' : 'regular'} />}
          active={viewMode === '2d'}
          reducedMotion={reducedMotion}
          onClick={() => handleChangeViewMode(viewMode === '2d' ? '3d' : '2d')}
        />
        <ChessIconBtn
          label="Reset view"
          icon={<CrosshairSimple size={18} />}
          disabled={viewMode === '2d'}
          reducedMotion={reducedMotion}
          onClick={() => sceneRef.current?.resetView()}
        />
        <ChessIconBtn
          label="Zoom in"
          icon={<Plus size={18} weight="bold" />}
          disabled={viewMode === '2d'}
          reducedMotion={reducedMotion}
          onClick={() => sceneRef.current?.zoomBy(1 / 1.18)}
        />
        <ChessIconBtn
          label="Zoom out"
          icon={<Minus size={18} weight="bold" />}
          disabled={viewMode === '2d'}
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

      {/* Bottom-right: Collapsible Hints box + Compact scrollable move list */}
      <div className="pointer-events-none absolute right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-10 flex flex-col items-end gap-2">
        {hintsAvailable && (
          <div className="pointer-events-auto flex flex-col items-end gap-1.5">
            <AnimatePresence initial={false}>
              {hintsOpen && (
                <motion.section
                  key="chess-hints-panel"
                  aria-label="Chess hints"
                  aria-live="polite"
                  initial={reducedMotion ? undefined : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? undefined : { opacity: 0, y: 6 }}
                  transition={{ duration: reducedMotion ? 0 : 0.16 }}
                  className="w-[min(18.5rem,calc(100vw-5.75rem))] max-h-52 overflow-y-auto rounded-2xl px-3.5 py-2.5 text-xs sm:w-76"
                  style={surfaceStyle}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-[var(--st-ink)]/10 pb-1">
                    <span className="font-medium text-[var(--st-ink)]">
                      {playMode === 'online' ? 'Rules hints' : 'Hints'}
                    </span>
                    <button
                      type="button"
                      onClick={toggleHintsOpen}
                      aria-label="Collapse hints"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--st-ink)]/65 hover:bg-[var(--st-ink)]/10 hover:text-[var(--st-ink)]"
                    >
                      <X size={13} />
                    </button>
                  </div>

                  {playMode === 'computer' && (
                    <div
                      role="group"
                      aria-label="Hint mode"
                      className="mb-2 grid grid-cols-2 gap-1 rounded-lg border border-[var(--st-ink)]/12 p-0.5 text-[10.5px]"
                    >
                      <button
                        type="button"
                        aria-pressed={hintsMode === 'rules'}
                        onClick={() => handleSelectHintsMode('rules')}
                        className={
                          hintsMode === 'rules'
                            ? 'rounded-md bg-[var(--st-ink)] px-2 py-1 font-medium text-[var(--st-bg)] transition-colors'
                            : 'rounded-md px-2 py-1 font-medium text-[var(--st-ink)]/70 hover:text-[var(--st-ink)] transition-colors'
                        }
                      >
                        Rules only
                      </button>
                      <button
                        type="button"
                        aria-pressed={hintsMode === 'rules_and_awareness'}
                        onClick={() => handleSelectHintsMode('rules_and_awareness')}
                        className={
                          hintsMode === 'rules_and_awareness'
                            ? 'rounded-md bg-[var(--st-ink)] px-2 py-1 font-medium text-[var(--st-bg)] transition-colors'
                            : 'rounded-md px-2 py-1 font-medium text-[var(--st-ink)]/70 hover:text-[var(--st-ink)] transition-colors'
                        }
                      >
                        Rules and awareness
                      </button>
                    </div>
                  )}

                  {activeHints.length === 0 ? (
                    <p className="text-[11.5px] leading-snug text-[var(--st-ink)]/65">
                      Tap a piece to see its rules and legal move count.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-1.5 text-[11.5px] leading-snug">
                      {activeHints.map((hint) => {
                        const badgeLabel =
                          hint.severity === 'alert'
                            ? hint.id === 'rule-check'
                              ? 'Check'
                              : 'Alert'
                            : hint.severity === 'warn'
                              ? 'Warning'
                              : 'Note';
                        const badgeCls =
                          hint.severity === 'alert'
                            ? 'border-[#B91C1C]/45 text-[#B91C1C]'
                            : hint.severity === 'warn'
                              ? 'border-[#C88B0F]/45 text-[#C88B0F]'
                              : 'border-[var(--st-ink)]/20 text-[var(--st-ink)]/70';
                        const textCls =
                          hint.severity === 'alert'
                            ? 'text-[#B91C1C]'
                            : hint.severity === 'warn'
                              ? 'text-[#C88B0F]'
                              : 'text-[var(--st-ink)]/85';
                        return (
                          <motion.li
                            key={`${hint.id}:${hint.text}`}
                            initial={reducedMotion ? false : { opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: reducedMotion ? 0 : 0.18 }}
                            className="flex items-start gap-1.5"
                          >
                            <span
                              className={`mt-0.5 shrink-0 rounded border px-1 py-px text-[9.5px] font-medium uppercase tracking-wide ${badgeCls}`}
                            >
                              {badgeLabel}
                            </span>
                            <span className={textCls}>{hint.text}</span>
                          </motion.li>
                        );
                      })}
                    </ul>
                  )}
                </motion.section>
              )}
            </AnimatePresence>

            <motion.button
              type="button"
              onClick={toggleHintsOpen}
              aria-expanded={hintsOpen}
              aria-label={!hintsOpen && hasUnreadHintAlert ? 'Hints (new alert)' : 'Hints'}
              whileTap={reducedMotion ? undefined : { scale: 0.95 }}
              className="relative inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[var(--st-ink)] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--st-ink)]"
              style={{ ...surfaceStyle, fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
            >
              <Lightbulb size={14} weight={hintsOpen ? 'fill' : 'regular'} />
              <span>Hints</span>
              {!hintsOpen && hasUnreadHintAlert && (
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full bg-[#B91C1C]"
                />
              )}
            </motion.button>
          </div>
        )}

        <aside
          aria-label="Move list"
          className="pointer-events-auto flex max-h-[6.5rem] w-[min(12.25rem,calc(100vw-6.5rem))] flex-col overflow-hidden rounded-xl px-3 py-2 sm:max-h-[9.5rem] sm:w-52"
          style={surfaceStyle}
        >
          <div className="mb-1 flex items-center justify-between border-b border-[var(--st-ink)]/10 pb-1">
            <span
              className="text-[11px] font-medium text-[var(--st-ink)]"
              style={{ fontFamily: STAGE_SANS }}
            >
              Moves
            </span>
            <span className="text-[11px] tabular-nums text-[var(--st-ink)]/50">
              {snap.movePairs.length}
            </span>
          </div>
          <div
            ref={moveListScrollRef}
            className="thin-scrollbar flex-1 overflow-y-auto pr-1"
          >
            {snap.movePairs.length === 0 ? (
              <p className="py-1.5 text-center text-[11px] text-[var(--st-ink)]/45">
                No moves yet
              </p>
            ) : (
              <div className="grid grid-cols-[1.8rem_1fr_1fr] gap-y-0.5 text-xs tabular-nums">
                {snap.movePairs.map((pair, pairIdx) => {
                  const wSan = formatMoveNotation(pair.white, snap.history[pairIdx * 2]?.flags) ?? '';
                  const bSan = formatMoveNotation(pair.black, snap.history[pairIdx * 2 + 1]?.flags) ?? '';
                  const wCheck = wSan.includes('+') || wSan.includes('#');
                  const bCheck = bSan.includes('+') || bSan.includes('#');
                  return (
                    <div key={pair.moveNumber} className="contents">
                      <span className="py-0.5 text-[var(--st-ink)]/45">{pair.moveNumber}.</span>
                      <span
                        className={
                          wCheck
                            ? 'py-0.5 font-medium text-[#B91C1C]'
                            : 'py-0.5 font-normal text-[var(--st-ink)]'
                        }
                      >
                        {wSan}
                      </span>
                      <span
                        className={
                          bCheck
                            ? 'py-0.5 font-medium text-[#B91C1C]'
                            : 'py-0.5 font-normal text-[var(--st-ink)]/85'
                        }
                      >
                        {bSan}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Subtle desktop interaction hint centered along bottom (3D only) */}
      {viewMode === '3d' && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-0 hidden text-center text-xs text-[var(--st-ink)]/45 lg:block"
        >
          Drag empty space to rotate · Pinch or scroll to zoom
        </div>
      )}

      {/* Promotion Picker Modal */}
      <AnimatePresence>
        {pendingPromotion && (
          <motion.div
            initial={reducedMotion ? undefined : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.14 }}
            className="absolute inset-0 z-30 flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.54)' }}
            role="dialog"
            aria-modal="true"
            aria-label="Choose promotion piece"
          >
            <div
              className="flex w-full max-w-xs flex-col items-center gap-4 rounded-2xl p-5 text-center"
              style={surfaceStyle}
            >
              <h2
                className="text-base font-medium tracking-[-0.015em] text-[var(--st-ink)]"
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
                    className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[var(--st-ink)]/18 px-3 py-2 text-sm font-medium text-[var(--st-ink)] transition-colors hover:border-[var(--st-ink)] hover:bg-[var(--st-ink)]/10"
                    style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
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

      {/* Game Over Result Banner / Overlay */}
      <AnimatePresence>
        {isGameOver && !showNewGameModal && !showExportDialog && (
          <motion.div
            initial={reducedMotion ? undefined : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: 12 }}
            transition={{ duration: reducedMotion ? 0 : 0.18 }}
            role="status"
            className="pointer-events-auto absolute bottom-[calc(8rem+env(safe-area-inset-bottom))] left-1/2 z-20 flex w-[min(22rem,calc(100vw-2rem))] -translate-x-1/2 flex-col items-center gap-3 rounded-2xl px-5 py-4 text-center sm:bottom-[calc(4.5rem+env(safe-area-inset-bottom))]"
            style={surfaceStyle}
          >
            <p
              className="text-base font-medium tracking-[-0.015em] text-[var(--st-ink)]"
              style={{ fontFamily: STAGE_DISPLAY }}
            >
              {outcomeMsg}
            </p>

            {playMode === 'online' ? (
              <div className="flex flex-col items-center gap-2">
                {incomingRematch && (
                  <p className="text-xs font-medium text-[var(--st-ink)]/80">
                    {opponentName} wants a rematch (colors swap)
                  </p>
                )}
                {rematchOfferSent && !incomingRematch && (
                  <p className="text-xs text-[var(--st-ink)]/65">
                    Rematch offer sent to {opponentName}...
                  </p>
                )}
                {rematchDeclined && (
                  <p className="text-xs text-[var(--st-ink)]/65">
                    {opponentName} declined the rematch.
                  </p>
                )}
                <div className="flex flex-wrap justify-center gap-2">
                  {incomingRematch ? (
                    <>
                      <ChessBtn
                        primary
                        alwaysShowLabel
                        label="Accept rematch"
                        icon={<Check size={17} weight="bold" />}
                        reducedMotion={reducedMotion}
                        onClick={() => handleRespondRematch(true)}
                      />
                      <ChessBtn
                        alwaysShowLabel
                        label="Decline"
                        icon={<X size={17} />}
                        reducedMotion={reducedMotion}
                        onClick={() => handleRespondRematch(false)}
                      />
                    </>
                  ) : (
                    !rematchOfferSent &&
                    !rematchDeclined && (
                      <ChessBtn
                        primary
                        alwaysShowLabel
                        label="Rematch"
                        icon={<ArrowsClockwise size={17} weight="bold" />}
                        disabled={!opponentConnected}
                        reducedMotion={reducedMotion}
                        onClick={handleOfferRematch}
                      />
                    )
                  )}
                  <ChessBtn
                    alwaysShowLabel
                    label="Lobby"
                    icon={<Users size={17} />}
                    reducedMotion={reducedMotion}
                    onClick={handleReturnToLobby}
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap justify-center gap-2">
                <ChessBtn
                  primary
                  alwaysShowLabel
                  label="New game"
                  icon={<ArrowsClockwise size={17} weight="bold" />}
                  reducedMotion={reducedMotion}
                  onClick={openMenu}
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
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Chess Menu / Mode Choice / Online Lobby Modal */}
      <AnimatePresence>
        {showNewGameModal && (
          <ChessOnlineModal
            key="chess-setup-modal"
            open={showNewGameModal}
            playMode={playMode}
            onSelectMode={handleSelectMode}
            sessionStarted={sessionStarted}
            inActiveOnlineGame={Boolean(activeMatch)}
            onClose={() => setShowNewGameModal(false)}
            onRequestExportReport={() => setShowExportDialog(true)}
            exportDisabled={exportingReport}
            viewMode={viewMode}
            onChangeViewMode={handleChangeViewMode}
            surfaceStyle={surfaceStyle}
            reducedMotion={reducedMotion}
            setupSide={setupSide}
            setSetupSide={setSetupSide}
            setupDiff={setupDiff}
            setSetupDiff={setSetupDiff}
            onStartComputerGame={() => handleStartNewComputerGame(setupSide, setupDiff)}
            connectionState={connectionState}
            connectionError={connectionError}
            onRetryConnect={() => onlineClientRef.current?.connectLobby(activeMatch)}
            selfSessionId={onlineSessionId}
            claimedUsername={claimedUsername}
            usernameError={usernameError}
            onClearUsernameError={() => setUsernameError(null)}
            onClaimUsername={handleClaimUsername}
            lobbyPlayers={lobbyPlayers}
            outgoingChallenge={outgoingChallenge}
            incomingChallenge={incomingChallenge}
            challengeFeedback={challengeFeedback}
            onSendChallenge={async (target, side) => {
              await onlineClientRef.current?.sendChallenge(target, side);
            }}
            onCancelChallenge={async () => {
              await onlineClientRef.current?.cancelOutgoingChallenge();
            }}
            onAcceptIncoming={async () => {
              await onlineClientRef.current?.acceptIncomingChallenge();
            }}
            onDeclineIncoming={async () => {
              await onlineClientRef.current?.declineIncomingChallenge();
            }}
          />
        )}
      </AnimatePresence>

      {/* Pre-download HTML Export Instructions Dialog */}
      <AnimatePresence>
        {showExportDialog && (
          <motion.div
            initial={reducedMotion ? undefined : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.14 }}
            className="absolute inset-0 z-50 flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.58)' }}
            role="dialog"
            aria-modal="true"
            aria-label="Export report"
          >
            <div
              className="flex w-full max-w-sm flex-col gap-4 rounded-2xl p-5 sm:p-6"
              style={surfaceStyle}
            >
              <div className="flex items-center justify-between gap-2">
                <h2
                  className="text-lg font-medium tracking-[-0.02em] text-[var(--st-ink)]"
                  style={{ fontFamily: STAGE_DISPLAY }}
                >
                  Export report
                </h2>
                <button
                  type="button"
                  onClick={() => setShowExportDialog(false)}
                  aria-label="Cancel export"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--st-ink)]/70 hover:bg-[var(--st-ink)]/10"
                >
                  <X size={16} />
                </button>
              </div>

              <ol className="flex flex-col gap-2 pl-5 text-sm text-[var(--st-ink)]/85 list-decimal">
                <li>Open the downloaded file in Chrome.</li>
                <li>Tap the three-dot menu, then Share, then Print (or tap Print directly).</li>
                <li>Choose &ldquo;Save as PDF&rdquo; as the printer and tap the PDF button.</li>
              </ol>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowExportDialog(false)}
                  className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full border border-[var(--st-ink)]/20 px-4 text-sm font-medium text-[var(--st-ink)] hover:bg-[var(--st-ink)]/8"
                  style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={exportingReport}
                  onClick={() => void handleDownloadReportHtml()}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--st-ink)] px-5 text-sm font-medium text-[var(--st-bg)] hover:opacity-90 disabled:opacity-45"
                  style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
                >
                  <DownloadSimple size={16} weight="bold" />
                  <span>{exportingReport ? 'Preparing...' : 'Download HTML'}</span>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
