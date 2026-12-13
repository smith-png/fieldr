/**
 * GET /api/status
 *
 * Server-side proxy for the public cron-job.org status page. The browser never talks to
 * cron-job.org directly: this route calls it, keeps only the fields Fieldr shows, and lets
 * Vercel's CDN cache the answer so the page stays fast and well inside the upstream rate limit.
 *
 * Optional environment variables (Vercel project settings):
 *   CRONJOB_STATUS_DOMAIN   your status page host, e.g. dy7dp9yz.status.cron-job.org
 *   CRONJOB_STATUS_API_URL  override the cron-job.org API address (default https://api.cron-job.org/)
 */

declare const process: { env: Record<string, string | undefined> }

const DEFAULT_API_URL = 'https://api.cron-job.org/'
const DEFAULT_DOMAIN = 'dy7dp9yz.status.cron-job.org'
const UPSTREAM_TIMEOUT_MS = 8000
const MAX_POINTS = 800
const MAX_MONITORS = 20
const MAX_INCIDENTS = 30

const OK_CACHE = 's-maxage=60, stale-while-revalidate=300'
const NO_CACHE = 'no-store'

type UnknownRecord = Record<string, unknown>

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function num(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : fallback
}

function str(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.slice(0, max) : ''
}

function sanitizeSeries(value: unknown): number[][] {
  if (!Array.isArray(value)) return []
  const out: number[][] = []
  for (const row of value.slice(-MAX_POINTS)) {
    if (!Array.isArray(row) || row.length < 4) continue
    out.push([num(row[0]), num(row[1], -1), num(row[2]), num(row[3])])
  }
  return out
}

function sanitizeMonitor(value: unknown): UnknownRecord | null {
  if (!isRecord(value)) return null
  const thresholds = isRecord(value.thresholds) ? value.thresholds : {}
  const uptime = isRecord(thresholds.uptime) ? thresholds.uptime : {}
  const latency = isRecord(thresholds.latency) ? thresholds.latency : {}
  const series = isRecord(value.timeSeriesData) ? value.timeSeriesData : {}
  return {
    title: str(value.title, 120),
    enabled: value.enabled !== false,
    percentile: num(value.percentile, 0.5),
    thresholds: {
      uptime: { error: num(uptime.error), warning: num(uptime.warning) },
      latency: { error: num(latency.error), warning: num(latency.warning) }
    },
    last24Hours: sanitizeSeries(series.last24Hours),
    last12Months: sanitizeSeries(series.last12Months)
  }
}

function sanitizeIncident(value: unknown): UnknownRecord | null {
  if (!isRecord(value)) return null
  return {
    title: str(value.title, 160),
    description: str(value.description, 2000),
    startDate: num(value.startDate),
    closedAt: num(value.closedAt),
    status: value.status === 'active' ? 'active' : 'closed'
  }
}

function reply(body: unknown, status: number, cacheControl: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff'
    }
  })
}

export async function GET(): Promise<Response> {
  const apiUrl = process.env.CRONJOB_STATUS_API_URL || DEFAULT_API_URL
  const domain = process.env.CRONJOB_STATUS_DOMAIN || DEFAULT_DOMAIN

  try {
    const upstream = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Method': 'GetPublicStatusPage',
        'X-UI-Language': 'en'
      },
      body: JSON.stringify({ domain }),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
    })

    if (!upstream.ok) {
      return reply({ ok: false, error: 'upstream_error', status: upstream.status }, 502, NO_CACHE)
    }

    const raw: unknown = await upstream.json()
    const page = isRecord(raw) && isRecord(raw.statusPage) ? raw.statusPage : null
    if (!page) {
      return reply({ ok: false, error: 'unexpected_response' }, 502, NO_CACHE)
    }

    const meta = isRecord(page.statusPageMeta) ? page.statusPageMeta : {}
    const monitors = (Array.isArray(page.statusPageMonitors) ? page.statusPageMonitors : [])
      .slice(0, MAX_MONITORS)
      .map(sanitizeMonitor)
      .filter((m): m is UnknownRecord => m !== null)
    const incidents = (Array.isArray(page.incidents) ? page.incidents : [])
      .slice(0, MAX_INCIDENTS)
      .map(sanitizeIncident)
      .filter((i): i is UnknownRecord => i !== null)

    return reply(
      {
        ok: true,
        fetchedAt: Date.now(),
        title: str(meta.title, 120),
        monitors,
        incidents
      },
      200,
      OK_CACHE
    )
  } catch {
    return reply({ ok: false, error: 'unreachable' }, 502, NO_CACHE)
  }
}
