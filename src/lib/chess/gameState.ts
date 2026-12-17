import { Chess, type Move, type Square } from 'chess.js';
import { hasOnlyKing } from './clock';
import type {
  BoardPiece,
  CapturedSummary,
  ChessMoveInput,
  ChessMoveRecord,
  ChessSnapshot,
  ColorPreference,
  Difficulty,
  GameOutcome,
  LegalTarget,
  MovePair,
  PersistedChessState,
  PieceColor,
  PieceSymbol,
  PromotionPiece,
} from './types';

export const CHESS_STORAGE_KEY = 'fieldr-chess-v1';

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const CAPTURE_SORT_ORDER: Record<PieceSymbol, number> = {
  q: 5,
  r: 4,
  b: 3,
  n: 2,
  p: 1,
  k: 0,
};

const STARTING_COUNTS: Record<Exclude<PieceSymbol, 'k'>, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
};

export function resolvePlayerColor(pref: ColorPreference, randomFn: () => number = Math.random): PieceColor {
  if (pref === 'w' || pref === 'b') return pref;
  return randomFn() < 0.5 ? 'w' : 'b';
}

function toMoveRecord(m: Move): ChessMoveRecord {
  const isEp = m.flags.includes('e');
  const capturedSquare: Square | undefined = m.captured
    ? isEp
      ? (`${m.to[0]}${m.from[1]}` as Square)
      : m.to
    : undefined;

  let castleRook: { from: Square; to: Square } | undefined;
  if (m.flags.includes('k')) {
    const rank = m.color === 'w' ? '1' : '8';
    castleRook = { from: `h${rank}` as Square, to: `f${rank}` as Square };
  } else if (m.flags.includes('q')) {
    const rank = m.color === 'w' ? '1' : '8';
    castleRook = { from: `a${rank}` as Square, to: `d${rank}` as Square };
  }

  return {
    from: m.from,
    to: m.to,
    san: m.san,
    color: m.color,
    piece: m.piece,
    captured: m.captured,
    promotion: m.promotion as PromotionPiece | undefined,
    flags: m.flags,
    capturedSquare,
    castleRook,
  };
}

export function computeCapturedFromBoard(chess: Chess): CapturedSummary {
  const remainingW: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  const remainingB: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };

  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell) continue;
      if (cell.color === 'w') remainingW[cell.type]++;
      else remainingB[cell.type]++;
    }
  }

  const byWhite: PieceSymbol[] = [];
  const byBlack: PieceSymbol[] = [];

  for (const type of ['q', 'r', 'b', 'n', 'p'] as const) {
    const missingB = Math.max(0, STARTING_COUNTS[type] - remainingB[type]);
    for (let i = 0; i < missingB; i++) byWhite.push(type);

    const missingW = Math.max(0, STARTING_COUNTS[type] - remainingW[type]);
    for (let i = 0; i < missingW; i++) byBlack.push(type);
  }

  // Note: if promotions occurred, remaining count could exceed starting count; clamp at 0 above.
  // Compute material difference directly from actual pieces on the board so promotions count accurately.
  let materialW = 0;
  let materialB = 0;
  for (const type of ['q', 'r', 'b', 'n', 'p'] as const) {
    materialW += remainingW[type] * PIECE_VALUES[type];
    materialB += remainingB[type] * PIECE_VALUES[type];
  }

  byWhite.sort((a, b) => CAPTURE_SORT_ORDER[b] - CAPTURE_SORT_ORDER[a]);
  byBlack.sort((a, b) => CAPTURE_SORT_ORDER[b] - CAPTURE_SORT_ORDER[a]);

  return {
    byWhite,
    byBlack,
    advantageWhite: materialW - materialB,
  };
}

function buildMovePairs(history: ChessMoveRecord[]): MovePair[] {
  const pairs: MovePair[] = [];
  for (let i = 0; i < history.length; i += 2) {
    pairs.push({
      moveNumber: Math.floor(i / 2) + 1,
      white: history[i]?.san,
      black: history[i + 1]?.san,
    });
  }
  return pairs;
}

function findKingSquare(chess: Chess, color: PieceColor): Square | null {
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (cell && cell.type === 'k' && cell.color === color) {
        return cell.square;
      }
    }
  }
  return null;
}

function computeOutcome(
  chess: Chess,
  resignedBy: PieceColor | null,
  drawAgreed: boolean,
  abandonedWinner: PieceColor | null,
  timedOutBy: PieceColor | null,
  timeoutDraw: boolean,
): GameOutcome {
  if (abandonedWinner) {
    const loser: PieceColor = abandonedWinner === 'w' ? 'b' : 'w';
    return { status: 'abandoned', winner: abandonedWinner, loser };
  }
  if (resignedBy) {
    const winner: PieceColor = resignedBy === 'w' ? 'b' : 'w';
    return { status: 'resigned', winner, loser: resignedBy };
  }
  if (drawAgreed) {
    return { status: 'draw', reason: 'agreement' };
  }
  if (timeoutDraw) {
    return { status: 'draw', reason: 'insufficient' };
  }
  if (timedOutBy) {
    const winner: PieceColor = timedOutBy === 'w' ? 'b' : 'w';
    return { status: 'timeout', winner, loser: timedOutBy };
  }
  if (chess.isCheckmate()) {
    const winner: PieceColor = chess.turn() === 'w' ? 'b' : 'w';
    return { status: 'checkmate', winner };
  }
  if (chess.isStalemate()) {
    return { status: 'stalemate' };
  }
  if (chess.isDraw()) {
    if (chess.isThreefoldRepetition()) return { status: 'draw', reason: 'repetition' };
    if (chess.isInsufficientMaterial()) return { status: 'draw', reason: 'insufficient' };
    if (chess.isDrawByFiftyMoves()) return { status: 'draw', reason: 'fifty-moves' };
    return { status: 'draw', reason: 'draw' };
  }
  return { status: 'playing' };
}

export function formatOutcomeMessage(
  outcome: GameOutcome,
  playerColor: PieceColor,
  opponentLabel = 'Computer',
): string {
  switch (outcome.status) {
    case 'playing':
      return '';
    case 'checkmate':
      return outcome.winner === playerColor
        ? 'Checkmate. You win.'
        : `Checkmate. ${opponentLabel} wins.`;
    case 'stalemate':
      return 'Stalemate. Draw.';
    case 'draw': {
      switch (outcome.reason) {
        case 'agreement':
          return 'Draw by agreement.';
        case 'repetition':
          return 'Draw by threefold repetition.';
        case 'insufficient':
          return 'Draw by insufficient material.';
        case 'fifty-moves':
          return 'Draw by fifty-move rule.';
        default:
          return 'Game drawn.';
      }
    }
    case 'resigned':
      return outcome.loser === playerColor
        ? `You resigned. ${opponentLabel} wins.`
        : `${opponentLabel} resigned. You win.`;
    case 'abandoned':
      return outcome.winner === playerColor
        ? `${opponentLabel} disconnected. You win.`
        : `You disconnected. ${opponentLabel} wins.`;
    case 'timeout':
      return outcome.loser === 'w'
        ? 'White ran out of time. Black wins.'
        : 'Black ran out of time. White wins.';
  }
}

export class ChessGameState {
  private chess: Chess;
  private playerColor: PieceColor;
  private colorPreference: ColorPreference;
  private difficulty: Difficulty;
  private onlineMode = false;
  private resignedBy: PieceColor | null = null;
  private drawAgreed = false;
  private abandonedWinner: PieceColor | null = null;
  private timedOutBy: PieceColor | null = null;
  private timeoutDraw = false;
  private listeners = new Set<() => void>();
  private snapshot: ChessSnapshot;

  constructor(initial?: {
    playerColor?: PieceColor;
    colorPreference?: ColorPreference;
    difficulty?: Difficulty;
    onlineMode?: boolean;
    fen?: string;
    pgn?: string;
    resignedBy?: PieceColor | null;
    drawAgreed?: boolean;
    abandonedWinner?: PieceColor | null;
    timedOutBy?: PieceColor | null;
    timeoutDraw?: boolean;
  }) {
    this.chess = new Chess();
    this.colorPreference = initial?.colorPreference ?? 'w';
    this.playerColor = initial?.playerColor ?? resolvePlayerColor(this.colorPreference);
    this.difficulty = initial?.difficulty ?? 'medium';
    this.onlineMode = Boolean(initial?.onlineMode);
    this.resignedBy = initial?.resignedBy ?? null;
    this.drawAgreed = Boolean(initial?.drawAgreed);
    this.abandonedWinner = initial?.abandonedWinner ?? null;
    this.timedOutBy = initial?.timedOutBy ?? null;
    this.timeoutDraw = Boolean(initial?.timeoutDraw);

    if (initial?.pgn) {
      try {
        this.chess.loadPgn(initial.pgn);
      } catch {
        if (initial.fen) {
          this.chess.load(initial.fen);
        }
      }
    } else if (initial?.fen) {
      this.chess.load(initial.fen);
    }

    this.snapshot = this.buildSnapshot();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): ChessSnapshot => this.snapshot;

  private emit() {
    this.snapshot = this.buildSnapshot();
    for (const l of this.listeners) l();
  }

  private buildSnapshot(): ChessSnapshot {
    const pieces: BoardPiece[] = [];
    for (const row of this.chess.board()) {
      for (const cell of row) {
        if (cell) {
          pieces.push({ square: cell.square, type: cell.type, color: cell.color });
        }
      }
    }

    const verboseHistory = this.chess.history({ verbose: true });
    const history = verboseHistory.map(toMoveRecord);
    const last = history.length > 0 ? history[history.length - 1] : null;
    const turn = this.chess.turn();
    const inCheck = this.chess.isCheck();
    const outcome = computeOutcome(
      this.chess,
      this.resignedBy,
      this.drawAgreed,
      this.abandonedWinner,
      this.timedOutBy,
      this.timeoutDraw,
    );
    const plyCount = history.length;

    // Player can undo in offline play if they have made at least one move and haven't resigned.
    // Undo is disabled completely in online mode.
    const playerHasMoved = this.playerColor === 'w' ? plyCount >= 1 : plyCount >= 2;
    const canUndo =
      !this.onlineMode &&
      !this.resignedBy &&
      !this.drawAgreed &&
      !this.abandonedWinner &&
      !this.timedOutBy &&
      !this.timeoutDraw &&
      playerHasMoved;
    const canResign = outcome.status === 'playing';

    return {
      fen: this.chess.fen(),
      turn,
      playerColor: this.playerColor,
      colorPreference: this.colorPreference,
      difficulty: this.difficulty,
      pieces,
      history,
      movePairs: buildMovePairs(history),
      captured: computeCapturedFromBoard(this.chess),
      lastMove: last ? { from: last.from, to: last.to } : null,
      checkedKingSquare: inCheck ? findKingSquare(this.chess, turn) : null,
      inCheck,
      outcome,
      canUndo,
      canResign,
      isPlayerTurn: outcome.status === 'playing' && turn === this.playerColor,
      plyCount,
    };
  }

  getLegalTargets(from: Square): LegalTarget[] {
    if (this.snapshot.outcome.status !== 'playing') return [];
    const moves = this.chess.moves({ square: from, verbose: true });
    const byTo = new Map<Square, LegalTarget>();

    for (const m of moves) {
      const existing = byTo.get(m.to);
      if (existing) {
        if (m.promotion) existing.isPromotion = true;
        continue;
      }
      const castleSide: 'k' | 'q' | undefined = m.flags.includes('k')
        ? 'k'
        : m.flags.includes('q')
          ? 'q'
          : undefined;
      byTo.set(m.to, {
        to: m.to,
        isCapture: Boolean(m.captured) || m.flags.includes('e'),
        isPromotion: Boolean(m.promotion),
        isEnPassant: m.flags.includes('e'),
        isCastle: Boolean(castleSide),
        castleSide,
      });
    }

    return Array.from(byTo.values());
  }

  isPromotionMove(from: Square, to: Square): boolean {
    if (this.snapshot.outcome.status !== 'playing') return false;
    const moves = this.chess.moves({ square: from, verbose: true });
    return moves.some((m) => m.to === to && Boolean(m.promotion));
  }

  makeMove(input: ChessMoveInput): ChessMoveRecord | null {
    if (this.snapshot.outcome.status !== 'playing') return null;
    try {
      const moved = this.chess.move({
        from: input.from,
        to: input.to,
        promotion: input.promotion,
      });
      if (!moved) return null;
      const record = toMoveRecord(moved);
      this.emit();
      return record;
    } catch {
      return null;
    }
  }

  getPgn(): string {
    return this.chess.pgn();
  }

  setOnlineMode(online: boolean): void {
    if (this.onlineMode === online) return;
    this.onlineMode = online;
    this.emit();
  }

  /**
   * Validates and applies a move received from a remote online opponent.
   * Checks turn ownership, monotonic 1-based ply numbering, and chess.js legality.
   */
  applyRemoteMove(
    input: ChessMoveInput & { moveNumber?: number; senderColor?: PieceColor },
  ):
    | { ok: true; record: ChessMoveRecord }
    | { ok: false; reason: 'already-ended' | 'wrong-turn' | 'duplicate-ply' | 'gap-ply' | 'illegal' } {
    if (this.snapshot.outcome.status !== 'playing') {
      return { ok: false, reason: 'already-ended' };
    }

    const expectedOpponentColor: PieceColor = this.playerColor === 'w' ? 'b' : 'w';
    if (this.chess.turn() !== expectedOpponentColor) {
      return { ok: false, reason: 'wrong-turn' };
    }
    if (input.senderColor && input.senderColor !== expectedOpponentColor) {
      return { ok: false, reason: 'wrong-turn' };
    }

    const currentPly = this.snapshot.plyCount;
    if (typeof input.moveNumber === 'number') {
      if (input.moveNumber <= currentPly) {
        return { ok: false, reason: 'duplicate-ply' };
      }
      if (input.moveNumber > currentPly + 1) {
        return { ok: false, reason: 'gap-ply' };
      }
    }

    try {
      const moved = this.chess.move({
        from: input.from,
        to: input.to,
        promotion: input.promotion,
      });
      if (!moved) return { ok: false, reason: 'illegal' };
      const record = toMoveRecord(moved);
      this.emit();
      return { ok: true, record };
    } catch {
      return { ok: false, reason: 'illegal' };
    }
  }

  /**
   * Reconciles local board state from a full PGN received after reconnect/refresh.
   * Only adopts remote PGN if every move is valid per chess.js and extends our existing move prefix.
   */
  reconcileFromRemotePgn(
    remotePgn: string,
    terminal?: {
      resignedBy?: PieceColor | null;
      drawAgreed?: boolean;
      abandonedWinner?: PieceColor | null;
      timedOutBy?: PieceColor | null;
      timeoutDraw?: boolean;
    },
  ): { updated: boolean; valid: boolean; reason?: string } {
    const candidate = new Chess();
    try {
      if (remotePgn.trim().length > 0) {
        candidate.loadPgn(remotePgn);
      }
    } catch {
      return { updated: false, valid: false, reason: 'invalid-pgn' };
    }

    const localHist = this.chess.history({ verbose: true });
    const remoteHist = candidate.history({ verbose: true });

    // Common prefix must match move-by-move so prior moves cannot be altered
    const minLen = Math.min(localHist.length, remoteHist.length);
    for (let i = 0; i < minLen; i++) {
      if (
        localHist[i].from !== remoteHist[i].from ||
        localHist[i].to !== remoteHist[i].to ||
        localHist[i].promotion !== remoteHist[i].promotion
      ) {
        return { updated: false, valid: false, reason: 'history-mismatch' };
      }
    }

    let changed = false;
    if (remoteHist.length > localHist.length) {
      this.chess = candidate;
      changed = true;
    }

    if (terminal) {
      if (terminal.resignedBy && !this.resignedBy) {
        this.resignedBy = terminal.resignedBy;
        changed = true;
      }
      if (terminal.drawAgreed && !this.drawAgreed) {
        this.drawAgreed = true;
        changed = true;
      }
      if (terminal.abandonedWinner && !this.abandonedWinner) {
        this.abandonedWinner = terminal.abandonedWinner;
        changed = true;
      }
      if (terminal.timeoutDraw && !this.timeoutDraw) {
        this.timeoutDraw = true;
        changed = true;
      }
      if (terminal.timedOutBy && !this.timedOutBy) {
        this.timedOutBy = terminal.timedOutBy;
        if (terminal.timeoutDraw === undefined) {
          const winner: PieceColor = terminal.timedOutBy === 'w' ? 'b' : 'w';
          const piecesAfter: BoardPiece[] = [];
          for (const row of this.chess.board()) {
            for (const cell of row) {
              if (cell) piecesAfter.push({ square: cell.square, type: cell.type, color: cell.color });
            }
          }
          this.timeoutDraw = hasOnlyKing(piecesAfter, winner);
        }
        changed = true;
      }
    }

    if (changed) {
      this.emit();
    }
    return { updated: changed, valid: true };
  }

  /**
   * Takes back the player's last move and any computer reply that followed it.
   * Returns how many half-moves (plies) were undone.
   */
  undoPlayerTurn(): number {
    if (!this.snapshot.canUndo || this.onlineMode) return 0;
    let undone = 0;

    const history = this.chess.history({ verbose: true });
    if (history.length === 0) return 0;

    const lastColor = history[history.length - 1].color;
    if (lastColor !== this.playerColor) {
      if (this.chess.undo()) undone++;
    }
    const nextHist = this.chess.history({ verbose: true });
    if (nextHist.length > 0 && nextHist[nextHist.length - 1].color === this.playerColor) {
      if (this.chess.undo()) undone++;
    }

    if (undone > 0) {
      this.resignedBy = null;
      this.drawAgreed = false;
      this.abandonedWinner = null;
      this.timedOutBy = null;
      this.timeoutDraw = false;
      this.emit();
    }
    return undone;
  }

  resign(byColor: PieceColor = this.playerColor): boolean {
    if (this.snapshot.outcome.status !== 'playing') return false;
    this.resignedBy = byColor;
    this.emit();
    return true;
  }

  acceptDraw(): boolean {
    if (this.snapshot.outcome.status !== 'playing') return false;
    this.drawAgreed = true;
    this.emit();
    return true;
  }

  claimAbandonment(winner: PieceColor): boolean {
    if (this.snapshot.outcome.status !== 'playing') return false;
    this.abandonedWinner = winner;
    this.emit();
    return true;
  }

  /**
   * Ends the game when `loser` runs out of time.
   * If the opposing side has only a king remaining (insufficient material to checkmate),
   * the game ends in a draw instead.
   */
  applyTimeout(loser: PieceColor): boolean {
    if (this.snapshot.outcome.status !== 'playing') return false;
    const winner: PieceColor = loser === 'w' ? 'b' : 'w';
    this.timedOutBy = loser;
    this.timeoutDraw = hasOnlyKing(this.snapshot.pieces, winner);
    this.emit();
    return true;
  }

  setDifficulty(difficulty: Difficulty): void {
    if (this.difficulty === difficulty) return;
    this.difficulty = difficulty;
    this.emit();
  }

  newGame(options?: { colorPreference?: ColorPreference; difficulty?: Difficulty }): void {
    const pref = options?.colorPreference ?? this.colorPreference;
    const diff = options?.difficulty ?? this.difficulty;
    this.onlineMode = false;
    this.colorPreference = pref;
    this.playerColor = resolvePlayerColor(pref);
    this.difficulty = diff;
    this.resignedBy = null;
    this.drawAgreed = false;
    this.abandonedWinner = null;
    this.timedOutBy = null;
    this.timeoutDraw = false;
    this.chess = new Chess();
    this.emit();
  }

  resetForOnlineMatch(options: {
    playerColor: PieceColor;
    colorPreference?: ColorPreference;
    pgn?: string;
    fen?: string;
    resignedBy?: PieceColor | null;
    drawAgreed?: boolean;
    abandonedWinner?: PieceColor | null;
    timedOutBy?: PieceColor | null;
    timeoutDraw?: boolean;
  }): void {
    this.onlineMode = true;
    this.colorPreference = options.colorPreference ?? options.playerColor;
    this.playerColor = options.playerColor;
    this.resignedBy = options.resignedBy ?? null;
    this.drawAgreed = Boolean(options.drawAgreed);
    this.abandonedWinner = options.abandonedWinner ?? null;
    this.timedOutBy = options.timedOutBy ?? null;
    this.timeoutDraw = Boolean(options.timeoutDraw);
    this.chess = new Chess();
    if (options.pgn) {
      try {
        this.chess.loadPgn(options.pgn);
      } catch {
        if (options.fen) {
          this.chess.load(options.fen);
        }
      }
    } else if (options.fen) {
      this.chess.load(options.fen);
    }
    this.emit();
  }

  toPersisted(): PersistedChessState {
    return {
      version: 1,
      pgn: this.chess.pgn(),
      fen: this.chess.fen(),
      playerColor: this.playerColor,
      colorPreference: this.colorPreference,
      difficulty: this.difficulty,
      resignedBy: this.resignedBy,
    };
  }

  static restoreFromStorage(storageKey = CHESS_STORAGE_KEY): ChessGameState {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return new ChessGameState();
      const parsed = JSON.parse(raw) as Partial<PersistedChessState> | null;
      if (!parsed || parsed.version !== 1) return new ChessGameState();

      const colorPreference: ColorPreference =
        parsed.colorPreference === 'w' || parsed.colorPreference === 'b' || parsed.colorPreference === 'random'
          ? parsed.colorPreference
          : 'w';
      const playerColor: PieceColor =
        parsed.playerColor === 'w' || parsed.playerColor === 'b' ? parsed.playerColor : 'w';
      const difficulty: Difficulty =
        parsed.difficulty === 'easy' || parsed.difficulty === 'medium' || parsed.difficulty === 'hard'
          ? parsed.difficulty
          : 'medium';
      const resignedBy: PieceColor | null =
        parsed.resignedBy === 'w' || parsed.resignedBy === 'b' ? parsed.resignedBy : null;

      return new ChessGameState({
        pgn: typeof parsed.pgn === 'string' ? parsed.pgn : undefined,
        fen: typeof parsed.fen === 'string' ? parsed.fen : undefined,
        playerColor,
        colorPreference,
        difficulty,
        resignedBy,
      });
    } catch {
      return new ChessGameState();
    }
  }

  saveToStorage(storageKey = CHESS_STORAGE_KEY): void {
    try {
      localStorage.setItem(storageKey, JSON.stringify(this.toPersisted()));
    } catch {
      /* storage is optional */
    }
  }
}
