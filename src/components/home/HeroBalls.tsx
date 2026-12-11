import React from 'react'
import type { SportSlug } from '../../lib/sports'

interface HeroBallsProps {
  playerCounts?: Record<SportSlug, number>
  countsLoaded?: boolean
}

const BALL_CLASS = 'w-14 h-14 sm:w-9 sm:h-9 shrink-0'

const SPORT_META: ReadonlyArray<{ slug: SportSlug; label: string }> = [
  { slug: 'cricket', label: 'Cricket' },
  { slug: 'futsal', label: 'Futsal' },
  { slug: 'volleyball', label: 'Volleyball' }
]

const FUTSAL_BALL_PANELS =
  'M18.6 9.1L19.5 12.1L20.5 15.4L17.6 17.6L14.7 19.9L11.8 18.1L9.3 16.3L10.3 12.9L11.6 9.7L15.0 9.2ZM15.0 35.4L13.0 33.2L11.2 30.5L13.3 28.9L15.7 27.0L19.0 28.5L22.4 29.6L22.2 32.5L22.0 34.8L18.5 35.4ZM2.1 22.1L2.0 19.4L2.6 16.9L3.3 18.3L4.7 19.9L4.9 23.5L5.7 27.0L4.6 27.8L4.1 28.3L2.8 25.3ZM31.1 34.1L28.5 35.9L25.8 37.0L26.7 36.6L27.3 35.6L30.4 33.7L33.1 31.2L34.3 30.7L35.1 29.8L33.3 32.1ZM32.0 6.8L31.2 7.2L30.0 8.2L26.8 6.6L23.3 5.5L22.3 3.7L21.2 2.5L23.9 2.5L26.5 3.2L29.5 4.7ZM12.4 3.7L13.3 3.3L14.3 3.0L11.7 4.5L9.5 6.7L7.0 8.2L5.0 10.2L5.6 9.2L6.3 8.3L9.1 5.7ZM33.5 26.0L31.0 25.7L28.1 25.2L27.8 21.7L27.2 18.1L29.8 16.2L31.9 14.5L34.2 16.8L35.8 19.3L34.9 22.7ZM8.4 33.7L8.1 33.5L7.9 33.3L10.5 35.3L13.5 36.7L16.0 37.6L18.8 38.0L17.5 37.8L16.0 37.5L11.8 36.0ZM36.2 12.1L37.5 15.9L38.0 20.1L37.9 21.8L37.7 23.2L38.0 20.6L37.8 17.9L37.2 14.7L35.9 11.6L36.0 11.8Z'

const FUTSAL_BALL_SEAMS =
  'M14.7 19.9L15.1 23.5L15.7 27.0L13.3 28.9L11.2 30.5L8.2 29.0L5.7 27.0L4.9 23.5L4.7 19.9L6.7 18.1L9.3 16.3L11.8 18.1ZM14.7 19.9L15.1 23.5L15.7 27.0L19.0 28.5L22.4 29.6L25.3 27.6L28.1 25.2L27.8 21.7L27.2 18.1L23.9 16.7L20.5 15.4L17.6 17.6ZM9.3 16.3L6.7 18.1L4.7 19.9L3.3 18.3L2.6 16.9L3.4 13.4L5.0 10.2L7.0 8.2L9.5 6.7L10.4 7.9L11.6 9.7L10.3 12.9ZM18.6 9.1L21.0 7.1L23.3 5.5L22.3 3.7L21.2 2.5L17.7 2.4L14.3 3.0L11.7 4.5L9.5 6.7L10.4 7.9L11.6 9.7L15.0 9.2ZM18.6 9.1L21.0 7.1L23.3 5.5L26.8 6.6L30.0 8.2L31.2 11.1L31.9 14.5L29.8 16.2L27.2 18.1L23.9 16.7L20.5 15.4L19.5 12.1ZM11.2 30.5L8.2 29.0L5.7 27.0L4.6 27.8L4.1 28.3L5.8 31.0L7.9 33.3L10.5 35.3L13.5 36.7L14.1 36.4L15.0 35.4L13.0 33.2ZM22.0 34.8L24.7 35.6L27.3 35.6L30.4 33.7L33.1 31.2L33.5 28.8L33.5 26.0L31.0 25.7L28.1 25.2L25.3 27.6L22.4 29.6L22.2 32.5ZM22.0 34.8L24.7 35.6L27.3 35.6L26.7 36.6L25.8 37.0L22.4 37.8L18.8 38.0L16.0 37.6L13.5 36.7L14.1 36.4L15.0 35.4L18.5 35.4ZM2.1 22.1L2.1 21.5L2.0 20.8L2.3 16.8L3.5 12.7L4.9 10.2L6.3 8.3L5.6 9.2L5.0 10.2L3.4 13.4L2.6 16.9L2.0 19.4ZM2.1 22.1L2.1 21.5L2.0 20.8L2.4 23.9L3.7 27.6L5.9 31.2L8.4 33.7L8.1 33.5L7.9 33.3L5.8 31.0L4.1 28.3L2.8 25.3ZM33.1 31.2L33.5 28.8L33.5 26.0L34.9 22.7L35.8 19.3L37.2 18.6L37.8 17.9L38.0 20.6L37.7 23.2L36.7 26.7L35.1 29.8L34.3 30.7ZM21.2 2.5L17.7 2.4L14.3 3.0L13.3 3.3L12.4 3.7L14.8 2.8L17.6 2.2L21.8 2.1L25.5 2.9L26.1 3.0L26.5 3.2L23.9 2.5ZM30.0 8.2L31.2 11.1L31.9 14.5L34.2 16.8L35.8 19.3L37.2 18.6L37.8 17.9L37.2 14.7L35.9 11.6L34.2 9.0L32.0 6.8L31.2 7.2ZM26.5 3.2L26.1 3.0L25.5 2.9L28.5 4.1L31.6 6.2L34.3 9.1L36.2 12.1L36.0 11.8L35.9 11.6L34.2 9.0L32.0 6.8L29.5 4.7Z'

export const renderBallSvg = (slug: SportSlug, className: string = BALL_CLASS) => {
  if (slug === 'cricket') {
    return (
      <svg viewBox="0 0 40 40" fill="none" aria-hidden="true" className={className}>
        <circle cx="20" cy="20" r="18" fill="var(--error)" />
        <path
          d="M8 11Q20 20 8 29M32 11Q20 20 32 29"
          stroke="var(--bg)"
          strokeWidth="1.6"
          strokeDasharray="2.5 2.5"
          strokeLinecap="round"
        />
      </svg>
    )
  }

  if (slug === 'futsal') {
    return (
      <svg viewBox="0 0 40 40" fill="none" aria-hidden="true" className={className}>
        <defs>
          <clipPath id="hero-ball-clip">
            <circle cx="20" cy="20" r="18" />
          </clipPath>
        </defs>
        <circle cx="20" cy="20" r="18" fill="var(--surface)" />
        <g clipPath="url(#hero-ball-clip)">
          <path d={FUTSAL_BALL_PANELS} fill="var(--accent-bright)" />
          <path
            d={FUTSAL_BALL_SEAMS}
            stroke="var(--accent-bright)"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
        </g>
        <circle cx="20" cy="20" r="17.3" stroke="var(--accent-bright)" strokeWidth="1.4" />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 40 40" fill="none" aria-hidden="true" className={className}>
      <circle
        cx="20"
        cy="20"
        r="17.2"
        fill="var(--surface)"
        stroke="var(--accent-bright)"
        strokeWidth="1.6"
      />
      <path
        d="M3.5 17Q20 8 36.5 14M4.5 27Q20 20 35.5 28M20 3Q12 20 22 37"
        stroke="var(--accent-bright)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

export const HeroBalls: React.FC<HeroBallsProps> = ({
  playerCounts,
  countsLoaded = false
}) => (
  <div className="hero-mobile-balls relative z-10 grid grid-cols-3 gap-3 min-[375px]:gap-5 w-full max-w-[340px] sm:w-auto sm:max-w-none sm:flex sm:items-center sm:justify-center sm:gap-5 sm:mt-6 select-none">
    {SPORT_META.map((sport) => (
      <div key={sport.slug} className="flex flex-col items-center gap-2 sm:block">
        {renderBallSvg(sport.slug)}
        <div className="flex flex-col items-center gap-1 sm:hidden">
          <span className="font-dot text-[10px] min-[375px]:text-[11px] uppercase tracking-[0.14em] text-muted leading-none">
            {sport.label}
          </span>
          <span className="font-mono text-xs font-medium tabular-nums text-text leading-none">
            {countsLoaded ? (playerCounts?.[sport.slug] ?? 0) : '—'}
          </span>
        </div>
      </div>
    ))}
  </div>
)
