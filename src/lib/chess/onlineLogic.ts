import { CHESS_CLOCK_INITIAL_MS, clampClockMs } from './clock';
import type { ColorPreference, PieceColor, PromotionPiece, Square } from './types';

export const USERNAME_REGEX = /^[A-Za-z0-9_]{3,16}$/;
export const ONLINE_SESSION_STORAGE_KEY = 'fieldr-chess-online-session-v1';

export type PlayMode = 'computer' | 'online';
export type LobbyStatus = 'free' | 'playing';

export interface LobbyPlayer {
  sessionId: string;
  username: string;
  usernameLower: string;
  claimedAt: number;
  status: LobbyStatus;
  gameId: string | null;
}

export interface PersistedOnlineGame {
  gameId: string;
  playerColor: PieceColor;
  opponentSessionId: string;
  opponentUsername: string;
  pgn: string;
  fen: string;
  plyCount: number;
  resignedBy: PieceColor | null;
  drawAgreed: boolean;
  abandonedWinner: PieceColor | null;
  timedOutBy: PieceColor | null;
  timeoutDraw: boolean;
  whiteMs: number;
  blackMs: number;
  lastMoveAt: number | null;
}

export interface PersistedOnlineSession {
  version: 1;
  mode: PlayMode;
  sessionId: string;
  username: string | null;
  claimedAt: number | null;
  activeGame: PersistedOnlineGame | null;
}

export interface ChallengeOffer {
  challengeId: string;
  gameId: string;
  fromSessionId: string;
  fromUsername: string;
  toSessionId: string;
  toUsername: string;
  challengerColorPref: ColorPreference;
  resolvedChallengerColor: PieceColor;
  expiresAt: number;
}

export interface ChallengeAcceptPayload {
  challengeId: string;
  gameId: string;
  fromSessionId: string;
  toSessionId: string;
  whiteSessionId: string;
  blackSessionId: string;
  whiteUsername: string;
  blackUsername: string;
}

export interface ChallengeReplyPayload {
  challengeId: string;
  fromSessionId: string;
  toSessionId: string;
  reason?: 'declined' | 'busy' | 'cancelled';
}

export interface MoveBroadcastPayload {
  gameId: string;
  senderSessionId: string;
  moveNumber: number;
  from: Square;
  to: Square;
  promotion?: PromotionPiece;
  pgn: string;
  fen: string;
  whiteMs?: number;
  blackMs?: number;
  lastMoveAt?: number | null;
}

export interface SyncRequestPayload {
  gameId: string;
  senderSessionId: string;
  plyCount: number;
}

export interface StateSyncPayload {
  gameId: string;
  senderSessionId: string;
  pgn: string;
  fen: string;
  plyCount: number;
  resignedBy: PieceColor | null;
  drawAgreed: boolean;
  abandonedWinner: PieceColor | null;
  timedOutBy?: PieceColor | null;
  timeoutDraw?: boolean;
  whiteMs?: number;
  blackMs?: number;
  lastMoveAt?: number | null;
  pendingDrawOfferBy: PieceColor | null;
  rematchOfferBy: PieceColor | null;
  rematchGameId: string | null;
  rematchWhiteSessionId: string | null;
}

export interface TimeoutBroadcastPayload {
  gameId: string;
  senderSessionId: string;
  timedOutColor: PieceColor;
  whiteMs?: number;
  blackMs?: number;
  at?: number;
}

export function generateRandomId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    /* fallback below */
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function validateUsername(
  raw: string,
): { valid: true; username: string } | { valid: false; error: string } {
  const trimmed = raw.trim();
  if (!USERNAME_REGEX.test(trimmed)) {
    return {
      valid: false,
      error: 'Use 3 to 16 letters, numbers, or underscores.',
    };
  }
  return { valid: true, username: trimmed };
}

function compareClaimPriority(a: LobbyPlayer, b: LobbyPlayer): number {
  if (a.claimedAt !== b.claimedAt) {
    return a.claimedAt - b.claimedAt;
  }
  if (a.sessionId < b.sessionId) return -1;
  if (a.sessionId > b.sessionId) return 1;
  return 0;
}

/**
 * Given all presence entries currently claiming a lowercase username, returns the rightful owner
 * (earliest `claimedAt`, breaking ties deterministically by smallest `sessionId`).
 */
export function resolveUsernameWinner(
  players: readonly LobbyPlayer[],
  usernameLower: string,
): LobbyPlayer | null {
  const target = usernameLower.toLowerCase();
  const contenders = players.filter((p) => p.usernameLower === target);
  if (contenders.length === 0) return null;
  contenders.sort(compareClaimPriority);
  return contenders[0];
}

export function isUsernameAvailable(
  players: readonly LobbyPlayer[],
  candidateUsername: string,
  selfSessionId: string,
): boolean {
  const targetLower = candidateUsername.trim().toLowerCase();
  if (!targetLower) return false;
  return !players.some(
    (p) => p.usernameLower === targetLower && p.sessionId !== selfSessionId,
  );
}

/**
 * Parses Supabase Realtime `presenceState()` into raw claimed entries and deduplicated lobby players.
 */
export function parseLobbyPresenceState(
  rawState: Record<string, unknown[]>,
): { rawClaims: LobbyPlayer[]; players: LobbyPlayer[] } {
  const bySession = new Map<string, LobbyPlayer>();

  for (const [presenceKey, metas] of Object.entries(rawState)) {
    if (!Array.isArray(metas) || metas.length === 0) continue;
    const latest = metas[metas.length - 1];
    if (!latest || typeof latest !== 'object') continue;
    const rec = latest as Record<string, unknown>;

    const sessionId =
      typeof rec.sessionId === 'string' && rec.sessionId.trim()
        ? rec.sessionId.trim()
        : presenceKey;
    const usernameRaw = typeof rec.username === 'string' ? rec.username.trim() : '';
    if (!USERNAME_REGEX.test(usernameRaw)) continue;

    const claimedAt =
      typeof rec.claimedAt === 'number' && Number.isFinite(rec.claimedAt)
        ? rec.claimedAt
        : Number.MAX_SAFE_INTEGER;
    const status: LobbyStatus = rec.status === 'playing' ? 'playing' : 'free';
    const gameId = typeof rec.gameId === 'string' && rec.gameId ? rec.gameId : null;

    bySession.set(sessionId, {
      sessionId,
      username: usernameRaw,
      usernameLower: usernameRaw.toLowerCase(),
      claimedAt,
      status,
      gameId,
    });
  }

  const rawClaims = Array.from(bySession.values());

  // Enforce unique names ignoring case: only the earliest claim keeps the display slot
  const winnersByLower = new Map<string, LobbyPlayer>();
  for (const claim of rawClaims) {
    const current = winnersByLower.get(claim.usernameLower);
    if (!current || compareClaimPriority(claim, current) < 0) {
      winnersByLower.set(claim.usernameLower, claim);
    }
  }

  const players = Array.from(winnersByLower.values()).sort((a, b) => {
    if (a.status !== b.status) return a.status === 'free' ? -1 : 1;
    return a.username.localeCompare(b.username, undefined, { sensitivity: 'base' });
  });

  return { rawClaims, players };
}

export function loadOnlineSession(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof sessionStorage !== 'undefined'
    ? sessionStorage
    : null,
): PersistedOnlineSession {
  const createFresh = (): PersistedOnlineSession => ({
    version: 1,
    mode: 'computer',
    sessionId: generateRandomId(),
    username: null,
    claimedAt: null,
    activeGame: null,
  });

  if (!storage) return createFresh();

  try {
    const raw = storage.getItem(ONLINE_SESSION_STORAGE_KEY);
    if (!raw) {
      const fresh = createFresh();
      storage.setItem(ONLINE_SESSION_STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<PersistedOnlineSession> | null;
    if (!parsed || parsed.version !== 1) {
      const fresh = createFresh();
      storage.setItem(ONLINE_SESSION_STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    const sessionId =
      typeof parsed.sessionId === 'string' && parsed.sessionId.trim()
        ? parsed.sessionId.trim()
        : generateRandomId();
    const mode: PlayMode = parsed.mode === 'online' ? 'online' : 'computer';
    const username =
      typeof parsed.username === 'string' && USERNAME_REGEX.test(parsed.username.trim())
        ? parsed.username.trim()
        : null;
    const claimedAt =
      username && typeof parsed.claimedAt === 'number' && Number.isFinite(parsed.claimedAt)
        ? parsed.claimedAt
        : null;

    let activeGame: PersistedOnlineGame | null = null;
    if (parsed.activeGame && typeof parsed.activeGame === 'object') {
      const g = parsed.activeGame as Partial<PersistedOnlineGame>;
      if (
        typeof g.gameId === 'string' &&
        g.gameId &&
        (g.playerColor === 'w' || g.playerColor === 'b') &&
        typeof g.opponentSessionId === 'string' &&
        g.opponentSessionId &&
        typeof g.opponentUsername === 'string' &&
        g.opponentUsername
      ) {
        activeGame = {
          gameId: g.gameId,
          playerColor: g.playerColor,
          opponentSessionId: g.opponentSessionId,
          opponentUsername: g.opponentUsername,
          pgn: typeof g.pgn === 'string' ? g.pgn : '',
          fen: typeof g.fen === 'string' ? g.fen : '',
          plyCount: typeof g.plyCount === 'number' && Number.isFinite(g.plyCount) ? g.plyCount : 0,
          resignedBy: g.resignedBy === 'w' || g.resignedBy === 'b' ? g.resignedBy : null,
          drawAgreed: Boolean(g.drawAgreed),
          abandonedWinner:
            g.abandonedWinner === 'w' || g.abandonedWinner === 'b' ? g.abandonedWinner : null,
          timedOutBy: g.timedOutBy === 'w' || g.timedOutBy === 'b' ? g.timedOutBy : null,
          timeoutDraw: Boolean(g.timeoutDraw),
          whiteMs:
            typeof g.whiteMs === 'number' && Number.isFinite(g.whiteMs)
              ? clampClockMs(g.whiteMs)
              : CHESS_CLOCK_INITIAL_MS,
          blackMs:
            typeof g.blackMs === 'number' && Number.isFinite(g.blackMs)
              ? clampClockMs(g.blackMs)
              : CHESS_CLOCK_INITIAL_MS,
          lastMoveAt:
            typeof g.lastMoveAt === 'number' && Number.isFinite(g.lastMoveAt)
              ? g.lastMoveAt
              : null,
        };
      }
    }

    return {
      version: 1,
      mode,
      sessionId,
      username,
      claimedAt,
      activeGame,
    };
  } catch {
    return createFresh();
  }
}

export function saveOnlineSession(
  session: PersistedOnlineSession,
  storage: Pick<Storage, 'setItem'> | null = typeof sessionStorage !== 'undefined'
    ? sessionStorage
    : null,
): void {
  if (!storage) return;
  try {
    storage.setItem(ONLINE_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    /* sessionStorage may be unavailable in restricted contexts */
  }
}

const SQUARE_REGEX = /^[a-h][1-8]$/;
const PROMO_SET = new Set<string>(['q', 'r', 'b', 'n']);

export function parseMoveBroadcast(raw: unknown): MoveBroadcastPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.gameId !== 'string' ||
    !r.gameId ||
    typeof r.senderSessionId !== 'string' ||
    !r.senderSessionId ||
    typeof r.moveNumber !== 'number' ||
    !Number.isInteger(r.moveNumber) ||
    r.moveNumber < 1 ||
    typeof r.from !== 'string' ||
    !SQUARE_REGEX.test(r.from) ||
    typeof r.to !== 'string' ||
    !SQUARE_REGEX.test(r.to)
  ) {
    return null;
  }
  const promotion =
    typeof r.promotion === 'string' && PROMO_SET.has(r.promotion)
      ? (r.promotion as PromotionPiece)
      : undefined;
  return {
    gameId: r.gameId,
    senderSessionId: r.senderSessionId,
    moveNumber: r.moveNumber,
    from: r.from as Square,
    to: r.to as Square,
    promotion,
    pgn: typeof r.pgn === 'string' ? r.pgn : '',
    fen: typeof r.fen === 'string' ? r.fen : '',
    whiteMs:
      typeof r.whiteMs === 'number' && Number.isFinite(r.whiteMs)
        ? clampClockMs(r.whiteMs)
        : undefined,
    blackMs:
      typeof r.blackMs === 'number' && Number.isFinite(r.blackMs)
        ? clampClockMs(r.blackMs)
        : undefined,
    lastMoveAt:
      r.lastMoveAt === null
        ? null
        : typeof r.lastMoveAt === 'number' && Number.isFinite(r.lastMoveAt)
          ? r.lastMoveAt
          : undefined,
  };
}

export function parseStateSyncBroadcast(raw: unknown): StateSyncPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.gameId !== 'string' ||
    !r.gameId ||
    typeof r.senderSessionId !== 'string' ||
    !r.senderSessionId ||
    typeof r.pgn !== 'string' ||
    typeof r.plyCount !== 'number' ||
    !Number.isInteger(r.plyCount) ||
    r.plyCount < 0
  ) {
    return null;
  }
  const toColorOrNull = (v: unknown): PieceColor | null =>
    v === 'w' || v === 'b' ? v : null;
  return {
    gameId: r.gameId,
    senderSessionId: r.senderSessionId,
    pgn: r.pgn,
    fen: typeof r.fen === 'string' ? r.fen : '',
    plyCount: r.plyCount,
    resignedBy: toColorOrNull(r.resignedBy),
    drawAgreed: Boolean(r.drawAgreed),
    abandonedWinner: toColorOrNull(r.abandonedWinner),
    timedOutBy: toColorOrNull(r.timedOutBy),
    timeoutDraw: Boolean(r.timeoutDraw),
    whiteMs:
      typeof r.whiteMs === 'number' && Number.isFinite(r.whiteMs)
        ? clampClockMs(r.whiteMs)
        : undefined,
    blackMs:
      typeof r.blackMs === 'number' && Number.isFinite(r.blackMs)
        ? clampClockMs(r.blackMs)
        : undefined,
    lastMoveAt:
      r.lastMoveAt === null
        ? null
        : typeof r.lastMoveAt === 'number' && Number.isFinite(r.lastMoveAt)
          ? r.lastMoveAt
          : undefined,
    pendingDrawOfferBy: toColorOrNull(r.pendingDrawOfferBy),
    rematchOfferBy: toColorOrNull(r.rematchOfferBy),
    rematchGameId: typeof r.rematchGameId === 'string' && r.rematchGameId ? r.rematchGameId : null,
    rematchWhiteSessionId:
      typeof r.rematchWhiteSessionId === 'string' && r.rematchWhiteSessionId
        ? r.rematchWhiteSessionId
        : null,
  };
}

export function parseTimeoutBroadcast(raw: unknown): TimeoutBroadcastPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.gameId !== 'string' ||
    !r.gameId ||
    typeof r.senderSessionId !== 'string' ||
    !r.senderSessionId ||
    (r.timedOutColor !== 'w' && r.timedOutColor !== 'b')
  ) {
    return null;
  }
  return {
    gameId: r.gameId,
    senderSessionId: r.senderSessionId,
    timedOutColor: r.timedOutColor,
    whiteMs:
      typeof r.whiteMs === 'number' && Number.isFinite(r.whiteMs)
        ? clampClockMs(r.whiteMs)
        : undefined,
    blackMs:
      typeof r.blackMs === 'number' && Number.isFinite(r.blackMs)
        ? clampClockMs(r.blackMs)
        : undefined,
    at: typeof r.at === 'number' && Number.isFinite(r.at) ? r.at : undefined,
  };
}

export function parseChallengeOffer(raw: unknown): ChallengeOffer | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.challengeId !== 'string' ||
    !r.challengeId ||
    typeof r.gameId !== 'string' ||
    !r.gameId ||
    typeof r.fromSessionId !== 'string' ||
    !r.fromSessionId ||
    typeof r.fromUsername !== 'string' ||
    !r.fromUsername ||
    typeof r.toSessionId !== 'string' ||
    !r.toSessionId ||
    typeof r.toUsername !== 'string' ||
    typeof r.expiresAt !== 'number' ||
    !Number.isFinite(r.expiresAt)
  ) {
    return null;
  }
  const pref: ColorPreference =
    r.challengerColorPref === 'w' || r.challengerColorPref === 'b' || r.challengerColorPref === 'random'
      ? r.challengerColorPref
      : 'random';
  const resolved: PieceColor = r.resolvedChallengerColor === 'b' ? 'b' : 'w';
  return {
    challengeId: r.challengeId,
    gameId: r.gameId,
    fromSessionId: r.fromSessionId,
    fromUsername: r.fromUsername,
    toSessionId: r.toSessionId,
    toUsername: r.toUsername,
    challengerColorPref: pref,
    resolvedChallengerColor: resolved,
    expiresAt: r.expiresAt,
  };
}

export function parseChallengeAccept(raw: unknown): ChallengeAcceptPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.challengeId !== 'string' ||
    !r.challengeId ||
    typeof r.gameId !== 'string' ||
    !r.gameId ||
    typeof r.fromSessionId !== 'string' ||
    !r.fromSessionId ||
    typeof r.toSessionId !== 'string' ||
    !r.toSessionId ||
    typeof r.whiteSessionId !== 'string' ||
    !r.whiteSessionId ||
    typeof r.blackSessionId !== 'string' ||
    !r.blackSessionId ||
    typeof r.whiteUsername !== 'string' ||
    typeof r.blackUsername !== 'string'
  ) {
    return null;
  }
  return {
    challengeId: r.challengeId,
    gameId: r.gameId,
    fromSessionId: r.fromSessionId,
    toSessionId: r.toSessionId,
    whiteSessionId: r.whiteSessionId,
    blackSessionId: r.blackSessionId,
    whiteUsername: r.whiteUsername,
    blackUsername: r.blackUsername,
  };
}

export function parseChallengeReply(raw: unknown): ChallengeReplyPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.challengeId !== 'string' ||
    !r.challengeId ||
    typeof r.fromSessionId !== 'string' ||
    !r.fromSessionId ||
    typeof r.toSessionId !== 'string' ||
    !r.toSessionId
  ) {
    return null;
  }
  const reason =
    r.reason === 'declined' || r.reason === 'busy' || r.reason === 'cancelled'
      ? r.reason
      : undefined;
  return {
    challengeId: r.challengeId,
    fromSessionId: r.fromSessionId,
    toSessionId: r.toSessionId,
    reason,
  };
}
