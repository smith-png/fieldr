/** One sample from cron-job.org: [unix seconds, latency ms (-1 = none), uptime counter, uptime denominator]. */
export type StatusSeriesPoint = [number, number, number, number]

export interface StatusThresholds {
  uptime: { error: number; warning: number }
  latency: { error: number; warning: number }
}

export interface StatusMonitor {
  title: string
  enabled: boolean
  percentile: number
  thresholds: StatusThresholds
  last24Hours: StatusSeriesPoint[]
  last12Months: StatusSeriesPoint[]
}

export interface StatusIncident {
  title: string
  description: string
  startDate: number
  closedAt: number
  status: 'active' | 'closed'
}

export interface StatusPayload {
  ok: true
  fetchedAt: number
  title: string
  monitors: StatusMonitor[]
  incidents: StatusIncident[]
}

export type HealthLevel = 'OK' | 'WARNING' | 'ERROR'

export type MonitorState = 'operational' | 'degraded' | 'outage' | 'disabled' | 'nodata'

export interface MonitorHealth {
  state: MonitorState
  uptime: HealthLevel
  latency: HealthLevel
  /** Average uptime (0..1) over the two newest samples, or -1 when unknown. */
  currentUptime: number
  /** Latency (ms) at the monitor's percentile over the two newest samples, or -1 when unknown. */
  currentLatency: number
}

export type DayBarState = 'up' | 'warn' | 'down' | 'nodata'

export interface DayBar {
  /** Unix seconds at the start of the (UTC) day. */
  date: number
  uptime: number | null
  state: DayBarState
}
