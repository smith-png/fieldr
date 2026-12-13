import type {
  DayBar,
  DayBarState,
  HealthLevel,
  MonitorHealth,
  MonitorState,
  StatusMonitor,
  StatusSeriesPoint
} from './statusTypes'

const DAY_SECONDS = 86_400

// Used for the daily bars when a monitor has no thresholds of its own.
const DEFAULT_BAR_ERROR = 0.95
const DEFAULT_BAR_WARNING = 0.99

export function calculateAverage(values: number[]): number {
  if (values.length === 0) return -1
  return values.reduce((sum, v) => sum + v, 0) / values.length
}

/** Same interpolation cron-job.org uses. Returns -1 for an empty list. */
export function calculatePercentile(values: number[], p: number): number {
  if (values.length === 0) return -1
  if (values.length === 1) return values[0]

  const sorted = [...values].sort((a, b) => a - b)
  const rank = Math.max(0, sorted.length * p - 1)
  const lower = Math.floor(rank)
  if (Math.abs(lower - rank) < 1e-5) return sorted[lower]

  const upper = Math.ceil(rank)
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (rank - lower)
}

/** Uptime (0..1) of one sample, or null when it holds no checks. */
export function pointUptime(point: StatusSeriesPoint): number | null {
  return point[3] > 0 ? point[2] / point[3] : null
}

/** Latency in ms of one sample, or null when it holds no data. */
export function pointLatency(point: StatusSeriesPoint): number | null {
  return point[1] !== -1 ? point[1] : null
}

function definedUptimes(points: StatusSeriesPoint[]): number[] {
  return points.map(pointUptime).filter((v): v is number => v !== null)
}

function definedLatencies(points: StatusSeriesPoint[]): number[] {
  return points.map(pointLatency).filter((v): v is number => v !== null)
}

/** Health of one monitor from its two newest 15-minute samples (same rule as cron-job.org). */
export function determineMonitorHealth(monitor: StatusMonitor): MonitorHealth {
  const samples = monitor.last24Hours.slice(-2)
  const currentUptime = calculateAverage(definedUptimes(samples))
  const currentLatency = calculatePercentile(definedLatencies(samples), monitor.percentile)

  let uptime: HealthLevel = 'OK'
  let latency: HealthLevel = 'OK'
  const { thresholds } = monitor

  if (currentUptime >= 0) {
    if (thresholds.uptime.error > 0 && currentUptime <= thresholds.uptime.error) {
      uptime = 'ERROR'
    } else if (thresholds.uptime.warning > 0 && currentUptime <= thresholds.uptime.warning) {
      uptime = 'WARNING'
    }
  }

  if (currentLatency >= 0) {
    if (thresholds.latency.error > 0 && currentLatency >= thresholds.latency.error) {
      latency = 'ERROR'
    } else if (thresholds.latency.warning > 0 && currentLatency >= thresholds.latency.warning) {
      latency = 'WARNING'
    }
  }

  let state: MonitorState
  if (!monitor.enabled) state = 'disabled'
  else if (currentUptime < 0 && currentLatency < 0) state = 'nodata'
  else if (uptime === 'ERROR' || latency === 'ERROR') state = 'outage'
  else if (uptime === 'WARNING' || latency === 'WARNING') state = 'degraded'
  else state = 'operational'

  return { state, uptime, latency, currentUptime, currentLatency }
}

export type OverallState = 'operational' | 'degraded' | 'outage' | 'nodata'

/** One headline state for the whole page. Disabled monitors are ignored. */
export function summarizeOverall(monitors: StatusMonitor[]): OverallState {
  const states = monitors.filter((m) => m.enabled).map((m) => determineMonitorHealth(m).state)
  if (states.length === 0) return 'nodata'
  if (states.includes('outage')) return 'outage'
  if (states.includes('degraded')) return 'degraded'
  if (states.every((s) => s === 'nodata')) return 'nodata'
  return 'operational'
}

function barState(uptime: number | null, monitor: StatusMonitor): DayBarState {
  if (uptime === null) return 'nodata'
  const errorAt = monitor.thresholds.uptime.error > 0 ? monitor.thresholds.uptime.error : DEFAULT_BAR_ERROR
  const warningAt =
    monitor.thresholds.uptime.warning > 0 ? monitor.thresholds.uptime.warning : DEFAULT_BAR_WARNING
  if (uptime <= errorAt) return 'down'
  if (uptime <= warningAt) return 'warn'
  return 'up'
}

/** The newest `days` days (oldest first), ending today (UTC). Days without data are 'nodata'. */
export function buildDayBars(monitor: StatusMonitor, days: number, nowSeconds: number): DayBar[] {
  const byDay = new Map<number, number | null>()
  for (const point of monitor.last12Months) {
    byDay.set(point[0] - (point[0] % DAY_SECONDS), pointUptime(point))
  }

  const today = nowSeconds - (nowSeconds % DAY_SECONDS)
  const bars: DayBar[] = []
  for (let i = days - 1; i >= 0; i--) {
    const date = today - i * DAY_SECONDS
    const uptime = byDay.get(date) ?? null
    bars.push({ date, uptime, state: barState(uptime, monitor) })
  }
  return bars
}

/** Average uptime (0..1) across the days that have data, or -1. */
export function averageBarUptime(bars: DayBar[]): number {
  return calculateAverage(bars.map((b) => b.uptime).filter((v): v is number => v !== null))
}

/** Average uptime (0..1) over the last 24 hours, or -1. */
export function uptime24h(monitor: StatusMonitor): number {
  return calculateAverage(definedUptimes(monitor.last24Hours))
}

/** Latency in ms at the monitor's percentile over the last 24 hours, or -1. */
export function latency24h(monitor: StatusMonitor): number {
  return calculatePercentile(definedLatencies(monitor.last24Hours), monitor.percentile)
}

/** Latency values of the last 24 hours (null where there is no data) for the sparkline. */
export function latencySeries24h(monitor: StatusMonitor): Array<number | null> {
  return monitor.last24Hours.map(pointLatency)
}

/** SVG path for a sparkline. Gaps (null) break the line. Returns '' when fewer than 2 values exist. */
export function buildSparklinePath(
  values: Array<number | null>,
  width: number,
  height: number,
  padding = 2
): string {
  const defined = values.filter((v): v is number => v !== null)
  if (defined.length < 2) return ''

  const min = Math.min(...defined)
  const max = Math.max(...defined)
  const span = max - min || 1
  const stepX = values.length > 1 ? (width - padding * 2) / (values.length - 1) : 0

  let path = ''
  let penDown = false
  values.forEach((value, index) => {
    if (value === null) {
      penDown = false
      return
    }
    const x = padding + index * stepX
    const y = padding + (height - padding * 2) * (1 - (value - min) / span)
    path += `${penDown ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)} `
    penDown = true
  })
  return path.trim()
}

export function formatUptime(uptime: number): string {
  if (uptime < 0) return 'No data'
  const pct = uptime * 100
  // Never round a non-perfect value up to "100%".
  const shown = pct < 100 && pct >= 99.995 ? 99.99 : pct
  return `${shown.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}%`
}

export function formatLatency(ms: number): string {
  if (ms < 0) return 'No data'
  if (ms >= 1000) {
    return `${(ms / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} s`
  }
  return `${Math.round(ms).toLocaleString()} ms`
}
