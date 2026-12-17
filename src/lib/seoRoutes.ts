export const SITE_URL = 'https://fieldr-auction.vercel.app'

export type OgIconKey =
  | 'home'
  | 'teams'
  | 'results'
  | 'rosters'
  | 'players'
  | 'register'
  | 'reels'
  | 'cube'
  | '1024'
  | 'info'

export interface SeoRouteConfig {
  path: string
  title: string
  description: string
  icon: OgIconKey
  noindex: boolean
}

export const HOME_SEO: SeoRouteConfig = {
  path: '/',
  title: 'Fieldr',
  description:
    'Live sports player auction platform with team rosters, match results, and player profiles.',
  icon: 'home',
  noindex: false
}

export const FIXED_SEO_ROUTES: readonly SeoRouteConfig[] = [
  HOME_SEO,
  {
    path: '/teams',
    title: 'Teams | Fieldr',
    description:
      'Browse participating Fieldr franchises, team owners, and active season squads.',
    icon: 'teams',
    noindex: false
  },
  {
    path: '/results',
    title: 'Results | Fieldr',
    description:
      'View live auction results, sold players, and final franchise squad tallies on Fieldr.',
    icon: 'results',
    noindex: false
  },
  {
    path: '/rosters',
    title: 'Rosters | Fieldr',
    description:
      'Explore public athlete rosters across cricket, futsal, and volleyball on Fieldr.',
    icon: 'rosters',
    noindex: false
  },
  {
    path: '/rosters/cricket',
    title: 'Cricket Roster | Fieldr',
    description:
      'Browse registered cricket players, playing roles, and season roster entries on Fieldr.',
    icon: 'rosters',
    noindex: false
  },
  {
    path: '/rosters/futsal',
    title: 'Futsal Roster | Fieldr',
    description:
      'Browse registered futsal players, playing roles, and season roster entries on Fieldr.',
    icon: 'rosters',
    noindex: false
  },
  {
    path: '/rosters/volleyball',
    title: 'Volleyball Roster | Fieldr',
    description:
      'Browse registered volleyball players, playing roles, and season roster entries on Fieldr.',
    icon: 'rosters',
    noindex: false
  },
  {
    path: '/register',
    title: 'Register | Fieldr',
    description:
      'Submit your athlete registration for upcoming Fieldr college sports auctions.',
    icon: 'register',
    noindex: false
  },
  {
    path: '/register/status',
    title: 'Registration Status | Fieldr',
    description:
      'Check the approval status and athlete code of your Fieldr player registration.',
    icon: 'register',
    noindex: false
  },
  {
    path: '/reels',
    title: 'Reels | Fieldr',
    description:
      'Watch approved tournament highlight reels and browse event video entries on Fieldr.',
    icon: 'reels',
    noindex: false
  },
  {
    path: '/reels/register',
    title: 'Reel Registration | Fieldr',
    description:
      'Submit your sports highlight reel entry for the Fieldr reel competition.',
    icon: 'reels',
    noindex: false
  },
  {
    path: '/reels/status',
    title: 'Reel Status | Fieldr',
    description:
      'Check the review status of your Fieldr reel competition submission.',
    icon: 'reels',
    noindex: false
  },
  {
    path: '/player-list',
    title: 'Player List | Fieldr',
    description:
      'View and export the season auction player list and bid queue order on Fieldr.',
    icon: 'players',
    noindex: false
  },
  {
    path: '/help',
    title: 'Help | Fieldr',
    description:
      'Read instructions and guidance for athletes, team owners, and organizers on Fieldr.',
    icon: 'info',
    noindex: false
  },
  {
    path: '/about',
    title: 'About | Fieldr',
    description:
      'Learn about the Fieldr live athletic auction and tournament management platform.',
    icon: 'info',
    noindex: false
  },
  {
    path: '/credits',
    title: 'Credits | Fieldr',
    description: 'Meet the student organizers and contributors behind Fieldr.',
    icon: 'info',
    noindex: false
  },
  {
    path: '/support',
    title: 'Support | Fieldr',
    description:
      'Find event support contacts and assistance channels for Fieldr participants.',
    icon: 'info',
    noindex: false
  },
  {
    path: '/privacy',
    title: 'Privacy Policy | Fieldr',
    description:
      'Read how Fieldr collects, displays, and protects athlete and participant information.',
    icon: 'info',
    noindex: false
  },
  {
    path: '/rules',
    title: 'Rules | Fieldr',
    description:
      'Review official auction rules, purse limits, and tournament guidelines on Fieldr.',
    icon: 'info',
    noindex: false
  },
  {
    path: '/handbook',
    title: 'Handbook | Fieldr',
    description:
      'Access the official Fieldr auction handbook and organizer reference guide.',
    icon: 'info',
    noindex: false
  },
  {
    path: '/status',
    title: 'Status | Fieldr',
    description:
      'Check live service availability and uptime metrics for the Fieldr platform.',
    icon: 'info',
    noindex: false
  },
  {
    path: '/system-map',
    title: 'System Map | Fieldr',
    description:
      'Explore an interactive diagram of Fieldr routes, portals, and data flows.',
    icon: 'info',
    noindex: false
  },
  {
    path: '/cube',
    title: 'Cube | Fieldr',
    description: 'Play an interactive 3D Rubik cube puzzle built into Fieldr.',
    icon: 'cube',
    noindex: true
  },
  {
    path: '/1024',
    title: '1024 | Fieldr',
    description: 'Play the 1024 sliding tile number puzzle built into Fieldr.',
    icon: '1024',
    noindex: true
  },
  {
    path: '/campus',
    title: 'Campus Dash | Fieldr',
    description: 'Stage 1 third-person 3D campus movement test build on Fieldr.',
    icon: 'cube',
    noindex: true
  }
]

export function getOgImageUrl(icon: OgIconKey): string {
  return `${SITE_URL}/images/og/${icon}.png`
}

export function getCanonicalUrl(pathname: string): string {
  const normalized = pathname.startsWith('/') ? pathname : `/${pathname}`
  return `${SITE_URL}${normalized}`
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export interface SeoHtmlMeta {
  title: string
  description: string
  icon: OgIconKey
  url: string
  noindex?: boolean
}

function replaceMetaByName(html: string, attr: 'name' | 'property', key: string, content: string): string {
  const escapedContent = escapeHtml(content)
  const tag = `<meta ${attr}="${key}" content="${escapedContent}" />`
  const re = new RegExp(`<meta\\s+${attr}=["']${key}["'][^>]*>`, 'i')
  if (re.test(html)) {
    return html.replace(re, () => tag)
  }
  return html.replace(/<\/head>/i, () => `  ${tag}\n  </head>`)
}

export function applySeoToHtml(html: string, meta: SeoHtmlMeta): string {
  const imageUrl = getOgImageUrl(meta.icon)
  let out = html

  const escapedTitle = escapeHtml(meta.title)
  if (/<title>[\s\S]*?<\/title>/i.test(out)) {
    out = out.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${escapedTitle}</title>`)
  } else {
    out = out.replace(/<\/head>/i, () => `  <title>${escapedTitle}</title>\n  </head>`)
  }

  out = replaceMetaByName(out, 'name', 'description', meta.description)
  out = replaceMetaByName(out, 'property', 'og:title', meta.title)
  out = replaceMetaByName(out, 'property', 'og:description', meta.description)
  out = replaceMetaByName(out, 'property', 'og:image', imageUrl)
  out = replaceMetaByName(out, 'property', 'og:url', meta.url)
  out = replaceMetaByName(out, 'name', 'twitter:card', 'summary')

  const robotsRe = /<meta\s+name=["']robots["'][^>]*>\s*/i
  if (meta.noindex) {
    const robotsTag = '<meta name="robots" content="noindex, nofollow" />'
    if (robotsRe.test(out)) {
      out = out.replace(robotsRe, () => `${robotsTag}\n    `)
    } else if (/<meta\s+name=["']twitter:card["'][^>]*>/i.test(out)) {
      out = out.replace(
        /<meta\s+name=["']twitter:card["'][^>]*>/i,
        (match) => `${match}\n    ${robotsTag}`
      )
    } else {
      out = out.replace(/<\/head>/i, () => `  ${robotsTag}\n  </head>`)
    }
  } else {
    out = out.replace(robotsRe, '')
  }

  return out
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim())
}

/** Matches parseAthleteCode rules while ensuring only digits remain after optional FLD prefix. */
export function parseValidAthleteCodeParam(raw: string): number | null {
  const clean = raw.trim().replace(/^FLD-?/i, '')
  if (!/^\d{1,9}$/.test(clean)) return null
  const parsed = Number.parseInt(clean, 10)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null
}

export function buildDynamicPlayerDescription(name: string): string {
  return `View ${name}'s athlete profile, playing role, and season history on Fieldr.`
}

export function buildDynamicTeamDescription(teamName: string): string {
  return `View ${teamName}'s team details, owner, and season squad on Fieldr.`
}
