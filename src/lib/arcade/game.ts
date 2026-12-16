import { createToss } from './toss';
import { createNets } from './nets';
import { createRally } from './rally';
import type {
  ArcadeController,
  ArcadeMode,
  ArcadeSnapshot,
  CoinSide,
  NetsBallResult,
} from './stage';

export type {
  ArcadeController,
  ArcadeMode,
  ArcadeSnapshot,
  CoinSide,
  NetsBallResult,
};

export function createArcade(
  host: HTMLElement,
  mode: ArcadeMode,
  onCelebrate: () => void,
): ArcadeController {
  const inner =
    mode === 'toss'
      ? createToss(host, onCelebrate)
      : mode === 'nets'
        ? createNets(host, onCelebrate)
        : createRally(host, onCelebrate);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.code !== 'Space' || e.repeat) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'TEXTAREA') return;
    e.preventDefault();
    inner.act();
  };

  window.addEventListener('keydown', onKeyDown);

  return {
    subscribe: inner.subscribe,
    getSnapshot: inner.getSnapshot,
    act: inner.act,
    reset: inner.reset,
    setCall: inner.setCall,
    zoomBy: inner.zoomBy,
    resetView: inner.resetView,
    dispose: () => {
      window.removeEventListener('keydown', onKeyDown);
      inner.dispose();
    },
  };
}
