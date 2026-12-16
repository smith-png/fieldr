import { describe, expect, it } from 'vitest';
import { canMove, hasWon, newBoard, slide, spawn, type Board } from './engine';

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
