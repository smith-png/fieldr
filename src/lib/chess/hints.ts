import { Chess, type Square } from 'chess.js';
import type {
  BoardPiece,
  ChessMoveInput,
  ChessMoveRecord,
  GameOutcome,
  LegalTarget,
  PieceColor,
  PieceSymbol,
} from './types';

export const CHESS_HINTS_OPEN_STORAGE_KEY = 'fieldr-chess-hints-open-v1';

export type CastleUnavailableReason =
  | 'king has moved'
  | 'that rook has moved'
  | 'pieces in between'
  | 'king is in check'
  | 'king would pass through an attacked square'
  | 'king would land on an attacked square';

export interface CastleSideStatus {
  legal: boolean;
  reason?: CastleUnavailableReason;
}

export interface CastleAnalysis {
  kingside: CastleSideStatus;
  queenside: CastleSideStatus;
}

export interface ChessHintContent {
  title: string;
  lines: string[];
}

const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

const PIECE_MOVEMENT_RULES: Record<PieceSymbol, string> = {
  p: 'Pawns move forward 1 square (or 2 from their starting rank) and capture 1 square diagonally forward.',
  n: 'Knights move in an L-shape (2 squares by 1) and can jump over other pieces.',
  b: 'Bishops slide diagonally any number of unobstructed squares.',
  r: 'Rooks slide horizontally or vertically any number of unobstructed squares.',
  q: 'Queens slide any number of unobstructed squares horizontally, vertically, or diagonally.',
  k: 'Kings move 1 square in any direction onto a safe, unattacked square.',
};

const SPECIAL_MOVES_LEGEND: string[] = [
  'Castling: Move your king 2 squares toward an unmoved rook (or tap that rook) when the path is clear and unattacked.',
  'En passant: When an opponent pawn jumps 2 squares next to yours, you can capture behind it on the very next turn.',
  'Promotion: A pawn reaching the far rank must become a Queen, Rook, Bishop, or Knight.',
  'Draws: Stalemate, threefold repetition, 50 moves without pawn moves or captures, or insufficient checkmating material.',
];

export function loadHintsOpenPreference(
  storage: Pick<Storage, 'getItem'> | null = typeof localStorage !== 'undefined'
    ? localStorage
    : null,
): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(CHESS_HINTS_OPEN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveHintsOpenPreference(
  open: boolean,
  storage: Pick<Storage, 'setItem'> | null = typeof localStorage !== 'undefined'
    ? localStorage
    : null,
): void {
  if (!storage) return;
  try {
    storage.setItem(CHESS_HINTS_OPEN_STORAGE_KEY, open ? '1' : '0');
  } catch {
    /* storage is optional */
  }
}

/**
 * Formats a concise human status announcement for castling or en passant moves.
 */
export function formatSpecialMoveAnnouncement(record: ChessMoveRecord): string | null {
  if (record.flags.includes('k')) {
    return record.color === 'w' ? 'White castled kingside' : 'Black castled kingside';
  }
  if (record.flags.includes('q')) {
    return record.color === 'w' ? 'White castled queenside' : 'Black castled queenside';
  }
  if (record.flags.includes('e')) {
    return 'En passant capture';
  }
  return null;
}

/**
 * Allows castling by tapping king -> castling rook OR castling rook -> king.
 * Returns null if the pair of taps does not represent a legal castling move.
 */
export function resolveCastleByRookTap(params: {
  selectedSquare: Square;
  tappedSquare: Square;
  playerColor: PieceColor;
  pieces: readonly BoardPiece[];
  getLegalTargets: (from: Square) => LegalTarget[];
}): ChessMoveInput | null {
  const { selectedSquare, tappedSquare, playerColor, pieces, getLegalTargets } = params;
  const selectedPiece = pieces.find(
    (p) => p.square === selectedSquare && p.color === playerColor,
  );
  const tappedPiece = pieces.find(
    (p) => p.square === tappedSquare && p.color === playerColor,
  );
  if (!selectedPiece || !tappedPiece) return null;

  const rank = playerColor === 'w' ? '1' : '8';
  const expectedKingSq = `e${rank}` as Square;

  const rookToCastleSquare = (rookSq: Square): Square | null => {
    if (rookSq === `h${rank}`) return `g${rank}` as Square;
    if (rookSq === `a${rank}`) return `c${rank}` as Square;
    return null;
  };

  if (selectedPiece.type === 'k' && selectedSquare === expectedKingSq && tappedPiece.type === 'r') {
    const dest = rookToCastleSquare(tappedSquare);
    if (!dest) return null;
    const legal = getLegalTargets(selectedSquare).some((t) => t.to === dest && t.isCastle);
    return legal ? { from: selectedSquare, to: dest } : null;
  }

  if (selectedPiece.type === 'r' && tappedPiece.type === 'k' && tappedSquare === expectedKingSq) {
    const dest = rookToCastleSquare(selectedSquare);
    if (!dest) return null;
    const legal = getLegalTargets(tappedSquare).some((t) => t.to === dest && t.isCastle);
    return legal ? { from: tappedSquare, to: dest } : null;
  }

  return null;
}

/**
 * Computes exact legal status and unavailability reasons for kingside & queenside castling
 * directly from FEN + chess.js (plus optional move history to disambiguate Ke2-e1 vs rook moves).
 */
export function analyzeCastlingForKing(
  fen: string,
  color: PieceColor,
  history?: readonly ChessMoveRecord[],
): CastleAnalysis {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return {
      kingside: { legal: false, reason: 'king has moved' },
      queenside: { legal: false, reason: 'king has moved' },
    };
  }

  const rank = color === 'w' ? '1' : '8';
  const kingHome = `e${rank}` as Square;
  const oppColor: PieceColor = color === 'w' ? 'b' : 'w';
  const castlingRights = fen.split(' ')[2] ?? '-';
  const kRight = color === 'w' ? 'K' : 'k';
  const qRight = color === 'w' ? 'Q' : 'q';

  const kingPiece = chess.get(kingHome);
  const kingOnHome = kingPiece?.type === 'k' && kingPiece?.color === color;
  const kingMovedInHistory = history?.some((m) => m.color === color && m.piece === 'k') ?? false;

  const inspectSide = (side: 'k' | 'q'): CastleSideStatus => {
    const rightChar = side === 'k' ? kRight : qRight;
    const otherRightChar = side === 'k' ? qRight : kRight;
    const rookHome = (side === 'k' ? `h${rank}` : `a${rank}`) as Square;
    const betweenSquares: Square[] =
      side === 'k'
        ? [`f${rank}` as Square, `g${rank}` as Square]
        : [`d${rank}` as Square, `c${rank}` as Square, `b${rank}` as Square];
    const passSquare = (side === 'k' ? `f${rank}` : `d${rank}`) as Square;
    const landSquare = (side === 'k' ? `g${rank}` : `c${rank}`) as Square;

    if (!kingOnHome || kingMovedInHistory) {
      return { legal: false, reason: 'king has moved' };
    }

    const rookAtHome = chess.get(rookHome);
    const rookPresent = rookAtHome?.type === 'r' && rookAtHome?.color === color;
    const rookMovedInHistory =
      history?.some(
        (m) =>
          (m.color === color && m.piece === 'r' && m.from === rookHome) ||
          m.capturedSquare === rookHome,
      ) ?? false;

    if (!castlingRights.includes(rightChar)) {
      if (rookMovedInHistory || !rookPresent || castlingRights.includes(otherRightChar)) {
        return { legal: false, reason: 'that rook has moved' };
      }
      return { legal: false, reason: 'king has moved' };
    }

    if (chess.isAttacked(kingHome, oppColor)) {
      return { legal: false, reason: 'king is in check' };
    }

    for (const sq of betweenSquares) {
      if (chess.get(sq)) {
        return { legal: false, reason: 'pieces in between' };
      }
    }

    if (chess.isAttacked(passSquare, oppColor)) {
      return { legal: false, reason: 'king would pass through an attacked square' };
    }

    if (chess.isAttacked(landSquare, oppColor)) {
      return { legal: false, reason: 'king would land on an attacked square' };
    }

    return { legal: true };
  };

  return {
    kingside: inspectSide('k'),
    queenside: inspectSide('q'),
  };
}

/**
 * Generates rules-only hints from the current board state (never calls the search engine or suggests best moves).
 */
export function computeChessHints(params: {
  fen: string;
  playerColor: PieceColor;
  selectedSquare: Square | null;
  legalTargets: readonly LegalTarget[];
  pendingPromotion: { from: Square; to: Square } | null;
  inCheck: boolean;
  isPlayerTurn: boolean;
  history: readonly ChessMoveRecord[];
  outcome: GameOutcome;
}): ChessHintContent | null {
  const {
    fen,
    playerColor,
    selectedSquare,
    legalTargets,
    pendingPromotion,
    inCheck,
    isPlayerTurn,
    history,
    outcome,
  } = params;

  if (outcome.status !== 'playing') {
    return null;
  }

  if (pendingPromotion) {
    return {
      title: 'Pawn promotion',
      lines: [
        'Your pawn reached the back rank. Choose a Queen, Rook, Bishop, or Knight to replace it.',
      ],
    };
  }

  let chess: Chess | null;
  try {
    chess = new Chess(fen);
  } catch {
    chess = null;
  }

  const checkLine = 'Your king is in check. Move it, block, or capture the attacker.';
  const enPassantAvailable = chess
    ? chess.moves({ verbose: true }).some((m) => m.flags.includes('e'))
    : false;

  if (selectedSquare && chess) {
    const piece = chess.get(selectedSquare);
    if (piece) {
      const lines: string[] = [PIECE_MOVEMENT_RULES[piece.type]];

      if (piece.type === 'k') {
        const castling = analyzeCastlingForKing(fen, piece.color, history);
        const kStatus = castling.kingside;
        const qStatus = castling.queenside;

        if (kStatus.legal && qStatus.legal) {
          lines.push('Castling (O-O or O-O-O) is legal: tap the highlighted ring or the rook.');
        } else if (kStatus.legal && !qStatus.legal) {
          lines.push(
            `Kingside castling (O-O) is legal. Queenside unavailable: ${qStatus.reason}.`,
          );
        } else if (!kStatus.legal && qStatus.legal) {
          lines.push(
            `Queenside castling (O-O-O) is legal. Kingside unavailable: ${kStatus.reason}.`,
          );
        } else if (kStatus.reason === qStatus.reason) {
          lines.push(`Castling unavailable: ${kStatus.reason}.`);
        } else {
          lines.push(
            `Castling unavailable — kingside: ${kStatus.reason}; queenside: ${qStatus.reason}.`,
          );
        }
      } else {
        if (inCheck && isPlayerTurn && piece.color === playerColor) {
          lines.push(checkLine);
        }
        if (piece.type === 'p' && legalTargets.some((t) => t.isEnPassant)) {
          lines.push(
            'En passant is available here: tap the highlighted diagonal square behind the pawn to capture.',
          );
        }
      }

      return {
        title: `${PIECE_NAMES[piece.type]} on ${selectedSquare}`,
        lines,
      };
    }
  }

  // Nothing selected
  const activeNotices: string[] = [];
  if (inCheck && isPlayerTurn) {
    activeNotices.push(checkLine);
  }
  if (enPassantAvailable) {
    activeNotices.push(
      'En passant available: capture the opponent pawn that just moved two squares by moving diagonally behind it.',
    );
  }

  if (activeNotices.length > 0) {
    return {
      title: inCheck && isPlayerTurn ? 'Check rules' : 'Special move available',
      lines: [...activeNotices, ...SPECIAL_MOVES_LEGEND.slice(0, 2)],
    };
  }

  return {
    title: 'Special move rules',
    lines: SPECIAL_MOVES_LEGEND,
  };
}
