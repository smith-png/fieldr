import type { PieceColor, PieceSymbol } from './types';

export const PIECE_TYPES: readonly PieceSymbol[] = ['p', 'r', 'n', 'b', 'q', 'k'];

export interface PieceSpriteDef {
  label: string;
  /** Closed body silhouettes rendered in 3 passes: outer halo, inner outline, solid fill. */
  silhouettePaths: readonly string[];
  /** Contrasting interior linework: base rings, collar, waist, cleft, mane, crown band. */
  detailPaths: readonly string[];
  /** Small filled contrasting accents (e.g. knight eye). */
  accentDots?: readonly { cx: number; cy: number; r: number }[];
}

export interface PiecePalette {
  fill: string;
  outline: string;
  halo: string;
  detail: string;
}

export interface PieceStrokeWidths {
  haloWidth: number;
  outlineWidth: number;
  detailWidth: number;
}

function circlePath(cx: number, cy: number, r: number): string {
  const left = (cx - r).toFixed(2);
  const d = (r * 2).toFixed(2);
  const rStr = r.toFixed(2);
  return `M${left} ${cy.toFixed(2)}a${rStr} ${rStr} 0 1 0 ${d} 0a${rStr} ${rStr} 0 1 0 -${d} 0Z`;
}

/**
 * Unified 36x36 Staunton piece silhouettes and detail linework shared across
 * the 2D top-down board, captured pieces tray, promotion picker, and Export report.
 */
export const CHESS_PIECE_SPRITES: Record<PieceSymbol, PieceSpriteDef> = {
  p: {
    label: 'Pawn',
    silhouettePaths: [
      'M10.5 30.5V28.4C10.5 26.2 12.6 24.8 14.5 24L15.4 17.5L13.4 16.9C12.8 16.7 12.8 15.6 13.5 15.3L15.2 14.7A4.3 4.3 0 1 1 20.8 14.7L22.5 15.3C23.2 15.6 23.2 16.7 22.6 16.9L20.6 17.5L21.5 24C23.4 24.8 25.5 26.2 25.5 28.4V30.5Z',
    ],
    detailPaths: [
      'M11.5 28.3H24.5',
      'M13.2 25.8H22.8',
      'M15.1 21.8H20.9',
      'M14.1 16.1H21.9',
      'M15.5 14.3Q18 15.1 20.5 14.3',
    ],
  },
  r: {
    label: 'Rook',
    silhouettePaths: [
      'M9.5 30.5V28.2L11.4 25.6L12.5 15.4L10.2 13.6V7.5H13.6V10.7H16.3V7.5H19.7V10.7H22.4V7.5H25.8V13.6L23.5 15.4L24.6 25.6L26.5 28.2V30.5Z',
    ],
    detailPaths: [
      'M10.6 28.3H25.4',
      'M12.2 25.7H23.8',
      'M12.4 20.9H23.6',
      'M11.1 13.9H24.9',
      'M13.6 10.7V11.8M16.3 10.7V11.8M19.7 10.7V11.8M22.4 10.7V11.8',
    ],
  },
  n: {
    label: 'Knight',
    silhouettePaths: [
      'M10 30.5V28.3L11.8 25.8C12.4 22.8 14.4 20.6 16 18.2C14.5 17.7 12.6 18.1 10.5 19.3L8.3 18.1C7.7 17.6 7.6 16.4 8.2 15.5L11.9 10.9C12.9 9.7 14.2 8.7 15.4 8.1L15.9 5.5L18.3 7.6L19.8 5.8L20.2 8.4C24.3 10.8 26.2 16.8 24.4 25.8L26 28.3V30.5Z',
    ],
    detailPaths: [
      'M11 28.3H25',
      'M12.5 25.8H23.5',
      'M20.1 10.3C22.8 13.4 23.6 18.5 22.2 23.9',
      'M18.8 11.4C21 14.4 21.6 18.6 20.5 23.2',
      'M9.9 16.6Q10.9 16.3 11.1 17.2',
      'M15.4 16.8Q16.8 15.2 17.4 13',
    ],
    accentDots: [{ cx: 13.5, cy: 12.1, r: 1.05 }],
  },
  b: {
    label: 'Bishop',
    silhouettePaths: [
      'M10 30.5V28.4L12 25.7C13.2 24.4 14.3 23.4 14.6 22.3L12.8 21.7C12.1 21.4 12.1 20.3 12.9 20L14.2 19.6C12.3 16.4 13.4 11.8 16.7 8.9A1.9 1.9 0 1 1 19.3 8.9C22.6 11.8 23.7 16.4 21.8 19.6L23.1 20C23.9 20.3 23.9 21.4 23.2 21.7L21.4 22.3C21.7 23.4 22.8 24.4 24 25.7L26 28.4V30.5Z',
    ],
    detailPaths: [
      'M11 28.4H25',
      'M12.6 25.8H23.4',
      'M14.7 22.7H21.3',
      'M13.6 20.8H22.4',
      'M16.8 9.1H19.2',
      'M15.4 12.9L21.2 17.7',
    ],
  },
  q: {
    label: 'Queen',
    silhouettePaths: [
      'M10 30.5V28.3L11.9 25.7L12.4 22.6L7.6 12.6L11.4 16.4L12.8 9.6L15.5 15.8L18 8.5L20.5 15.8L23.2 9.6L24.6 16.4L28.4 12.6L23.6 22.6L24.1 25.7L26 28.3V30.5Z',
      circlePath(7.3, 11.4, 1.55),
      circlePath(12.6, 8.6, 1.55),
      circlePath(18.0, 7.3, 1.65),
      circlePath(23.4, 8.6, 1.55),
      circlePath(28.7, 11.4, 1.55),
    ],
    detailPaths: [
      'M11 28.3H25',
      'M12.4 25.7H23.6',
      'M12.8 23H23.2',
      'M13.4 20.9H22.6',
      'M15.4 20.4L13.8 14.5M18 20.4V12.5M20.6 20.4L22.2 14.5',
    ],
  },
  k: {
    label: 'King',
    silhouettePaths: [
      // Bold Latin cross seated solidly on top of crown
      'M16.7 4.2H19.3V6H21.4V8.4H19.3V11.4H16.7V8.4H14.6V6H16.7Z',
      // Royal crown, collar, waist, and stepped pedestal base
      'M10 30.5V28.3L12 25.7L12.8 22.8C11.4 20.8 9.2 18.2 9.4 15.6C9.6 13 12.6 12 15.2 12.5C16 11.4 17 11 18 11C19 11 20 11.4 20.8 12.5C23.4 12 26.4 13 26.6 15.6C26.8 18.2 24.6 20.8 23.2 22.8L24 25.7L26 28.3V30.5Z',
    ],
    detailPaths: [
      'M11 28.3H25',
      'M12.6 25.8H23.4',
      'M13.1 22.9H22.9',
      'M12.5 21H23.5',
      'M11 18.2Q18 19.6 25 18.2',
      'M10.4 16.3Q18 17.7 25.6 16.3',
      'M18 11.6V16.9',
      'M15.2 12.7Q14.4 14.6 14.8 16.8',
      'M20.8 12.7Q21.6 14.6 21.2 16.8',
      'M16.4 11.3H19.6',
    ],
  },
};

export function getPiecePalette(color: PieceColor): PiecePalette {
  return color === 'w'
    ? {
        fill: '#F0F2EE',
        outline: '#111111',
        halo: '#F0F2EE',
        detail: '#111111',
      }
    : {
        fill: '#111111',
        outline: '#F0F2EE',
        halo: '#111111',
        detail: '#F0F2EE',
      };
}

/**
 * Returns stroke widths for non-scaling-stroke so that:
 * - At board/diagram scale (>= 32px): fill covers the inner half, leaving 1.5px inner outline + 1px outer halo.
 * - At compact inline icon scale (18-24px): strokes taper gently so small captured pieces remain crisp.
 */
export function getPieceStrokeWidths(renderSizePx = 70): PieceStrokeWidths {
  const k = Math.max(0.58, Math.min(1, renderSizePx / 32));
  return {
    haloWidth: Number((5 * k).toFixed(2)),
    outlineWidth: Number((3 * k).toFixed(2)),
    detailWidth: Number((1.15 * k).toFixed(2)),
  };
}

export function renderPieceSvgInnerHtml(
  type: PieceSymbol,
  color: PieceColor,
  renderSizePx = 30,
): string {
  const def = CHESS_PIECE_SPRITES[type];
  const pal = getPiecePalette(color);
  const w = getPieceStrokeWidths(renderSizePx);

  const halo = def.silhouettePaths
    .map((d) => `<path d="${d}"/>`)
    .join('');
  const outline = def.silhouettePaths
    .map((d) => `<path d="${d}"/>`)
    .join('');
  const fill = def.silhouettePaths
    .map((d) => `<path d="${d}"/>`)
    .join('');
  const details = def.detailPaths
    .map((d) => `<path d="${d}"/>`)
    .join('');
  const dots = (def.accentDots ?? [])
    .map((dot) => `<circle cx="${dot.cx}" cy="${dot.cy}" r="${dot.r}" fill="${pal.detail}" stroke="none"/>`)
    .join('');

  return `<g stroke-linecap="round" stroke-linejoin="round">
    <g fill="none" stroke="${pal.halo}" stroke-width="${w.haloWidth}" vector-effect="non-scaling-stroke">${halo}</g>
    <g fill="none" stroke="${pal.outline}" stroke-width="${w.outlineWidth}" vector-effect="non-scaling-stroke">${outline}</g>
    <g fill="${pal.fill}" stroke="none">${fill}</g>
    <g fill="none" stroke="${pal.detail}" stroke-width="${w.detailWidth}" vector-effect="non-scaling-stroke">${details}${dots}</g>
  </g>`;
}

/**
 * Renders a self-contained SVG matrix showing all 24 piece-on-square combinations
 * (6 types x 2 piece colours x 2 square colours) for visual verification & testing.
 */
export function renderAllPieceCombinationsMatrixSvg(): string {
  const tile = 72;
  const gap = 8;
  const pad = 16;
  const cols = PIECE_TYPES.length;
  const rows = 4; // W on ivory, W on charcoal, B on ivory, B on charcoal
  const width = pad * 2 + cols * tile + (cols - 1) * gap;
  const height = pad * 2 + rows * tile + (rows - 1) * gap;

  const combos: Array<{ pieceColor: PieceColor; squareBg: '#F0F2EE' | '#1A1A1A'; squareName: string }> = [
    { pieceColor: 'w', squareBg: '#F0F2EE', squareName: 'ivory' },
    { pieceColor: 'w', squareBg: '#1A1A1A', squareName: 'charcoal' },
    { pieceColor: 'b', squareBg: '#F0F2EE', squareName: 'ivory' },
    { pieceColor: 'b', squareBg: '#1A1A1A', squareName: 'charcoal' },
  ];

  const cells: string[] = [];
  combos.forEach((rowCfg, r) => {
    PIECE_TYPES.forEach((type, c) => {
      const x = pad + c * (tile + gap);
      const y = pad + r * (tile + gap);
      const pInset = 5;
      const pSize = tile - pInset * 2;
      cells.push(
        `<g data-combo="${rowCfg.pieceColor}-${type}-on-${rowCfg.squareName}">` +
          `<rect x="${x}" y="${y}" width="${tile}" height="${tile}" rx="4" fill="${rowCfg.squareBg}" stroke="#3A3C38" stroke-width="1"/>` +
          `<svg x="${x + pInset}" y="${y + pInset}" width="${pSize}" height="${pSize}" viewBox="0 0 36 36">${renderPieceSvgInnerHtml(type, rowCfg.pieceColor, pSize)}</svg>` +
          `</g>`,
      );
    });
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="All 12 piece-on-square combinations">
    <rect x="0" y="0" width="${width}" height="${height}" fill="#262825"/>
    ${cells.join('')}
  </svg>`;
}
