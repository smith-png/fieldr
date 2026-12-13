import { calculateAverage, calculatePercentile, pointLatency, pointUptime } from './statusHealth'
import type { StatusMonitor } from './statusTypes'

const DAY_SECONDS = 86_400

export const STATUS_RANGES = [
  { id: '1d', label: '1 day', days: 1 },
  { id: '1w', label: '1 week', days: 7 },
  { id: '1m', label: '1 month', days: 30 },
  { id: '6m', label: '6 months', days: 182 }
] as const

export type StatusRange = (typeof STATUS_RANGES)[number]['id']

export interface ChartPoint {
  /** Unix seconds. */
  time: number
  /** Uptime 0..1, or null when there were no checks. */
  uptime: number | null
  /** Latency in ms, or null when there is no data. */
  latency: number | null
}

export interface ChartSeries {
  points: ChartPoint[]
  start: number
  end: number
  /** True when each point is one (UTC) day. */
  daily: boolean
}

/** 1 day uses the 15-minute samples; longer ranges use one point per UTC day. */
export function buildSeries(
  monitor: StatusMonitor,
  range: StatusRange,
  nowSeconds: number
): ChartSeries {
  if (range === '1d') {
    const start = nowSeconds - DAY_SECONDS
    const points = monitor.last24Hours
      .filter((p) => p[0] >= start && p[0] <= nowSeconds)
      .sort((a, b) => a[0] - b[0])
      .map((p) => ({ time: p[0], uptime: pointUptime(p), latency: pointLatency(p) }))
    return { points, start, end: nowSeconds, daily: false }
  }

  const days = STATUS_RANGES.find((r) => r.id === range)?.days ?? 7
  const byDay = new Map(monitor.last12Months.map((p) => [p[0] - (p[0] % DAY_SECONDS), p]))
  const end = nowSeconds - (nowSeconds % DAY_SECONDS)
  const start = end - (days - 1) * DAY_SECONDS
  const points = Array.from({ length: days }, (_, i) => {
    const time = start + i * DAY_SECONDS
    const sample = byDay.get(time)
    return {
      time,
      uptime: sample ? pointUptime(sample) : null,
      latency: sample ? pointLatency(sample) : null
    }
  })
  return { points, start, end, daily: true }
}

function defined(values: Array<number | null>): number[] {
  return values.filter((v): v is number => v !== null)
}

/** Headline figures for the selected range; -1 when there is no data. */
export function summarizeSeries(series: ChartSeries, percentile: number) {
  return {
    uptime: calculateAverage(defined(series.points.map((p) => p.uptime))),
    latency: calculatePercentile(defined(series.points.map((p) => p.latency)), percentile)
  }
}

const RING_PERIODS: Record<StatusRange, number> = { '1d': 24, '1w': 7, '1m': 30, '6m': 26 }

/** Groups a series into the stadium ring's periods: hours, days or weeks. */
export function groupSeries(
  series: ChartSeries,
  range: StatusRange,
  percentile: number
): ChartPoint[] {
  const count = RING_PERIODS[range]
  // Hourly periods sit on the viewer's clock hours; the last one is the current hour.
  const thisHour = new Date(series.end * 1000).setMinutes(0, 0, 0) / 1000
  const start = series.daily ? series.start : thisHour - (count - 1) * 3600
  const width = series.daily ? (series.end - series.start + DAY_SECONDS) / count : 3600
  return Array.from({ length: count }, (_, i) => {
    const time = start + i * width
    const inside = series.points.filter(
      (p) => Math.floor((p.time - start) / width) === i
    )
    const { uptime, latency } = summarizeSeries({ ...series, points: inside }, percentile)
    return { time, uptime: uptime < 0 ? null : uptime, latency: latency < 0 ? null : latency }
  })
}
