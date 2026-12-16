import type React from 'react';

/** Corner masts: position, and the tile (as a power of two) that switches each one on. */
const LIGHTS = [
  { at: 7, x: 0, y: 0 },
  { at: 8, x: 1, y: 0 },
  { at: 9, x: 1, y: 1 },
  { at: 10, x: 0, y: 1 },
];
const SECTIONS = 10;
const STEP = 100 / SECTIONS;

const RING = { x: 2, y: 2, width: 96, height: 96, rx: 13, pathLength: 100, fill: 'none' } as const;

/**
 * The ring and floodlights around the board. `level` is log2 of the highest tile:
 * 1 to 10 fill the first lap, 11 and up start a second, amber lap.
 */
export function Stadium({ level, won, children }: { level: number; won: boolean; children: React.ReactNode }) {
  return (
    <div className="g-stadium relative shrink-0">
      <svg
        viewBox="0 0 100 100"
        className="pointer-events-none absolute inset-0 h-full w-full"
        role="img"
        aria-label={`Highest tile ${2 ** level}`}
      >
        {Array.from({ length: SECTIONS }, (_, i) => {
          const second = level > SECTIONS + i;
          const lit = level > i;
          const stroke = second ? '#FFD36B' : !lit ? 'var(--st-ink)' : i < 6 ? '#047554' : '#C88B0F';
          return (
            <rect
              key={i}
              {...RING}
              className="g-seg"
              strokeWidth={second ? 1.8 : 1.3}
              style={{ stroke, strokeOpacity: lit ? 1 : 0.1 }}
              strokeDasharray={`${STEP - 1} ${100 - STEP + 1}`}
              strokeDashoffset={-i * STEP}
            />
          );
        })}
        {won && <rect {...RING} className="g-lap" strokeWidth={2.2} strokeLinecap="round" strokeDasharray="8 92" />}
      </svg>

      {children}

      {LIGHTS.map((l) => {
        const on = level >= l.at;
        const left = `${l.x * 100}%`;
        const top = `${l.y * 100}%`;
        return (
          <div key={l.at} className="pointer-events-none" aria-hidden="true">
            {on && <div className="g-beam" style={{ left, top }} />}
            <div className={`g-lamp ${on ? 'g-on' : ''}`} style={{ left: `${2.8 + l.x * 94.4}%`, top: `${2.8 + l.y * 94.4}%` }}>
              <i />
              <i />
              <i />
              <i />
            </div>
          </div>
        );
      })}
    </div>
  );
}
