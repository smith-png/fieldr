import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { handleDynamicOgMiddleware, matchDynamicOgRoute } from '../../middleware'
import {
  FIXED_SEO_ROUTES,
  SITE_URL,
  applySeoToHtml,
  escapeHtml,
  isValidUuid,
  parseValidAthleteCodeParam,
  type OgIconKey
} from './seoRoutes'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const indexHtmlTemplate = readFileSync(path.join(rootDir, 'index.html'), 'utf8')

const EXPECTED_ICONS: readonly OgIconKey[] = [
  'home',
  'teams',
  'results',
  'rosters',
  'players',
  'register',
  'reels',
  'cube',
  '1024',
  'info'
]

describe('seoRoutes config', () => {
  it('covers all expected fixed public routes without private routes', () => {
    const paths = new Set(FIXED_SEO_ROUTES.map((r) => r.path))
    expect(paths.has('/')).toBe(true)
    expect(paths.has('/register/status')).toBe(true)
    expect(paths.has('/reels/register')).toBe(true)
    expect(paths.has('/reels/status')).toBe(true)
    expect(paths.has('/rosters/cricket')).toBe(true)
    expect(paths.has('/rosters/futsal')).toBe(true)
    expect(paths.has('/rosters/volleyball')).toBe(true)
    expect(paths.has('/cube')).toBe(true)
    expect(paths.has('/1024')).toBe(true)

    expect(paths.has('/login')).toBe(false)
    expect(paths.has('/owner-login')).toBe(false)
    expect(paths.has('/admin')).toBe(false)
    expect(paths.has('/projector')).toBe(false)
  })

  it('marks /cube and /1024 as noindex and uses info icon for info pages', () => {
    const byPath = new Map(FIXED_SEO_ROUTES.map((r) => [r.path, r]))
    expect(byPath.get('/cube')?.noindex).toBe(true)
    expect(byPath.get('/1024')?.noindex).toBe(true)
    expect(byPath.get('/')?.noindex).toBe(false)

    for (const infoPath of ['/about', '/help', '/rules', '/handbook', '/credits', '/privacy', '/support']) {
      expect(byPath.get(infoPath)?.icon).toBe('info')
    }
  })

  it('has clean plain-text titles and descriptions with no emoji', () => {
    const emojiRe = /\p{Extended_Pictographic}/u
    for (const route of FIXED_SEO_ROUTES) {
      if (route.path !== '/') {
        expect(route.title.endsWith(' | Fieldr')).toBe(true)
      }
      expect(route.description.length).toBeGreaterThan(20)
      expect(emojiRe.test(route.title)).toBe(false)
      expect(emojiRe.test(route.description)).toBe(false)
    }
  })

  it('has generated 600x600 PNG assets under 100 KB for every section icon', () => {
    for (const icon of EXPECTED_ICONS) {
      const pngPath = path.join(rootDir, 'public', 'images', 'og', `${icon}.png`)
      expect(existsSync(pngPath)).toBe(true)
      const bytes = statSync(pngPath).size
      expect(bytes).toBeGreaterThan(500)
      expect(bytes).toBeLessThan(100 * 1024)
    }
  })
})

describe('applySeoToHtml', () => {
  it('replaces route metadata while preserving scripts and styles', () => {
    const out = applySeoToHtml(indexHtmlTemplate, {
      title: 'Register | Fieldr',
      description: 'Submit your athlete registration for Fieldr.',
      icon: 'register',
      url: `${SITE_URL}/register`,
      noindex: false
    })

    expect(out).toContain('<title>Register | Fieldr</title>')
    expect(out).toContain('<meta name="description" content="Submit your athlete registration for Fieldr." />')
    expect(out).toContain('<meta property="og:title" content="Register | Fieldr" />')
    expect(out).toContain('<meta property="og:image" content="https://fieldr-auction.vercel.app/images/og/register.png" />')
    expect(out).toContain('<meta property="og:url" content="https://fieldr-auction.vercel.app/register" />')
    expect(out).toContain('<meta name="twitter:card" content="summary" />')
    expect(out).toContain('<script type="module" src="/src/main.tsx"></script>')
    expect(out).not.toContain('noindex')
  })

  it('adds robots noindex tag when noindex is true and escapes HTML entities safely', () => {
    const out = applySeoToHtml(indexHtmlTemplate, {
      title: 'O\'Brien & "Sons" <$100> | Fieldr',
      description: 'Profile for O\'Brien & "Sons" <$100>.',
      icon: 'players',
      url: `${SITE_URL}/players/0001`,
      noindex: true
    })

    expect(out).toContain(
      `<title>${escapeHtml('O\'Brien & "Sons" <$100> | Fieldr')}</title>`
    )
    expect(out).toContain('<meta name="robots" content="noindex, nofollow" />')
    expect(out).not.toContain('<$100>')
  })
})

describe('param validators', () => {
  it('parses valid athlete codes and rejects non-numeric input', () => {
    expect(parseValidAthleteCodeParam('0014')).toBe(14)
    expect(parseValidAthleteCodeParam('FLD-0014')).toBe(14)
    expect(parseValidAthleteCodeParam('fld0007')).toBe(7)
    expect(parseValidAthleteCodeParam('0')).toBeNull()
    expect(parseValidAthleteCodeParam('14abc')).toBeNull()
    expect(parseValidAthleteCodeParam('DROP TABLE')).toBeNull()
  })

  it('validates UUIDs strictly', () => {
    expect(isValidUuid('550e8400-e29b-41d4-a716-446655440000')).toBe(true)
    expect(isValidUuid('not-a-uuid')).toBe(false)
    expect(matchDynamicOgRoute('/players/FLD-0012')).toEqual({
      kind: 'player',
      athleteCode: 12,
      normalizedPath: '/players/FLD-0012'
    })
    expect(matchDynamicOgRoute('/players/invalid-id')).toBeNull()
    expect(matchDynamicOgRoute('/season/bad-uuid/teams/550e8400-e29b-41d4-a716-446655440000')).toBeNull()
  })
})

describe('middleware dynamic OG previews', () => {
  const env = {
    VITE_SUPABASE_URL: 'https://example.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'anon-test-key'
  }

  it('injects player metadata from public_players and sets 5-minute CDN cache', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/index.html')) {
        return new Response(indexHtmlTemplate, { status: 200 })
      }
      if (url.includes('/rest/v1/public_players')) {
        return new Response(JSON.stringify([{ name: 'Aarav & <Sharma>', athlete_code: 42 }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      }
      return new Response('not found', { status: 404 })
    }) as unknown as typeof fetch

    const res = await handleDynamicOgMiddleware(
      new Request('https://fieldr-auction.vercel.app/players/FLD-0042'),
      { env, fetchImpl: fetchMock }
    )

    const body = await res.text()
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toContain('s-maxage=300')
    expect(body).toContain('<title>Aarav &amp; &lt;Sharma&gt; | Fieldr</title>')
    expect(body).toContain(
      '<meta property="og:image" content="https://fieldr-auction.vercel.app/images/og/players.png" />'
    )
    expect(body).toContain(
      '<meta property="og:url" content="https://fieldr-auction.vercel.app/players/FLD-0042" />'
    )
  })

  it('injects team metadata from public_teams and sets 5-minute CDN cache', async () => {
    const seasonId = '550e8400-e29b-41d4-a716-446655440000'
    const teamId = '123e4567-e89b-12d3-a456-426614174000'

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/index.html')) {
        return new Response(indexHtmlTemplate, { status: 200 })
      }
      if (url.includes(`/rest/v1/public_teams?season_id=eq.${seasonId}&id=eq.${teamId}`)) {
        return new Response(JSON.stringify([{ id: teamId, name: 'Emerald Strikers' }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      }
      return new Response('not found', { status: 404 })
    }) as unknown as typeof fetch

    const res = await handleDynamicOgMiddleware(
      new Request(`https://fieldr-auction.vercel.app/season/${seasonId}/teams/${teamId}`),
      { env, fetchImpl: fetchMock }
    )

    const body = await res.text()
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toContain('s-maxage=300')
    expect(body).toContain('<title>Emerald Strikers | Fieldr</title>')
    expect(body).toContain(
      '<meta property="og:image" content="https://fieldr-auction.vercel.app/images/og/teams.png" />'
    )
  })

  it('returns unchanged index.html on invalid params, Supabase error, timeout, or missing record', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/index.html')) {
        return new Response(indexHtmlTemplate, { status: 200 })
      }
      throw new Error('Timeout or network failure')
    }) as unknown as typeof fetch

    const invalidRes = await handleDynamicOgMiddleware(
      new Request('https://fieldr-auction.vercel.app/players/notanumber'),
      { env, fetchImpl: fetchMock }
    )
    expect(await invalidRes.text()).toBe(indexHtmlTemplate)
    expect(invalidRes.headers.get('Cache-Control')).not.toContain('s-maxage=300')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const timeoutRes = await handleDynamicOgMiddleware(
      new Request('https://fieldr-auction.vercel.app/players/0099'),
      { env, fetchImpl: fetchMock }
    )
    expect(await timeoutRes.text()).toBe(indexHtmlTemplate)
    expect(timeoutRes.headers.get('Cache-Control')).not.toContain('s-maxage=300')
  })
})
