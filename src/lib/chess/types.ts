import type { Square } from 'chess.js';

export type { Square };

export type PieceColor = 'w' | 'b';
export type PieceSymbol = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type ColorPreference = 'w' | 'b' | 'random';

export interface ChessMoveInput {
  from: Square;
  to: Square;
  promotion?: PromotionPiece;
}

export interface ChessMoveRecord {
  from: Square;
  to: Square;
  san: string;
  color: PieceColor;
  piece: PieceSymbol;
  captured?: PieceSymbol;
  promotion?: PromotionPiece;
  flags: string;
  capturedSquare?: Square;
  castleRook?: {
    from: Square;
    to: Square;
  };
}

export interface BoardPiece {
  square: Square;
  type: PieceSymbol;
  color: PieceColor;
}

export interface LegalTarget {
  to: Square;
  isCapture: boolean;
  isPromotion: boolean;
  isEnPassant: boolean;
  isCastle: boolean;
  castleSide?: 'k' | 'q';
}

export interface MovePair {
  moveNumber: number;
  white?: string;
  black?: string;
}

export interface CapturedSummary {
  /** Pieces captured by White (so Black's lost pieces), sorted high-to-low value */
  byWhite: PieceSymbol[];
  /** Pieces captured by Black (so White's lost pieces), sorted high-to-low value */
  byBlack: PieceSymbol[];
  /** Positive if White is ahead in material, negative if Black is ahead */
  advantageWhite: number;
}

export type DrawReason =
  | 'repetition'
  | 'insufficient'
  | 'fifty-moves'
  | 'stalemate'
  | 'agreement'
  | 'draw';

export type GameOutcome =
  | { status: 'playing' }
  | { status: 'checkmate'; winner: PieceColor }
  | { status: 'stalemate' }
  | { status: 'draw'; reason: DrawReason }
  | { status: 'resigned'; winner: PieceColor; loser: PieceColor }
  | { status: 'abandoned'; winner: PieceColor; loser: PieceColor }
  | { status: 'timeout'; winner: PieceColor; loser: PieceColor };

export interface ChessSnapshot {
  fen: string;
  turn: PieceColor;
  playerColor: PieceColor;
  colorPreference: ColorPreference;
  difficulty: Difficulty;
  pieces: BoardPiece[];
  history: ChessMoveRecord[];
  movePairs: MovePair[];
  captured: CapturedSummary;
  lastMove: { from: Square; to: Square } | null;
  checkedKingSquare: Square | null;
  inCheck: boolean;
  outcome: GameOutcome;
  canUndo: boolean;
  canResign: boolean;
  isPlayerTurn: boolean;
  plyCount: number;
}

export interface PersistedChessState {
  version: 1;
  pgn: string;
  fen: string;
  playerColor: PieceColor;
  colorPreference: ColorPreference;
  difficulty: Difficulty;
  resignedBy: PieceColor | null;
}

/**
 * Decoupled opponent interface so local Web Worker AI and future
 * online multiplayer adapters can be swapped without changing game state logic.
 */
export interface OpponentAdapter {
  requestMove(request: { fen: string; difficulty: Difficulty }): Promise<ChessMoveInput | null>;
  cancelPending(): void;
  dispose(): void;
}
