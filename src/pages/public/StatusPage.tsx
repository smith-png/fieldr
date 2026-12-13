import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowClockwise,
  ArrowLeft,
  CaretDown,
  CheckCircle,
  MinusCircle,
  Pulse,
  WarningCircle,
  XCircle
} from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import { HeaderBar } from '../../components/layout/HeaderBar'
import { LazyNavigationMenu } from '../../components/layout/LazyNavigationMenu'
import {
  PUBLIC_BACK_LINK,
  PUBLIC_FOLIO,
  PUBLIC_KICKER,
  PUBLIC_MAIN_NARROW,
  PUBLIC_PAGE_HEADER,
  PUBLIC_PAGE_SHELL,
  PUBLIC_PAGE_TITLE,
  PUBLIC_PILL_BAR,
  PUBLIC_PILL_BAR_OUTER,
  PUBLIC_SECTION_TITLE
} from '../../components/public/publicStyles'
import { StadiumRing } from '../../components/public/StadiumRing'
import { StatusChart } from '../../components/public/StatusChart'
import { ErrorState, SkeletonBlock, SkeletonText } from '../../components/ui'
import { getErrorMessage } from '../../lib/errors'
import { getCachedQuery, prefetchRoute, setCachedQuery } from '../../lib/queryCache'
import { fetchStatus } from '../../lib/status/statusApi'
import {
  determineMonitorHealth,
  formatLatency,
  formatUptime,
  summarizeOverall
} from '../../lib/status/statusHealth'
import { buildSeries, groupSeries, STATUS_RANGES, summarizeSeries } from '../../lib/status/statusSeries'
import type { StatusRange } from '../../lib/status/statusSeries'
import type { OverallState } from '../../lib/status/statusHealth'
import type {
  MonitorState,
  StatusIncident,
  StatusMonitor,
  StatusPayload
} from '../../lib/status/statusTypes'

const CACHE_KEY = 'status:page'
const REFRESH_MS = 60_000

interface Tone {
  icon: Icon
  text: string
  tint: string
  border: string
}

const RING_TICKS: Record<StatusRange, number> = { '1d': 3, '1w': 1, '1m': 5, '6m': 4 }

const TONES: Record<OverallState | MonitorState, Tone> = {
  operational: {
    icon: CheckCircle,
    text: 'text-accent-bright',
    tint: 'bg-accent-bright/10',
    border: 'border-accent-bright/30'
  },
  degraded: {
    icon: WarningCircle,
    text: 'text-points',
    tint: 'bg-points/10',
    border: 'border-points/30'
  },
  outage: {
    icon: XCircle,
    text: 'text-error',
    tint: 'bg-error/10',
    border: 'border-error/30'
  },
  disabled: {
    icon: MinusCircle,
    text: 'text-muted',
    tint: 'bg-surface-2',
    border: 'border-border'
  },
  nodata: {
    icon: MinusCircle,
    text: 'text-muted',
    tint: 'bg-surface-2',
    border: 'border-border'
  }
}

const OVERALL_COPY: Record<OverallState, { title: string; note: string }> = {
  operational: { title: 'All systems operational', note: 'Everything is running as expected.' },
  degraded: { title: 'Some systems are slow', note: 'Fieldr is up, but a check is running slower than normal.' },
  outage: { title: 'Service disruption', note: 'A check is failing. We are looking into it.' },
  nodata: { title: 'Waiting for data', note: 'No recent checks to report yet.' }
}

const MONITOR_LABEL: Record<MonitorState, string> = {
  operational: 'Operational',
  degraded: 'Degraded',
  outage: 'Down',
  disabled: 'Paused',
  nodata: 'No data'
}

function useStatusData() {
  const cached = getCachedQuery<StatusPayload>(CACHE_KEY)
  const [data, setData] = useState<StatusPayload | null>(cached?.data ?? null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(!cached)
  const controllerRef = useRef<AbortController | null>(null)

  const load = useCallback(async (showLoading: boolean) => {
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    if (showLoading) setIsLoading(true)

    try {
      const payload = await fetchStatus(controller.signal)
      if (controller.signal.aborted) return
      setCachedQuery(CACHE_KEY, payload)
      setData(payload)
      setError(null)
    } catch (err: unknown) {
      if (controller.signal.aborted) return
      setError(getErrorMessage(err, 'Unable to load the status right now.'))
    } finally {
      if (!controller.signal.aborted) setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void load(!getCachedQuery<StatusPayload>(CACHE_KEY))

    const tick = () => {
      if (document.visibilityState === 'visible') void load(false)
    }
    const interval = window.setInterval(tick, REFRESH_MS)
    document.addEventListener('visibilitychange', tick)

    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', tick)
      controllerRef.current?.abort()
    }
  }, [load])

  return { data, error, isLoading, reload: () => void load(true) }
}

function formatDay(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC'
  })
}

function formatClock(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit'
  })
}

function formatMoment(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit'
  })
}

const StateChip: React.FC<{ state: MonitorState }> = ({ state }) => {
  const tone = TONES[state]
  const StateIcon = tone.icon
  return (
    <span
      className={`inline-flex items-center gap-1.5 shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium ${tone.text} ${tone.tint} ${tone.border}`}
    >
      <StateIcon size={14} weight="fill" aria-hidden="true" />
      {MONITOR_LABEL[state]}
    </span>
  )
}

function formatHour(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleTimeString(undefined, { hour: 'numeric' })
}

/** Rounds the latency axis up to a tidy number. */
function niceMax(value: number): number {
  if (value <= 0) return 1000
  const step = 10 ** Math.floor(Math.log10(value))
  return Math.ceil((value / step) * 2) * (step / 2)
}

const MonitorCard: React.FC<{
  monitor: StatusMonitor
  range: StatusRange
  nowSeconds: number
}> = ({ monitor, range, nowSeconds }) => {
  const health = useMemo(() => determineMonitorHealth(monitor), [monitor])
  const series = useMemo(
    () => buildSeries(monitor, range, nowSeconds),
    [monitor, range, nowSeconds]
  )
  const summary = summarizeSeries(series, monitor.percentile)
  const { uptime, latency } = monitor.thresholds
  const formatTime = series.daily ? formatDay : formatClock
  const peak = Math.max(0, ...series.points.map((p) => p.latency ?? 0))
  const [showGraphs, setShowGraphs] = useState(false)
  const graphsId = useId()
  const isDown = (value: number | null) =>
    value !== null && value < 1 && value <= (uptime.error || 0.95)
  const isSlow = (value: number | null) =>
    latency.error > 0 && value !== null && value >= latency.error

  return (
    <article className="pub-enter bg-surface border border-border rounded-2xl p-5 sm:p-6 min-w-0">
      <div className="flex items-start justify-between gap-3">
        <h3
          className="font-syne font-semibold text-lg tracking-tight text-text leading-snug break-words min-w-0"
          style={{ textWrap: 'balance' }}
        >
          {monitor.title || 'Service'}
        </h3>
        <StateChip state={health.state} />
      </div>

      <div className="mt-5">
        <StadiumRing
          key={range}
          periods={groupSeries(series, range, monitor.percentile)}
          uptime={summary.uptime}
          latency={summary.latency}
          max={niceMax(peak)}
          stateOf={(p) => {
            if (p.uptime === null) return 'nodata'
            if (isDown(p.uptime)) return 'down'
            return p.uptime < 1 && p.uptime <= (uptime.warning || 0.99) ? 'warn' : 'up'
          }}
          isSlow={(p) => isSlow(p.latency)}
          formatPeriod={(time) =>
            range === '6m' ? `Week of ${formatDay(time)}` : formatTime(time)
          }
          formatTick={series.daily ? formatDay : formatHour}
          tickEvery={RING_TICKS[range]}
        />
      </div>

      <button
        type="button"
        aria-expanded={showGraphs}
        aria-controls={graphsId}
        onClick={() => setShowGraphs((open) => !open)}
        className="mt-5 w-full min-h-[44px] flex items-center justify-between gap-3 rounded-full border border-border bg-surface-2 px-4 text-sm font-medium text-text cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
      >
        Detailed graphs
        <CaretDown
          size={14}
          weight="bold"
          aria-hidden="true"
          className={showGraphs ? 'rotate-180' : ''}
        />
      </button>

      <div id={graphsId} hidden={!showGraphs}>
        {showGraphs && (
      <div className="mt-6 space-y-6">
        <StatusChart
          key={`availability-${range}`}
          title="Availability"
          headline={formatUptime(summary.uptime)}
          data={series.points.map((p) => ({
            time: p.time,
            value: p.uptime,
            bad: isDown(p.uptime)
          }))}
          start={series.start}
          end={series.end}
          max={1}
          formatValue={formatUptime}
          formatTime={formatTime}
        />
        <StatusChart
          key={`latency-${range}`}
          title="Latency"
          headline={formatLatency(summary.latency)}
          data={series.points.map((p) => ({
            time: p.time,
            value: p.latency,
            bad: isSlow(p.latency)
          }))}
          start={series.start}
          end={series.end}
          max={niceMax(peak)}
          formatValue={formatLatency}
          formatTime={formatTime}
        />
      </div>
        )}
      </div>
    </article>
  )
}

const IncidentItem: React.FC<{ incident: StatusIncident }> = ({ incident }) => {
  const isActive = incident.status === 'active'
  return (
    <li className="bg-surface border border-border rounded-2xl p-5 min-w-0">
      <div className="flex items-start justify-between gap-3">
        <h4 className="font-syne font-semibold text-base text-text leading-snug break-words min-w-0">
          {incident.title}
        </h4>
        <span
          className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium ${
            isActive
              ? `${TONES.degraded.text} ${TONES.degraded.tint} ${TONES.degraded.border}`
              : `${TONES.operational.text} ${TONES.operational.tint} ${TONES.operational.border}`
          }`}
        >
          {isActive ? 'Ongoing' : 'Resolved'}
        </span>
      </div>
      {incident.description && (
        <p className="mt-2 text-sm text-muted leading-relaxed whitespace-pre-line break-words">
          {incident.description}
        </p>
      )}
      <p className="mt-3 font-mono text-xs tabular-nums text-muted">
        {formatMoment(incident.startDate)}
        {!isActive && incident.closedAt > 0 ? ` to ${formatMoment(incident.closedAt)}` : ''}
      </p>
    </li>
  )
}

const StatusSkeleton: React.FC = () => (
  <div className="space-y-4" aria-busy="true" aria-label="Loading status">
    <SkeletonBlock className="h-24 w-full rounded-2xl" />
    {[0, 1].map((i) => (
      <div key={i} className="bg-surface border border-border rounded-2xl p-5 sm:p-6 space-y-5">
        <SkeletonText width="w-1/2" className="h-5" />
        <SkeletonBlock className="h-24 w-full rounded-md" />
        <SkeletonBlock className="h-24 w-full rounded-md" />
      </div>
    ))}
  </div>
)

export const StatusPage: React.FC = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [range, setRange] = useState<StatusRange>('1w')
  const { data, error, isLoading, reload } = useStatusData()

  const overall = data ? summarizeOverall(data.monitors) : 'nodata'
  const tone = TONES[overall]
  const OverallIcon = tone.icon
  const copy = OVERALL_COPY[overall]
  const nowSeconds = data ? Math.floor(data.fetchedAt / 1000) : 0

  const healthyCount = data
    ? data.monitors.filter((m) => m.enabled && determineMonitorHealth(m).state === 'operational').length
    : 0
  const activeCount = data ? data.monitors.filter((m) => m.enabled).length : 0

  return (
    <div className={PUBLIC_PAGE_SHELL}>
      <HeaderBar onOpenMenu={() => setIsMenuOpen(true)} />
      <LazyNavigationMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />

      <main className={PUBLIC_MAIN_NARROW}>
        <div className="mb-6">
          <Link
            to="/"
            onMouseEnter={() => prefetchRoute('/')}
            onFocus={() => prefetchRoute('/')}
            onTouchStart={() => prefetchRoute('/')}
            className={PUBLIC_BACK_LINK}
          >
            <ArrowLeft size={14} weight="regular" />
            <span>Return Home</span>
          </Link>
        </div>

        <div className={PUBLIC_PAGE_HEADER}>
          <div>
            <span className={PUBLIC_KICKER}>Live monitoring</span>
            <h1 className={PUBLIC_PAGE_TITLE}>Status</h1>
          </div>
          {data && (
            <p className={PUBLIC_FOLIO}>
              Checked{' '}
              {new Date(data.fetchedAt).toLocaleTimeString(undefined, {
                hour: 'numeric',
                minute: '2-digit'
              })}
            </p>
          )}
        </div>

        {isLoading && !data ? (
          <StatusSkeleton />
        ) : !data ? (
          <ErrorState
            title="Status is unavailable"
            message={error ?? 'Unable to load the status right now.'}
            onRetry={reload}
            isRetrying={isLoading}
          />
        ) : (
          <div className="space-y-8">
            {error && (
              <p role="status" className="text-xs text-muted">
                Could not refresh just now. Showing the last result.
              </p>
            )}

            <section
              aria-live="polite"
              className={`pub-enter flex items-center gap-4 rounded-2xl border p-5 sm:p-6 ${tone.tint} ${tone.border}`}
            >
              <span className={`shrink-0 ${tone.text}`}>
                <OverallIcon size={36} weight="fill" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="font-syne font-bold text-xl sm:text-2xl tracking-tight text-text">
                  {copy.title}
                </h2>
                <p className="mt-0.5 text-sm text-muted">
                  {activeCount > 0
                    ? `${healthyCount} of ${activeCount} ${activeCount === 1 ? 'check' : 'checks'} healthy. ${copy.note}`
                    : copy.note}
                </p>
              </div>
            </section>

            <section aria-labelledby="status-services" className="space-y-4">
              <h2 id="status-services" className={PUBLIC_SECTION_TITLE}>
                Services
              </h2>
              <div className="flex items-center justify-between gap-2">
                <div className={PUBLIC_PILL_BAR_OUTER}>
                  <div role="group" aria-label="Graph range" className={PUBLIC_PILL_BAR}>
                    {STATUS_RANGES.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={range === option.id}
                        onClick={() => setRange(option.id)}
                        className={`min-h-[40px] rounded-full px-3 sm:px-4 text-xs font-medium whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright ${
                          range === option.id
                            ? 'bg-btn-bg text-btn-fg'
                            : 'text-muted hover:text-text'
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={reload}
                  disabled={isLoading}
                  aria-label="Refresh status"
                  className="shrink-0 inline-flex items-center justify-center w-11 h-11 rounded-full border border-border bg-surface-2 text-text cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
                >
                  <ArrowClockwise size={16} aria-hidden="true" />
                </button>
              </div>
              {data.monitors.length === 0 ? (
                <p className="text-sm text-muted">No services are being monitored yet.</p>
              ) : (
                data.monitors.map((monitor, index) => (
                  <MonitorCard
                    key={`${monitor.title}-${index}`}
                    monitor={monitor}
                    range={range}
                    nowSeconds={nowSeconds}
                  />
                ))
              )}
            </section>

            <section aria-labelledby="status-incidents" className="space-y-4">
              <h2 id="status-incidents" className={PUBLIC_SECTION_TITLE}>
                Incidents
              </h2>
              {data.incidents.length === 0 ? (
                <p className="flex items-center gap-2 text-sm text-muted">
                  <Pulse size={16} aria-hidden="true" />
                  No incidents in the last 30 days.
                </p>
              ) : (
                <ul className="space-y-3">
                  {data.incidents.map((incident, index) => (
                    <IncidentItem key={`${incident.startDate}-${index}`} incident={incident} />
                  ))}
                </ul>
              )}
            </section>

            <p className="text-xs text-muted">
              Monitoring by cron-job.org. This page refreshes every minute.
            </p>
          </div>
        )}
      </main>
    </div>
  )
}
