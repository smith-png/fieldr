import { Chess, type Move, type Square } from 'chess.js';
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

function computeOutcome(chess: Chess, resignedBy: PieceColor | null): GameOutcome {
  if (resignedBy) {
    const winner: PieceColor = resignedBy === 'w' ? 'b' : 'w';
    return { status: 'resigned', winner, loser: resignedBy };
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

export function formatOutcomeMessage(outcome: GameOutcome, playerColor: PieceColor): string {
  switch (outcome.status) {
    case 'playing':
      return '';
    case 'checkmate':
      return outcome.winner === playerColor
        ? 'Checkmate. You win.'
        : 'Checkmate. Computer wins.';
    case 'stalemate':
      return 'Stalemate. Draw.';
    case 'draw': {
      switch (outcome.reason) {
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
        ? 'You resigned. Computer wins.'
        : 'Computer resigned. You win.';
  }
}

export class ChessGameState {
  private chess: Chess;
  private playerColor: PieceColor;
  private colorPreference: ColorPreference;
  private difficulty: Difficulty;
  private resignedBy: PieceColor | null = null;
  private listeners = new Set<() => void>();
  private snapshot: ChessSnapshot;

  constructor(initial?: {
    playerColor?: PieceColor;
    colorPreference?: ColorPreference;
    difficulty?: Difficulty;
    fen?: string;
    pgn?: string;
    resignedBy?: PieceColor | null;
  }) {
    this.chess = new Chess();
    this.colorPreference = initial?.colorPreference ?? 'w';
    this.playerColor = initial?.playerColor ?? resolvePlayerColor(this.colorPreference);
    this.difficulty = initial?.difficulty ?? 'medium';
    this.resignedBy = initial?.resignedBy ?? null;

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
    const outcome = computeOutcome(this.chess, this.resignedBy);
    const plyCount = history.length;

    // Player can undo if they have made at least one move and haven't resigned.
    // If player is White, any plyCount >= 1 means White has moved.
    // If player is Black, Black has only moved once plyCount >= 2.
    const playerHasMoved = this.playerColor === 'w' ? plyCount >= 1 : plyCount >= 2;
    const canUndo = !this.resignedBy && playerHasMoved;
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
      byTo.set(m.to, {
        to: m.to,
        isCapture: Boolean(m.captured) || m.flags.includes('e'),
        isPromotion: Boolean(m.promotion),
        isEnPassant: m.flags.includes('e'),
        isCastle: m.flags.includes('k') || m.flags.includes('q'),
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

  /**
   * Takes back the player's last move and any computer reply that followed it.
   * Returns how many half-moves (plies) were undone.
   */
  undoPlayerTurn(): number {
    if (!this.snapshot.canUndo) return 0;
    let undone = 0;

    // If it's currently the player's turn (or game ended right after opponent's move),
    // the opponent moved last (if plyCount > 0 and last move was opponent's).
    const history = this.chess.history({ verbose: true });
    if (history.length === 0) return 0;

    const lastColor = history[history.length - 1].color;
    if (lastColor !== this.playerColor) {
      if (this.chess.undo()) undone++;
    }
    // Now undo the player's move itself
    const nextHist = this.chess.history({ verbose: true });
    if (nextHist.length > 0 && nextHist[nextHist.length - 1].color === this.playerColor) {
      if (this.chess.undo()) undone++;
    }

    if (undone > 0) {
      this.resignedBy = null;
      this.emit();
    }
    return undone;
  }

  resign(): boolean {
    if (this.snapshot.outcome.status !== 'playing') return false;
    this.resignedBy = this.playerColor;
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
    this.colorPreference = pref;
    this.playerColor = resolvePlayerColor(pref);
    this.difficulty = diff;
    this.resignedBy = null;
    this.chess = new Chess();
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
