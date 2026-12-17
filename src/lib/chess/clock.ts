import type { BoardPiece, GameOutcome, PieceColor } from './types';

export const CHESS_CLOCK_INITIAL_MS = 10 * 60 * 1000;
export const CHESS_CLOCK_LOW_MS = 20 * 1000;
export const CHESS_CLOCK_TOLERANCE_MS = 2000;

export interface ChessClockState {
  whiteMs: number;
  blackMs: number;
  /** Epoch ms when the side-to-move's clock started running; null before White's move 1 or when stopped. */
  lastMoveAt: number | null;
}

export interface LiveChessClockDisplay {
  whiteMs: number;
  blackMs: number;
  runningColor: PieceColor | null;
}

export function createInitialClockState(): ChessClockState {
  return {
    whiteMs: CHESS_CLOCK_INITIAL_MS,
    blackMs: CHESS_CLOCK_INITIAL_MS,
    lastMoveAt: null,
  };
}

export function clampClockMs(ms: number): number {
  if (!Number.isFinite(ms)) return 0;
  return Math.max(0, Math.min(CHESS_CLOCK_INITIAL_MS, Math.round(ms)));
}

/**
 * Formats milliseconds into mm:ss (rounded up to the nearest second while > 0 so 00:00 means true 0).
 */
export function formatClockMs(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSec = clamped <= 0 ? 0 : Math.ceil(clamped / 1000);
  const minutes = Math.floor(totalSec / 60);
  const seconds = totalSec % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Returns true if `color` has only their king remaining on the board (insufficient material to checkmate).
 */
export function hasOnlyKing(pieces: readonly BoardPiece[], color: PieceColor): boolean {
  const ownPieces = pieces.filter((p) => p.color === color);
  return ownPieces.length === 1 && ownPieces[0].type === 'k';
}

/**
 * Advances timestamps cleanly when a move completes at `nowMs`.
 * Before White's first move (prevPlyCount === 0 -> newPlyCount === 1), neither clock has ticked yet;
 * Black's clock starts ticking from `nowMs`.
 */
export function advanceClockOnMove(params: {
  prevClock: ChessClockState;
  moverColor: PieceColor;
  prevPlyCount: number;
  outcomeAfterMove: GameOutcome;
  nowMs: number;
}): ChessClockState {
  const { prevClock, moverColor, prevPlyCount, outcomeAfterMove, nowMs } = params;
  let whiteMs = clampClockMs(prevClock.whiteMs);
  let blackMs = clampClockMs(prevClock.blackMs);

  if (prevPlyCount >= 1 && prevClock.lastMoveAt !== null) {
    const elapsed = Math.max(0, nowMs - prevClock.lastMoveAt);
    if (moverColor === 'w') {
      whiteMs = Math.max(0, whiteMs - elapsed);
    } else {
      blackMs = Math.max(0, blackMs - elapsed);
    }
  }

  return {
    whiteMs,
    blackMs,
    lastMoveAt: outcomeAfterMove.status === 'playing' ? nowMs : null,
  };
}

/**
 * Freezes the currently active player's remaining clock at `nowMs` (e.g. on resign, draw agreement, or terminal stop).
 */
export function freezeClockAt(params: {
  clock: ChessClockState;
  activeTurn: PieceColor;
  plyCount: number;
  nowMs: number;
}): ChessClockState {
  const { clock, activeTurn, plyCount, nowMs } = params;
  if (plyCount < 1 || clock.lastMoveAt === null) {
    return {
      whiteMs: clampClockMs(clock.whiteMs),
      blackMs: clampClockMs(clock.blackMs),
      lastMoveAt: null,
    };
  }
  const elapsed = Math.max(0, nowMs - clock.lastMoveAt);
  return {
    whiteMs:
      activeTurn === 'w'
        ? Math.max(0, clampClockMs(clock.whiteMs) - elapsed)
        : clampClockMs(clock.whiteMs),
    blackMs:
      activeTurn === 'b'
        ? Math.max(0, clampClockMs(clock.blackMs) - elapsed)
        : clampClockMs(clock.blackMs),
    lastMoveAt: null,
  };
}

/**
 * Computes live remaining milliseconds for both sides purely from timestamps.
 * Never counts ticks.
 */
export function computeLiveClockDisplay(params: {
  clock: ChessClockState;
  activeTurn: PieceColor;
  plyCount: number;
  outcomeStatus: GameOutcome['status'];
  nowMs: number;
}): LiveChessClockDisplay {
  const { clock, activeTurn, plyCount, outcomeStatus, nowMs } = params;
  let whiteMs = clampClockMs(clock.whiteMs);
  let blackMs = clampClockMs(clock.blackMs);

  const running =
    outcomeStatus === 'playing' && plyCount >= 1 && clock.lastMoveAt !== null;

  if (running && clock.lastMoveAt !== null) {
    const elapsed = Math.max(0, nowMs - clock.lastMoveAt);
    if (activeTurn === 'w') {
      whiteMs = Math.max(0, whiteMs - elapsed);
    } else {
      blackMs = Math.max(0, blackMs - elapsed);
    }
  }

  return {
    whiteMs,
    blackMs,
    runningColor: running ? activeTurn : null,
  };
}

/**
 * Reconciles clock state received from a remote client (`move` or `state_sync`),
 * clamping cross-device timestamp skew within `toleranceMs`.
 */
export function reconcileRemoteClock(params: {
  localClock: ChessClockState;
  remoteWhiteMs?: number | null;
  remoteBlackMs?: number | null;
  remoteLastMoveAt?: number | null;
  localPlyCount: number;
  remotePlyCount: number;
  outcomeStatus: GameOutcome['status'];
  nowMs: number;
  toleranceMs?: number;
}): ChessClockState {
  const {
    localClock,
    remoteWhiteMs,
    remoteBlackMs,
    remoteLastMoveAt,
    localPlyCount,
    remotePlyCount,
    outcomeStatus,
    nowMs,
    toleranceMs = CHESS_CLOCK_TOLERANCE_MS,
  } = params;

  const hasRemoteClock =
    typeof remoteWhiteMs === 'number' &&
    Number.isFinite(remoteWhiteMs) &&
    typeof remoteBlackMs === 'number' &&
    Number.isFinite(remoteBlackMs);

  if (!hasRemoteClock) {
    return localClock;
  }

  // Only adopt remote clock if it represents >= progress than ours (or ours hasn't started)
  if (remotePlyCount < localPlyCount && localClock.lastMoveAt !== null) {
    return localClock;
  }

  const normalizedWhite = clampClockMs(remoteWhiteMs);
  const normalizedBlack = clampClockMs(remoteBlackMs);

  if (outcomeStatus !== 'playing' || remotePlyCount < 1) {
    return {
      whiteMs: normalizedWhite,
      blackMs: normalizedBlack,
      lastMoveAt: null,
    };
  }

  if (typeof remoteLastMoveAt !== 'number' || !Number.isFinite(remoteLastMoveAt)) {
    return {
      whiteMs: normalizedWhite,
      blackMs: normalizedBlack,
      lastMoveAt: nowMs,
    };
  }

  // Allow small cross-device clock skew while guarding against wildly future timestamps
  const clampedLastMoveAt =
    remoteLastMoveAt > nowMs + toleranceMs ? nowMs : remoteLastMoveAt;

  return {
    whiteMs: normalizedWhite,
    blackMs: normalizedBlack,
    lastMoveAt: clampedLastMoveAt,
  };
}

/**
 * Validates whether a remote timeout claim is consistent with local timestamps within tolerance.
 */
export function verifyRemoteTimeout(params: {
  clock: ChessClockState;
  timedOutColor: PieceColor;
  activeTurn: PieceColor;
  plyCount: number;
  nowMs: number;
  toleranceMs?: number;
}): boolean {
  const {
    clock,
    timedOutColor,
    activeTurn,
    plyCount,
    nowMs,
    toleranceMs = CHESS_CLOCK_TOLERANCE_MS,
  } = params;

  if (plyCount < 1) return false;
  if (timedOutColor !== activeTurn) return false;

  const live = computeLiveClockDisplay({
    clock,
    activeTurn,
    plyCount,
    outcomeStatus: 'playing',
    nowMs,
  });

  const remaining = timedOutColor === 'w' ? live.whiteMs : live.blackMs;
  return remaining <= toleranceMs;
}
