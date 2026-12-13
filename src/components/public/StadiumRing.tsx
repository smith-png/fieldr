import React, { useState } from 'react'
import { formatLatency, formatUptime } from '../../lib/status/statusHealth'
import type { ChartPoint } from '../../lib/status/statusSeries'

interface StadiumRingProps {
  points: ChartPoint[]
  uptime: number
  latency: number
  /** Latency (ms) that reaches the outer edge. */
  max: number
  isBad: (point: ChartPoint) => boolean
  formatTime: (time: number) => string
}

const INNER = 62
const REACH = 34

export const StadiumRing: React.FC<StadiumRingProps> = ({
  points,
  uptime,
  latency,
  max,
  isBad,
  formatTime
}) => {
  const [selected, setSelected] = useState<number | null>(null)
  const count = points.length
  // Few periods get several spokes each, with a gap between them.
  const per = Math.max(1, Math.floor(84 / Math.max(1, count)))
  const total = Math.max(1, count * per)
  const active = selected === null ? undefined : points[selected]

  const pick = (event: React.PointerEvent<SVGSVGElement>) => {
    if (count === 0) return
    const box = event.currentTarget.getBoundingClientRect()
    const dx = event.clientX - box.left - box.width / 2
    const dy = event.clientY - box.top - box.height / 2
    // Clockwise from 12 o'clock.
    const turn = (Math.atan2(dx, -dy) / (Math.PI * 2) + 1) % 1
    setSelected(Math.min(count - 1, Math.floor(turn * count)))
  }

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') setSelected(null)
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const step = event.key === 'ArrowLeft' ? -1 : 1
    setSelected((i) => (i === null ? count - 1 : (i + step + count) % count))
  }

  const centre = active
    ? {
        top: formatTime(active.time),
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
        viewBox="-100 -100 200 200"
        role="group"
        tabIndex={0}
        aria-label={`Uptime ${formatUptime(uptime)}, response ${formatLatency(latency)}. Use left and right arrows to read each period.`}
        onPointerDown={pick}
        onPointerMove={pick}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setSelected(null)}
        onKeyDown={onKeyDown}
        onBlur={() => setSelected(null)}
        className="block w-full max-w-[320px] mx-auto touch-pan-y cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
      >
        <circle r={INNER - 5} fill="none" className="text-border" stroke="currentColor" />
        {Array.from({ length: total }, (_, spoke) => {
          const index = Math.floor(spoke / per)
          const point = points[index]
          if (!point || (per >= 3 && spoke % per === per - 1)) return null
          const missing = point.latency === null
          const bad = isBad(point)
          const length = missing ? 3 : Math.max(4, (Math.min(point.latency as number, max) / max) * REACH)
          return (
            <line
              key={spoke}
              y1={-INNER}
              y2={-INNER - length}
              transform={`rotate(${((spoke + 0.5) / total) * 360})`}
              stroke="currentColor"
              strokeWidth={total > 120 ? 1.4 : total > 90 ? 2.2 : 2.8}
              strokeLinecap="round"
              className={bad ? 'text-error' : missing ? 'text-border' : 'text-points'}
              opacity={selected === null || selected === index ? 1 : 0.35}
            />
          )
        })}
        <g textAnchor="middle" fill="currentColor" className="pointer-events-none select-none">
          <text y="-18" fontSize="10" className="text-muted">
            {centre.top}
          </text>
          <text y="7" fontSize="24" className="font-syne font-bold text-text">
            {centre.main}
          </text>
          <text y="25" fontSize="9.5" className="font-mono text-muted">
            {centre.bottom}
          </text>
        </g>
      </svg>
      {count > 0 && (
        <figcaption className="mt-2 text-center text-xs text-muted">
          {formatTime(points[0].time)} to {formatTime(points[count - 1].time)}, clockwise. Longer
          spokes are slower.
        </figcaption>
      )}
    </figure>
  )
}
