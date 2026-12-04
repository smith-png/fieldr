import React from 'react'

interface HeroArcProps {
  /** Pins the arc to the viewport so it stays centred behind the page while scrolling (desktop hero) */
  fixed?: boolean
}

/** Slowly rotating architectural stadium arc behind the hero wordmark */
export const HeroArc: React.FC<HeroArcProps> = ({ fixed = false }) => (
  <div aria-hidden="true" className={`hero-arc-wrap${fixed ? ' hero-arc-fixed' : ''}`}>
    <svg viewBox="0 0 600 600" fill="none" className="hero-arc-spin">
      <circle
        cx="300"
        cy="300"
        r="245"
        stroke="var(--arc-stroke)"
        strokeWidth="1"
        strokeDasharray="140 28 36 28"
      />
      <circle
        cx="300"
        cy="300"
        r="198"
        stroke="var(--arc-stroke)"
        strokeWidth="0.9"
        strokeDasharray="6 10"
      />
      <line x1="300" y1="24" x2="300" y2="72" stroke="var(--arc-stroke)" strokeWidth="1" />
      <line x1="300" y1="528" x2="300" y2="576" stroke="var(--arc-stroke)" strokeWidth="1" />
      <line x1="24" y1="300" x2="72" y2="300" stroke="var(--arc-stroke)" strokeWidth="1" />
      <line x1="528" y1="300" x2="576" y2="300" stroke="var(--arc-stroke)" strokeWidth="1" />
    </svg>
      </div>
)
