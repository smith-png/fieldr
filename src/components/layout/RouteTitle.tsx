import { useLocation } from 'react-router-dom'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

// Static page names by path. Dynamic routes are matched by prefix below.
const EXACT_TITLES: Record<string, string> = {
  '/': '',
  '/teams': 'Teams',
  '/results': 'Results',
  '/register': 'Register',
  '/register/status': 'Check registration status',
  '/reels': 'Reels',
  '/reels/register': 'Register for the reel competition',
  '/reels/status': 'Check reel registration',
  '/rosters': 'Rosters',
  '/help': 'Help',
  '/about': 'About',
  '/credits': 'Credits',
  '/support': 'Support',
  '/status': 'Status',
  '/privacy': 'Privacy Policy',
  '/rules': 'Rules',
  '/handbook': 'Handbook',
  '/player-list': 'Player List',
  '/login': 'Sign in',
  '/owner-login': 'Owner sign in',
  '/projector': 'Projector',
  '/system-map': 'System Map'
}

const PREFIX_TITLES: Array<[string, string]> = [
  ['/rosters/', 'Roster'],
  ['/players/', 'Athlete profile'],
  ['/season/', 'Team'],
  ['/admin', 'Admin']
]

function titleForPath(pathname: string): string {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (path in EXACT_TITLES) return EXACT_TITLES[path]
  for (const [prefix, title] of PREFIX_TITLES) {
    if (path === prefix.replace(/\/$/, '') || path.startsWith(prefix)) return title
  }
  return ''
}

/** Renders nothing. Keeps the browser tab title in step with the current route. */
export function RouteTitle(): null {
  const { pathname } = useLocation()
  useDocumentTitle(titleForPath(pathname))
  return null
}
