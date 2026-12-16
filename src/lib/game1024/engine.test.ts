import { describe, expect, it } from 'vitest';
import { canMove, hasWon, newBoard, slide, spawn, type Board } from './engine';
import {
  GAME1024_FONT_FAMILY,
  GAME1024_OUTLINE_BTN_CLASS,
  deleteTileAt,
  hapticDurationForMergedValues,
  isTapMovement,
  placeTwoAt,
  shouldUpdateBest,
  tileColors,
} from '../../pages/Game1024Page';

/** Builds a board from 16 values, row by row. 0 is empty. */
const make = (values: number[]): Board => ({
  tiles: values.flatMap((v, i) => (v ? [{ id: i + 1, v, r: Math.floor(i / 4), c: i % 4 }] : [])),
  score: 0,
  nextId: 100,
});
const row = (b: Board, r = 0) =>
  [0, 1, 2, 3].map((c) => b.tiles.find((t) => t.r === r && t.c === c)?.v ?? 0);
const first = (...v: number[]) => make([...v, ...Array(16 - v.length).fill(0)]);

describe('1024 engine', () => {
  it('merges from the side being moved towards', () => {
    expect(row(slide(first(2, 2, 2), 'left')!)).toEqual([4, 2, 0, 0]);
    expect(row(slide(first(2, 2, 2), 'right')!)).toEqual([0, 0, 2, 4]);
  });
  it('merges each tile once per move and scores the sums', () => {
    const out = slide(first(2, 2, 4, 4), 'left')!;
    expect(row(out)).toEqual([4, 8, 0, 0]);
    expect(out.score).toBe(12);
    expect(row(slide(first(4, 4, 8), 'left')!)).toEqual([8, 8, 0, 0]);
  });
  it('moves columns', () => {
    const out = slide(make([2, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 'down')!;
    expect(out.tiles).toEqual([expect.objectContaining({ v: 4, r: 3, c: 0 })]);
  });
  it('returns null when nothing changes', () => {
    expect(slide(first(2, 4), 'left')).toBeNull();
  });
  it('detects game over and the win', () => {
    const full = make([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2]);
    expect(canMove(full)).toBe(false);
    expect(hasWon(full)).toBe(false);
    expect(hasWon(first(1024))).toBe(true);
  });
  it('starts with two tiles and spawns 2 or 4 on empty cells', () => {
    expect(newBoard().tiles).toHaveLength(2);
    expect(spawn(first(2), () => 0.95).tiles[1]).toMatchObject({ v: 4 });
    expect(spawn(first(2), () => 0).tiles[1]).toMatchObject({ v: 2, r: 0, c: 1 });
  });
});

describe('1024 visual and haptic helpers', () => {
  it('uses Syne font family, shared sage outline buttons, and exact tile colour hexes', () => {
    expect(GAME1024_FONT_FAMILY).toBe("'Syne', sans-serif");
    expect(GAME1024_OUTLINE_BTN_CLASS).toContain('border-[1.5px]');
    expect(GAME1024_OUTLINE_BTN_CLASS).toContain('border-[#047554]');
    expect(GAME1024_OUTLINE_BTN_CLASS).toContain('bg-transparent');
    expect(tileColors(2)).toEqual(['#F0F2EE', '#111111']);
    expect(tileColors(4)).toEqual(['#A5CF8E', '#111111']);
    expect(tileColors(8)).toEqual(['#2FBF71', '#0B0B0B']);
    expect(tileColors(16)).toEqual(['#047554', '#FFFFFF']);
    expect(tileColors(32)).toEqual(['#00A6A6', '#0B0B0B']);
    expect(tileColors(64)).toEqual(['#2563EB', '#FFFFFF']);
    expect(tileColors(128)).toEqual(['#FFC233', '#111111']);
    expect(tileColors(256)).toEqual(['#C88B0F', '#111111']);
    expect(tileColors(512)).toEqual(['#F26B1D', '#111111']);
    expect(tileColors(1024)).toEqual(['#E5322D', '#FFFFFF']);
    expect(tileColors(2048)).toEqual(['#B91C1C', '#FFFFFF']);
    expect(tileColors(4096)).toEqual(['#C2257A', '#FFFFFF']);
    expect(tileColors(8192)).toEqual(['#7C3AED', '#FFFFFF']);
    expect(tileColors(262144)).toEqual(tileColors(131072));
  });

  it('computes haptic duration only for merges >= 64 using highest merged value', () => {
    expect(hapticDurationForMergedValues([])).toBeNull();
    expect(hapticDurationForMergedValues([4, 16, 32])).toBeNull();
    expect(hapticDurationForMergedValues([64])).toBe(10);
    expect(hapticDurationForMergedValues([64, 512])).toBe(10);
    expect(hapticDurationForMergedValues([64, 1024])).toBe(14);
    expect(hapticDurationForMergedValues([2048])).toBe(14);
  });

  it('supports cheat tile deletion, placing a 2 on empty cells, best-score fairness, and tap thresholds', () => {
    const board = first(2, 4);
    const deleted = deleteTileAt(board, 1);
    expect(deleted).not.toBeNull();
    expect(deleted!.deleted.v).toBe(2);
    expect(deleted!.board.tiles).toEqual([{ id: 2, v: 4, r: 0, c: 1 }]);
    expect(deleteTileAt(board, 999)).toBeNull();

    expect(placeTwoAt(board, 0, 1)).toBeNull();
    expect(placeTwoAt(board, -1, 0)).toBeNull();
    const placed = placeTwoAt(deleted!.board, 0, 0);
    expect(placed).not.toBeNull();
    expect(placed!.nextId).toBe(board.nextId + 1);
    expect(placed!.tiles).toContainEqual({ id: board.nextId, v: 2, r: 0, c: 0 });

    expect(shouldUpdateBest(false, false)).toBe(true);
    expect(shouldUpdateBest(true, false)).toBe(false);
    expect(shouldUpdateBest(false, true)).toBe(false);
    expect(shouldUpdateBest(true, true)).toBe(false);

    expect(isTapMovement(0, 0)).toBe(true);
    expect(isTapMovement(6, 7)).toBe(true);
    expect(isTapMovement(10, 0)).toBe(false);
    expect(isTapMovement(8, 8)).toBe(false);
  });
});
