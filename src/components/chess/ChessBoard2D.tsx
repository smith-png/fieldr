import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  CHESS_PIECE_SPRITES,
  getPiecePalette,
  getPieceStrokeWidths,
  PIECE_TYPES,
} from '../../lib/chess/pieceSprites';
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
  const pal = getPiecePalette(color);
  return {
    ['--p-fill' as string]: pal.fill,
    ['--p-outline' as string]: pal.outline,
    ['--p-halo' as string]: pal.halo,
    ['--p-detail' as string]: pal.detail,
  } as React.CSSProperties;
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
  const isInitialMountRef = useRef(true);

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
    const isInitialMount = isInitialMountRef.current;
    isInitialMountRef.current = false;

    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }

    const prevMap = squareIdsRef.current;
    const nextMap = new Map<Square, { id: number; color: PieceColor; type: PieceSymbol }>();
    const consumedFrom = new Set<Square>();
    let capturedGhost: TrackedPiece | null = null;

    if (lastMoveRecord && !isInitialMount) {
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
          {/* Draw all six Staunton silhouettes once as reusable double-outlined symbols */}
          <defs>
            {PIECE_TYPES.map((type) => {
              const def = CHESS_PIECE_SPRITES[type];
              const stroke = getPieceStrokeWidths(pieceSize);
              return (
                <symbol key={type} id={`${symPrefix}-${type}`} viewBox="0 0 36 36">
                  <g strokeLinecap="round" strokeLinejoin="round">
                    <g
                      fill="none"
                      stroke="var(--p-halo)"
                      strokeWidth={stroke.haloWidth}
                      vectorEffect="non-scaling-stroke"
                    >
                      {def.silhouettePaths.map((d, idx) => (
                        <path key={idx} d={d} />
                      ))}
                    </g>
                    <g
                      fill="none"
                      stroke="var(--p-outline)"
                      strokeWidth={stroke.outlineWidth}
                      vectorEffect="non-scaling-stroke"
                    >
                      {def.silhouettePaths.map((d, idx) => (
                        <path key={idx} d={d} />
                      ))}
                    </g>
                    <g fill="var(--p-fill)" stroke="none">
                      {def.silhouettePaths.map((d, idx) => (
                        <path key={idx} d={d} />
                      ))}
                    </g>
                    <g
                      fill="none"
                      stroke="var(--p-detail)"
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
                          fill="var(--p-detail)"
                          stroke="none"
                        />
                      ))}
                    </g>
                  </g>
                </symbol>
              );
            })}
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

          {/* 64 squares + layered highlights bottom-to-top: last move tint (#C88B0F 35%/50%), selected tint+border (#047554 45% + 3px), check (#B91C1C) */}
          {squares.map(({ sq, row, col, light }) => {
            const x = PAD + col * SQ;
            const y = PAD + row * SQ;
            const isSelected = selectedSquare === sq;
            const isLastFrom = lastMove?.from === sq;
            const isLastTo = lastMove?.to === sq;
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

                {(isLastFrom || isLastTo) && (
                  <rect
                    x={x}
                    y={y}
                    width={SQ}
                    height={SQ}
                    fill="#C88B0F"
                    fillOpacity={isLastTo ? 0.5 : 0.35}
                    pointerEvents="none"
                  />
                )}

                {isSelected && (
                  <g pointerEvents="none">
                    <rect
                      x={x}
                      y={y}
                      width={SQ}
                      height={SQ}
                      fill="#047554"
                      fillOpacity={0.45}
                    />
                    <rect
                      x={x + 1.5}
                      y={y + 1.5}
                      width={SQ - 3}
                      height={SQ - 3}
                      fill="none"
                      stroke="#047554"
                      strokeWidth={3}
                    />
                  </g>
                )}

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

          {/* Legal move dots, capture rings, castling badges (O-O/O-O-O), and en passant rings in #2F6FDB blue with #1E4FA8 hairline */}
          {Array.from(legalMap.values()).map((target) => {
            const { col, row } = squareToGrid(target.to, orientation);
            const cx = PAD + col * SQ + SQ / 2;
            const cy = PAD + row * SQ + SQ / 2;

            if (target.isCastle) {
              const castleLabel =
                target.castleSide === 'q' || target.to[0] === 'c' ? 'O-O-O' : 'O-O';
              const badgeW = castleLabel === 'O-O-O' ? 42 : 34;
              const badgeH = 18;
              return (
                <g key={`legal-${target.to}`} pointerEvents="none">
                  <circle
                    cx={cx}
                    cy={cy}
                    r={SQ * 0.425}
                    fill="none"
                    stroke="#1E4FA8"
                    strokeWidth={6.4}
                  />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={SQ * 0.425}
                    fill="none"
                    stroke="#2F6FDB"
                    strokeWidth={4}
                  />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={SQ * 0.28}
                    fill="none"
                    stroke="#2F6FDB"
                    strokeWidth={1.8}
                    strokeDasharray="5 4"
                  />
                  <rect
                    x={cx - badgeW / 2}
                    y={cy - badgeH / 2}
                    width={badgeW}
                    height={badgeH}
                    rx={badgeH / 2}
                    fill="#141414"
                    stroke="#2F6FDB"
                    strokeWidth={1.5}
                  />
                  <text
                    x={cx}
                    y={cy + 3.8}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="500"
                    fill="#F0F2EE"
                  >
                    {castleLabel}
                  </text>
                </g>
              );
            }

            if (target.isEnPassant) {
              return (
                <g key={`legal-${target.to}`} pointerEvents="none">
                  <circle
                    cx={cx}
                    cy={cy}
                    r={SQ * 0.425}
                    fill="none"
                    stroke="#1E4FA8"
                    strokeWidth={6.4}
                  />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={SQ * 0.425}
                    fill="none"
                    stroke="#2F6FDB"
                    strokeWidth={4}
                  />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={SQ * 0.27}
                    fill="none"
                    stroke="#1E4FA8"
                    strokeWidth={3.6}
                  />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={SQ * 0.27}
                    fill="none"
                    stroke="#2F6FDB"
                    strokeWidth={1.8}
                  />
                </g>
              );
            }

            return target.isCapture ? (
              <g key={`legal-${target.to}`} pointerEvents="none">
                <circle
                  cx={cx}
                  cy={cy}
                  r={SQ * 0.425}
                  fill="none"
                  stroke="#1E4FA8"
                  strokeWidth={6.4}
                />
                <circle
                  cx={cx}
                  cy={cy}
                  r={SQ * 0.425}
                  fill="none"
                  stroke="#2F6FDB"
                  strokeWidth={4}
                />
              </g>
            ) : (
              <g key={`legal-${target.to}`} pointerEvents="none">
                <circle
                  cx={cx}
                  cy={cy}
                  r={12}
                  fill="#2F6FDB"
                  stroke="#1E4FA8"
                  strokeWidth={1.6}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
