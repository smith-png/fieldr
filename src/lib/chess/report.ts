import { Chess } from 'chess.js';
import syne500Woff2 from '@fontsource/syne/files/syne-latin-500-normal.woff2?inline';
import syne600Woff2 from '@fontsource/syne/files/syne-latin-600-normal.woff2?inline';
import dmSans400Woff2 from '@fontsource/dm-sans/files/dm-sans-latin-400-normal.woff2?inline';
import dmSans500Woff2 from '@fontsource/dm-sans/files/dm-sans-latin-500-normal.woff2?inline';
import type {
  BoardPiece,
  CapturedSummary,
  ChessMoveRecord,
  Difficulty,
  GameOutcome,
  MovePair,
  PieceColor,
  PieceSymbol,
  Square,
} from './types';

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export interface MaterialPoint {
  /** Half-move index starting at 0 (starting position) */
  ply: number;
  /** 1-based full move number (0 for starting position) */
  moveNumber: number;
  side?: PieceColor;
  san?: string;
  /** White material minus Black material (in pawns; > 0 White ahead, < 0 Black ahead) */
  balance: number;
  isCheck: boolean;
}

export interface ChessReportInput {
  exportedAt: number;
  durationMs: number;
  difficulty: Difficulty;
  playMode: 'computer' | 'online';
  playerColor: PieceColor;
  outcome: GameOutcome;
  pieces: BoardPiece[];
  history: ChessMoveRecord[];
  movePairs: MovePair[];
  captured: CapturedSummary;
  checkedKingSquare: Square | null;
}

export interface ChessReportData {
  title: string;
  dateLabel: string;
  difficultyLabel: string;
  sideLabel: string;
  resultLabel: string;
  moveCountLabel: string;
  durationLabel: string;
  materialSummaryLabel: string;
  pieces: BoardPiece[];
  orientation: PieceColor;
  checkedKingSquare: Square | null;
  movePairs: MovePair[];
  captured: CapturedSummary;
  materialSeries: MaterialPoint[];
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function formatReportDate(ms: number): string {
  const d = new Date(ms);
  const p = (v: number) => String(v).padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function formatReportDuration(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

export function formatReportResult(outcome: GameOutcome): string {
  switch (outcome.status) {
    case 'playing':
      return 'In progress';
    case 'checkmate':
      return outcome.winner === 'w' ? 'White wins (Checkmate)' : 'Black wins (Checkmate)';
    case 'stalemate':
      return 'Draw (Stalemate)';
    case 'draw':
      switch (outcome.reason) {
        case 'agreement':
          return 'Draw (Agreement)';
        case 'repetition':
          return 'Draw (Threefold repetition)';
        case 'insufficient':
          return 'Draw (Insufficient material)';
        case 'fifty-moves':
          return 'Draw (Fifty-move rule)';
        default:
          return 'Draw';
      }
    case 'resigned':
      return outcome.winner === 'w' ? 'White wins (Resignation)' : 'Black wins (Resignation)';
    case 'abandoned':
      return outcome.winner === 'w' ? 'White wins (Abandonment)' : 'Black wins (Abandonment)';
  }
}

export function formatDifficultyLabel(playMode: 'computer' | 'online', difficulty: Difficulty): string {
  if (playMode === 'online') return 'Online';
  switch (difficulty) {
    case 'easy':
      return 'Easy';
    case 'medium':
      return 'Medium';
    case 'hard':
      return 'Hard';
  }
}

function boardMaterialBalance(chess: Chess): number {
  let balance = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell) continue;
      const v = PIECE_VALUES[cell.type];
      balance += cell.color === 'w' ? v : -v;
    }
  }
  return balance;
}

/**
 * Computes material balance (White - Black) after every half-move directly from move history
 * using chess.js without running extra engine searches.
 */
export function computeMaterialHistory(history: ChessMoveRecord[]): MaterialPoint[] {
  const chess = new Chess();
  const points: MaterialPoint[] = [
    {
      ply: 0,
      moveNumber: 0,
      balance: 0,
      isCheck: false,
    },
  ];

  for (let i = 0; i < history.length; i++) {
    const move = history[i];
    try {
      const applied = chess.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion,
      });
      if (!applied) continue;
      points.push({
        ply: i + 1,
        moveNumber: Math.floor(i / 2) + 1,
        side: applied.color,
        san: applied.san,
        balance: boardMaterialBalance(chess),
        isCheck: applied.san.includes('+') || applied.san.includes('#'),
      });
    } catch {
      // Stop cleanly if partial/non-standard history cannot replay further
      break;
    }
  }

  return points;
}

export function buildChessReportData(input: ChessReportInput): ChessReportData {
  const materialSeries = computeMaterialHistory(input.history);
  const fullMoves = input.movePairs.length;
  const halfMoves = input.history.length;
  const moveCountLabel =
    halfMoves === 0
      ? '0 moves'
      : `${fullMoves} ${fullMoves === 1 ? 'move' : 'moves'} (${halfMoves} half-moves)`;

  const adv = input.captured.advantageWhite;
  const materialSummaryLabel =
    adv === 0 ? 'Even (0)' : adv > 0 ? `White +${adv}` : `Black +${Math.abs(adv)}`;

  return {
    title: 'Chess Game Report',
    dateLabel: formatReportDate(input.exportedAt),
    difficultyLabel: formatDifficultyLabel(input.playMode, input.difficulty),
    sideLabel: input.playerColor === 'w' ? 'White' : 'Black',
    resultLabel: formatReportResult(input.outcome),
    moveCountLabel,
    durationLabel: formatReportDuration(input.durationMs),
    materialSummaryLabel,
    pieces: input.pieces,
    orientation: input.playerColor,
    checkedKingSquare: input.checkedKingSquare,
    movePairs: input.movePairs,
    captured: input.captured,
    materialSeries,
  };
}

function pieceSvgInner(type: PieceSymbol, color: PieceColor): string {
  const fill = color === 'w' ? '#F0F2EE' : '#141414';
  const stroke = color === 'w' ? '#0B0B0B' : '#EAECE8';
  const detail = color === 'w' ? '#333333' : '#9B9E98';

  switch (type) {
    case 'p':
      return `<g stroke="${stroke}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <circle cx="18" cy="11.5" r="4.5" fill="${fill}"/>
        <path d="M13.5 17.5h9l-1.5 5.5h-6l-1.5-5.5Z" fill="${fill}"/>
        <path d="M10.5 29.5c0-3 2.5-5 7.5-5s7.5 2 7.5 5H10.5Z" fill="${fill}"/>
        <path d="M9 30.5h18"/>
      </g>`;
    case 'r':
      return `<g stroke="${stroke}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M10 8h3v3h3V8h4v3h3V8h3v6l-2 2v10l2 3.5H10L12 26V16l-2-2V8Z" fill="${fill}"/>
        <path d="M12.5 16h11M12 25.5h12" stroke="${detail}" stroke-width="1.2"/>
        <path d="M9 30.5h18"/>
      </g>`;
    case 'n':
      return `<g stroke="${stroke}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M11 29.5h14l-1.2-3.5c.7-5.5-1.3-11.5-5-15l-.8-3.5-3 2.2c-3.5 1-6 4-6.8 6.8l3.8 1.5c1.5-1.2 3.2-1.4 4.4-.8-.6 3.5-3.4 5.2-5.4 8.8l.4 3.5Z" fill="${fill}"/>
        <circle cx="14" cy="13.5" r="0.9" fill="${stroke}" stroke="none"/>
        <path d="M9 30.5h18"/>
      </g>`;
    case 'b':
      return `<g stroke="${stroke}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <circle cx="18" cy="7" r="1.8" fill="${fill}"/>
        <path d="M18 9c-3.8 2.8-5.5 6.5-4.3 10.2.5 1.5 1.3 2.8 1.3 4.3h6c0-1.5.8-2.8 1.3-4.3C23.5 15.5 21.8 11.8 18 9Z" fill="${fill}"/>
        <path d="M15.5 15.5l5 3.5" stroke="${detail}" stroke-width="1.4"/>
        <path d="M11 29.5c.8-2.6 3-4.5 7-4.5s6.2 1.9 7 4.5H11Z" fill="${fill}"/>
        <path d="M9 30.5h18"/>
      </g>`;
    case 'q':
      return `<g stroke="${stroke}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <circle cx="7.5" cy="11" r="1.5" fill="${fill}"/>
        <circle cx="12.5" cy="8.5" r="1.5" fill="${fill}"/>
        <circle cx="18" cy="7.5" r="1.5" fill="${fill}"/>
        <circle cx="23.5" cy="8.5" r="1.5" fill="${fill}"/>
        <circle cx="28.5" cy="11" r="1.5" fill="${fill}"/>
        <path d="M8.5 12.5 12.5 22l-1 4.5h13l-1-4.5 4-9.5-5 5.5-4.5-8.5-4.5 8.5-5-5.5Z" fill="${fill}"/>
        <path d="M10.5 29.5h15"/>
      </g>`;
    case 'k':
      return `<g stroke="${stroke}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M18 5v6M15.2 7.8h5.6"/>
        <path d="M12.5 26.5c-2.8-2.8-4.5-6.2-3.5-9.5 1-3.2 4.5-4.2 7-1.5l2 2.2 2-2.2c2.5-2.7 6-1.7 7 1.5 1 3.3-.7 6.7-3.5 9.5h-11Z" fill="${fill}"/>
        <path d="M11 29.5h14"/>
      </g>`;
  }
}

function renderInlinePieceSvg(type: PieceSymbol, color: PieceColor, size = 18): string {
  return `<svg viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">${pieceSvgInner(type, color)}</svg>`;
}

export function renderBoardDiagramSvg(data: ChessReportData): string {
  const pad = 22;
  const sqSize = 34;
  const boardSize = sqSize * 8;
  const totalSize = boardSize + pad * 2;
  const pieceMap = new Map<Square, BoardPiece>();
  for (const p of data.pieces) pieceMap.set(p.square, p);

  const squaresSvg: string[] = [];
  const piecesSvg: string[] = [];
  const coordsSvg: string[] = [];

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const fileIdx = data.orientation === 'w' ? col : 7 - col;
      const rankIdx = data.orientation === 'w' ? 7 - row : row;
      const sq = `${FILES[fileIdx]}${rankIdx + 1}` as Square;
      const isLight = (fileIdx + rankIdx) % 2 === 1;
      const x = pad + col * sqSize;
      const y = pad + row * sqSize;

      const isChecked = data.checkedKingSquare === sq;
      const fill = isChecked ? '#B91C1C' : isLight ? '#F0F2EE' : '#1A1A1A';

      squaresSvg.push(`<rect x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" fill="${fill}"/>`);

      const piece = pieceMap.get(sq);
      if (piece) {
        const inset = 2;
        const pSize = sqSize - inset * 2;
        piecesSvg.push(
          `<svg x="${x + inset}" y="${y + inset}" width="${pSize}" height="${pSize}" viewBox="0 0 36 36">${pieceSvgInner(piece.type, piece.color)}</svg>`,
        );
      }
    }
  }

  for (let i = 0; i < 8; i++) {
    const fileIdx = data.orientation === 'w' ? i : 7 - i;
    const rankIdx = data.orientation === 'w' ? 7 - i : i;
    const cx = pad + i * sqSize + sqSize / 2;
    const cy = pad + i * sqSize + sqSize / 2;
    coordsSvg.push(
      `<text x="${cx}" y="${pad + boardSize + 14}" text-anchor="middle" font-size="10" fill="#555855">${FILES[fileIdx]}</text>`,
      `<text x="${pad - 10}" y="${cy + 3.5}" text-anchor="middle" font-size="10" fill="#555855">${rankIdx + 1}</text>`,
    );
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalSize} ${totalSize}" width="100%" style="max-width:300px;height:auto;display:block;" role="img" aria-label="Final chess board position">
    <rect x="${pad - 2}" y="${pad - 2}" width="${boardSize + 4}" height="${boardSize + 4}" fill="none" stroke="#0B0B0B" stroke-width="1.5"/>
    ${squaresSvg.join('')}
    ${piecesSvg.join('')}
    ${coordsSvg.join('')}
  </svg>`;
}

export function renderMaterialGraphSvg(series: MaterialPoint[]): string {
  const w = 620;
  const h = 196;
  const padL = 42;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const zeroY = padT + plotH / 2;

  const maxAbs = Math.max(4, ...series.map((p) => Math.abs(p.balance)));
  const yScaleMax = Math.ceil(maxAbs / 2) * 2;
  const totalPlies = Math.max(1, series.length - 1);

  const xAt = (idx: number) =>
    series.length <= 1 ? padL : padL + (idx / totalPlies) * plotW;
  const yAt = (bal: number) => zeroY - (bal / yScaleMax) * (plotH / 2);

  // Build positive (White advantage) and negative (Black advantage) clamped area paths
  const linePts = series.map((p, idx) => `${xAt(idx).toFixed(1)},${yAt(p.balance).toFixed(1)}`);

  const whitePolyPts = [
    `${xAt(0).toFixed(1)},${zeroY.toFixed(1)}`,
    ...series.map((p, idx) => `${xAt(idx).toFixed(1)},${yAt(Math.max(0, p.balance)).toFixed(1)}`),
    `${xAt(series.length - 1).toFixed(1)},${zeroY.toFixed(1)}`,
  ];

  const blackPolyPts = [
    `${xAt(0).toFixed(1)},${zeroY.toFixed(1)}`,
    ...series.map((p, idx) => `${xAt(idx).toFixed(1)},${yAt(Math.min(0, p.balance)).toFixed(1)}`),
    `${xAt(series.length - 1).toFixed(1)},${zeroY.toFixed(1)}`,
  ];

  // Y gridlines: +max, +max/2, 0, -max/2, -max
  const yTicks = [yScaleMax, yScaleMax / 2, 0, -yScaleMax / 2, -yScaleMax];
  const yGridSvg = yTicks
    .map((val) => {
      const y = yAt(val).toFixed(1);
      const isZero = val === 0;
      const label = val > 0 ? `+${val}` : String(val);
      return `
        <line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="${isZero ? '#0B0B0B' : '#D5D8D3'}" stroke-width="${isZero ? '1.3' : '0.8'}" ${isZero ? '' : 'stroke-dasharray="3 3"'}/>
        <text x="${padL - 8}" y="${Number(y) + 3.5}" text-anchor="end" font-size="10" fill="${isZero ? '#0B0B0B' : '#555855'}">${label}</text>
      `;
    })
    .join('');

  // X-axis labels by move number
  const maxMove = series.length > 1 ? series[series.length - 1].moveNumber : 1;
  const tickStep = Math.max(1, Math.ceil(maxMove / 8));
  const xTicksSvg: string[] = [];
  const seenMoves = new Set<number>();

  for (let idx = 0; idx < series.length; idx++) {
    const mv = series[idx].moveNumber;
    if (mv === 0 || seenMoves.has(mv)) continue;
    if (mv === 1 || mv === maxMove || mv % tickStep === 0) {
      seenMoves.add(mv);
      const x = xAt(idx).toFixed(1);
      xTicksSvg.push(
        `<line x1="${x}" y1="${h - padB}" x2="${x}" y2="${h - padB + 4}" stroke="#888B86" stroke-width="0.9"/>`,
        `<text x="${x}" y="${h - padB + 16}" text-anchor="middle" font-size="10" fill="#555855">${mv}</text>`,
      );
    }
  }

  const checkDotsSvg = series
    .map((p, idx) =>
      p.isCheck
        ? `<circle cx="${xAt(idx).toFixed(1)}" cy="${yAt(p.balance).toFixed(1)}" r="3.2" fill="#B91C1C" stroke="#FFFFFF" stroke-width="1"/>`
        : '',
    )
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" style="height:auto;display:block;" role="img" aria-label="Material balance graph per half-move">
    <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH / 2}" fill="#FFFFFF" opacity="0.65"/>
    <rect x="${padL}" y="${zeroY}" width="${plotW}" height="${plotH / 2}" fill="#ECEEE9" opacity="0.65"/>
    ${yGridSvg}
    <polygon points="${whitePolyPts.join(' ')}" fill="#FFFFFF" stroke="none"/>
    <polygon points="${blackPolyPts.join(' ')}" fill="#1A1A1A" opacity="0.22"/>
    <polyline points="${linePts.join(' ')}" fill="none" stroke="#0B0B0B" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    ${checkDotsSvg}
    <line x1="${padL}" y1="${h - padB}" x2="${w - padR}" y2="${h - padB}" stroke="#C8CCC5" stroke-width="1"/>
    ${xTicksSvg.join('')}
    <text x="${padL + 6}" y="${padT + 12}" font-size="9.5" font-weight="500" fill="#555855">White advantage</text>
    <text x="${padL + 6}" y="${h - padB - 6}" font-size="9.5" font-weight="500" fill="#555855">Black advantage</text>
    <text x="${w - padR}" y="${h - 4}" text-anchor="end" font-size="9.5" fill="#555855">Move number</text>
  </svg>`;
}

function isCheckSan(san?: string): boolean {
  return Boolean(san && (san.includes('+') || san.includes('#')));
}

export function buildChessReportHtml(data: ChessReportData): string {
  const boardSvg = renderBoardDiagramSvg(data);
  const graphSvg = renderMaterialGraphSvg(data.materialSeries);

  const moveRowsHtml =
    data.movePairs.length === 0
      ? `<tr><td colspan="3" style="padding:14px 8px;color:#555855;text-align:center;">No moves recorded yet.</td></tr>`
      : data.movePairs
          .map((pair) => {
            const wSan = pair.white ?? '';
            const bSan = pair.black ?? '';
            const wClass = isCheckSan(wSan) ? 'check-move' : '';
            const bClass = isCheckSan(bSan) ? 'check-move' : '';
            return `<tr>
              <td class="mv-num">${pair.moveNumber}.</td>
              <td class="${wClass}">${escapeHtml(wSan)}</td>
              <td class="${bClass}">${escapeHtml(bSan)}</td>
            </tr>`;
          })
          .join('');

  const byWhiteIcons =
    data.captured.byWhite.length === 0
      ? `<span class="muted">None</span>`
      : data.captured.byWhite.map((p) => renderInlinePieceSvg(p, 'b', 20)).join('');

  const byBlackIcons =
    data.captured.byBlack.length === 0
      ? `<span class="muted">None</span>`
      : data.captured.byBlack.map((p) => renderInlinePieceSvg(p, 'w', 20)).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(data.title)}</title>
<style>
  @font-face {
    font-family: 'Syne Report';
    src: url('${syne500Woff2}') format('woff2');
    font-weight: 500;
    font-style: normal;
    font-display: swap;
  }
  @font-face {
    font-family: 'Syne Report';
    src: url('${syne600Woff2}') format('woff2');
    font-weight: 600;
    font-style: normal;
    font-display: swap;
  }
  @font-face {
    font-family: 'DM Sans Report';
    src: url('${dmSans400Woff2}') format('woff2');
    font-weight: 400;
    font-style: normal;
    font-display: swap;
  }
  @font-face {
    font-family: 'DM Sans Report';
    src: url('${dmSans500Woff2}') format('woff2');
    font-weight: 500;
    font-style: normal;
    font-display: swap;
  }

  @page {
    size: A4;
    margin: 14mm;
  }

  * {
    box-sizing: border-box;
  }

  html, body {
    margin: 0;
    padding: 0;
    color: #0B0B0B;
    background: linear-gradient(180deg, #F0F2EE 0%, #FFFFFF 100%);
    font-family: 'DM Sans Report', 'DM Sans', system-ui, -apple-system, sans-serif;
    font-size: 13px;
    line-height: 1.5;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .sheet {
    max-width: 780px;
    margin: 0 auto;
    padding: 28px 24px 36px;
  }

  .header {
    border-bottom: 1.5px solid #0B0B0B;
    padding-bottom: 14px;
    margin-bottom: 20px;
    break-inside: avoid;
  }

  h1, h2 {
    font-family: 'Syne Report', 'Syne', system-ui, sans-serif;
    font-weight: 600;
    margin: 0;
    letter-spacing: -0.025em;
    color: #0B0B0B;
  }

  h1 {
    font-size: 26px;
    line-height: 1.15;
  }

  h2 {
    font-size: 15px;
    letter-spacing: -0.02em;
    margin-bottom: 10px;
  }

  .meta-sub {
    margin-top: 4px;
    color: #555855;
    font-size: 12px;
  }

  .stats-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
    margin-bottom: 20px;
    break-inside: avoid;
  }

  .stat-cell {
    background: #FFFFFF;
    border: 1px solid #D5D8D3;
    border-radius: 8px;
    padding: 10px 12px;
  }

  .stat-label {
    font-size: 11px;
    color: #555855;
    margin-bottom: 2px;
  }

  .stat-value {
    font-size: 14px;
    font-weight: 500;
    color: #0B0B0B;
    font-variant-numeric: tabular-nums;
  }

  .section-card {
    background: #FFFFFF;
    border: 1px solid #D5D8D3;
    border-radius: 10px;
    padding: 16px;
    margin-bottom: 16px;
    break-inside: avoid;
  }

  .top-split {
    display: grid;
    grid-template-columns: 300px minmax(0, 1fr);
    gap: 18px;
    align-items: start;
    margin-bottom: 16px;
    break-inside: avoid;
  }

  .captured-group {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .cap-row {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px 12px;
    border-radius: 8px;
    background: #F0F2EE;
    border: 1px solid #DCE0D9;
  }

  .cap-title {
    font-size: 11px;
    font-weight: 500;
    color: #0B0B0B;
  }

  .cap-icons {
    display: flex;
    flex-wrap: wrap;
    gap: 3px;
    align-items: center;
    min-height: 22px;
  }

  .muted {
    color: #555855;
    font-size: 12px;
  }

  .moves-table {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
  }

  .moves-table th {
    text-align: left;
    font-size: 11px;
    font-weight: 500;
    color: #555855;
    padding: 6px 10px;
    border-bottom: 1px solid #0B0B0B;
    background: #F0F2EE;
  }

  .moves-table td {
    padding: 5px 10px;
    border-bottom: 1px solid #ECEEE9;
    font-size: 13px;
    font-weight: 400;
  }

  .moves-table tr {
    break-inside: avoid;
  }

  .mv-num {
    width: 56px;
    color: #555855;
    font-weight: 400;
  }

  .check-move {
    color: #B91C1C;
    font-weight: 500;
  }

  .legend-note {
    margin-top: 6px;
    font-size: 11px;
    color: #555855;
  }

  @media (max-width: 640px) {
    .stats-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .top-split {
      grid-template-columns: 1fr;
    }
  }

  @media print {
    html, body {
      background: linear-gradient(180deg, #F0F2EE 0%, #FFFFFF 100%);
    }
    .sheet {
      padding: 0;
      max-width: none;
    }
  }
</style>
</head>
<body>
  <main class="sheet">
    <header class="header">
      <h1>${escapeHtml(data.title)}</h1>
      <div class="meta-sub">${escapeHtml(data.dateLabel)}</div>
    </header>

    <section class="stats-grid" aria-label="Game summary">
      <div class="stat-cell">
        <div class="stat-label">Result</div>
        <div class="stat-value">${escapeHtml(data.resultLabel)}</div>
      </div>
      <div class="stat-cell">
        <div class="stat-label">Difficulty</div>
        <div class="stat-value">${escapeHtml(data.difficultyLabel)} · ${escapeHtml(data.sideLabel)}</div>
      </div>
      <div class="stat-cell">
        <div class="stat-label">Duration</div>
        <div class="stat-value">${escapeHtml(data.durationLabel)}</div>
      </div>
      <div class="stat-cell">
        <div class="stat-label">Moves</div>
        <div class="stat-value">${escapeHtml(data.moveCountLabel)}</div>
      </div>
      <div class="stat-cell">
        <div class="stat-label">Material balance</div>
        <div class="stat-value">${escapeHtml(data.materialSummaryLabel)}</div>
      </div>
      <div class="stat-cell">
        <div class="stat-label">Exported</div>
        <div class="stat-value">${escapeHtml(data.dateLabel)}</div>
      </div>
    </section>

    <section class="section-card">
      <div class="top-split">
        <div>
          <h2>Final position</h2>
          ${boardSvg}
        </div>
        <div class="captured-group">
          <h2>Captured pieces</h2>
          <div class="cap-row">
            <div class="cap-title">Captured by White</div>
            <div class="cap-icons">${byWhiteIcons}</div>
          </div>
          <div class="cap-row">
            <div class="cap-title">Captured by Black</div>
            <div class="cap-icons">${byBlackIcons}</div>
          </div>
          <div class="cap-row">
            <div class="cap-title">Final material balance</div>
            <div style="font-size:14px;font-weight:500;font-variant-numeric:tabular-nums;">${escapeHtml(data.materialSummaryLabel)}</div>
          </div>
        </div>
      </div>
    </section>

    <section class="section-card">
      <h2>Material balance by half-move</h2>
      ${graphSvg}
      <div class="legend-note">Material advantage computed from piece values (P=1, N=3, B=3, R=5, Q=9). Red markers indicate check.</div>
    </section>

    <section class="section-card">
      <h2>Moves</h2>
      <table class="moves-table">
        <thead>
          <tr>
            <th>#</th>
            <th>White</th>
            <th>Black</th>
          </tr>
        </thead>
        <tbody>
          ${moveRowsHtml}
        </tbody>
      </table>
    </section>
  </main>
</body>
</html>`;
}

export function chessReportFileName(at: number): string {
  const d = new Date(at);
  const p = (v: number) => String(v).padStart(2, '0');
  return `chess-report-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.html`;
}

export function downloadChessReportHtml(input: ChessReportInput): string {
  const data = buildChessReportData(input);
  const html = buildChessReportHtml(data);
  const filename = chessReportFileName(input.exportedAt);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return filename;
}
