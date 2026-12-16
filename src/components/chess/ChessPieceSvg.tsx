import type { PieceColor, PieceSymbol } from '../../lib/chess/types';

interface ChessPieceSvgProps {
  type: PieceSymbol;
  color: PieceColor;
  size?: number;
  className?: string;
}

/**
 * Crisp Staunton-style inline SVG piece silhouettes in matte ivory (#F0F2EE) and near-black (#111111).
 * Avoids Unicode chess characters that may render as emoji on mobile devices.
 */
export function ChessPieceSvg({ type, color, size = 22, className }: ChessPieceSvgProps) {
  const fill = color === 'w' ? '#F0F2EE' : '#141414';
  const stroke = color === 'w' ? '#1A1A1A' : '#D4D6D2';
  const detail = color === 'w' ? '#3A3A3A' : '#8E918B';

  return (
    <svg
      viewBox="0 0 36 36"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      fill="none"
    >
      {type === 'p' && (
        <g stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="11.5" r="4.5" fill={fill} />
          <path d="M13.5 17.5h9l-1.5 5.5h-6l-1.5-5.5Z" fill={fill} />
          <path d="M10.5 29.5c0-3 2.5-5 7.5-5s7.5 2 7.5 5H10.5Z" fill={fill} />
          <path d="M9 30.5h18" />
        </g>
      )}
      {type === 'r' && (
        <g stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M10 8h3v3h3V8h4v3h3V8h3v6l-2 2v10l2 3.5H10L12 26V16l-2-2V8Z"
            fill={fill}
          />
          <path d="M12.5 16h11M12 25.5h12" stroke={detail} strokeWidth="1.2" />
          <path d="M9 30.5h18" />
        </g>
      )}
      {type === 'n' && (
        <g stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M11 29.5h14l-1.2-3.5c.7-5.5-1.3-11.5-5-15l-.8-3.5-3 2.2c-3.5 1-6 4-6.8 6.8l3.8 1.5c1.5-1.2 3.2-1.4 4.4-.8-.6 3.5-3.4 5.2-5.4 8.8l.4 3.5Z"
            fill={fill}
          />
          <circle cx="14" cy="13.5" r="0.9" fill={stroke} stroke="none" />
          <path d="M9 30.5h18" />
        </g>
      )}
      {type === 'b' && (
        <g stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="7" r="1.8" fill={fill} />
          <path
            d="M18 9c-3.8 2.8-5.5 6.5-4.3 10.2.5 1.5 1.3 2.8 1.3 4.3h6c0-1.5.8-2.8 1.3-4.3C23.5 15.5 21.8 11.8 18 9Z"
            fill={fill}
          />
          <path d="M15.5 15.5l5 3.5" stroke={detail} strokeWidth="1.4" />
          <path d="M11 29.5c.8-2.6 3-4.5 7-4.5s6.2 1.9 7 4.5H11Z" fill={fill} />
          <path d="M9 30.5h18" />
        </g>
      )}
      {type === 'q' && (
        <g stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="7.5" cy="11" r="1.5" fill={fill} />
          <circle cx="12.5" cy="8.5" r="1.5" fill={fill} />
          <circle cx="18" cy="7.5" r="1.5" fill={fill} />
          <circle cx="23.5" cy="8.5" r="1.5" fill={fill} />
          <circle cx="28.5" cy="11" r="1.5" fill={fill} />
          <path
            d="M8.5 12.5 12.5 22l-1 4.5h13l-1-4.5 4-9.5-5 5.5-4.5-8.5-4.5 8.5-5-5.5Z"
            fill={fill}
          />
          <path d="M10.5 29.5h15" />
        </g>
      )}
      {type === 'k' && (
        <g stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 5v6M15.2 7.8h5.6" />
          <path
            d="M12.5 26.5c-2.8-2.8-4.5-6.2-3.5-9.5 1-3.2 4.5-4.2 7-1.5l2 2.2 2-2.2c2.5-2.7 6-1.7 7 1.5 1 3.3-.7 6.7-3.5 9.5h-11Z"
            fill={fill}
          />
          <path d="M11 29.5h14" />
        </g>
      )}
    </svg>
  );
}
