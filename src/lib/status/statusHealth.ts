import type {
  HealthLevel,
  MonitorHealth,
  MonitorState,
  StatusMonitor,
  StatusSeriesPoint
} from './statusTypes'

const DAY_SECONDS = 86_400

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
