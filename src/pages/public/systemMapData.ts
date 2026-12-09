export type GroupId = 'shared' | 'live' | 'public' | 'admin' | 'data'
export type FilterGroupId = 'people' | GroupId
export type NodeKind = 'actor' | 'db'
export type PortSide = 't' | 'b' | 'l' | 'r'

export interface MapGroup {
  id: GroupId
  label: string
  code: string
  x: number
  y: number
  w: number
  h: number
}

export interface MapNode {
  id: string
  label: string
  file: string
  description: string
  g: GroupId | null
  x: number
  y: number
  w: number
  h: number
  kind?: NodeKind
}

export interface RawEdge {
  from: string
  to: string
  label: string
  dashed?: boolean
}

export interface ComputedEdge {
  i: number
  f: string
  t: string
  label: string
  dash: boolean
  a: MapNode
  b: MapNode
  d: string
  mx: number
  my: number
  labelWidth: number
}

export interface PositionedLabel {
  i: number
  label: string
  x: number
  y: number
  width: number
}

export const CANVAS_W = 1360

export const GROUPS: readonly MapGroup[] = [
  { id: 'shared', label: 'Shared Platform', code: '01', x: 20, y: 124, w: 1320, h: 120 },
  { id: 'live', label: 'Live Broadcast', code: '02', x: 20, y: 288, w: 420, h: 472 },
  { id: 'public', label: 'Public Surfaces', code: '03', x: 460, y: 288, w: 440, h: 472 },
  { id: 'admin', label: 'Admin Console', code: '04', x: 920, y: 288, w: 420, h: 472 },
  { id: 'data', label: 'Data & Backend', code: '05', x: 20, y: 804, w: 1320, h: 274 }
]

export const FILTER_GROUPS: ReadonlyArray<{ id: FilterGroupId; label: string; code?: string }> = [
  { id: 'people', label: 'People' },
  ...GROUPS.map((g) => ({ id: g.id as FilterGroupId, label: g.label, code: g.code }))
]

export const CANVAS_H = Math.max(...GROUPS.map((g) => g.y + g.h)) + 28

const makeNode = (
  id: string,
  label: string,
  file: string,
  description: string,
  g: GroupId | null,
  x: number,
  y: number,
  w = 190,
  h = 60,
  kind?: NodeKind
): MapNode => ({ id, label, file, description, g, x, y, w, h, kind })

export const NODES: readonly MapNode[] = [
  // People (top row)
  makeNode(
    'spectator',
    'Spectator',
    'Person',
    'Public visitor browsing rosters, teams, live auction results, rules, and credits.',
    null,
    120,
    24,
    210,
    56,
    'actor'
  ),
  makeNode(
    'participant',
    'Participant',
    'Person',
    'Student submitting an athlete registration or entering and tracking a reel submission.',
    null,
    420,
    24,
    210,
    56,
    'actor'
  ),
  makeNode(
    'owner',
    'Team Owner',
    'Person',
    'Franchise owner signing in to monitor their team purse, squad roster, and sale feed.',
    null,
    730,
    24,
    210,
    56,
    'actor'
  ),
  makeNode(
    'adminuser',
    'Admin / Operator',
    'Person',
    'Event organizer managing the auction console, registrations, setup, and projector.',
    null,
    1030,
    24,
    210,
    56,
    'actor'
  ),

  // 01 Shared Platform
  makeNode(
    'app',
    'App Shell & Routing',
    'src/App.tsx',
    'Lazy-loads routes and wraps Theme, Auth, Toast, SiteAmbientBackground, and SiteFooter.',
    'shared',
    42,
    160,
    196
  ),
  makeNode(
    'auth',
    'Auth Context & Guards',
    'src/lib/AuthContext.tsx',
    'Tracks the active Supabase session and enforces admin, owner, and projector RouteGuard access.',
    'shared',
    258,
    160,
    196
  ),
  makeNode(
    'theme',
    'Theme & Toasts',
    'src/lib/theme.tsx',
    'Controls light and dark theme tokens alongside global Sonner toast notifications (ToastContext.tsx).',
    'shared',
    474,
    160,
    196
  ),
  makeNode(
    'cache',
    'Cache, Prefetch & Polling',
    'src/lib/queryCache.ts',
    'Caches public queries, prefetches routes on hover/focus, and drives live results polling (resultsPoller.ts).',
    'shared',
    690,
    160,
    196
  ),
  makeNode(
    'img',
    'Image Compression',
    'src/lib/imageCompression.ts',
    'Resizes and compresses athlete portraits, logos, and cloud projector broadcasts in the browser.',
    'shared',
    906,
    160,
    196
  ),
  makeNode(
    'share',
    'Share Card Generators',
    'src/lib/shareSquadImage.ts',
    'Renders downloadable canvas cards for squads, results (shareResultsImage.ts), and credits (shareCreditsImage.ts).',
    'shared',
    1122,
    160,
    196
  ),

  // 02 Live Broadcast
  makeNode(
    'pctl',
    'Projector Control',
    'src/pages/admin/AdminProjectorControl.tsx',
    'Admin remote for switching projector scenes, slideshows, ticker items, and image overlays.',
    'live',
    40,
    330,
    180
  ),
  makeNode(
    'engine',
    'Live Auction Engine',
    'src/pages/admin/AdminAuction.tsx',
    'Stages players, applies bid increments, records sold or unsold outcomes, and handles undo.',
    'live',
    240,
    330,
    180
  ),
  makeNode(
    'broadcast',
    'Image Broadcast Bridge',
    'src/lib/data/projectorImage.ts',
    'Sends full-res local images over BroadcastChannel or compressed images over Supabase Realtime.',
    'live',
    40,
    460,
    180
  ),
  makeNode(
    'pboard',
    'Projector Board',
    'src/pages/public/ProjectorPage.tsx',
    'Full-screen synchronized auction display for stage projectors and venue livestreams.',
    'live',
    240,
    460,
    180
  ),
  makeNode(
    'scenes',
    'Projector Scenes',
    'src/components/projector/CreditsScene.tsx',
    'IdleBoard, SecuredSequence, SummaryScene, CreditsScene, AuctionTicker, and BroadcastImageOverlay.',
    'live',
    140,
    590,
    180
  ),

  // 03 Public Surfaces
  makeNode(
    'home',
    'Home Overview',
    'src/pages/public/HomePage.tsx',
    'Landing hero with interactive athlete card deck, scrolling ticker, sport cards, and quick links.',
    'public',
    480,
    330,
    190
  ),
  makeNode(
    'register',
    'Athlete Registration',
    'src/pages/public/RegisterPage.tsx',
    'Public athlete sign-up form with photo compression, human verification, and registration status.',
    'public',
    690,
    330,
    190
  ),
  makeNode(
    'teams',
    'Teams & Owner Panel',
    'src/pages/public/SeasonTeamDetailPage.tsx',
    'Season teams index (TeamsPage.tsx), franchise squads, co-owner modals, and signed-in Owner Panel.',
    'public',
    480,
    434,
    190
  ),
  makeNode(
    'reels',
    'Reels & Status',
    'src/pages/public/ReelsPage.tsx',
    'Reel competition hub, team/solo registration (ReelRegisterPage.tsx), and status lookup (ReelStatusPage.tsx).',
    'public',
    690,
    434,
    190
  ),
  makeNode(
    'roster',
    'Rosters & Profiles',
    'src/pages/public/RosterSportPage.tsx',
    'Sport rosters index (RostersPage.tsx), search/role filters, and athlete profiles (PlayerProfilePage.tsx).',
    'public',
    480,
    538,
    190
  ),
  makeNode(
    'results',
    'Live Results',
    'src/pages/public/ResultsPage.tsx',
    'Public auction standings, live sold feed, and spending analytics refreshed by resultsPoller.',
    'public',
    690,
    538,
    190
  ),
  makeNode(
    'content',
    'Rules, Handbook & Info',
    'src/pages/public/RulesPage.tsx',
    'Rules PDFs, HandbookPage, CreditsPage, SupportPage, and Help/About/Privacy markdown pages (ContentPage).',
    'public',
    480,
    642,
    190
  ),
  makeNode(
    'logins',
    'Admin & Owner Login',
    'src/pages/public/OwnerLoginPage.tsx',
    'Staff sign-in (LoginPage.tsx) and franchise owner sign-in redirecting owners to /teams.',
    'public',
    690,
    642,
    190
  ),

  // 04 Admin Console
  makeNode(
    'admindash',
    'Admin Shell & Dashboard',
    'src/pages/admin/AdminPage.tsx',
    'Role-protected admin workspace hosting tabs, activity logs, accounts, purses, and support views.',
    'admin',
    940,
    330,
    180
  ),
  makeNode(
    'adminteams',
    'Teams & Co-Owners',
    'src/pages/admin/AdminTeams.tsx',
    'Creates and edits franchises, logos, co-owner profiles, purses, and franchise owner login credentials.',
    'admin',
    1140,
    330,
    180
  ),
  makeNode(
    'review',
    'Athletes & Registrations',
    'src/pages/admin/AdminAthletes.tsx',
    'Global athlete registry and pending registration approval workflow (AdminRegistrationsTab.tsx).',
    'admin',
    940,
    460,
    180
  ),
  makeNode(
    'setup',
    'Admin Setup & Reels',
    'src/pages/admin/AdminSetup.tsx',
    'Manages site content, rules, handbook, ticker, photo optimization, and ReelSubmissionsCard.',
    'admin',
    1140,
    460,
    180
  ),
  makeNode(
    'sync',
    'Admin Realtime Sync',
    'src/hooks/useAdminRealtime.tsx',
    'Listens to Postgres changes and admin broadcast pings to keep open admin consoles in sync.',
    'admin',
    940,
    590,
    180
  ),
  makeNode(
    'backup',
    'Season Backup & Restore',
    'src/lib/seasonBackup.ts',
    'Exports complete season snapshots to JSON and restores seasons, teams, and players.',
    'admin',
    1140,
    590,
    180
  ),

  // 05 Data & Backend (Row 1: Data services)
  makeNode(
    'site',
    'Site, Rules & Reels Data',
    'src/lib/data/site.ts',
    'Reads and writes site settings, ticker items, rules.ts, credits.ts, support.ts, and reels.ts.',
    'data',
    44,
    846,
    232
  ),
  makeNode(
    'auction',
    'Auction & Projector Data',
    'src/lib/data/auction.ts',
    'Handles auction state, bid history, sales, and projector state channels (projector.ts).',
    'data',
    304,
    846,
    232
  ),
  makeNode(
    'players',
    'Players & Registrations',
    'src/lib/data/players.ts',
    'Public/admin player queries, athletes.ts career records, and registrations.ts approval flows.',
    'data',
    564,
    846,
    232
  ),
  makeNode(
    'seasons',
    'Seasons, Teams & Co-Owners',
    'src/lib/data/seasons.ts',
    'Season CRUD, teams.ts squads and owner RPCs, purses.ts ledgers, and coOwners.ts.',
    'data',
    824,
    846,
    232
  ),
  makeNode(
    'client',
    'Supabase Client',
    'src/lib/data/client.ts',
    'Singleton @supabase/supabase-js client configured from environment variables for all data modules.',
    'data',
    1084,
    846,
    232
  ),

  // 05 Data & Backend (Row 2: Supabase platform services)
  makeNode(
    'storage',
    'Supabase Storage',
    'src/lib/data/storage.ts',
    'Buckets for fieldr-assets, registration-photos, rules PDFs, handbook files, and credits photos.',
    'data',
    44,
    974,
    232,
    62
  ),
  makeNode(
    'realtime',
    'Supabase Realtime',
    'src/lib/adminRealtime.ts',
    'Broadcast and postgres_changes channels for projector stage, images, players, teams, and admin sync.',
    'data',
    304,
    974,
    232,
    62
  ),
  makeNode(
    'db',
    'Supabase Postgres DB',
    'Postgres',
    'Primary relational database with RLS policies, public views (public_players, public_squads), and RPCs.',
    'data',
    564,
    974,
    232,
    62,
    'db'
  ),
  makeNode(
    'supaauth',
    'Supabase Auth',
    'src/lib/data/auth.ts',
    'Email/password authentication, session persistence, and profiles role lookup.',
    'data',
    824,
    974,
    232,
    62
  ),
  makeNode(
    'edgefn',
    'Manage-Owner Edge Fn',
    'Edge Function: manage-owner',
    'Deployed Supabase Edge Function invoked by teams.ts to create, reset, or remove owner logins.',
    'data',
    1084,
    974,
    232,
    62
  )
]

export const RAW_EDGES: readonly RawEdge[] = [
  // People
  { from: 'spectator', to: 'app', label: 'opens app', dashed: true },
  { from: 'participant', to: 'register', label: 'submits athlete form', dashed: true },
  { from: 'participant', to: 'reels', label: 'enters & checks reel', dashed: true },
  { from: 'owner', to: 'logins', label: 'signs in as owner', dashed: true },
  { from: 'owner', to: 'teams', label: 'views Owner Panel' },
  { from: 'adminuser', to: 'logins', label: 'signs in as staff', dashed: true },
  { from: 'adminuser', to: 'admindash', label: 'operates console', dashed: true },

  // Shared platform & routing
  { from: 'app', to: 'theme', label: 'wraps theme & toasts' },
  { from: 'app', to: 'auth', label: 'provides auth & guards' },
  { from: 'app', to: 'pboard', label: 'routes /projector' },
  { from: 'app', to: 'home', label: 'routes public pages' },
  { from: 'app', to: 'admindash', label: 'routes /admin' },
  { from: 'auth', to: 'supaauth', label: 'validates session & role' },

  // Live broadcast
  { from: 'admindash', to: 'pctl', label: 'hosts projector tab' },
  { from: 'admindash', to: 'engine', label: 'hosts auction tab' },
  { from: 'pctl', to: 'img', label: 'compresses cloud images' },
  { from: 'pctl', to: 'broadcast', label: 'sends image overlay', dashed: true },
  { from: 'pctl', to: 'auction', label: 'updates projector state', dashed: true },
  { from: 'pctl', to: 'site', label: 'reads ticker & credits' },
  { from: 'broadcast', to: 'pboard', label: 'delivers via BroadcastChannel' },
  { from: 'broadcast', to: 'realtime', label: 'relays cloud image', dashed: true },
  { from: 'pboard', to: 'scenes', label: 'renders stage scenes' },
  { from: 'pboard', to: 'auction', label: 'subscribes to stage' },
  { from: 'pboard', to: 'players', label: 'loads staged athletes' },
  { from: 'pboard', to: 'seasons', label: 'loads teams & season' },
  { from: 'pboard', to: 'site', label: 'loads site settings' },
  { from: 'engine', to: 'auction', label: 'mutates bids & sales', dashed: true },
  { from: 'engine', to: 'sync', label: 'broadcasts refresh', dashed: true },

  // Public surfaces
  { from: 'home', to: 'players', label: 'loads deck & counts' },
  { from: 'home', to: 'site', label: 'loads ticker & layout' },
  { from: 'home', to: 'cache', label: 'caches & prefetches' },
  { from: 'teams', to: 'seasons', label: 'loads teams & co-owners' },
  { from: 'teams', to: 'players', label: 'loads squad rosters' },
  { from: 'teams', to: 'auth', label: 'gates Owner Panel' },
  { from: 'teams', to: 'share', label: 'exports squad card', dashed: true },
  { from: 'roster', to: 'players', label: 'loads rosters & profiles' },
  { from: 'roster', to: 'seasons', label: 'loads team badges' },
  { from: 'results', to: 'cache', label: 'polls live results' },
  { from: 'results', to: 'share', label: 'exports results card', dashed: true },
  { from: 'register', to: 'img', label: 'compresses athlete photo' },
  { from: 'register', to: 'players', label: 'submits registration', dashed: true },
  { from: 'register', to: 'cache', label: 'reads reg status' },
  { from: 'reels', to: 'site', label: 'submits & checks reels', dashed: true },
  { from: 'content', to: 'site', label: 'loads rules, credits & docs' },
  { from: 'content', to: 'storage', label: 'serves PDFs & assets' },
  { from: 'content', to: 'share', label: 'exports credits card', dashed: true },
  { from: 'logins', to: 'auth', label: 'authenticates session', dashed: true },

  // Admin console
  { from: 'admindash', to: 'adminteams', label: 'hosts teams tab' },
  { from: 'admindash', to: 'review', label: 'hosts athletes tab' },
  { from: 'admindash', to: 'setup', label: 'hosts setup tab' },
  { from: 'admindash', to: 'sync', label: 'listens for updates' },
  { from: 'adminteams', to: 'seasons', label: 'edits teams & co-owners', dashed: true },
  { from: 'adminteams', to: 'storage', label: 'uploads logos & portraits', dashed: true },
  { from: 'review', to: 'players', label: 'approves registrations', dashed: true },
  { from: 'review', to: 'sync', label: 'subscribes to updates' },
  { from: 'setup', to: 'site', label: 'edits content & reels', dashed: true },
  { from: 'setup', to: 'storage', label: 'manages PDFs & photos', dashed: true },
  { from: 'setup', to: 'backup', label: 'runs backup & restore', dashed: true },
  { from: 'setup', to: 'sync', label: 'subscribes to updates' },
  { from: 'sync', to: 'realtime', label: 'subscribes & broadcasts' },
  { from: 'backup', to: 'seasons', label: 'exports & restores data', dashed: true },

  // Data & backend
  { from: 'site', to: 'client', label: 'queries via' },
  { from: 'site', to: 'storage', label: 'reads & deletes assets' },
  { from: 'auction', to: 'client', label: 'queries via' },
  { from: 'auction', to: 'realtime', label: 'streams stage channels' },
  { from: 'players', to: 'client', label: 'queries via' },
  { from: 'players', to: 'storage', label: 'stores registration photos', dashed: true },
  { from: 'players', to: 'realtime', label: 'streams player changes' },
  { from: 'seasons', to: 'client', label: 'queries via' },
  { from: 'seasons', to: 'realtime', label: 'streams team changes' },
  { from: 'seasons', to: 'edgefn', label: 'invokes manage-owner', dashed: true },
  { from: 'cache', to: 'client', label: 'polls public views' },
  { from: 'supaauth', to: 'client', label: 'uses auth client' },
  { from: 'realtime', to: 'client', label: 'opens channels via' },
  { from: 'storage', to: 'client', label: 'uploads & fetches via' },
  { from: 'client', to: 'db', label: 'queries Postgres' },
  { from: 'edgefn', to: 'supaauth', label: 'provisions owner users', dashed: true },
  { from: 'edgefn', to: 'db', label: 'links owner profiles', dashed: true }
]

export const NODES_BY_ID: Record<string, MapNode> = Object.fromEntries(
  NODES.map((n) => [n.id, n])
)

export function getGroupLabel(id: GroupId | null): string {
  if (!id) return 'People'
  const found = GROUPS.find((g) => g.id === id)
  return found ? found.label : 'People'
}

export function getNodeFilterGroup(node: MapNode): FilterGroupId {
  return node.g ?? 'people'
}

const cx = (n: MapNode) => n.x + n.w / 2
const cy = (n: MapNode) => n.y + n.h / 2

const bez = (p0: number, p1: number, p2: number, p3: number, t: number) => {
  const u = 1 - t
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3
}

export function computeEdgeGeometries(
  rawEdges: readonly RawEdge[] = RAW_EDGES,
  nodesById: Record<string, MapNode> = NODES_BY_ID
): ComputedEdge[] {
  interface DraftEdge {
    i: number
    f: string
    t: string
    label: string
    dash: boolean
    a: MapNode
    b: MapNode
    sa: PortSide
    sb: PortSide
    apt: [number, number]
    bpt: [number, number]
  }

  const ports: Record<string, Array<{ e: DraftEdge; end: 'a' | 'b'; other: MapNode }>> = {}

  const drafts: DraftEdge[] = rawEdges.map((edge, i) => {
    const a = nodesById[edge.from]
    const b = nodesById[edge.to]
    const dy = cy(b) - cy(a)
    let sa: PortSide
    let sb: PortSide
    if (Math.abs(dy) < 70) {
      sa = cx(b) > cx(a) ? 'r' : 'l'
      sb = sa === 'r' ? 'l' : 'r'
    } else if (dy > 0) {
      sa = 'b'
      sb = 't'
    } else {
      sa = 't'
      sb = 'b'
    }
    const draft: DraftEdge = {
      i,
      f: edge.from,
      t: edge.to,
      label: edge.label,
      dash: Boolean(edge.dashed),
      a,
      b,
      sa,
      sb,
      apt: [0, 0],
      bpt: [0, 0]
    }
    const aKey = edge.from + sa
    const bKey = edge.to + sb
    if (!ports[aKey]) ports[aKey] = []
    if (!ports[bKey]) ports[bKey] = []
    ports[aKey].push({ e: draft, end: 'a', other: b })
    ports[bKey].push({ e: draft, end: 'b', other: a })
    return draft
  })

  Object.entries(ports).forEach(([key, list]) => {
    const side = key.slice(-1) as PortSide
    const horiz = side === 't' || side === 'b'
    list.sort((p, q) => (horiz ? cx(p.other) - cx(q.other) : cy(p.other) - cy(q.other)))
    list.forEach((p, j) => {
      const n = p.end === 'a' ? p.e.a : p.e.b
      const fr = (j + 1) / (list.length + 1)
      let x: number
      let y: number
      if (side === 't') {
        x = n.x + n.w * fr
        y = n.y
      } else if (side === 'b') {
        x = n.x + n.w * fr
        y = n.y + n.h
      } else if (side === 'l') {
        x = n.x
        y = n.y + n.h * fr
      } else {
        x = n.x + n.w
        y = n.y + n.h * fr
      }
      if (p.end === 'a') {
        p.e.apt = [x, y]
      } else {
        p.e.bpt = [x, y]
      }
    })
  })

  return drafts.map((e) => {
    const [x1, y1] = e.apt
    const [x2, y2] = e.bpt
    let c1: [number, number]
    let c2: [number, number]
    if (e.sa === 'b' || e.sa === 't') {
      const k = Math.max(36, Math.abs(y2 - y1) * 0.5) * (e.sa === 'b' ? 1 : -1)
      c1 = [x1, y1 + k]
      c2 = [x2, y2 - k]
    } else {
      const k = Math.max(30, Math.abs(x2 - x1) * 0.4) * (e.sa === 'r' ? 1 : -1)
      c1 = [x1 + k, y1]
      c2 = [x2 - k, y2]
    }
    const mx = bez(x1, c1[0], c2[0], x2, 0.5)
    const my = bez(y1, c1[1], c2[1], y2, 0.5)
    return {
      i: e.i,
      f: e.f,
      t: e.t,
      label: e.label,
      dash: e.dash,
      a: e.a,
      b: e.b,
      d: `M${x1} ${y1} C${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${x2} ${y2}`,
      mx,
      my,
      labelWidth: e.label.length * 6.4 + 16
    }
  })
}

export function getTransitiveChain(
  startId: string,
  edges: readonly ComputedEdge[]
): { nodeIds: Set<string>; edgeIndices: Set<number> } {
  const nodeIds = new Set<string>([startId])
  const edgeIndices = new Set<number>()

  // Downstream BFS (what startId uses transitively)
  const downVisited = new Set<string>([startId])
  const downQueue: string[] = [startId]
  while (downQueue.length > 0) {
    const curr = downQueue.shift()!
    for (const e of edges) {
      if (e.f === curr) {
        edgeIndices.add(e.i)
        nodeIds.add(e.t)
        if (!downVisited.has(e.t)) {
          downVisited.add(e.t)
          downQueue.push(e.t)
        }
      }
    }
  }

  // Upstream BFS (what uses startId transitively)
  const upVisited = new Set<string>([startId])
  const upQueue: string[] = [startId]
  while (upQueue.length > 0) {
    const curr = upQueue.shift()!
    for (const e of edges) {
      if (e.t === curr) {
        edgeIndices.add(e.i)
        nodeIds.add(e.f)
        if (!upVisited.has(e.f)) {
          upVisited.add(e.f)
          upQueue.push(e.f)
        }
      }
    }
  }

  return { nodeIds, edgeIndices }
}

/**
 * Offsets overlapping highlighted edge labels vertically so adjacent badges stay readable.
 */
export function resolveVisibleLabels(edges: readonly ComputedEdge[]): PositionedLabel[] {
  const placed: PositionedLabel[] = []
  const sorted = [...edges].sort((a, b) => a.my - b.my || a.mx - b.mx)
  const LABEL_H = 22
  const PAD_X = 6

  for (const e of sorted) {
    const clampedX = Math.max(e.labelWidth / 2 + 8, Math.min(CANVAS_W - e.labelWidth / 2 - 8, e.mx))
    let y = Math.max(16, Math.min(CANVAS_H - 16, e.my))

    for (let attempt = 0; attempt < 8; attempt++) {
      const collides = placed.some(
        (p) =>
          Math.abs(p.y - y) < LABEL_H &&
          Math.abs(p.x - clampedX) < (p.width + e.labelWidth) / 2 + PAD_X
      )
      if (!collides) break
      const step = Math.ceil((attempt + 1) / 2) * LABEL_H
      const dir = attempt % 2 === 0 ? 1 : -1
      const candidate = e.my + dir * step
      if (candidate >= 16 && candidate <= CANVAS_H - 16) {
        y = candidate
      } else {
        y = Math.max(16, Math.min(CANVAS_H - 16, e.my - dir * step))
      }
    }

    placed.push({
      i: e.i,
      label: e.label,
      x: clampedX,
      y,
      width: e.labelWidth
    })
  }

  return placed
}

export function findNearestNodeInDirection(
  currentId: string,
  direction: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight',
  visibleNodes: readonly MapNode[]
): MapNode | null {
  const current = NODES_BY_ID[currentId]
  if (!current) return null
  const sx = cx(current)
  const sy = cy(current)

  let best: MapNode | null = null
  let bestScore = Infinity

  for (const candidate of visibleNodes) {
    if (candidate.id === currentId) continue
    const dx = cx(candidate) - sx
    const dy = cy(candidate) - sy

    let primary: number
    let secondary: number
    if (direction === 'ArrowRight') {
      if (dx <= 10) continue
      primary = dx
      secondary = Math.abs(dy)
    } else if (direction === 'ArrowLeft') {
      if (dx >= -10) continue
      primary = -dx
      secondary = Math.abs(dy)
    } else if (direction === 'ArrowDown') {
      if (dy <= 10) continue
      primary = dy
      secondary = Math.abs(dx)
    } else {
      if (dy >= -10) continue
      primary = -dy
      secondary = Math.abs(dx)
    }

    const score = primary + secondary * 1.85
    if (score < bestScore) {
      bestScore = score
      best = candidate
    }
  }

  return best
}
