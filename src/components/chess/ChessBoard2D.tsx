import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type {
  BoardPiece,
  ChessMoveRecord,
  LegalTarget,
  PieceColor,
  PieceSymbol,
  Square,
} from '../../lib/chess/types';
import { STAGE_SANS } from '../stage/StageControls';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

const PAD = 32;
const SQ = 80;
const BOARD = SQ * 8; // 640
const TOTAL = BOARD + PAD * 2; // 704

interface TrackedPiece extends BoardPiece {
  id: number;
}

interface FadingPiece extends TrackedPiece {
  fading: boolean;
}

interface ChessBoard2DProps {
  pieces: BoardPiece[];
  orientation: PieceColor;
  selectedSquare: Square | null;
  legalTargets: LegalTarget[];
  lastMove: { from: Square; to: Square } | null;
  lastMoveRecord?: ChessMoveRecord | null;
  checkedKingSquare: Square | null;
  reducedMotion: boolean;
  dark: boolean;
  onSquareTap: (square: Square) => void;
}

function squareToGrid(square: Square, orientation: PieceColor): { col: number; row: number } {
  const fileIdx = square.charCodeAt(0) - 97;
  const rankIdx = square.charCodeAt(1) - 49;
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? 7 - rankIdx : rankIdx;
  return { col, row };
}

function pieceColors(color: PieceColor): React.CSSProperties {
  return color === 'w'
    ? ({
        ['--p-fill' as string]: '#F0F2EE',
        ['--p-stroke' as string]: '#1A1A1A',
        ['--p-detail' as string]: '#3A3A3A',
      } as React.CSSProperties)
    : ({
        ['--p-fill' as string]: '#111111',
        ['--p-stroke' as string]: '#D8DAD5',
        ['--p-detail' as string]: '#8C8F89',
      } as React.CSSProperties);
}

/**
 * Flat top-down 2D chessboard rendered with crisp monochrome SVG.
 * Defines the six Staunton piece silhouettes once as reusable <symbol> elements.
 */
export function ChessBoard2D({
  pieces,
  orientation,
  selectedSquare,
  legalTargets,
  lastMove,
  lastMoveRecord,
  checkedKingSquare,
  reducedMotion,
  dark,
  onSquareTap,
}: ChessBoard2DProps) {
  const symPrefix = useId().replaceAll(':', '');
  const boardWrapRef = useRef<HTMLDivElement>(null);
  const nextIdRef = useRef(1);
  const squareIdsRef = useRef<Map<Square, { id: number; color: PieceColor; type: PieceSymbol }>>(
    new Map(),
  );
  const prevPiecesRef = useRef<BoardPiece[]>(pieces);

  const [trackedPieces, setTrackedPieces] = useState<TrackedPiece[]>(() => {
    const init: TrackedPiece[] = [];
    for (const p of pieces) {
      const id = nextIdRef.current++;
      squareIdsRef.current.set(p.square, { id, color: p.color, type: p.type });
      init.push({ ...p, id });
    }
    return init;
  });

  const [fadingCaptures, setFadingCaptures] = useState<FadingPiece[]>([]);
  const fadeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const el = boardWrapRef.current;
    if (!el) return;
    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
    };
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => el.removeEventListener('touchmove', onTouchMove);
  }, []);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const prevMap = squareIdsRef.current;
    const nextMap = new Map<Square, { id: number; color: PieceColor; type: PieceSymbol }>();
    const consumedFrom = new Set<Square>();
    let capturedGhost: TrackedPiece | null = null;

    if (lastMoveRecord) {
      const movedMeta = prevMap.get(lastMoveRecord.from);
      const targetPiece = pieces.find((p) => p.square === lastMoveRecord.to);
      if (movedMeta && targetPiece && movedMeta.color === targetPiece.color) {
        nextMap.set(lastMoveRecord.to, {
          id: movedMeta.id,
          color: targetPiece.color,
          type: targetPiece.type,
        });
        consumedFrom.add(lastMoveRecord.from);
      }

      if (lastMoveRecord.castleRook) {
        const rookMeta = prevMap.get(lastMoveRecord.castleRook.from);
        const rookPiece = pieces.find((p) => p.square === lastMoveRecord.castleRook!.to);
        if (rookMeta && rookPiece && rookMeta.color === rookPiece.color) {
          nextMap.set(lastMoveRecord.castleRook.to, {
            id: rookMeta.id,
            color: rookPiece.color,
            type: rookPiece.type,
          });
          consumedFrom.add(lastMoveRecord.castleRook.from);
        }
      }

      if (!reducedMotion && lastMoveRecord.capturedSquare) {
        const capMeta = prevMap.get(lastMoveRecord.capturedSquare);
        const prevCap = prevPiecesRef.current.find(
          (p) => p.square === lastMoveRecord.capturedSquare,
        );
        if (capMeta && prevCap) {
          capturedGhost = { ...prevCap, id: capMeta.id };
        }
      }
    }

    const result: TrackedPiece[] = [];
    for (const p of pieces) {
      const assigned = nextMap.get(p.square);
      if (assigned) {
        result.push({ ...p, id: assigned.id });
        continue;
      }
      const existing = prevMap.get(p.square);
      if (
        existing &&
        !consumedFrom.has(p.square) &&
        existing.color === p.color &&
        existing.type === p.type
      ) {
        nextMap.set(p.square, existing);
        result.push({ ...p, id: existing.id });
      } else {
        const id = nextIdRef.current++;
        nextMap.set(p.square, { id, color: p.color, type: p.type });
        result.push({ ...p, id });
      }
    }

    squareIdsRef.current = nextMap;
    prevPiecesRef.current = pieces;
    setTrackedPieces(result);

    if (capturedGhost) {
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
      }
      const ghost: FadingPiece = { ...capturedGhost, fading: false };
      setFadingCaptures([ghost]);
      const raf = requestAnimationFrame(() => {
        setFadingCaptures((cur) => cur.map((g) => ({ ...g, fading: true })));
      });
      fadeTimerRef.current = window.setTimeout(() => {
        setFadingCaptures([]);
        fadeTimerRef.current = null;
      }, 170);
      return () => cancelAnimationFrame(raf);
    } else {
      setFadingCaptures([]);
    }
  }, [pieces, lastMoveRecord, reducedMotion]);

  const legalMap = useMemo(() => {
    const map = new Map<Square, LegalTarget>();
    for (const t of legalTargets) map.set(t.to, t);
    return map;
  }, [legalTargets]);

  const squares = useMemo(() => {
    const list: { sq: Square; row: number; col: number; light: boolean }[] = [];
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const fileIdx = orientation === 'w' ? col : 7 - col;
        const rankIdx = orientation === 'w' ? 7 - row : row;
        const sq = `${FILES[fileIdx]}${rankIdx + 1}` as Square;
        list.push({
          sq,
          row,
          col,
          light: (fileIdx + rankIdx) % 2 === 1,
        });
      }
    }
    return list;
  }, [orientation]);

  const pieceSize = SQ - 10;
  const pieceOffset = 5;

  const coordColor = dark ? 'rgba(240, 242, 238, 0.56)' : 'rgba(240, 242, 238, 0.65)';
  const frameFill = dark ? '#111111' : '#161616';
  const frameStroke = dark ? 'rgba(240, 242, 238, 0.22)' : 'rgba(11, 11, 11, 0.55)';

  return (
    <div
      ref={boardWrapRef}
      className="flex h-full w-full items-center justify-center touch-none select-none px-4 pb-[calc(7.75rem+env(safe-area-inset-bottom))] pt-[calc(5.6rem+env(safe-area-inset-top))] sm:px-8 sm:pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:px-24"
      style={{ touchAction: 'none', fontFamily: STAGE_SANS }}
    >
      <div
        className="relative aspect-square w-full max-w-[min(100%,calc(100dvh-13.5rem))] max-h-full"
        style={{
          filter: dark
            ? 'drop-shadow(0 18px 34px rgba(0, 0, 0, 0.72))'
            : 'drop-shadow(0 16px 30px rgba(11, 11, 11, 0.20))',
        }}
      >
        <svg
          viewBox={`0 0 ${TOTAL} ${TOTAL}`}
          className="block h-full w-full"
          role="grid"
          aria-label="2D top-down chess board"
        >
          {/* Draw all six Staunton silhouettes once as reusable symbols */}
          <defs>
            <symbol id={`${symPrefix}-p`} viewBox="0 0 36 36">
              <g
                stroke="var(--p-stroke)"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="18" cy="11.5" r="4.5" fill="var(--p-fill)" />
                <path d="M13.5 17.5h9l-1.5 5.5h-6l-1.5-5.5Z" fill="var(--p-fill)" />
                <path d="M10.5 29.5c0-3 2.5-5 7.5-5s7.5 2 7.5 5H10.5Z" fill="var(--p-fill)" />
                <path d="M9 30.5h18" fill="none" />
              </g>
            </symbol>

            <symbol id={`${symPrefix}-r`} viewBox="0 0 36 36">
              <g
                stroke="var(--p-stroke)"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path
                  d="M10 8h3v3h3V8h4v3h3V8h3v6l-2 2v10l2 3.5H10L12 26V16l-2-2V8Z"
                  fill="var(--p-fill)"
                />
                <path d="M12.5 16h11M12 25.5h12" stroke="var(--p-detail)" strokeWidth="1.2" fill="none" />
                <path d="M9 30.5h18" fill="none" />
              </g>
            </symbol>

            <symbol id={`${symPrefix}-n`} viewBox="0 0 36 36">
              <g
                stroke="var(--p-stroke)"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path
                  d="M11 29.5h14l-1.2-3.5c.7-5.5-1.3-11.5-5-15l-.8-3.5-3 2.2c-3.5 1-6 4-6.8 6.8l3.8 1.5c1.5-1.2 3.2-1.4 4.4-.8-.6 3.5-3.4 5.2-5.4 8.8l.4 3.5Z"
                  fill="var(--p-fill)"
                />
                <circle cx="14" cy="13.5" r="1" fill="var(--p-stroke)" stroke="none" />
                <path d="M9 30.5h18" fill="none" />
              </g>
            </symbol>

            <symbol id={`${symPrefix}-b`} viewBox="0 0 36 36">
              <g
                stroke="var(--p-stroke)"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="18" cy="7" r="1.8" fill="var(--p-fill)" />
                <path
                  d="M18 9c-3.8 2.8-5.5 6.5-4.3 10.2.5 1.5 1.3 2.8 1.3 4.3h6c0-1.5.8-2.8 1.3-4.3C23.5 15.5 21.8 11.8 18 9Z"
                  fill="var(--p-fill)"
                />
                <path d="M15.5 15.5l5 3.5" stroke="var(--p-detail)" strokeWidth="1.4" fill="none" />
                <path
                  d="M11 29.5c.8-2.6 3-4.5 7-4.5s6.2 1.9 7 4.5H11Z"
                  fill="var(--p-fill)"
                />
                <path d="M9 30.5h18" fill="none" />
              </g>
            </symbol>

            <symbol id={`${symPrefix}-q`} viewBox="0 0 36 36">
              <g
                stroke="var(--p-stroke)"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="7.5" cy="11" r="1.5" fill="var(--p-fill)" />
                <circle cx="12.5" cy="8.5" r="1.5" fill="var(--p-fill)" />
                <circle cx="18" cy="7.5" r="1.5" fill="var(--p-fill)" />
                <circle cx="23.5" cy="8.5" r="1.5" fill="var(--p-fill)" />
                <circle cx="28.5" cy="11" r="1.5" fill="var(--p-fill)" />
                <path
                  d="M8.5 12.5 12.5 22l-1 4.5h13l-1-4.5 4-9.5-5 5.5-4.5-8.5-4.5 8.5-5-5.5Z"
                  fill="var(--p-fill)"
                />
                <path d="M10.5 29.5h15" fill="none" />
              </g>
            </symbol>

            <symbol id={`${symPrefix}-k`} viewBox="0 0 36 36">
              <g
                stroke="var(--p-stroke)"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M18 5v6M15.2 7.8h5.6" fill="none" />
                <path
                  d="M12.5 26.5c-2.8-2.8-4.5-6.2-3.5-9.5 1-3.2 4.5-4.2 7-1.5l2 2.2 2-2.2c2.5-2.7 6-1.7 7 1.5 1 3.3-.7 6.7-3.5 9.5h-11Z"
                  fill="var(--p-fill)"
                />
                <path d="M11 29.5h14" fill="none" />
              </g>
            </symbol>
          </defs>

          {/* Slim dark frame */}
          <rect
            x="2"
            y="2"
            width={TOTAL - 4}
            height={TOTAL - 4}
            rx="14"
            fill={frameFill}
            stroke={frameStroke}
            strokeWidth="1.5"
          />

          {/* Inner hairline border around 64 squares */}
          <rect
            x={PAD - 1.5}
            y={PAD - 1.5}
            width={BOARD + 3}
            height={BOARD + 3}
            fill="none"
            stroke="rgba(240, 242, 238, 0.28)"
            strokeWidth="1.2"
          />

          {/* Coordinates a-h and 1-8 in DM Sans */}
          {Array.from({ length: 8 }, (_, i) => {
            const fileIdx = orientation === 'w' ? i : 7 - i;
            const rankIdx = orientation === 'w' ? 7 - i : i;
            const cx = PAD + i * SQ + SQ / 2;
            const cy = PAD + i * SQ + SQ / 2;
            return (
              <g key={`coord-${i}`} pointerEvents="none">
                <text
                  x={cx}
                  y={PAD + BOARD + 20}
                  textAnchor="middle"
                  fontSize="14"
                  fontWeight="500"
                  fill={coordColor}
                >
                  {FILES[fileIdx]}
                </text>
                <text
                  x={cx}
                  y={19}
                  textAnchor="middle"
                  fontSize="14"
                  fontWeight="500"
                  fill={coordColor}
                >
                  {FILES[fileIdx]}
                </text>
                <text
                  x={16}
                  y={cy + 5}
                  textAnchor="middle"
                  fontSize="14"
                  fontWeight="500"
                  fill={coordColor}
                >
                  {rankIdx + 1}
                </text>
                <text
                  x={PAD + BOARD + 16}
                  y={cy + 5}
                  textAnchor="middle"
                  fontSize="14"
                  fontWeight="500"
                  fill={coordColor}
                >
                  {rankIdx + 1}
                </text>
              </g>
            );
          })}

          {/* 64 squares + amber (#C88B0F) movement highlights (#B91C1C strictly for checked king) */}
          {squares.map(({ sq, row, col, light }) => {
            const x = PAD + col * SQ;
            const y = PAD + row * SQ;
            const isSelected = selectedSquare === sq;
            const isLast = lastMove?.from === sq || lastMove?.to === sq;
            const isChecked = checkedKingSquare === sq;

            return (
              <g
                key={sq}
                role="gridcell"
                aria-label={sq}
                onClick={() => onSquareTap(sq)}
                style={{ cursor: 'pointer' }}
              >
                <rect
                  x={x}
                  y={y}
                  width={SQ}
                  height={SQ}
                  fill={light ? '#F0F2EE' : '#1A1A1A'}
                />

                {isChecked && (
                  <rect
                    x={x}
                    y={y}
                    width={SQ}
                    height={SQ}
                    fill="#B91C1C"
                    fillOpacity="0.82"
                    pointerEvents="none"
                  />
                )}

                {isLast && (
                  <g pointerEvents="none">
                    <circle
                      cx={x + SQ / 2}
                      cy={y + SQ / 2}
                      r={SQ * 0.43}
                      fill="none"
                      stroke="rgba(26, 26, 26, 0.22)"
                      strokeWidth="5"
                    />
                    <circle
                      cx={x + SQ / 2}
                      cy={y + SQ / 2}
                      r={SQ * 0.43}
                      fill="none"
                      stroke="rgba(200, 139, 15, 0.58)"
                      strokeWidth="2.4"
                    />
                  </g>
                )}

                {isSelected && (
                  <g pointerEvents="none">
                    <circle
                      cx={x + SQ / 2}
                      cy={y + SQ / 2}
                      r={SQ * 0.445}
                      fill="none"
                      stroke="rgba(17, 17, 17, 0.42)"
                      strokeWidth="5.5"
                    />
                    <circle
                      cx={x + SQ / 2}
                      cy={y + SQ / 2}
                      r={SQ * 0.445}
                      fill="none"
                      stroke="rgba(200, 139, 15, 0.96)"
                      strokeWidth="2.8"
                    />
                  </g>
                )}
              </g>
            );
          })}

          {/* Fading captured pieces */}
          {fadingCaptures.map((cap) => {
            const { col, row } = squareToGrid(cap.square, orientation);
            const tx = PAD + col * SQ;
            const ty = PAD + row * SQ;
            return (
              <g
                key={`fade-${cap.id}`}
                pointerEvents="none"
                style={{
                  transform: `translate(${tx}px, ${ty}px) scale(${cap.fading ? 0.86 : 1})`,
                  transformOrigin: `${SQ / 2}px ${SQ / 2}px`,
                  opacity: cap.fading ? 0 : 1,
                  transition: 'opacity 160ms ease-out, transform 160ms ease-out',
                }}
              >
                <use
                  href={`#${symPrefix}-${cap.type}`}
                  x={pieceOffset}
                  y={pieceOffset}
                  width={pieceSize}
                  height={pieceSize}
                  style={pieceColors(cap.color)}
                />
              </g>
            );
          })}

          {/* Active pieces with smooth slide transitions */}
          {trackedPieces.map((p) => {
            const { col, row } = squareToGrid(p.square, orientation);
            const tx = PAD + col * SQ;
            const ty = PAD + row * SQ;
            const isSelected = selectedSquare === p.square;
            return (
              <g
                key={p.id}
                pointerEvents="none"
                style={{
                  transform: `translate(${tx}px, ${ty - (isSelected && !reducedMotion ? 3 : 0)}px)`,
                  transition: reducedMotion
                    ? 'none'
                    : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                <use
                  href={`#${symPrefix}-${p.type}`}
                  x={pieceOffset}
                  y={pieceOffset}
                  width={pieceSize}
                  height={pieceSize}
                  style={pieceColors(p.color)}
                />
              </g>
            );
          })}

          {/* Legal move dots & capture target rings rendered cleanly above pieces */}
          {Array.from(legalMap.values()).map((target) => {
            const { col, row } = squareToGrid(target.to, orientation);
            const cx = PAD + col * SQ + SQ / 2;
            const cy = PAD + row * SQ + SQ / 2;
            return target.isCapture ? (
              <g key={`legal-${target.to}`} pointerEvents="none">
                <circle
                  cx={cx}
                  cy={cy}
                  r={SQ * 0.41}
                  fill="none"
                  stroke="rgba(26, 26, 26, 0.42)"
                  strokeWidth="6.5"
                />
                <circle
                  cx={cx}
                  cy={cy}
                  r={SQ * 0.41}
                  fill="none"
                  stroke="rgba(200, 139, 15, 0.94)"
                  strokeWidth="3.2"
                />
              </g>
            ) : (
              <g key={`legal-${target.to}`} pointerEvents="none">
                <circle cx={cx} cy={cy} r={11} fill="rgba(26, 26, 26, 0.46)" />
                <circle cx={cx} cy={cy} r={8.5} fill="rgba(200, 139, 15, 0.94)" />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
