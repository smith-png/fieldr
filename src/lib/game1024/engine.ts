export const SIZE = 4;
export const GOAL = 1024;

export type Dir = 'left' | 'right' | 'up' | 'down';
export interface Tile {
  id: number;
  v: number;
  r: number;
  c: number;
}
export interface Board {
  tiles: Tile[];
  score: number;
  nextId: number;
}
export interface MoveResult extends Board {
  /** Tiles that merged away, at their destination, so they can be animated out. */
  ghosts: Tile[];
  mergedIds: number[];
}

/** Adds one tile (2 at 90%, 4 at 10%) on a random empty cell. */
export function spawn(board: Board, rand: () => number = Math.random): Board {
  const taken = new Set(board.tiles.map((t) => t.r * SIZE + t.c));
  const empty = Array.from({ length: SIZE * SIZE }, (_, i) => i).filter((i) => !taken.has(i));
  if (!empty.length) return board;
  const i = empty[Math.floor(rand() * empty.length)];
  const tile = { id: board.nextId, v: rand() < 0.9 ? 2 : 4, r: Math.floor(i / SIZE), c: i % SIZE };
  return { ...board, tiles: [...board.tiles, tile], nextId: board.nextId + 1 };
}

export function newBoard(rand: () => number = Math.random): Board {
  return spawn(spawn({ tiles: [], score: 0, nextId: 1 }, rand), rand);
}

/** Returns null when the move changes nothing. Does not add the new tile. */
export function slide(board: Board, dir: Dir): MoveResult | null {
  const horizontal = dir === 'left' || dir === 'right';
  const reverse = dir === 'right' || dir === 'down';
  const tiles: Tile[] = [];
  const ghosts: Tile[] = [];
  const mergedIds: number[] = [];
  let { score, nextId } = board;
  let moved = false;

  for (let line = 0; line < SIZE; line++) {
    const row = board.tiles
      .filter((t) => (horizontal ? t.r : t.c) === line)
      .sort((a, b) => (horizontal ? a.c - b.c : a.r - b.r) * (reverse ? -1 : 1));
    let slot = 0;
    for (let i = 0; i < row.length; i++, slot++) {
      const pos = reverse ? SIZE - 1 - slot : slot;
      const at = horizontal ? { r: line, c: pos } : { r: pos, c: line };
      const a = row[i];
      const b = row[i + 1];
      if (b && b.v === a.v) {
        tiles.push({ id: nextId, v: a.v * 2, ...at });
        mergedIds.push(nextId++);
        ghosts.push({ ...a, ...at }, { ...b, ...at });
        score += a.v * 2;
        moved = true;
        i++;
      } else {
        if (a.r !== at.r || a.c !== at.c) moved = true;
        tiles.push({ ...a, ...at });
      }
    }
  }
  return moved ? { tiles, ghosts, mergedIds, score, nextId } : null;
}

export function canMove(board: Board): boolean {
  return (['left', 'right', 'up', 'down'] as const).some((d) => slide(board, d) !== null);
}

export const hasWon = (board: Board) => board.tiles.some((t) => t.v >= GOAL);
