import { describe, expect, it } from 'vitest'
import {
  averageBarUptime,
  buildDayBars,
  buildSparklinePath,
  calculateAverage,
  calculatePercentile,
  determineMonitorHealth,
  formatLatency,
  formatUptime,
  summarizeOverall
} from './statusHealth'
import type { StatusMonitor, StatusSeriesPoint } from './statusTypes'

const DAY = 86_400
const NOW = 1_800_000_000 - (1_800_000_000 % DAY) + 3_600 // 01:00 UTC on some day

function monitor(overrides: Partial<StatusMonitor> = {}): StatusMonitor {
  return {
    title: 'Fieldr',
    enabled: true,
    percentile: 0.5,
    thresholds: {
      uptime: { error: 0.5, warning: 0.9 },
      latency: { error: 5000, warning: 2000 }
    },
    last24Hours: [],
    last12Months: [],
    ...overrides
  }
}

const sample = (date: number, latency: number, up: number, total: number): StatusSeriesPoint => [
  date,
  latency,
  up,
  total
]

describe('calculateAverage / calculatePercentile', () => {
  it('return -1 for empty input', () => {
    expect(calculateAverage([])).toBe(-1)
    expect(calculatePercentile([], 0.5)).toBe(-1)
  })

  it('interpolates the percentile like cron-job.org', () => {
    expect(calculatePercentile([100, 200, 300, 400], 0.5)).toBe(200)
    expect(calculatePercentile([100, 200, 300, 400], 0.6)).toBeCloseTo(240)
    expect(calculatePercentile([120], 0.9)).toBe(120)
  })
})

describe('determineMonitorHealth', () => {
  it('is operational when the newest samples are healthy', () => {
    const m = monitor({ last24Hours: [sample(NOW, 300, 3, 3), sample(NOW, 400, 3, 3)] })
    const health = determineMonitorHealth(m)
    expect(health.state).toBe('operational')
    expect(health.currentLatency).toBe(300)
  })

  it('is degraded on high latency', () => {
    const m = monitor({ last24Hours: [sample(NOW, 2500, 3, 3), sample(NOW, 2600, 3, 3)] })
    expect(determineMonitorHealth(m).state).toBe('degraded')
  })

  it('is an outage on very low uptime', () => {
    const m = monitor({ last24Hours: [sample(NOW, -1, 0, 3), sample(NOW, -1, 0, 3)] })
    expect(determineMonitorHealth(m).state).toBe('outage')
  })

  it('reports disabled and nodata', () => {
    expect(determineMonitorHealth(monitor({ enabled: false })).state).toBe('disabled')
    expect(determineMonitorHealth(monitor()).state).toBe('nodata')
  })
})

describe('summarizeOverall', () => {
  const healthy = monitor({ last24Hours: [sample(NOW, 300, 3, 3)] })
  const down = monitor({ last24Hours: [sample(NOW, -1, 0, 3)] })

  it('picks the worst enabled monitor', () => {
    expect(summarizeOverall([healthy, healthy])).toBe('operational')
    expect(summarizeOverall([healthy, down])).toBe('outage')
  })

  it('ignores disabled monitors and handles empty lists', () => {
    expect(summarizeOverall([healthy, monitor({ enabled: false })])).toBe('operational')
    expect(summarizeOverall([])).toBe('nodata')
  })
})

describe('buildDayBars', () => {
  it('returns one bar per day, oldest first, ending today', () => {
    const today = NOW - (NOW % DAY)
    const m = monitor({
      last12Months: [sample(today - DAY, 300, 100, 100), sample(today - 2 * DAY, 300, 40, 100)]
    })
    const bars = buildDayBars(m, 4, NOW)
    expect(bars).toHaveLength(4)
    expect(bars[3].date).toBe(today)
    expect(bars[3].state).toBe('nodata')
    expect(bars[2].state).toBe('up')
    expect(bars[1].state).toBe('down')
    expect(bars[0].state).toBe('nodata')
    expect(averageBarUptime(bars)).toBeCloseTo(0.7)
  })
})

describe('buildSparklinePath', () => {
  it('needs at least two values', () => {
    expect(buildSparklinePath([null, 5], 100, 20)).toBe('')
  })

  it('breaks the line on gaps', () => {
    const path = buildSparklinePath([1, 2, null, 3, 4], 100, 20)
    expect(path.match(/M/g)).toHaveLength(2)
  })
})

describe('formatters', () => {
  it('formats uptime and latency', () => {
    expect(formatUptime(-1)).toBe('No data')
    expect(formatUptime(1)).toBe('100%')
    expect(formatUptime(0.99999)).toBe('99.99%')
    expect(formatLatency(-1)).toBe('No data')
    expect(formatLatency(420)).toBe('420 ms')
    expect(formatLatency(1500)).toBe('1.5 s')
  })
})
