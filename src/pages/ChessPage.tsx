import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import '@fontsource/syne/latin-400.css';
import '@fontsource/syne/latin-500.css';
import '@fontsource/syne/latin-700.css';
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  Check,
  CrosshairSimple,
  Flag,
  Handshake,
  ListBullets,
  Minus,
  Moon,
  Plus,
  Sun,
  Trophy,
  Users,
  X,
} from '@phosphor-icons/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChessOnlineModal } from '../components/chess/ChessOnlineModal';
import { ChessPieceSvg } from '../components/chess/ChessPieceSvg';
import { STAGE_BACKGROUND, STAGE_DISPLAY, STAGE_SANS } from '../components/stage/StageControls';
import { ChessBoardScene } from '../lib/chess/boardScene';
import { ComputerOpponent } from '../lib/chess/computerOpponent';
import {
  CHESS_STORAGE_KEY,
  ChessGameState,
  formatOutcomeMessage,
} from '../lib/chess/gameState';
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
  const [showMoves, setShowMoves] = useState(false);
  const [sessionStarted, setSessionStarted] = useState(() => hasSavedSession());
  const [showNewGameModal, setShowNewGameModal] = useState(() => {
    if (initialOnlineActive) return false;
    if (CHESS_ONLINE_ENABLED && initialTabSession?.mode === 'online') return true;
    return !hasSavedSession();
  });
  const [setupSide, setSetupSide] = useState<ColorPreference>(() => gameState.getSnapshot().colorPreference);
  const [setupDiff, setSetupDiff] = useState<Difficulty>(() => gameState.getSnapshot().difficulty);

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

  const sceneRef = useRef<ChessBoardScene | null>(null);
  const opponentRef = useRef<ComputerOpponent | null>(null);
  const onlineClientRef = useRef<ChessOnlineClient | null>(null);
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
  const playModeRef = useRef(playMode);
  playModeRef.current = playMode;
  const activeMatchRef = useRef(activeMatch);
  activeMatchRef.current = activeMatch;
  const pendingDrawRef = useRef(pendingDrawOfferBy);
  pendingDrawRef.current = pendingDrawOfferBy;
  const rematchSentRef = useRef(rematchOfferSent);
  rematchSentRef.current = rematchOfferSent;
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

  // Persist current COMPUTER game in localStorage once started (never overwrite with Online games)
  useEffect(() => {
    if (playMode === 'computer' && sessionStarted) {
      gameState.saveToStorage();
    }
  }, [gameState, snap, sessionStarted, playMode]);

  // Persist current ONLINE session & game in sessionStorage (survives refresh, clears when tab closes)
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

  // Scroll move list to newest move when opened or updated
  useEffect(() => {
    if (showMoves) {
      moveListEndRef.current?.scrollIntoView({ block: 'end' });
    }
  }, [showMoves, snap.plyCount]);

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

  const enterOnlineMatch = useCallback(
    (match: OnlineMatchDescriptor, resetBoard: boolean) => {
      clearSelection();
      setPendingPromotion(null);
      setPendingDrawOfferBy(null);
      setDrawNotice(null);
      setRematchOfferSent(null);
      setIncomingRematch(null);
      setRematchDeclined(false);
      setActiveMatch(match);
      setShowNewGameModal(false);

      if (resetBoard) {
        gameState.resetForOnlineMatch({ playerColor: match.playerColor });
        const next = gameState.getSnapshot();
        sceneRef.current?.setOrientation(next.playerColor, false);
        sceneRef.current?.syncBoard(next.pieces);
      }
    },
    [clearSelection, gameState],
  );

  const buildSyncPayload = useCallback(() => {
    const current = gameState.getSnapshot();
    const sent = rematchSentRef.current;
    return {
      pgn: gameState.getPgn(),
      fen: current.fen,
      plyCount: current.plyCount,
      resignedBy: current.outcome.status === 'resigned' ? current.outcome.loser : null,
      drawAgreed: current.outcome.status === 'draw' && current.outcome.reason === 'agreement',
      abandonedWinner: current.outcome.status === 'abandoned' ? current.outcome.winner : null,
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
          const res = gameState.applyRemoteMove({
            from: payload.from,
            to: payload.to,
            promotion: payload.promotion,
            moveNumber: payload.moveNumber,
          });
          if (res.ok) {
            setPendingDrawOfferBy(null);
            setDrawNotice(null);
            sceneRef.current?.syncBoard(gameState.getSnapshot().pieces, res.record);
          } else if (res.reason === 'gap-ply') {
            void client.broadcastSyncRequest(gameState.getSnapshot().plyCount);
          }
        },
        onSyncRequest: () => {
          void client.broadcastStateSync(buildSyncPayload());
        },
        onStateSync: (payload) => {
          const localPlyBefore = gameState.getSnapshot().plyCount;
          const res = gameState.reconcileFromRemotePgn(payload.pgn, {
            resignedBy: payload.resignedBy,
            drawAgreed: payload.drawAgreed,
            abandonedWinner: payload.abandonedWinner,
          });
          if (res.updated) {
            sceneRef.current?.syncBoard(gameState.getSnapshot().pieces);
          }
          if (payload.pendingDrawOfferBy && !pendingDrawRef.current) {
            setPendingDrawOfferBy(payload.pendingDrawOfferBy);
          }
          if (
            payload.rematchOfferBy &&
            payload.rematchGameId &&
            payload.rematchWhiteSessionId &&
            payload.rematchOfferBy !== gameState.getSnapshot().playerColor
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
          setPendingDrawOfferBy(null);
          gameState.resign(color);
        },
        onRemoteDrawOffer: (color) => {
          if (gameState.getSnapshot().outcome.status === 'playing') {
            setPendingDrawOfferBy(color);
            setDrawNotice(null);
          }
        },
        onRemoteDrawResponse: (accepted) => {
          setPendingDrawOfferBy(null);
          if (accepted) {
            gameState.acceptDraw();
          } else {
            setDrawNotice('Draw offer declined.');
          }
        },
        onRemoteClaimWin: (winner) => {
          gameState.claimAbandonment(winner);
        },
        onRemoteRematchOffer: ({ nextGameId, nextWhiteSessionId }) => {
          const mine = rematchSentRef.current;
          // If both offered rematch simultaneously, White from finishing game sets canonical gameId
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

    // Only auto-connect on mount if tab was already in Online mode (e.g. page refresh)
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
      const record = gameState.makeMove(input);
      if (!record) return false;
      clearSelection();
      setPendingPromotion(null);
      const nextSnap = gameState.getSnapshot();
      sceneRef.current?.syncBoard(nextSnap.pieces, record);

      if (playModeRef.current === 'online') {
        if (pendingDrawRef.current && pendingDrawRef.current !== nextSnap.playerColor) {
          setPendingDrawOfferBy(null);
        }
        setDrawNotice(null);
        void onlineClientRef.current?.broadcastMove({
          moveNumber: nextSnap.plyCount,
          input,
          pgn: gameState.getPgn(),
          fen: nextSnap.fen,
        });
      } else {
        markSessionStarted();
        setSessionStarted(true);
      }
      return true;
    },
    [clearSelection, gameState],
  );

  const handleSquareTap = useCallback(
    (square: Square) => {
      if (newGameOpenRef.current || pendingPromotion) return;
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
      setPendingPromotion(null);
      setPlayMode('online');
      setChallengeFeedback(null);
      setUsernameError(null);
      onlineClientRef.current?.connectLobby(activeMatch);
    } else {
      // Leaving Online disconnects all Supabase channels cleanly
      onlineClientRef.current?.disconnectAll();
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

      // Restore offline Computer board from localStorage
      const restored = ChessGameState.restoreFromStorage().toPersisted();
      gameState.newGame({ colorPreference: restored.colorPreference, difficulty: restored.difficulty });
      if (restored.pgn || restored.fen) {
        const tmp = ChessGameState.restoreFromStorage();
        const s = tmp.getSnapshot();
        // Reset cleanly using restored localStorage state
        gameState.resetForOnlineMatch({
          playerColor: s.playerColor,
          colorPreference: s.colorPreference,
          pgn: restored.pgn,
          fen: restored.fen,
          resignedBy: restored.resignedBy,
        });
        gameState.setOnlineMode(false);
      }
      const next = gameState.getSnapshot();
      sceneRef.current?.setOrientation(next.playerColor, false);
      sceneRef.current?.syncBoard(next.pieces);
      setPlayMode('computer');
    }
  };

  const handleStartNewComputerGame = (side: ColorPreference, diff: Difficulty) => {
    cancelAiTurn();
    clearSelection();
    setPendingPromotion(null);
    setPlayMode('computer');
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
    const resigned = gameState.resign(snap.playerColor);
    if (resigned && playMode === 'online') {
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
    setPendingDrawOfferBy(null);
    if (accepted) {
      gameState.acceptDraw();
    }
    void onlineClientRef.current?.broadcastDrawResponse(accepted);
  };

  const handleClaimWin = () => {
    if (playMode !== 'online' || snap.outcome.status !== 'playing') return;
    if (gameState.claimAbandonment(snap.playerColor)) {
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
    if (sceneError) return sceneError;
    if (playMode === 'online' && !activeMatch) {
      return connectionState === 'error'
        ? connectionError ?? 'Connection failed.'
        : 'Online lobby';
    }
    if (isGameOver) return outcomeMsg;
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
        {/* Left: Title + clean unboxed match metadata + captured pieces */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className="flex flex-wrap items-baseline gap-2">
            <h1
              className="text-lg font-bold tracking-tight text-[var(--st-ink)] sm:text-xl"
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

          <div className="hidden flex-col gap-0.5 sm:flex">
            <CapturedRow
              label="You"
              pieces={playerCaptured}
              colorOfCaptured={computerColor}
              advantage={advForPlayer}
            />
            <CapturedRow
              label={opponentRowLabel}
              pieces={computerCaptured}
              colorOfCaptured={snap.playerColor}
              advantage={advForComputer}
            />
          </div>
        </div>

        {/* Right: Primary game actions */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
          {playMode === 'computer' ? (
            <>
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
            </>
          ) : (
            <>
              {isGameOver || !activeMatch ? (
                <ChessBtn
                  primary
                  label="Lobby"
                  icon={<Users size={18} weight="bold" />}
                  reducedMotion={reducedMotion}
                  onClick={handleReturnToLobby}
                />
              ) : (
                <>
                  <ChessBtn
                    label={
                      pendingDrawOfferBy === snap.playerColor ? 'Draw sent' : 'Offer draw'
                    }
                    icon={<Handshake size={18} />}
                    disabled={Boolean(pendingDrawOfferBy)}
                    reducedMotion={reducedMotion}
                    onClick={handleOfferDraw}
                  />
                  <ChessBtn
                    label="Resign"
                    icon={<Flag size={18} />}
                    disabled={!snap.canResign}
                    reducedMotion={reducedMotion}
                    onClick={handleResign}
                  />
                </>
              )}
              <ChessBtn
                label="Moves"
                icon={<ListBullets size={18} />}
                active={showMoves}
                reducedMotion={reducedMotion}
                onClick={() => setShowMoves((v) => !v)}
              />
            </>
          )}
        </div>
      </div>

      {/* Online Mid-Game Alerts: Draw offer / Opponent disconnect 60s countdown */}
      {playMode === 'online' && activeMatch && !isGameOver && !showNewGameModal && (
        <div
          className="pointer-events-none absolute inset-x-0 top-[calc(4.3rem+env(safe-area-inset-top))] z-20 flex flex-col items-center gap-2 px-4"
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
                  className="inline-flex min-h-9 items-center gap-1 rounded-full border border-[var(--st-ink)]/20 px-3 font-medium text-[var(--st-ink)] hover:bg-[var(--st-ink)]/8"
                >
                  <X size={13} />
                  <span>Decline</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRespondDraw(true)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[#047554] px-3 font-medium text-[#F0F2EE] hover:bg-[#056b4e]"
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
              <span className="font-medium text-[#DC2626]">
                {connectionError ?? 'Connection lost.'}
              </span>
              <button
                type="button"
                onClick={() => onlineClientRef.current?.connectLobby(activeMatch)}
                className="font-semibold text-[#047554] underline underline-offset-2"
              >
                Reconnect
              </button>
              <button
                type="button"
                onClick={() => handleSelectMode('computer')}
                className="font-medium text-[var(--st-ink)] underline underline-offset-2"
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
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#047554] px-3.5 font-medium text-[#F0F2EE] hover:bg-[#056b4e]"
                >
                  <Trophy size={14} />
                  <span>Claim win</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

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
            label={opponentRowLabel}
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

      {/* Game Over Result Banner / Overlay */}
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
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* New Game / Mode Choice / Online Lobby Modal */}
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
    </div>
  );
}
