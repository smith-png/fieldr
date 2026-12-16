import { Chess } from 'chess.js';
import type { ChessMoveInput, Difficulty, PromotionPiece, Square } from './types';

// 0x88 piece encoding: > 0 white, < 0 black, 0 empty
const EMPTY = 0;
const WP = 1, WN = 2, WB = 3, WR = 4, WQ = 5, WK = 6;
const BP = -1, BN = -2, BB = -3, BR = -4, BQ = -5, BK = -6;

const CASTLE_WK = 1;
const CASTLE_WQ = 2;
const CASTLE_BK = 4;
const CASTLE_BQ = 8;

const FLAG_NONE = 0;
const FLAG_EP = 1;
const FLAG_CASTLE_K = 2;
const FLAG_CASTLE_Q = 3;
const FLAG_DOUBLE_PAWN = 4;

const INF = 1_000_000;
const MATE_SCORE = 900_000;

// Base material values in centipawns
const PIECE_VALUE = [0, 100, 320, 330, 500, 900, 20000];

// Piece-square tables from White's perspective (index 0 = a8, index 63 = h1)
// Classic Simplified Evaluation Function tables
const PST_PAWN = [
   0,  0,  0,  0,  0,  0,  0,  0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
   5,  5, 10, 27, 27, 10,  5,  5,
   0,  0,  0, 24, 24,  0,  0,  0,
   5, -5,-10,  0,  0,-10, -5,  5,
   5, 10, 10,-22,-22, 10, 10,  5,
   0,  0,  0,  0,  0,  0,  0,  0,
];

const PST_KNIGHT = [
 -50,-40,-30,-30,-30,-30,-40,-50,
 -40,-20,  0,  0,  0,  0,-20,-40,
 -30,  0, 10, 15, 15, 10,  0,-30,
 -30,  5, 15, 20, 20, 15,  5,-30,
 -30,  0, 15, 20, 20, 15,  0,-30,
 -30,  5, 10, 15, 15, 10,  5,-30,
 -40,-20,  0,  5,  5,  0,-20,-40,
 -50,-40,-30,-30,-30,-30,-40,-50,
];

const PST_BISHOP = [
 -20,-10,-10,-10,-10,-10,-10,-20,
 -10,  0,  0,  0,  0,  0,  0,-10,
 -10,  0,  5, 10, 10,  5,  0,-10,
 -10,  5,  5, 10, 10,  5,  5,-10,
 -10,  0, 10, 10, 10, 10,  0,-10,
 -10, 10, 10, 10, 10, 10, 10,-10,
 -10,  5,  0,  0,  0,  0,  5,-10,
 -20,-10,-10,-10,-10,-10,-10,-20,
];

const PST_ROOK = [
   0,  0,  0,  0,  0,  0,  0,  0,
   5, 10, 10, 10, 10, 10, 10,  5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
   0,  0,  0,  5,  5,  0,  0,  0,
];

const PST_QUEEN = [
 -20,-10,-10, -5, -5,-10,-10,-20,
 -10,  0,  0,  0,  0,  0,  0,-10,
 -10,  0,  5,  5,  5,  5,  0,-10,
  -5,  0,  5,  5,  5,  5,  0, -5,
   0,  0,  5,  5,  5,  5,  0, -5,
 -10,  5,  5,  5,  5,  5,  0,-10,
 -10,  0,  5,  0,  0,  0,  0,-10,
 -20,-10,-10, -5, -5,-10,-10,-20,
];

const PST_KING_MG = [
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -20,-30,-30,-40,-40,-30,-30,-20,
 -10,-20,-20,-20,-20,-20,-20,-10,
  20, 20,  0,  0,  0,  0, 20, 20,
  20, 30, 10,  0,  0, 10, 30, 20,
];

const PST_KING_EG = [
 -50,-40,-30,-20,-20,-30,-40,-50,
 -30,-20,-10,  0,  0,-10,-20,-30,
 -30,-10, 20, 30, 30, 20,-10,-30,
 -30,-10, 30, 40, 40, 30,-10,-30,
 -30,-10, 30, 40, 40, 30,-10,-30,
 -30,-10, 20, 30, 30, 20,-10,-30,
 -30,-30,  0,  0,  0,  0,-30,-30,
 -50,-30,-30,-30,-30,-30,-30,-50,
];

const KNIGHT_OFFSETS = [-33, -31, -18, -14, 14, 18, 31, 33];
const BISHOP_OFFSETS = [-17, -15, 15, 17];
const ROOK_OFFSETS = [-16, -1, 1, 16];
const QUEEN_OFFSETS = [-17, -16, -15, -1, 1, 15, 16, 17];

// Bit-packed move format (fits in 31 bits):
// from: bits 0..6 (7 bits)
// to: bits 7..13 (7 bits)
// capturedAbs: bits 14..16 (3 bits: 0..6)
// promoAbs: bits 17..19 (3 bits: 0, 2=N, 3=B, 4=R, 5=Q)
// flags: bits 20..22 (3 bits)
function packMove(from: number, to: number, capturedAbs: number, promoAbs: number, flags: number): number {
  return from | (to << 7) | (capturedAbs << 14) | (promoAbs << 17) | (flags << 20);
}
const moveFrom = (m: number) => m & 0x7f;
const moveTo = (m: number) => (m >> 7) & 0x7f;
const moveCaptured = (m: number) => (m >> 14) & 0x7;
const movePromo = (m: number) => (m >> 17) & 0x7;
const moveFlags = (m: number) => (m >> 20) & 0x7;

function sq0x88ToAlgebraic(sq: number): Square {
  const file = String.fromCharCode(97 + (sq & 7));
  const rank = String(8 - (sq >> 4));
  return `${file}${rank}` as Square;
}

function algebraicTo0x88(sq: string): number {
  const file = sq.charCodeAt(0) - 97;
  const rank = 8 - (sq.charCodeAt(1) - 48);
  return (rank << 4) | file;
}

function promoAbsToChar(p: number): PromotionPiece | undefined {
  switch (p) {
    case 5: return 'q';
    case 4: return 'r';
    case 3: return 'b';
    case 2: return 'n';
    default: return undefined;
  }
}

interface SearchState {
  board: Int8Array;
  turn: 1 | -1;
  castling: number;
  ep: number;
  kingW: number;
  kingB: number;
  // Undo stacks (max depth 64)
  uCastling: Int32Array;
  uEp: Int32Array;
  uCaptured: Int8Array;
  uKingW: Int32Array;
  uKingB: Int32Array;
  // Move list buffer (max 256 moves per ply * 64 plies)
  moves: Int32Array;
  scores: Int32Array;
  // Killer moves [ply * 2 + slot]
  killers: Int32Array;
  nodes: number;
  stopTime: number;
  aborted: boolean;
}

function createSearchState(fen: string): SearchState {
  const board = new Int8Array(128);
  const parts = fen.trim().split(/\s+/);
  const placement = parts[0];
  let r = 0;
  let f = 0;
  let kingW = 0x74;
  let kingB = 0x04;

  for (let i = 0; i < placement.length; i++) {
    const ch = placement[i];
    if (ch === '/') {
      r++;
      f = 0;
    } else if (ch >= '1' && ch <= '8') {
      f += ch.charCodeAt(0) - 48;
    } else {
      const sq = (r << 4) | f;
      let p = EMPTY;
      switch (ch) {
        case 'P': p = WP; break;
        case 'N': p = WN; break;
        case 'B': p = WB; break;
        case 'R': p = WR; break;
        case 'Q': p = WQ; break;
        case 'K': p = WK; kingW = sq; break;
        case 'p': p = BP; break;
        case 'n': p = BN; break;
        case 'b': p = BB; break;
        case 'r': p = BR; break;
        case 'q': p = BQ; break;
        case 'k': p = BK; kingB = sq; break;
      }
      board[sq] = p;
      f++;
    }
  }

  const turn: 1 | -1 = parts[1] === 'b' ? -1 : 1;
  const castleStr = parts[2] ?? '-';
  let castling = 0;
  if (castleStr.includes('K')) castling |= CASTLE_WK;
  if (castleStr.includes('Q')) castling |= CASTLE_WQ;
  if (castleStr.includes('k')) castling |= CASTLE_BK;
  if (castleStr.includes('q')) castling |= CASTLE_BQ;

  const epStr = parts[3] ?? '-';
  const ep = epStr !== '-' && epStr.length === 2 ? algebraicTo0x88(epStr) : -1;

  return {
    board,
    turn,
    castling,
    ep,
    kingW,
    kingB,
    uCastling: new Int32Array(64),
    uEp: new Int32Array(64),
    uCaptured: new Int8Array(64),
    uKingW: new Int32Array(64),
    uKingB: new Int32Array(64),
    moves: new Int32Array(64 * 256),
    scores: new Int32Array(64 * 256),
    killers: new Int32Array(64 * 2),
    nodes: 0,
    stopTime: Infinity,
    aborted: false,
  };
}

function isSquareAttacked(s: SearchState, sq: number, byColor: 1 | -1): boolean {
  const b = s.board;

  // Pawn attacks
  if (byColor === 1) {
    const p1 = sq + 15;
    if ((p1 & 0x88) === 0 && b[p1] === WP) return true;
    const p2 = sq + 17;
    if ((p2 & 0x88) === 0 && b[p2] === WP) return true;
  } else {
    const p1 = sq - 15;
    if ((p1 & 0x88) === 0 && b[p1] === BP) return true;
    const p2 = sq - 17;
    if ((p2 & 0x88) === 0 && b[p2] === BP) return true;
  }

  // Knight attacks
  const knight = byColor === 1 ? WN : BN;
  for (let i = 0; i < 8; i++) {
    const t = sq + KNIGHT_OFFSETS[i];
    if ((t & 0x88) === 0 && b[t] === knight) return true;
  }

  // King attacks
  const king = byColor === 1 ? WK : BK;
  for (let i = 0; i < 8; i++) {
    const t = sq + QUEEN_OFFSETS[i];
    if ((t & 0x88) === 0 && b[t] === king) return true;
  }

  // Diagonal sliders (Bishop / Queen)
  const bishop = byColor === 1 ? WB : BB;
  const queen = byColor === 1 ? WQ : BQ;
  for (let i = 0; i < 4; i++) {
    const off = BISHOP_OFFSETS[i];
    let t = sq + off;
    while ((t & 0x88) === 0) {
      const p = b[t];
      if (p !== EMPTY) {
        if (p === bishop || p === queen) return true;
        break;
      }
      t += off;
    }
  }

  // Orthogonal sliders (Rook / Queen)
  const rook = byColor === 1 ? WR : BR;
  for (let i = 0; i < 4; i++) {
    const off = ROOK_OFFSETS[i];
    let t = sq + off;
    while ((t & 0x88) === 0) {
      const p = b[t];
      if (p !== EMPTY) {
        if (p === rook || p === queen) return true;
        break;
      }
      t += off;
    }
  }

  return false;
}

function inCheck(s: SearchState, color: 1 | -1): boolean {
  const kSq = color === 1 ? s.kingW : s.kingB;
  return isSquareAttacked(s, kSq, (color === 1 ? -1 : 1));
}

function makeMove(s: SearchState, m: number, ply: number): boolean {
  const b = s.board;
  const from = moveFrom(m);
  const to = moveTo(m);
  const flags = moveFlags(m);
  const promo = movePromo(m);
  const side = s.turn;

  s.uCastling[ply] = s.castling;
  s.uEp[ply] = s.ep;
  s.uKingW[ply] = s.kingW;
  s.uKingB[ply] = s.kingB;
  s.uCaptured[ply] = b[to];

  const piece = b[from];
  b[from] = EMPTY;
  b[to] = promo !== 0 ? (side * promo) : piece;

  if (piece === WK) s.kingW = to;
  else if (piece === BK) s.kingB = to;

  if (flags === FLAG_EP) {
    const capSq = side === 1 ? to + 16 : to - 16;
    b[capSq] = EMPTY;
  } else if (flags === FLAG_CASTLE_K) {
    const rankBase = side === 1 ? 0x70 : 0x00;
    b[rankBase | 5] = b[rankBase | 7];
    b[rankBase | 7] = EMPTY;
  } else if (flags === FLAG_CASTLE_Q) {
    const rankBase = side === 1 ? 0x70 : 0x00;
    b[rankBase | 3] = b[rankBase | 0];
    b[rankBase | 0] = EMPTY;
  }

  s.ep = flags === FLAG_DOUBLE_PAWN ? (side === 1 ? from - 16 : from + 16) : -1;

  // Update castling rights
  if (s.castling !== 0) {
    if (from === 0x74 || to === 0x74) s.castling &= ~(CASTLE_WK | CASTLE_WQ);
    if (from === 0x04 || to === 0x04) s.castling &= ~(CASTLE_BK | CASTLE_BQ);
    if (from === 0x77 || to === 0x77) s.castling &= ~CASTLE_WK;
    if (from === 0x70 || to === 0x70) s.castling &= ~CASTLE_WQ;
    if (from === 0x07 || to === 0x07) s.castling &= ~CASTLE_BK;
    if (from === 0x00 || to === 0x00) s.castling &= ~CASTLE_BQ;
  }

  s.turn = side === 1 ? -1 : 1;

  // Legality check: did side leave its own king in check?
  if (inCheck(s, side)) {
    unmakeMove(s, m, ply);
    return false;
  }
  return true;
}

function unmakeMove(s: SearchState, m: number, ply: number): void {
  const b = s.board;
  const from = moveFrom(m);
  const to = moveTo(m);
  const flags = moveFlags(m);
  const promo = movePromo(m);

  s.turn = s.turn === 1 ? -1 : 1;
  const side = s.turn;

  const movedPiece = promo !== 0 ? (side * WP) : b[to];
  b[from] = movedPiece;
  b[to] = s.uCaptured[ply];

  if (flags === FLAG_EP) {
    const capSq = side === 1 ? to + 16 : to - 16;
    b[capSq] = side === 1 ? BP : WP;
  } else if (flags === FLAG_CASTLE_K) {
    const rankBase = side === 1 ? 0x70 : 0x00;
    b[rankBase | 7] = b[rankBase | 5];
    b[rankBase | 5] = EMPTY;
  } else if (flags === FLAG_CASTLE_Q) {
    const rankBase = side === 1 ? 0x70 : 0x00;
    b[rankBase | 0] = b[rankBase | 3];
    b[rankBase | 3] = EMPTY;
  }

  s.castling = s.uCastling[ply];
  s.ep = s.uEp[ply];
  s.kingW = s.uKingW[ply];
  s.kingB = s.uKingB[ply];
}

function generatePseudoMoves(s: SearchState, ply: number, capturesOnly: boolean): number {
  const b = s.board;
  const side = s.turn;
  const base = ply << 8;
  let count = 0;

  const push = (from: number, to: number, cap: number, promo: number, flags: number) => {
    s.moves[base + count++] = packMove(from, to, cap, promo, flags);
  };

  for (let r = 0; r < 8; r++) {
    const rowBase = r << 4;
    for (let f = 0; f < 8; f++) {
      const sq = rowBase | f;
      const p = b[sq];
      if (p === EMPTY || (side === 1 ? p < 0 : p > 0)) continue;

      const absP = p < 0 ? -p : p;

      if (absP === 1) {
        // Pawn
        const dir = side === 1 ? -16 : 16;
        const promoRank = side === 1 ? 0 : 7;
        const startRank = side === 1 ? 6 : 1;

        // Forward moves (quiet unless promotion!)
        const one = sq + dir;
        if ((one & 0x88) === 0 && b[one] === EMPTY) {
          const toRank = one >> 4;
          if (toRank === promoRank) {
            push(sq, one, 0, 5, FLAG_NONE);
            push(sq, one, 0, 4, FLAG_NONE);
            push(sq, one, 0, 3, FLAG_NONE);
            push(sq, one, 0, 2, FLAG_NONE);
          } else if (!capturesOnly) {
            push(sq, one, 0, 0, FLAG_NONE);
            if (r === startRank) {
              const two = one + dir;
              if (b[two] === EMPTY) {
                push(sq, two, 0, 0, FLAG_DOUBLE_PAWN);
              }
            }
          }
        }

        // Captures (including en passant)
        for (const dc of [-1, 1]) {
          const capSq = sq + dir + dc;
          if ((capSq & 0x88) !== 0) continue;
          const target = b[capSq];
          if (target !== EMPTY && (side === 1 ? target < 0 : target > 0)) {
            const capAbs = target < 0 ? -target : target;
            if ((capSq >> 4) === promoRank) {
              push(sq, capSq, capAbs, 5, FLAG_NONE);
              push(sq, capSq, capAbs, 4, FLAG_NONE);
              push(sq, capSq, capAbs, 3, FLAG_NONE);
              push(sq, capSq, capAbs, 2, FLAG_NONE);
            } else {
              push(sq, capSq, capAbs, 0, FLAG_NONE);
            }
          } else if (capSq === s.ep) {
            push(sq, capSq, 1, 0, FLAG_EP);
          }
        }
      } else if (absP === 2) {
        for (let i = 0; i < 8; i++) {
          const to = sq + KNIGHT_OFFSETS[i];
          if ((to & 0x88) !== 0) continue;
          const target = b[to];
          if (target === EMPTY) {
            if (!capturesOnly) push(sq, to, 0, 0, FLAG_NONE);
          } else if (side === 1 ? target < 0 : target > 0) {
            push(sq, to, target < 0 ? -target : target, 0, FLAG_NONE);
          }
        }
      } else if (absP === 6) {
        for (let i = 0; i < 8; i++) {
          const to = sq + QUEEN_OFFSETS[i];
          if ((to & 0x88) !== 0) continue;
          const target = b[to];
          if (target === EMPTY) {
            if (!capturesOnly) push(sq, to, 0, 0, FLAG_NONE);
          } else if (side === 1 ? target < 0 : target > 0) {
            push(sq, to, target < 0 ? -target : target, 0, FLAG_NONE);
          }
        }

        if (!capturesOnly) {
          const opp: 1 | -1 = side === 1 ? -1 : 1;
          if (side === 1 && sq === 0x74) {
            if ((s.castling & CASTLE_WK) !== 0 && b[0x75] === EMPTY && b[0x76] === EMPTY && b[0x77] === WR) {
              if (!isSquareAttacked(s, 0x74, opp) && !isSquareAttacked(s, 0x75, opp) && !isSquareAttacked(s, 0x76, opp)) {
                push(0x74, 0x76, 0, 0, FLAG_CASTLE_K);
              }
            }
            if ((s.castling & CASTLE_WQ) !== 0 && b[0x73] === EMPTY && b[0x72] === EMPTY && b[0x71] === EMPTY && b[0x70] === WR) {
              if (!isSquareAttacked(s, 0x74, opp) && !isSquareAttacked(s, 0x73, opp) && !isSquareAttacked(s, 0x72, opp)) {
                push(0x74, 0x72, 0, 0, FLAG_CASTLE_Q);
              }
            }
          } else if (side === -1 && sq === 0x04) {
            if ((s.castling & CASTLE_BK) !== 0 && b[0x05] === EMPTY && b[0x06] === EMPTY && b[0x07] === BR) {
              if (!isSquareAttacked(s, 0x04, opp) && !isSquareAttacked(s, 0x05, opp) && !isSquareAttacked(s, 0x06, opp)) {
                push(0x04, 0x06, 0, 0, FLAG_CASTLE_K);
              }
            }
            if ((s.castling & CASTLE_BQ) !== 0 && b[0x03] === EMPTY && b[0x02] === EMPTY && b[0x01] === EMPTY && b[0x00] === BR) {
              if (!isSquareAttacked(s, 0x04, opp) && !isSquareAttacked(s, 0x03, opp) && !isSquareAttacked(s, 0x02, opp)) {
                push(0x04, 0x02, 0, 0, FLAG_CASTLE_Q);
              }
            }
          }
        }
      } else {
        const offsets = absP === 3 ? BISHOP_OFFSETS : absP === 4 ? ROOK_OFFSETS : QUEEN_OFFSETS;
        for (let i = 0; i < offsets.length; i++) {
          const off = offsets[i];
          let to = sq + off;
          while ((to & 0x88) === 0) {
            const target = b[to];
            if (target === EMPTY) {
              if (!capturesOnly) push(sq, to, 0, 0, FLAG_NONE);
            } else {
              if (side === 1 ? target < 0 : target > 0) {
                push(sq, to, target < 0 ? -target : target, 0, FLAG_NONE);
              }
              break;
            }
            to += off;
          }
        }
      }
    }
  }

  return count;
}

function scoreMoves(s: SearchState, ply: number, count: number, pvMove: number): void {
  const base = ply << 8;
  const b = s.board;
  const k1 = s.killers[ply * 2];
  const k2 = s.killers[ply * 2 + 1];

  for (let i = 0; i < count; i++) {
    const m = s.moves[base + i];
    if (m === pvMove) {
      s.scores[base + i] = 1_000_000;
      continue;
    }
    const cap = moveCaptured(m);
    const promo = movePromo(m);
    let score = 0;
    if (cap !== 0) {
      const attacker = b[moveFrom(m)];
      const attAbs = attacker < 0 ? -attacker : attacker;
      // MVV-LVA
      score = 100_000 + cap * 100 - attAbs;
    } else if (promo !== 0) {
      score = 90_000 + PIECE_VALUE[promo];
    } else if (m === k1) {
      score = 50_000;
    } else if (m === k2) {
      score = 40_000;
    } else {
      const flags = moveFlags(m);
      if (flags === FLAG_CASTLE_K || flags === FLAG_CASTLE_Q) score = 20_000;
    }
    s.scores[base + i] = score;
  }
}

function pickMove(s: SearchState, ply: number, startIdx: number, count: number): number {
  const base = ply << 8;
  let bestIdx = startIdx;
  let bestScore = s.scores[base + startIdx];
  for (let i = startIdx + 1; i < count; i++) {
    const sc = s.scores[base + i];
    if (sc > bestScore) {
      bestScore = sc;
      bestIdx = i;
    }
  }
  if (bestIdx !== startIdx) {
    const tmpM = s.moves[base + startIdx];
    s.moves[base + startIdx] = s.moves[base + bestIdx];
    s.moves[base + bestIdx] = tmpM;

    const tmpS = s.scores[base + startIdx];
    s.scores[base + startIdx] = s.scores[base + bestIdx];
    s.scores[base + bestIdx] = tmpS;
  }
  return s.moves[base + startIdx];
}

export function evaluateBoard(s: SearchState): number {
  const b = s.board;
  let whiteScore = 0;
  let blackScore = 0;
  let nonPawnMaterial = 0;
  let wKingIdx = 60;
  let bKingIdx = 4;

  for (let r = 0; r < 8; r++) {
    const rowBase = r << 4;
    const pstRowW = r * 8;
    const pstRowB = (7 - r) * 8;
    for (let f = 0; f < 8; f++) {
      const p = b[rowBase | f];
      if (p === EMPTY) continue;
      if (p > 0) {
        const idx = pstRowW + f;
        switch (p) {
          case WP: whiteScore += 100 + PST_PAWN[idx]; break;
          case WN: whiteScore += 320 + PST_KNIGHT[idx]; nonPawnMaterial += 320; break;
          case WB: whiteScore += 330 + PST_BISHOP[idx]; nonPawnMaterial += 330; break;
          case WR: whiteScore += 500 + PST_ROOK[idx]; nonPawnMaterial += 500; break;
          case WQ: whiteScore += 900 + PST_QUEEN[idx]; nonPawnMaterial += 900; break;
          case WK: wKingIdx = idx; break;
        }
      } else {
        const idx = pstRowB + f;
        switch (p) {
          case BP: blackScore += 100 + PST_PAWN[idx]; break;
          case BN: blackScore += 320 + PST_KNIGHT[idx]; nonPawnMaterial += 320; break;
          case BB: blackScore += 330 + PST_BISHOP[idx]; nonPawnMaterial += 330; break;
          case BR: blackScore += 500 + PST_ROOK[idx]; nonPawnMaterial += 500; break;
          case BQ: blackScore += 900 + PST_QUEEN[idx]; nonPawnMaterial += 900; break;
          case BK: bKingIdx = (7 - (r)) * 8 + f; break;
        }
      }
    }
  }

  // King endgame vs midgame interpolation (threshold ~ 1300 non-pawn material)
  const isEndgame = nonPawnMaterial <= 2200;
  whiteScore += isEndgame ? PST_KING_EG[wKingIdx] : PST_KING_MG[wKingIdx];
  blackScore += isEndgame ? PST_KING_EG[bKingIdx] : PST_KING_MG[bKingIdx];

  const evalWhite = whiteScore - blackScore;
  return s.turn === 1 ? evalWhite : -evalWhite;
}

function checkTime(s: SearchState) {
  if ((s.nodes & 511) === 0 && performance.now() >= s.stopTime) {
    s.aborted = true;
  }
}

function quiesce(s: SearchState, alpha: number, beta: number, ply: number): number {
  s.nodes++;
  checkTime(s);
  if (s.aborted) return 0;

  const standPat = evaluateBoard(s);
  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;

  if (ply >= 56) return alpha;

  const count = generatePseudoMoves(s, ply, true);
  scoreMoves(s, ply, count, 0);

  for (let i = 0; i < count; i++) {
    const m = pickMove(s, ply, i, count);
    if (!makeMove(s, m, ply)) continue;
    const score = -quiesce(s, -beta, -alpha, ply + 1);
    unmakeMove(s, m, ply);
    if (s.aborted) return 0;

    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }

  return alpha;
}

function alphabeta(s: SearchState, depth: number, alpha: number, beta: number, ply: number, pvMove: number): number {
  s.nodes++;
  checkTime(s);
  if (s.aborted) return 0;

  const checked = inCheck(s, s.turn);
  // Small check extension so forcing checks are resolved cleanly
  const effectiveDepth = checked && depth === 0 ? 1 : depth;

  if (effectiveDepth <= 0) {
    return quiesce(s, alpha, beta, ply);
  }

  if (ply >= 56) return evaluateBoard(s);

  const count = generatePseudoMoves(s, ply, false);
  scoreMoves(s, ply, count, pvMove);

  let legalMoves = 0;
  let bestScore = -INF;

  for (let i = 0; i < count; i++) {
    const m = pickMove(s, ply, i, count);
    if (!makeMove(s, m, ply)) continue;
    legalMoves++;

    const score = -alphabeta(s, effectiveDepth - 1, -beta, -alpha, ply + 1, 0);
    unmakeMove(s, m, ply);
    if (s.aborted) return 0;

    if (score > bestScore) {
      bestScore = score;
      if (score > alpha) {
        alpha = score;
        if (alpha >= beta) {
          if (moveCaptured(m) === 0 && movePromo(m) === 0) {
            s.killers[ply * 2 + 1] = s.killers[ply * 2];
            s.killers[ply * 2] = m;
          }
          return beta;
        }
      }
    }
  }

  if (legalMoves === 0) {
    return checked ? -MATE_SCORE + ply : 0;
  }

  return alpha;
}

interface ScoredRootMove {
  move: ChessMoveInput;
  packed: number;
  score: number;
}

const DIFFICULTY_CONFIG: Record<Difficulty, { maxDepth: number; timeBudgetMs: number; noiseCp: number }> = {
  easy: { maxDepth: 2, timeBudgetMs: 180, noiseCp: 95 },
  medium: { maxDepth: 3, timeBudgetMs: 850, noiseCp: 18 },
  hard: { maxDepth: 5, timeBudgetMs: 2100, noiseCp: 0 },
};

/**
 * Pure alpha-beta + piece-square table search.
 * Validates root moves via chess.js so every returned move is guaranteed legal.
 */
export function chooseBestMove(
  fen: string,
  difficulty: Difficulty,
  randomFn: () => number = Math.random,
): ChessMoveInput | null {
  const chess = new Chess(fen);
  const legal = chess.moves({ verbose: true });
  if (legal.length === 0) return null;
  if (legal.length === 1) {
    return {
      from: legal[0].from,
      to: legal[0].to,
      promotion: legal[0].promotion as PromotionPiece | undefined,
    };
  }

  const config = DIFFICULTY_CONFIG[difficulty];
  const state = createSearchState(fen);
  state.stopTime = performance.now() + config.timeBudgetMs;

  // Generate root moves and filter to those matching chess.js legal moves
  const count = generatePseudoMoves(state, 0, false);
  const rootMoves: ScoredRootMove[] = [];

  for (let i = 0; i < count; i++) {
    const packed = state.moves[i];
    const from = sq0x88ToAlgebraic(moveFrom(packed));
    const to = sq0x88ToAlgebraic(moveTo(packed));
    const promotion = promoAbsToChar(movePromo(packed));
    const matched = legal.find((lm) => lm.from === from && lm.to === to && lm.promotion === promotion);
    if (matched) {
      rootMoves.push({
        move: { from, to, promotion },
        packed,
        score: 0,
      });
    }
  }

  if (rootMoves.length === 0) {
    return {
      from: legal[0].from,
      to: legal[0].to,
      promotion: legal[0].promotion as PromotionPiece | undefined,
    };
  }

  let bestMove = rootMoves[0].move;
  let bestPacked = rootMoves[0].packed;

  for (let depth = 1; depth <= config.maxDepth; depth++) {
    state.aborted = false;
    let alpha = -INF;
    const beta = INF;
    let iterationBestScore = -INF;
    let iterationBest = rootMoves[0];
    const scoredThisIter: ScoredRootMove[] = [];

    // Order rootMoves so previous iteration's best comes first
    rootMoves.sort((a, b) => (a.packed === bestPacked ? -1 : b.packed === bestPacked ? 1 : b.score - a.score));

    for (const rm of rootMoves) {
      if (!makeMove(state, rm.packed, 0)) continue;
      const score = -alphabeta(state, depth - 1, -beta, -alpha, 1, 0);
      unmakeMove(state, rm.packed, 0);

      if (state.aborted) break;

      const entry = { ...rm, score };
      scoredThisIter.push(entry);

      if (score > iterationBestScore) {
        iterationBestScore = score;
        iterationBest = entry;
      }
      if (score > alpha) {
        alpha = score;
      }
    }

    if (state.aborted) {
      // Keep the completed previous depth's best move
      break;
    }

    // Update root move scores from this completed iteration
    for (const updated of scoredThisIter) {
      const target = rootMoves.find((r) => r.packed === updated.packed);
      if (target) target.score = updated.score;
    }

    if (config.noiseCp > 0 && depth === config.maxDepth) {
      // For Easy/Medium, pick among moves close to the best with slight jitter,
      // while never deliberately throwing away a forced mate.
      const threshold = iterationBestScore > MATE_SCORE - 1000
        ? iterationBestScore
        : iterationBestScore - config.noiseCp;
      const candidates = scoredThisIter.filter((m) => m.score >= threshold);
      const chosen = candidates[Math.floor(randomFn() * candidates.length)] ?? iterationBest;
      bestMove = chosen.move;
      bestPacked = chosen.packed;
    } else {
      bestMove = iterationBest.move;
      bestPacked = iterationBest.packed;
    }

    // Stop early if forced mate found
    if (iterationBestScore >= MATE_SCORE - 100) break;
    if (performance.now() >= state.stopTime) break;
  }

  return bestMove;
}

/**
 * Exposed for unit tests: counts leaf nodes at given depth in the 0x88 engine.
 */
export function perft0x88(fen: string, depth: number): number {
  const s = createSearchState(fen);
  function walk(d: number, ply: number): number {
    if (d === 0) return 1;
    const count = generatePseudoMoves(s, ply, false);
    let nodes = 0;
    for (let i = 0; i < count; i++) {
      const m = s.moves[(ply << 8) + i];
      if (!makeMove(s, m, ply)) continue;
      nodes += walk(d - 1, ply + 1);
      unmakeMove(s, m, ply);
    }
    return nodes;
  }
  return walk(depth, 0);
}
