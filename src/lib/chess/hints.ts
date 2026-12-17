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
export const CHESS_HINTS_MODE_STORAGE_KEY = 'fieldr-chess-hints-mode-v1';

export type HintKind = 'rule' | 'awareness';
export type HintSeverity = 'info' | 'warn' | 'alert';
export type HintsMode = 'rules' | 'rules_and_awareness';

export interface ChessHintItem {
  id: string;
  kind: HintKind;
  severity: HintSeverity;
  text: string;
}

export interface BuildHintsInput {
  fen: string;
  playerColor: PieceColor;
  selectedSquare: Square | null;
  legalTargets: readonly LegalTarget[];
  lastMoveRecord: ChessMoveRecord | null;
  outcome: GameOutcome;
  playMode: 'computer' | 'online';
  clock?: {
    whiteMs: number;
    blackMs: number;
  } | null;
  pendingPromotion?: { from: Square; to: Square } | null;
  history?: readonly ChessMoveRecord[];
  pgn?: string;
  repetitionCount?: number;
  hintsMode?: HintsMode;
}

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

const PIECE_NAMES_LOWER: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

const PIECE_MOVEMENT_RULES: Record<PieceSymbol, string> = {
  p: 'Pawns move forward 1 square (or 2 from start) and capture 1 square diagonally forward.',
  n: 'Knights move in an L-shape (2 squares by 1) and can jump over pieces.',
  b: 'Bishops slide diagonally any number of unobstructed squares.',
  r: 'Rooks slide horizontally or vertically any number of unobstructed squares.',
  q: 'Queens slide horizontally, vertically, or diagonally any number of unobstructed squares.',
  k: 'Kings move 1 square in any direction onto an unattacked square.',
};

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

export function loadHintsModePreference(
  storage: Pick<Storage, 'getItem'> | null = typeof localStorage !== 'undefined'
    ? localStorage
    : null,
): HintsMode {
  if (!storage) return 'rules_and_awareness';
  try {
    const raw = storage.getItem(CHESS_HINTS_MODE_STORAGE_KEY);
    return raw === 'rules' ? 'rules' : 'rules_and_awareness';
  } catch {
    return 'rules_and_awareness';
  }
}

export function saveHintsModePreference(
  mode: HintsMode,
  storage: Pick<Storage, 'setItem'> | null = typeof localStorage !== 'undefined'
    ? localStorage
    : null,
): void {
  if (!storage) return;
  try {
    storage.setItem(CHESS_HINTS_MODE_STORAGE_KEY, mode);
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

function findKingSquare(chess: Chess, color: PieceColor): Square | null {
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.type === 'k' && cell.color === color) {
        return cell.square;
      }
    }
  }
  return null;
}

function fenPositionKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

function computeRepetitionCount(
  fen: string,
  halfMoveClock: number,
  explicitCount: number | undefined,
  history: readonly ChessMoveRecord[] | undefined,
  pgn: string | undefined,
): number {
  if (typeof explicitCount === 'number' && Number.isFinite(explicitCount)) {
    return explicitCount;
  }
  if (halfMoveClock < 4) {
    return 1;
  }
  const targetKey = fenPositionKey(fen);
  const counts = new Map<string, number>();

  if (pgn) {
    try {
      const loaded = new Chess();
      loaded.loadPgn(pgn);
      const verboseMoves = loaded.history({ verbose: true });
      const replay = new Chess();
      counts.set(fenPositionKey(replay.fen()), 1);
      for (const mv of verboseMoves) {
        replay.move({ from: mv.from, to: mv.to, promotion: mv.promotion });
        const key = fenPositionKey(replay.fen());
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      return counts.get(targetKey) ?? 1;
    } catch {
      /* fall through to history replay */
    }
  }

  if (history && history.length >= 4) {
    try {
      const replay = new Chess();
      counts.set(fenPositionKey(replay.fen()), 1);
      for (const mv of history) {
        replay.move({ from: mv.from, to: mv.to, promotion: mv.promotion });
        const key = fenPositionKey(replay.fen());
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      return counts.get(targetKey) ?? 1;
    } catch {
      return 1;
    }
  }

  return 1;
}

function diagnoseZeroMoveReason(
  chess: Chess,
  fen: string,
  square: Square,
  pieceType: PieceSymbol,
  playerColor: PieceColor,
): string {
  const oppColor: PieceColor = playerColor === 'w' ? 'b' : 'w';
  const kingSq = findKingSquare(chess, playerColor);

  if (pieceType === 'k') {
    return 'all adjacent squares are occupied or attacked';
  }

  if (kingSq && !chess.isAttacked(kingSq, oppColor)) {
    try {
      const scratch = new Chess(fen);
      scratch.remove(square);
      if (scratch.isAttacked(kingSq, oppColor)) {
        const pinners = scratch.attackers(kingSq, oppColor);
        const pinnerSq = pinners[0];
        const pinner = pinnerSq ? scratch.get(pinnerSq) : null;
        if (pinner && pinnerSq) {
          return `pinned to your king by ${oppColor === 'w' ? 'White' : 'Black'}'s ${PIECE_NAMES_LOWER[pinner.type]} on ${pinnerSq}`;
        }
        return 'pinned to your king';
      }
    } catch {
      /* fall through to blocked check */
    }
  }

  if (chess.inCheck()) {
    return 'your king is in check and this piece cannot resolve it';
  }

  if (pieceType === 'p') {
    const dir = playerColor === 'w' ? 1 : -1;
    const rankNum = Number(square[1]) + dir;
    if (rankNum >= 1 && rankNum <= 8) {
      const frontSq = `${square[0]}${rankNum}` as Square;
      if (chess.get(frontSq)) {
        return `blocked by the piece on ${frontSq}`;
      }
    }
    return 'blocked';
  }

  return 'blocked by your own pieces';
}

function formatSquareList(squares: readonly Square[], oppLabel: string, verbSingular: string, verbPlural: string): string {
  if (squares.length === 1) {
    return `${squares[0]} ${verbSingular} ${oppLabel}.`;
  }
  if (squares.length === 2) {
    return `${squares[0]} and ${squares[1]} ${verbPlural} ${oppLabel}.`;
  }
  const rest = squares.length - 2;
  return `${squares[0]}, ${squares[1]}, and ${rest} other ${rest === 1 ? 'square' : 'squares'} ${verbPlural} ${oppLabel}.`;
}

function formatCheckTargetList(squares: readonly Square[]): string {
  if (squares.length === 1) {
    return `Moving to ${squares[0]} gives check.`;
  }
  if (squares.length === 2) {
    return `Moving to ${squares[0]} or ${squares[1]} gives check.`;
  }
  const rest = squares.length - 2;
  return `Moving to ${squares[0]}, ${squares[1]}, or ${rest} other ${rest === 1 ? 'square' : 'squares'} gives check.`;
}

function computeMaterialAdvantageForPlayer(chess: Chess, playerColor: PieceColor): number {
  let diff = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.type === 'k') continue;
      const val = PIECE_VALUES[cell.type];
      diff += cell.color === playerColor ? val : -val;
    }
  }
  return diff;
}

/**
 * Generates an ordered list of at most 3 deterministic, search-free hints
 * covering rules (all modes) and optional situational awareness (computer mode only).
 */
export function buildHints(input: BuildHintsInput): ChessHintItem[] {
  const {
    fen,
    playerColor,
    selectedSquare,
    legalTargets,
    lastMoveRecord,
    outcome,
    playMode,
    clock,
    pendingPromotion,
    history,
    pgn,
    repetitionCount,
    hintsMode,
  } = input;

  if (outcome.status !== 'playing') {
    return [];
  }

  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return [];
  }

  const oppColor: PieceColor = playerColor === 'w' ? 'b' : 'w';
  const oppLabel = oppColor === 'w' ? 'White' : 'Black';
  const isPlayersTurnInPos = chess.turn() === playerColor;
  const allowAwareness =
    playMode === 'computer' && (hintsMode ?? 'rules_and_awareness') === 'rules_and_awareness';

  const ruleHints: ChessHintItem[] = [];
  const checkRuleHints: ChessHintItem[] = [];
  const promoRuleHints: ChessHintItem[] = [];
  const selectionRuleHints: ChessHintItem[] = [];
  const middleRuleHints: ChessHintItem[] = [];
  const tailRuleHints: ChessHintItem[] = [];

  // 1. Your king is in check (which piece gives check + three ways out: move, block, capture)
  const kingSq = findKingSquare(chess, playerColor);
  const inCheckForPlayer = isPlayersTurnInPos && chess.inCheck();
  if (inCheckForPlayer && kingSq) {
    const checkerSquares = chess.attackers(kingSq, oppColor);
    let checkerDesc = `${oppLabel}'s piece`;
    if (checkerSquares.length === 1) {
      const sq = checkerSquares[0];
      const p = chess.get(sq);
      if (p) {
        checkerDesc = `${oppLabel}'s ${PIECE_NAMES_LOWER[p.type]} on ${sq}`;
      }
    } else if (checkerSquares.length >= 2) {
      const parts = checkerSquares.slice(0, 2).map((sq) => {
        const p = chess.get(sq);
        return p ? `${PIECE_NAMES_LOWER[p.type]} on ${sq}` : sq;
      });
      checkerDesc = `${oppLabel}'s ${parts.join(' and ')}`;
    }
    const hint: ChessHintItem = {
      id: 'rule-check',
      kind: 'rule',
      severity: 'alert',
      text: `Your king is in check from ${checkerDesc}. Move the king, block, or capture the attacker.`,
    };
    ruleHints.push(hint);
    checkRuleHints.push(hint);
  }

  // 2. Pending promotion
  if (pendingPromotion) {
    const hint: ChessHintItem = {
      id: 'rule-promotion',
      kind: 'rule',
      severity: 'info',
      text: 'Choose a Queen, Rook, Bishop, or Knight to complete pawn promotion.',
    };
    ruleHints.push(hint);
    promoRuleHints.push(hint);
  }

  // 3. King selected and castling not legal
  const selectedPiece = selectedSquare ? chess.get(selectedSquare) : null;
  if (selectedSquare && selectedPiece && selectedPiece.type === 'k' && selectedPiece.color === playerColor) {
    const castling = analyzeCastlingForKing(fen, playerColor, history);
    const kStatus = castling.kingside;
    const qStatus = castling.queenside;

    if (!kStatus.legal || !qStatus.legal) {
      let text: string;
      if (!kStatus.legal && !qStatus.legal) {
        text =
          kStatus.reason === qStatus.reason
            ? `Castling not legal: ${kStatus.reason}.`
            : `Castling not legal — kingside: ${kStatus.reason}; queenside: ${qStatus.reason}.`;
      } else if (!kStatus.legal) {
        text = `Kingside castling not legal: ${kStatus.reason}.`;
      } else {
        text = `Queenside castling not legal: ${qStatus.reason}.`;
      }
      const hint: ChessHintItem = {
        id: 'rule-castle-reason',
        kind: 'rule',
        severity: 'info',
        text,
      };
      ruleHints.push(hint);
      selectionRuleHints.push(hint);
    }
  }

  // 4. Castling is currently legal (shown when nothing is selected)
  if (selectedSquare === null && isPlayersTurnInPos) {
    const castling = analyzeCastlingForKing(fen, playerColor, history);
    if (castling.kingside.legal || castling.queenside.legal) {
      const text =
        castling.kingside.legal && castling.queenside.legal
          ? 'You can castle kingside or queenside.'
          : castling.kingside.legal
            ? 'You can castle kingside.'
            : 'You can castle queenside.';
      const hint: ChessHintItem = {
        id: 'rule-castle-legal',
        kind: 'rule',
        severity: 'info',
        text,
      };
      ruleHints.push(hint);
      tailRuleHints.push(hint);
    }
  }

  // 5. En passant available (name the pawn and target square)
  if (isPlayersTurnInPos) {
    const epMoves = chess.moves({ verbose: true }).filter((m) => m.flags.includes('e'));
    if (epMoves.length > 0) {
      const targetSq = epMoves[0].to;
      const fromSquares = epMoves.map((m) => m.from);
      const pawnDesc =
        fromSquares.length === 1
          ? `pawn on ${fromSquares[0]}`
          : `pawns on ${fromSquares.join(' and ')}`;
      const hint: ChessHintItem = {
        id: 'rule-en-passant',
        kind: 'rule',
        severity: 'info',
        text: `En passant available: ${pawnDesc} can capture to ${targetSq}.`,
      };
      ruleHints.push(hint);
      middleRuleHints.push(hint);
    }
  }

  // 6. Piece selected (movement rule + number of legal moves, or why 0 moves: blocked/pinned)
  if (selectedSquare && selectedPiece) {
    const rule = PIECE_MOVEMENT_RULES[selectedPiece.type];
    let text: string;
    if (selectedPiece.color === playerColor && isPlayersTurnInPos) {
      const count = legalTargets.length;
      if (count === 0) {
        const why = diagnoseZeroMoveReason(
          chess,
          fen,
          selectedSquare,
          selectedPiece.type,
          playerColor,
        );
        text = `${rule} 0 legal moves: ${why}.`;
      } else {
        text = `${rule} ${count} ${count === 1 ? 'legal move' : 'legal moves'}.`;
      }
    } else {
      text = rule;
    }
    const hint: ChessHintItem = {
      id: `rule-piece-${selectedSquare}`,
      kind: 'rule',
      severity: 'info',
      text,
    };
    ruleHints.push(hint);
    selectionRuleHints.push(hint);
  }

  // 7. Draw rule warnings: repetition twice; halfmove clock >= 40
  const halfMoveClock = Number.parseInt(fen.split(' ')[4] ?? '0', 10) || 0;
  const repCount = computeRepetitionCount(fen, halfMoveClock, repetitionCount, history, pgn);
  if (repCount === 2) {
    const hint: ChessHintItem = {
      id: 'rule-repetition-warn',
      kind: 'rule',
      severity: 'warn',
      text: 'This position has occurred twice. One more repetition allows a threefold repetition draw.',
    };
    ruleHints.push(hint);
    middleRuleHints.push(hint);
  }

  if (halfMoveClock >= 40) {
    const movesLeft = Math.max(0, Math.ceil((100 - halfMoveClock) / 2));
    const hint: ChessHintItem = {
      id: 'rule-fifty-move-warn',
      kind: 'rule',
      severity: 'warn',
      text: `Draw by the 50-move rule in ${movesLeft} ${movesLeft === 1 ? 'move' : 'moves'}.`,
    };
    ruleHints.push(hint);
    middleRuleHints.push(hint);
  }

  // 8. Online: own clock under 60 seconds
  if (playMode === 'online' && clock) {
    const ownMs = playerColor === 'w' ? clock.whiteMs : clock.blackMs;
    if (ownMs > 0 && ownMs < 60_000) {
      const secs = Math.max(1, Math.ceil(ownMs / 1000));
      const hint: ChessHintItem = {
        id: 'rule-clock-low',
        kind: 'rule',
        severity: ownMs < 20_000 ? 'alert' : 'warn',
        text: `Your clock is under 60 seconds (${secs}s left).`,
      };
      ruleHints.push(hint);
      middleRuleHints.push(hint);
    }
  }

  if (!allowAwareness) {
    return ruleHints.slice(0, 3);
  }

  // ---- Awareness hints (computer mode only, never online) ----
  const threatAwarenessHints: ChessHintItem[] = [];
  const selectionAwarenessHints: ChessHintItem[] = [];
  const materialAwarenessHints: ChessHintItem[] = [];
  const alertedSquares = new Set<Square>();

  // A. What opponent's last move now attacks
  if (lastMoveRecord && lastMoveRecord.color === oppColor) {
    const movedSquares: Square[] = [lastMoveRecord.to];
    if (lastMoveRecord.castleRook) {
      movedSquares.push(lastMoveRecord.castleRook.to);
    }
    const movedPiece = chess.get(lastMoveRecord.to);
    if (movedPiece) {
      let bestVictim: { sq: Square; type: PieceSymbol; value: number } | null = null;
      for (const row of chess.board()) {
        for (const cell of row) {
          if (!cell || cell.color !== playerColor || cell.type === 'k') continue;
          const attackers = chess.attackers(cell.square, oppColor);
          if (attackers.some((aSq) => movedSquares.includes(aSq))) {
            const val = PIECE_VALUES[cell.type];
            if (!bestVictim || val > bestVictim.value) {
              bestVictim = { sq: cell.square, type: cell.type, value: val };
            }
          }
        }
      }
      if (bestVictim) {
        alertedSquares.add(bestVictim.sq);
        threatAwarenessHints.push({
          id: `awareness-last-attack-${bestVictim.sq}`,
          kind: 'awareness',
          severity: 'alert',
          text: `${oppLabel}'s ${PIECE_NAMES_LOWER[movedPiece.type]} now attacks your ${PIECE_NAMES_LOWER[bestVictim.type]} on ${bestVictim.sq}.`,
        });
      }
    }
  }

  // B. Your pieces attacked & undefended, or attacked by a lower-value piece
  const endangered: Array<{
    sq: Square;
    pieceType: PieceSymbol;
    attackerType: PieceSymbol;
    lowerValueAttack: boolean;
    value: number;
  }> = [];

  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== playerColor || cell.type === 'k') continue;
      if (alertedSquares.has(cell.square)) continue;

      const attackers = chess.attackers(cell.square, oppColor);
      if (attackers.length === 0) continue;

      let lowestAttacker: { type: PieceSymbol; value: number } | null = null;
      for (const aSq of attackers) {
        const aPiece = chess.get(aSq);
        if (!aPiece) continue;
        const aVal = PIECE_VALUES[aPiece.type];
        if (!lowestAttacker || aVal < lowestAttacker.value) {
          lowestAttacker = { type: aPiece.type, value: aVal };
        }
      }
      if (!lowestAttacker) continue;

      const defenders = chess.attackers(cell.square, playerColor);
      const lowerValueAttack = lowestAttacker.value < PIECE_VALUES[cell.type];
      const undefended = defenders.length === 0;

      if (undefended || lowerValueAttack) {
        endangered.push({
          sq: cell.square,
          pieceType: cell.type,
          attackerType: lowestAttacker.type,
          lowerValueAttack,
          value: PIECE_VALUES[cell.type],
        });
      }
    }
  }

  endangered.sort((a, b) => {
    if (a.value !== b.value) return b.value - a.value;
    return a.sq.localeCompare(b.sq);
  });

  if (endangered.length > 0) {
    const top = endangered[0];
    const text = top.lowerValueAttack
      ? `Your ${PIECE_NAMES_LOWER[top.pieceType]} on ${top.sq} is attacked by a ${PIECE_NAMES_LOWER[top.attackerType]}.`
      : `Your ${PIECE_NAMES_LOWER[top.pieceType]} on ${top.sq} is attacked by a ${PIECE_NAMES_LOWER[top.attackerType]} and undefended.`;
    threatAwarenessHints.push({
      id: `awareness-attacked-${top.sq}`,
      kind: 'awareness',
      severity: 'alert',
      text,
    });
  }

  // C. Piece selected: legal squares attacked by opponent, and moves giving check
  if (
    selectedSquare &&
    selectedPiece &&
    selectedPiece.color === playerColor &&
    legalTargets.length > 0
  ) {
    const attackedDest: Square[] = [];
    const checkDest: Square[] = [];

    for (const target of legalTargets) {
      if (chess.isAttacked(target.to, oppColor)) {
        attackedDest.push(target.to);
      }
      if (isPlayersTurnInPos) {
        try {
          chess.move({
            from: selectedSquare,
            to: target.to,
            promotion: target.isPromotion ? 'q' : undefined,
          });
          if (chess.inCheck()) {
            checkDest.push(target.to);
          }
          chess.undo();
        } catch {
          /* ignore invalid target */
        }
      }
    }

    if (attackedDest.length > 0) {
      selectionAwarenessHints.push({
        id: `awareness-dest-attacked-${selectedSquare}`,
        kind: 'awareness',
        severity: 'warn',
        text: formatSquareList(attackedDest, oppLabel, 'is attacked by', 'are attacked by'),
      });
    }

    if (checkDest.length > 0) {
      selectionAwarenessHints.push({
        id: `awareness-dest-check-${selectedSquare}`,
        kind: 'awareness',
        severity: 'info',
        text: formatCheckTargetList(checkDest),
      });
    }
  }

  // D. Material balance change after a capture
  if (lastMoveRecord?.captured) {
    const diff = computeMaterialAdvantageForPlayer(chess, playerColor);
    let text: string;
    if (diff === 0) {
      text = 'Material is now level after the capture.';
    } else if (diff > 0) {
      text = `You are ahead by ${diff} ${diff === 1 ? 'point' : 'points'} of material after the capture.`;
    } else {
      const absDiff = Math.abs(diff);
      text = `${oppLabel} is ahead by ${absDiff} ${absDiff === 1 ? 'point' : 'points'} of material after the capture.`;
    }
    materialAwarenessHints.push({
      id: 'awareness-capture-material',
      kind: 'awareness',
      severity: 'info',
      text,
    });
  }

  // Combine in priority order and cap at 3
  const combined: ChessHintItem[] = [
    ...checkRuleHints,
    ...promoRuleHints,
    ...selectionRuleHints,
    ...threatAwarenessHints,
    ...selectionAwarenessHints,
    ...middleRuleHints,
    ...tailRuleHints,
    ...materialAwarenessHints,
  ];

  return combined.slice(0, 3);
}
