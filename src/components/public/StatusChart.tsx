import React, { useId, useState } from 'react'

export interface StatusChartDatum {
  time: number
  value: number | null
  /** Marks a failed or too-slow point. */
  bad: boolean
}

interface StatusChartProps {
  title: string
  headline: string
  data: StatusChartDatum[]
  start: number
  end: number
  max: number
  formatValue: (value: number) => string
  formatTime: (time: number) => string
}

export const StatusChart: React.FC<StatusChartProps> = ({
  title,
  headline,
  data,
  start,
  end,
  max,
  formatValue,
  formatTime
}) => {
  const gradientId = useId()
  const [selected, setSelected] = useState<number | null>(null)

  const x = (time: number) => (end > start ? ((time - start) / (end - start)) * 100 : 50)
  const y = (value: number) => 100 - (Math.min(value, max) / max) * 100

  // Gaps split the line, so missing data never reads as zero.
  const segments: StatusChartDatum[][] = [[]]
  for (const d of data) {
    if (d.value === null) segments.push([])
    else segments[segments.length - 1].push(d)
  }

  const known = data.filter((d) => d.value !== null)
  const active = selected === null ? undefined : known[Math.min(selected, known.length - 1)]

  const pick = (event: React.PointerEvent<HTMLDivElement>) => {
    if (known.length === 0) return
    const box = event.currentTarget.getBoundingClientRect()
    const at = ((event.clientX - box.left) / box.width) * 100
    let nearest = 0
    known.forEach((d, i) => {
      if (Math.abs(x(d.time) - at) < Math.abs(x(known[nearest].time) - at)) nearest = i
    })
    setSelected(nearest)
  }

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') setSelected(null)
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const step = event.key === 'ArrowLeft' ? -1 : 1
    setSelected((i) =>
      i === null ? known.length - 1 : Math.max(0, Math.min(known.length - 1, i + step))
    )
  }

  // Lone points and bad points get a dot; a lone point has no line to show it.
  const dots = segments.flatMap((s) => (s.length === 1 ? s : s.filter((d) => d.bad)))

  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="font-syne font-semibold text-sm text-text">{title}</h4>
        <p className="font-mono text-base sm:text-lg tabular-nums text-text">{headline}</p>
      </div>

      <div className="mt-3 flex gap-2">
        <div className="w-12 shrink-0 h-24 flex flex-col justify-between text-right font-mono text-[10px] leading-none tabular-nums text-muted">
          <span>{formatValue(max)}</span>
          <span>{formatValue(max / 2)}</span>
          <span>{formatValue(0)}</span>
        </div>

        <div
          role="group"
          tabIndex={0}
          aria-label={`${title} chart, ${headline}. Use left and right arrows to read points.`}
          onPointerDown={pick}
          onPointerMove={pick}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setSelected(null)}
          onMouseDown={(e) => e.preventDefault()}
          onKeyDown={onKeyDown}
          onBlur={() => setSelected(null)}
          className="relative flex-1 min-w-0 h-24 touch-pan-y cursor-crosshair rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="absolute inset-0 w-full h-full overflow-visible text-points"
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="currentColor" stopOpacity="0.32" />
                <stop offset="1" stopColor="currentColor" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            {[0, 50, 100].map((line) => (
              <line
                key={line}
                x1="0"
                x2="100"
                y1={line}
                y2={line}
                className="text-border"
                stroke="currentColor"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {segments
              .filter((s) => s.length > 1)
              .map((s) => {
                const line = s.map((d) => `${x(d.time)},${y(d.value as number)}`).join(' L')
                return (
                  <g key={s[0].time}>
                    <path
                      d={`M${x(s[0].time)},100 L${line} L${x(s[s.length - 1].time)},100 Z`}
                      fill={`url(#${gradientId})`}
                    />
                    <path
                      d={`M${line}`}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                )
              })}
          </svg>

          {dots.map((d) => (
            <span
              key={d.time}
              aria-hidden="true"
              className={`absolute w-1.5 h-1.5 -ml-[3px] -mt-[3px] rounded-full ${d.bad ? 'bg-error' : 'bg-points'}`}
              style={{ left: `${x(d.time)}%`, top: `${y(d.value as number)}%` }}
            />
          ))}

          {active && (
            <>
              <span
                aria-hidden="true"
                className="absolute inset-y-0 w-px bg-points/60"
                style={{ left: `${x(active.time)}%` }}
              />
              <span
                aria-hidden="true"
                className={`absolute w-3 h-3 -ml-1.5 -mt-1.5 rounded-full border-2 border-surface ${active.bad ? 'bg-error' : 'bg-points'}`}
                style={{ left: `${x(active.time)}%`, top: `${y(active.value as number)}%` }}
              />
              <div
                role="status"
                className="pointer-events-none absolute top-1 z-10 whitespace-nowrap rounded-xl border border-border bg-surface-2 px-3 py-2"
                style={{
                  left: `${x(active.time)}%`,
                  transform: `translateX(${x(active.time) > 50 ? 'calc(-100% - 8px)' : '8px'})`
                }}
              >
                <p className="text-[11px] text-muted">{formatTime(active.time)}</p>
                <p className="font-mono text-sm tabular-nums text-text">
                  {formatValue(active.value as number)}
                </p>
              </div>
            </>
          )}

          {known.length === 0 && (
            <p className="absolute inset-0 flex items-center justify-center text-xs text-muted">
              No data for this range
            </p>
          )}
        </div>
      </div>

      <div className="mt-1.5 ml-14 flex justify-between font-mono text-[10px] tabular-nums text-muted">
        <span>{formatTime(start)}</span>
        <span>{formatTime(end)}</span>
      </div>
    </div>
  )
}
