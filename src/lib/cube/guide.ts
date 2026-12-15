import { inverse, type Move } from './engine';

/**
 * Append a move to the history, cancelling it against an inverse on the same layer
 * within the trailing run of moves on the same axis (which all commute).
 */
export function pushHistory(history: Move[], m: Move): Move[] {
  for (let i = history.length - 1; i >= 0 && history[i].axis === m.axis; i--) {
    if (history[i].layer === m.layer && history[i].dir === -m.dir) {
      return [...history.slice(0, i), ...history.slice(i + 1)];
    }
  }
  return [...history, m];
}

/** Inverse of the most recent recorded move, or null if the history is empty. */
export function nextHint(history: Move[]): Move | null {
  return history.length > 0 ? inverse(history[history.length - 1]) : null;
}
