import {
  CHESS_PIECE_SPRITES,
  getPiecePalette,
  getPieceStrokeWidths,
  PIECE_TYPES,
} from '../../lib/chess/pieceSprites';
import type { PieceColor, PieceSymbol } from '../../lib/chess/types';

interface ChessPieceSvgProps {
  type: PieceSymbol;
  color: PieceColor;
  size?: number;
  className?: string;
}

/**
 * Crisp Staunton-style inline SVG piece silhouettes matching the 2D board symbols
 * with double outlines (contrasting inner edge + same-colour outer halo) and fine detail lines.
 */
export function ChessPieceSvg({ type, color, size = 22, className }: ChessPieceSvgProps) {
  const def = CHESS_PIECE_SPRITES[type];
  const pal = getPiecePalette(color);
  const stroke = getPieceStrokeWidths(size);

  return (
    <svg
      viewBox="0 0 36 36"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      fill="none"
    >
      <g strokeLinecap="round" strokeLinejoin="round">
        <g
          fill="none"
          stroke={pal.halo}
          strokeWidth={stroke.haloWidth}
          vectorEffect="non-scaling-stroke"
        >
          {def.silhouettePaths.map((d, idx) => (
            <path key={idx} d={d} />
          ))}
        </g>
        <g
          fill="none"
          stroke={pal.outline}
          strokeWidth={stroke.outlineWidth}
          vectorEffect="non-scaling-stroke"
        >
          {def.silhouettePaths.map((d, idx) => (
            <path key={idx} d={d} />
          ))}
        </g>
        <g fill={pal.fill} stroke="none">
          {def.silhouettePaths.map((d, idx) => (
            <path key={idx} d={d} />
          ))}
        </g>
        <g
          fill="none"
          stroke={pal.detail}
          strokeWidth={stroke.detailWidth}
          vectorEffect="non-scaling-stroke"
        >
          {def.detailPaths.map((d, idx) => (
            <path key={idx} d={d} />
          ))}
          {def.accentDots?.map((dot, idx) => (
            <circle
              key={idx}
              cx={dot.cx}
              cy={dot.cy}
              r={dot.r}
              fill={pal.detail}
              stroke="none"
            />
          ))}
        </g>
      </g>
    </svg>
  );
}

/**
 * Hidden specimen matrix rendering all 24 piece-on-square combinations
 * (6 piece types x 2 piece colours x ivory/charcoal squares) for legibility tests.
 */
export function ChessPieceSpecimenMatrix({ size = 56 }: { size?: number }) {
  const rows: ReadonlyArray<{ color: PieceColor; squareBg: string; label: string }> = [
    { color: 'w', squareBg: '#F0F2EE', label: 'white-on-ivory' },
    { color: 'w', squareBg: '#1A1A1A', label: 'white-on-charcoal' },
    { color: 'b', squareBg: '#F0F2EE', label: 'black-on-ivory' },
    { color: 'b', squareBg: '#1A1A1A', label: 'black-on-charcoal' },
  ];

  return (
    <div
      data-testid="chess-piece-specimen-matrix"
      className="grid grid-cols-6 gap-2 bg-[#262825] p-3"
    >
      {rows.flatMap((r) =>
        PIECE_TYPES.map((type) => (
          <div
            key={`${r.label}-${type}`}
            data-combo={`${r.color}-${type}-on-${r.label.endsWith('ivory') ? 'ivory' : 'charcoal'}`}
            style={{ backgroundColor: r.squareBg, width: size, height: size }}
            className="flex items-center justify-center rounded-sm border border-[#3A3C38]"
          >
            <ChessPieceSvg type={type} color={r.color} size={Math.round(size * 0.82)} />
          </div>
        )),
      )}
    </div>
  );
}
