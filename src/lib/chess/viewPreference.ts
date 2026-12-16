export type ChessViewMode = '3d' | '2d';

export const CHESS_VIEW_STORAGE_KEY = 'chess-view';

function getDefaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    /* storage is optional */
  }
  return null;
}

export function loadChessViewPreference(
  storage: Pick<Storage, 'getItem'> | null = getDefaultStorage(),
): ChessViewMode {
  try {
    const raw = storage?.getItem(CHESS_VIEW_STORAGE_KEY);
    return raw === '2d' ? '2d' : '3d';
  } catch {
    return '3d';
  }
}

export function saveChessViewPreference(
  view: ChessViewMode,
  storage: Pick<Storage, 'setItem'> | null = getDefaultStorage(),
): void {
  try {
    storage?.setItem(CHESS_VIEW_STORAGE_KEY, view);
  } catch {
    /* storage is optional */
  }
}
