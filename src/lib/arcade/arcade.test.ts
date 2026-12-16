import { describe, expect, it } from 'vitest';
import { computeRallyFraming } from './rally';
import { fitDistance } from './stage';
import { formatTime, layoutDots } from '../cube/dotmatrix';

describe('arcade framing across portrait and landscape viewports', () => {
  const BALL_R = 0.56;

  const viewports = [
    { name: 'portrait phone 390x780', w: 390, h: 780 },
    { name: 'landscape tablet 1280x800', w: 1280, h: 800 },
    { name: 'square 800x800', w: 800, h: 800 },
    { name: 'desktop 1920x1080', w: 1920, h: 1080 },
  ];

  for (const vp of viewports) {
    it(`keeps Rally ball inside visible frustum on ${vp.name}`, () => {
      const aspect = vp.w / vp.h;
      for (const zoom of [0.65, 1, 1.4]) {
        const f = computeRallyFraming(aspect, 42, zoom);
        // Entire ball (center + radius) stays inside visible horizontal bounds
        expect(f.halfW + BALL_R).toBeLessThan(f.visHalfW);
        // Entire ball apex stays cleanly below top edge of frustum
        expect(f.maxY + BALL_R).toBeLessThan(f.aimY + f.visHalfH);
        // Court y=0 stays inside visible vertical frustum
        expect(0).toBeGreaterThan(f.aimY - f.visHalfH);
        expect(f.halfW).toBeGreaterThanOrEqual(0.95);
      }
    });

    it(`computes positive Toss fitDistance on ${vp.name}`, () => {
      const aspect = vp.w / vp.h;
      const dist = fitDistance(1.5, 36, aspect, 1.6);
      expect(dist).toBeGreaterThan(5);
      expect(Number.isFinite(dist)).toBe(true);
    });
  }
});

describe('shared dotmatrix display supports arcade labels and cube times', () => {
  it('renders uppercase labels with lit dots', () => {
    for (const label of ['CALL IT', 'HEADS', 'TAILS', 'SIX', 'FOUR', 'BOWLED', 'CAUGHT', '0', '24']) {
      const { cols, dots } = layoutDots(label);
      expect(cols).toBeGreaterThan(0);
      expect(dots.some((d) => d.on)).toBe(true);
    }
  });

  it('preserves existing cube timer formatting', () => {
    expect(formatTime(0)).toBe('00:00.00');
    expect(formatTime(61230)).toBe('01:01.23');
  });
});
