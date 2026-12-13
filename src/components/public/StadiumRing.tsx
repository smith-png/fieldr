import React, { useState } from 'react'
import { formatLatency, formatUptime } from '../../lib/status/statusHealth'
import type { ChartPoint } from '../../lib/status/statusSeries'

export type RingState = 'up' | 'warn' | 'down' | 'nodata'

interface StadiumRingProps {
  periods: ChartPoint[]
  uptime: number
  /** Typical latency of the whole range, drawn as the dotted line. */
  latency: number
  /** Latency (ms) that fills a stand completely. */
  max: number
  stateOf: (period: ChartPoint) => RingState
  isSlow: (period: ChartPoint) => boolean
  formatPeriod: (time: number) => string
  formatTick: (time: number) => string
  /** Label every nth stand. */
  tickEvery: number
}

const INNER = 72
const DEPTH = 48

const BAND: Record<RingState, string> = {
  up: 'text-accent-bright',
  warn: 'text-points',
  down: 'text-error',
  nodata: 'text-border'
}

function point(radius: number, angle: number): string {
  return `${(radius * Math.sin(angle)).toFixed(2)} ${(-radius * Math.cos(angle)).toFixed(2)}`
}

/** A curved block between two radii, angles clockwise from 12 o'clock. */
function stand(inner: number, outer: number, from: number, to: number): string {
  return `M${point(outer, from)} A${outer} ${outer} 0 0 1 ${point(outer, to)} L${point(inner, to)} A${inner} ${inner} 0 0 0 ${point(inner, from)}Z`
}

export const StadiumRing: React.FC<StadiumRingProps> = ({
  periods,
  uptime,
  latency,
  max,
  stateOf,
  isSlow,
  formatPeriod,
  formatTick,
  tickEvery
}) => {
  const [selected, setSelected] = useState<number | null>(null)
  const count = periods.length
  const step = (Math.PI * 2) / Math.max(1, count)
  const gap = Math.min(0.025, step * 0.12)
  const depth = (value: number) => Math.max(4, (Math.min(value, max) / max) * DEPTH)
  const active = selected === null ? undefined : periods[selected]

  const pick = (event: React.PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const dx = event.clientX - box.left - box.width / 2
    const dy = event.clientY - box.top - box.height / 2
    // Tapping the middle returns to the whole range.
    if (Math.hypot(dx, dy) < (box.width / 310) * (INNER - 8)) {
      setSelected(null)
      return
    }
    const turn = (Math.atan2(dx, -dy) / (Math.PI * 2) + 1) % 1
    setSelected(Math.min(count - 1, Math.floor(turn * count)))
  }

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') setSelected(null)
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const move = event.key === 'ArrowLeft' ? -1 : 1
    setSelected((i) => (i === null ? count - 1 : (i + move + count) % count))
  }

  const centre = active
    ? {
        top: formatPeriod(active.time),
        main: active.latency === null ? 'No data' : formatLatency(active.latency),
        bottom: active.uptime === null ? '' : `${formatUptime(active.uptime)} up`
      }
    : {
        top: 'Uptime',
        main: formatUptime(uptime),
        bottom: latency < 0 ? '' : `${formatLatency(latency)} response`
      }

  return (
    <figure className="min-w-0">
      <svg
        viewBox="-155 -155 310 310"
        role="group"
        tabIndex={0}
        aria-label={`Uptime ${formatUptime(uptime)}, response ${formatLatency(latency)}. Use left and right arrows to read each period.`}
        onPointerDown={pick}
        onPointerMove={pick}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setSelected(null)}
        // Stops taps from focusing the ring, so the outline is for keyboard users only.
        onMouseDown={(e) => e.preventDefault()}
        onKeyDown={onKeyDown}
        onBlur={() => setSelected(null)}
        className="block w-full max-w-[340px] mx-auto touch-pan-y cursor-pointer select-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
      >
        {periods.map((period, i) => {
          const from = i * step + gap / 2
          const to = (i + 1) * step - gap / 2
          const dim = selected !== null && selected !== i
          return (
            <g key={period.time} opacity={dim ? 0.45 : 1}>
              <path d={stand(INNER, INNER + DEPTH, from, to)} className="text-surface-2" fill="currentColor" />
              {period.latency !== null && (
                <path
                  d={stand(INNER, INNER + depth(period.latency), from, to)}
                  className={isSlow(period) ? 'text-error' : 'text-points'}
                  fill="currentColor"
                />
              )}
              <path
                d={stand(INNER + DEPTH + 4, INNER + DEPTH + 7, from, to)}
                className={BAND[stateOf(period)]}
                fill="currentColor"
              />
              {i % tickEvery === 0 && (
                <text
                  x={139 * Math.sin((from + to) / 2)}
                  y={-139 * Math.cos((from + to) / 2) + 3}
                  textAnchor="middle"
                  fontSize="9.5"
                  fill="currentColor"
                  className={`font-mono ${selected === i ? 'text-text' : 'text-muted'}`}
                >
                  {formatTick(period.time)}
                </text>
              )}
            </g>
          )
        })}
        {latency >= 0 && (
          <circle
            r={INNER + depth(latency)}
            fill="none"
            stroke="currentColor"
            strokeDasharray="2 4"
            className="text-text"
            opacity="0.55"
          />
        )}
        <g textAnchor="middle" fill="currentColor">
          <text y="-18" fontSize="10.5" className="text-muted">
            {centre.top}
          </text>
          <text y="8" fontSize="25" className="font-syne font-bold text-text">
            {centre.main}
          </text>
          <text y="27" fontSize="10" className="font-mono text-muted">
            {centre.bottom}
          </text>
        </g>
      </svg>
      <figcaption className="mt-2 text-center text-xs text-muted text-balance">
        Thicker blocks are slower. The outer band shows availability; the dotted line is the typical
        response.
      </figcaption>
    </figure>
  )
}
