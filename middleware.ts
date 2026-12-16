import {
  SITE_URL,
  applySeoToHtml,
  buildDynamicPlayerDescription,
  buildDynamicTeamDescription,
  isValidUuid,
  parseValidAthleteCodeParam,
  type OgIconKey
} from './src/lib/seoRoutes'

declare const process: { env: Record<string, string | undefined> }

export const config = {
  matcher: ['/players/:code', '/season/:id/teams/:teamId']
}

const SUPABASE_TIMEOUT_MS = 1500
const CDN_CACHE_CONTROL = 'public, max-age=0, s-maxage=300, stale-while-revalidate=60'
const NO_CDN_CACHE_CONTROL = 'public, max-age=0, must-revalidate'

export interface MiddlewareDeps {
  env?: Record<string, string | undefined>
  fetchImpl?: typeof fetch
}

type DynamicMatch =
  | {
      kind: 'player'
      athleteCode: number
      normalizedPath: string
    }
  | {
      kind: 'team'
      seasonId: string
      teamId: string
      normalizedPath: string
    }

export function matchDynamicOgRoute(pathname: string): DynamicMatch | null {
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname

  const playerMatch = /^\/players\/([^/]+)$/.exec(normalizedPath)
  if (playerMatch) {
    let decoded: string
    try {
      decoded = decodeURIComponent(playerMatch[1])
    } catch {
      return null
    }
    const athleteCode = parseValidAthleteCodeParam(decoded)
    if (athleteCode === null) return null
    return {
      kind: 'player',
      athleteCode,
      normalizedPath
    }
  }

  const teamMatch = /^\/season\/([^/]+)\/teams\/([^/]+)$/.exec(normalizedPath)
  if (teamMatch) {
    let seasonId: string
    let teamId: string
    try {
      seasonId = decodeURIComponent(teamMatch[1])
      teamId = decodeURIComponent(teamMatch[2])
    } catch {
      return null
    }
    if (!isValidUuid(seasonId) || !isValidUuid(teamId)) return null
    return {
      kind: 'team',
      seasonId,
      teamId,
      normalizedPath
    }
  }

  return null
}

async function fetchIndexHtml(requestUrl: string, fetchImpl: typeof fetch): Promise<string | null> {
  try {
    const indexUrl = new URL('/index.html', requestUrl).toString()
    const res = await fetchImpl(indexUrl, {
      signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS)
    })
    if (!res.ok) return null
    return await res.text()
  } catch {
    return null
  }
}

function unchangedHtmlResponse(html: string | null): Response {
  if (html !== null) {
    return new Response(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': NO_CDN_CACHE_CONTROL
      }
    })
  }
  return new Response(null, {
    headers: {
      'x-middleware-next': '1'
    }
  })
}

async function fetchDynamicEntityName(
  match: DynamicMatch,
  supabaseUrl: string,
  supabaseAnonKey: string,
  fetchImpl: typeof fetch
): Promise<{ name: string; icon: OgIconKey; description: string } | null> {
  const baseUrl = supabaseUrl.replace(/\/+$/, '')
  const endpoint =
    match.kind === 'player'
      ? `${baseUrl}/rest/v1/public_players?athlete_code=eq.${match.athleteCode}&select=name,athlete_code&limit=1`
      : `${baseUrl}/rest/v1/public_teams?season_id=eq.${encodeURIComponent(match.seasonId)}&id=eq.${encodeURIComponent(match.teamId)}&select=id,name&limit=1`

  try {
    const res = await fetchImpl(endpoint, {
      method: 'GET',
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
        Accept: 'application/json'
      },
      signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS)
    })

    if (!res.ok) return null

    const rows: unknown = await res.json()
    if (!Array.isArray(rows) || rows.length === 0) return null

    const first = rows[0] as { name?: unknown } | null
    const rawName = typeof first?.name === 'string' ? first.name.trim() : ''
    if (!rawName) return null

    if (match.kind === 'player') {
      return {
        name: rawName,
        icon: 'players',
        description: buildDynamicPlayerDescription(rawName)
      }
    }

    return {
      name: rawName,
      icon: 'teams',
      description: buildDynamicTeamDescription(rawName)
    }
  } catch {
    return null
  }
}

export async function handleDynamicOgMiddleware(
  request: Request,
  deps: MiddlewareDeps = {}
): Promise<Response> {
  const fetchImpl = deps.fetchImpl ?? fetch
  const env = deps.env ?? (typeof process !== 'undefined' ? process.env : {})

  const reqUrl = new URL(request.url)
  const match = matchDynamicOgRoute(reqUrl.pathname)
  if (!match) {
    const html = await fetchIndexHtml(request.url, fetchImpl)
    return unchangedHtmlResponse(html)
  }

  const supabaseUrl = env.VITE_SUPABASE_URL?.trim() || ''
  const supabaseAnonKey = env.VITE_SUPABASE_ANON_KEY?.trim() || ''
  if (!supabaseUrl || !supabaseAnonKey) {
    const html = await fetchIndexHtml(request.url, fetchImpl)
    return unchangedHtmlResponse(html)
  }

  const [baseHtml, entity] = await Promise.all([
    fetchIndexHtml(request.url, fetchImpl),
    fetchDynamicEntityName(match, supabaseUrl, supabaseAnonKey, fetchImpl)
  ])

  if (!baseHtml || !entity) {
    return unchangedHtmlResponse(baseHtml)
  }

  const updatedHtml = applySeoToHtml(baseHtml, {
    title: `${entity.name} | Fieldr`,
    description: entity.description,
    icon: entity.icon,
    url: `${SITE_URL}${match.normalizedPath}`,
    noindex: false
  })

  return new Response(updatedHtml, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': CDN_CACHE_CONTROL
    }
  })
}

export default async function middleware(request: Request): Promise<Response> {
  return handleDynamicOgMiddleware(request)
}
