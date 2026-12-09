import React, { useEffect, useId, useState } from 'react'

const WORD = 'Fieldr'
// Glyph tops sit about 3% below the hero bottom edge, so the word is barely cropped
const CROP_PCT = 3
// The wordmark never grows taller than this share of the hero; letter spacing opens up instead
const MAX_HEIGHT_RATIO = 0.38
const BASE_LETTER_SPACING = -3
const FONT = "800 100px Syne, sans-serif"

interface Geometry {
  width: number
  height: number
  viewW: number
  ascent: number
  left: number
  letterSpacing: number
  scale: number
}

interface HeroWordmarkProps {
  heroRef: React.RefObject<HTMLElement | null>
  sweep: boolean
}

function measure(hero: HTMLElement): Geometry | null {
  const W = hero.clientWidth
  const H = hero.clientHeight
  if (W <= 0 || H <= 0) return null
  const ctx = document.createElement('canvas').getContext('2d') as
    | (CanvasRenderingContext2D & { letterSpacing?: string })
    | null
  if (!ctx) return null
  ctx.font = FONT
  ctx.letterSpacing = `${BASE_LETTER_SPACING}px`
  const m = ctx.measureText(WORD)
  const left = m.actualBoundingBoxLeft
  const inkW = left + m.actualBoundingBoxRight
  const ascent = m.actualBoundingBoxAscent
  if (!(inkW > 0) || !(ascent > 0)) return null
  const scale = Math.min(W / inkW, (H * MAX_HEIGHT_RATIO) / ascent)
  const viewW = W / scale
  const letterSpacing = BASE_LETTER_SPACING + (viewW - inkW) / (WORD.length - 1)
  return { width: W, height: ascent * scale, viewW, ascent, left, letterSpacing, scale }
}

export const HeroWordmark: React.FC<HeroWordmarkProps> = ({ heroRef, sweep }) => {
  const uid = useId().replace(/:/g, '')
  const [geo, setGeo] = useState<Geometry | null>(null)
  const [reduceMotion, setReduceMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  )

  useEffect(() => {
    const mq = typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null
    if (!mq) return
    const onChange = () => setReduceMotion(mq.matches)
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])

  useEffect(() => {
    const hero = heroRef.current
    if (!hero) return
    let cancelled = false
    let raf: number | null = null
    let lastW = 0
    let lastH = 0

    const update = () => {
      raf = null
      if (cancelled) return
      const next = measure(hero)
      if (!next) return
      // Ignore sub-pixel changes so toolbar show/hide never re-lays out the word
      if (Math.abs(next.width - lastW) < 1 && Math.abs(next.height - lastH) < 1) return
      lastW = next.width
      lastH = next.height
      setGeo(next)
    }
    const schedule = () => {
      if (raf === null) raf = window.requestAnimationFrame(update)
    }

    schedule()
    void document.fonts?.load(FONT).then(schedule, schedule)
    void document.fonts?.ready.then(schedule)
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null
    ro?.observe(hero)
    return () => {
      cancelled = true
      if (raf !== null) window.cancelAnimationFrame(raf)
      ro?.disconnect()
    }
  }, [heroRef])

  const showSweep = sweep && !reduceMotion

  return (
    <div
      aria-hidden="true"
      className="home-loop-wordmark pointer-events-none select-none absolute inset-x-0 bottom-0 z-[2] leading-[0]"
      style={{ transform: `translateY(${CROP_PCT}%)`, opacity: geo ? 1 : 0 }}
    >
      {geo && (
        <svg
          width={geo.width}
          height={geo.height}
          viewBox={`0 0 ${geo.viewW} ${geo.ascent}`}
          className="block"
        >
          <defs>
            <linearGradient id={`${uid}-fill`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0.15" stopColor="transparent" />
              <stop offset="1" style={{ stopColor: 'var(--loop-wm-fill)' }} />
            </linearGradient>
            <linearGradient
              id={`${uid}-sweep`}
              gradientUnits="userSpaceOnUse"
              x1={-geo.viewW * 0.3}
              y1={0}
              x2={0}
              y2={geo.ascent * 0.4}
            >
              <stop offset="0" stopColor="transparent" />
              <stop offset="0.5" style={{ stopColor: 'var(--loop-wm-sweep)' }} />
              <stop offset="1" stopColor="transparent" />
              {showSweep && (
                <animateTransform
                  attributeName="gradientTransform"
                  type="translate"
                  values={`0 0; ${geo.viewW * 1.35} 0; ${geo.viewW * 1.35} 0`}
                  keyTimes="0; 0.4; 1"
                  calcMode="spline"
                  keySplines="0.4 0 0.2 1; 0 0 1 1"
                  dur="12s"
                  begin="1.5s"
                  repeatCount="indefinite"
                />
              )}
            </linearGradient>
          </defs>
          <text
            x={geo.left}
            y={geo.ascent}
            fontSize={100}
            letterSpacing={geo.letterSpacing}
            fill={`url(#${uid}-fill)`}
            stroke="var(--loop-wm-stroke)"
            strokeWidth={Math.max(1.2, 1.6) / geo.scale}
            style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800 }}
          >
            {WORD}
          </text>
          {showSweep && (
            <text
              x={geo.left}
              y={geo.ascent}
              fontSize={100}
              letterSpacing={geo.letterSpacing}
              fill={`url(#${uid}-sweep)`}
              style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800 }}
            >
              {WORD}
            </text>
          )}
        </svg>
      )}
    </div>
  )
}
