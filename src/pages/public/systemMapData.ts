export type GroupId = 'shared' | 'live' | 'public' | 'admin' | 'data'
export type FilterGroupId = 'people' | GroupId
export type NodeKind = 'actor' | 'db'
export type PortSide = 't' | 'b' | 'l' | 'r'

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Point {
  x: number
  y: number
}

export interface GroupDefinition {
  id: FilterGroupId
  label: string
  code: string
  summary: string
}

export interface MapNodeDefinition {
  id: string
  label: string
  file: string
  description: string
  g: GroupId | null
  kind?: NodeKind
}

export interface MapGroup extends Rect {
  id: FilterGroupId
  label: string
  code: string
  summary: string
  collapsed: boolean
  nodeCount: number
  titleChip: Rect
}

export interface MapNode extends MapNodeDefinition, Rect {}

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
  points: Point[]
  mx: number
  my: number
  labelWidth: number
}

export interface RoutedTraceEdge {
  key: string
  edgeIndex: number
  fromId: string
  toId: string
  label: string
  dash: boolean
  count: number
  d: string
  points: Point[]
  labelWidth: number
}

export interface GroupSummaryEdge {
  key: string
  fromGroup: FilterGroupId
  toGroup: FilterGroupId
  count: number
  forwardCount: number
  reverseCount: number
  bidirectional: boolean
  d: string
  points: Point[]
  badgeX: number
  badgeY: number
}

export interface PositionedLabel {
  key: string
  edgeIndex: number
  label: string
  x: number
  y: number
  width: number
}

export interface MapLayout {
  width: number
  height: number
  groups: MapGroup[]
  groupsById: Record<string, MapGroup>
  nodes: MapNode[]
  nodesById: Record<string, MapNode>
  corridorsX: number[]
  corridorsY: number[]
}

export const ALL_GROUP_IDS: readonly FilterGroupId[] = [
  'people',
  'shared',
  'live',
  'public',
  'admin',
  'data'
]

export const GROUP_DEFINITIONS: readonly GroupDefinition[] = [
  {
    id: 'people',
    code: '00',
    label: 'People',
    summary: 'Spectators, participants, team owners, and operators'
  },
  {
    id: 'shared',
    code: '01',
    label: 'Shared Platform',
    summary: 'Routing shell, auth guards, theme, caching, media & share cards'
  },
  {
    id: 'live',
    code: '02',
    label: 'Live Broadcast',
    summary: 'Projector remote, auction engine, image bridge & venue scenes'
  },
  {
    id: 'public',
    code: '03',
    label: 'Public Surfaces',
    summary: 'Home, rosters, teams, live results, registration, reels & docs'
  },
  {
    id: 'admin',
    code: '04',
    label: 'Admin Console',
    summary: 'Dashboard, teams, registration review, setup, sync & backup'
  },
  {
    id: 'data',
    code: '05',
    label: 'Data & Backend',
    summary: 'Data services, Supabase client, Postgres, Realtime, Storage & Auth'
  }
]

export const FILTER_GROUPS: ReadonlyArray<{ id: FilterGroupId; label: string; code?: string }> =
  GROUP_DEFINITIONS.map((g) => ({
    id: g.id,
    label: g.label,
    code: g.id === 'people' ? undefined : g.code
  }))

export const NODE_DEFINITIONS: readonly MapNodeDefinition[] = [
  // People
  {
    id: 'spectator',
    label: 'Spectator',
    file: 'Person',
    description: 'Public visitor browsing rosters, teams, live auction results, rules, and credits.',
    g: null,
    kind: 'actor'
  },
  {
    id: 'participant',
    label: 'Participant',
    file: 'Person',
    description: 'Student submitting an athlete registration or entering and tracking a reel submission.',
    g: null,
    kind: 'actor'
  },
  {
    id: 'owner',
    label: 'Team Owner',
    file: 'Person',
    description: 'Franchise owner signing in to monitor their team purse, squad roster, and sale feed.',
    g: null,
    kind: 'actor'
  },
  {
    id: 'adminuser',
    label: 'Admin / Operator',
    file: 'Person',
    description: 'Event organizer managing the auction console, registrations, setup, and projector.',
    g: null,
    kind: 'actor'
  },

  // 01 Shared Platform
  {
    id: 'app',
    label: 'App Shell & Routing',
    file: 'src/App.tsx',
    description: 'Lazy-loads routes and wraps Theme, Auth, Toast, SiteAmbientBackground, and SiteFooter.',
    g: 'shared'
  },
  {
    id: 'auth',
    label: 'Auth Context & Guards',
    file: 'src/lib/AuthContext.tsx',
    description: 'Tracks the active Supabase session and enforces admin, owner, and projector RouteGuard access.',
    g: 'shared'
  },
  {
    id: 'theme',
    label: 'Theme & Toasts',
    file: 'src/lib/theme.tsx',
    description: 'Controls light and dark theme tokens alongside global Sonner toast notifications (ToastContext.tsx).',
    g: 'shared'
  },
  {
    id: 'cache',
    label: 'Cache, Prefetch & Polling',
    file: 'src/lib/queryCache.ts',
    description: 'Caches public queries, prefetches routes on hover/focus, and drives live results polling (resultsPoller.ts).',
    g: 'shared'
  },
  {
    id: 'img',
    label: 'Image Compression',
    file: 'src/lib/imageCompression.ts',
    description: 'Resizes and compresses athlete portraits, logos, and cloud projector broadcasts in the browser.',
    g: 'shared'
  },
  {
    id: 'share',
    label: 'Share Card Generators',
    file: 'src/lib/shareSquadImage.ts',
    description: 'Renders downloadable canvas cards for squads, results (shareResultsImage.ts), and credits (shareCreditsImage.ts).',
    g: 'shared'
  },

  // 02 Live Broadcast
  {
    id: 'pctl',
    label: 'Projector Control',
    file: 'src/pages/admin/AdminProjectorControl.tsx',
    description: 'Admin remote for switching projector scenes, slideshows, ticker items, and image overlays.',
    g: 'live'
  },
  {
    id: 'engine',
    label: 'Live Auction Engine',
    file: 'src/pages/admin/AdminAuction.tsx',
    description: 'Stages players, applies bid increments, records sold or unsold outcomes, and handles undo.',
    g: 'live'
  },
  {
    id: 'broadcast',
    label: 'Image Broadcast Bridge',
    file: 'src/lib/data/projectorImage.ts',
    description: 'Sends full-res local images over BroadcastChannel or compressed images over Supabase Realtime.',
    g: 'live'
  },
  {
    id: 'pboard',
    label: 'Projector Board',
    file: 'src/pages/public/ProjectorPage.tsx',
    description: 'Full-screen synchronized auction display for stage projectors and venue livestreams.',
    g: 'live'
  },
  {
    id: 'scenes',
    label: 'Projector Scenes',
    file: 'src/components/projector/CreditsScene.tsx',
    description: 'IdleBoard, SecuredSequence, SummaryScene, CreditsScene, AuctionTicker, and BroadcastImageOverlay.',
    g: 'live'
  },

  // 03 Public Surfaces
  {
    id: 'home',
    label: 'Home Overview',
    file: 'src/pages/public/HomePage.tsx',
    description: 'Landing hero with interactive athlete card deck, scrolling ticker, sport cards, and quick links.',
    g: 'public'
  },
  {
    id: 'register',
    label: 'Athlete Registration',
    file: 'src/pages/public/RegisterPage.tsx',
    description: 'Public athlete sign-up form with photo compression, human verification, and registration status.',
    g: 'public'
  },
  {
    id: 'teams',
    label: 'Teams & Owner Panel',
    file: 'src/pages/public/SeasonTeamDetailPage.tsx',
    description: 'Season teams index (TeamsPage.tsx), franchise squads, co-owner modals, and signed-in Owner Panel.',
    g: 'public'
  },
  {
    id: 'reels',
    label: 'Reels & Status',
    file: 'src/pages/public/ReelsPage.tsx',
    description: 'Reel competition hub, team/solo registration (ReelRegisterPage.tsx), and status lookup (ReelStatusPage.tsx).',
    g: 'public'
  },
  {
    id: 'roster',
    label: 'Rosters & Profiles',
    file: 'src/pages/public/RosterSportPage.tsx',
    description: 'Sport rosters index (RostersPage.tsx), search/role filters, and athlete profiles (PlayerProfilePage.tsx).',
    g: 'public'
  },
  {
    id: 'results',
    label: 'Live Results',
    file: 'src/pages/public/ResultsPage.tsx',
    description: 'Public auction standings, live sold feed, and spending analytics refreshed by resultsPoller.',
    g: 'public'
  },
  {
    id: 'content',
    label: 'Rules, Handbook & Info',
    file: 'src/pages/public/RulesPage.tsx',
    description: 'Rules PDFs, HandbookPage, CreditsPage, SupportPage, and Help/About/Privacy markdown pages (ContentPage).',
    g: 'public'
  },
  {
    id: 'logins',
    label: 'Admin & Owner Login',
    file: 'src/pages/public/OwnerLoginPage.tsx',
    description: 'Staff sign-in (LoginPage.tsx) and franchise owner sign-in redirecting owners to /teams.',
    g: 'public'
  },

  // 04 Admin Console
  {
    id: 'admindash',
    label: 'Admin Shell & Dashboard',
    file: 'src/pages/admin/AdminPage.tsx',
    description: 'Role-protected admin workspace hosting tabs, activity logs, accounts, purses, and support views.',
    g: 'admin'
  },
  {
    id: 'adminteams',
    label: 'Teams & Co-Owners',
    file: 'src/pages/admin/AdminTeams.tsx',
    description: 'Creates and edits franchises, logos, co-owner profiles, purses, and franchise owner login credentials.',
    g: 'admin'
  },
  {
    id: 'review',
    label: 'Athletes & Registrations',
    file: 'src/pages/admin/AdminAthletes.tsx',
    description: 'Global athlete registry and pending registration approval workflow (AdminRegistrationsTab.tsx).',
    g: 'admin'
  },
  {
    id: 'setup',
    label: 'Admin Setup & Reels',
    file: 'src/pages/admin/AdminSetup.tsx',
    description: 'Manages site content, rules, handbook, ticker, photo optimization, and ReelSubmissionsCard.',
    g: 'admin'
  },
  {
    id: 'sync',
    label: 'Admin Realtime Sync',
    file: 'src/hooks/useAdminRealtime.tsx',
    description: 'Listens to Postgres changes and admin broadcast pings to keep open admin consoles in sync.',
    g: 'admin'
  },
  {
    id: 'backup',
    label: 'Season Backup & Restore',
    file: 'src/lib/seasonBackup.ts',
    description: 'Exports complete season snapshots to JSON and restores seasons, teams, and players.',
    g: 'admin'
  },

  // 05 Data & Backend (Row 1: Data services)
  {
    id: 'site',
    label: 'Site, Rules & Reels Data',
    file: 'src/lib/data/site.ts',
    description: 'Reads and writes site settings, ticker items, rules.ts, credits.ts, support.ts, and reels.ts.',
    g: 'data'
  },
  {
    id: 'auction',
    label: 'Auction & Projector Data',
    file: 'src/lib/data/auction.ts',
    description: 'Handles auction state, bid history, sales, and projector state channels (projector.ts).',
    g: 'data'
  },
  {
    id: 'players',
    label: 'Players & Registrations',
    file: 'src/lib/data/players.ts',
    description: 'Public/admin player queries, athletes.ts career records, and registrations.ts approval flows.',
    g: 'data'
  },
  {
    id: 'seasons',
    label: 'Seasons, Teams & Co-Owners',
    file: 'src/lib/data/seasons.ts',
    description: 'Season CRUD, teams.ts squads and owner RPCs, purses.ts ledgers, and coOwners.ts.',
    g: 'data'
  },
  {
    id: 'client',
    label: 'Supabase Client',
    file: 'src/lib/data/client.ts',
    description: 'Singleton @supabase/supabase-js client configured from environment variables for all data modules.',
    g: 'data'
  },

  // 05 Data & Backend (Row 2: Supabase platform services)
  {
    id: 'storage',
    label: 'Supabase Storage',
    file: 'src/lib/data/storage.ts',
    description: 'Buckets for fieldr-assets, registration-photos, rules PDFs, handbook files, and credits photos.',
    g: 'data'
  },
  {
    id: 'realtime',
    label: 'Supabase Realtime',
    file: 'src/lib/adminRealtime.ts',
    description: 'Broadcast and postgres_changes channels for projector stage, images, players, teams, and admin sync.',
    g: 'data'
  },
  {
    id: 'db',
    label: 'Supabase Postgres DB',
    file: 'Postgres',
    description: 'Primary relational database with RLS policies, public views (public_players, public_squads), and RPCs.',
    g: 'data',
    kind: 'db'
  },
  {
    id: 'supaauth',
    label: 'Supabase Auth',
    file: 'src/lib/data/auth.ts',
    description: 'Email/password authentication, session persistence, and profiles role lookup.',
    g: 'data'
  },
  {
    id: 'edgefn',
    label: 'Manage-Owner Edge Fn',
    file: 'Edge Function: manage-owner',
    description: 'Deployed Supabase Edge Function invoked by teams.ts to create, reset, or remove owner logins.',
    g: 'data'
  }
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

const GROUP_DEF_BY_ID: Record<FilterGroupId, GroupDefinition> = Object.fromEntries(
  GROUP_DEFINITIONS.map((g) => [g.id, g])
) as Record<FilterGroupId, GroupDefinition>

export function getGroupLabel(id: GroupId | FilterGroupId | null): string {
  if (!id || id === 'people') return 'People'
  return GROUP_DEF_BY_ID[id]?.label ?? 'People'
}

export function getNodeFilterGroup(node: { g: GroupId | null }): FilterGroupId {
  return node.g ?? 'people'
}

// Grid geometry constants
const OUTER_MARGIN_X = 36
const OUTER_MARGIN_Y = 34
const CONTENT_W = 1408
const TIER_GAP = 64
const MID_COL_GAP = 56
const GROUP_PAD_TOP = 44
const GROUP_PAD_BOTTOM = 20
const NODE_ROW_GAP = 26
const NODE_H = 68
const ACTOR_H = 58
const COLLAPSED_GROUP_H = 88

const NODES_PER_GROUP_DEF: Record<FilterGroupId, MapNodeDefinition[]> = {
  people: [],
  shared: [],
  live: [],
  public: [],
  admin: [],
  data: []
}
for (const def of NODE_DEFINITIONS) {
  NODES_PER_GROUP_DEF[getNodeFilterGroup(def)].push(def)
}

interface GroupGridSpec {
  cols: number
  nodeH: number
  colGap: number
  rowGap: number
  padX: number
}

const GROUP_GRID_SPECS: Record<FilterGroupId, GroupGridSpec> = {
  people: { cols: 4, nodeH: ACTOR_H, colGap: 32, rowGap: 24, padX: 28 },
  shared: { cols: 6, nodeH: NODE_H, colGap: 24, rowGap: 24, padX: 20 },
  live: { cols: 2, nodeH: NODE_H, colGap: 24, rowGap: NODE_ROW_GAP, padX: 20 },
  public: { cols: 2, nodeH: NODE_H, colGap: 24, rowGap: NODE_ROW_GAP, padX: 20 },
  admin: { cols: 2, nodeH: NODE_H, colGap: 24, rowGap: NODE_ROW_GAP, padX: 20 },
  data: { cols: 5, nodeH: NODE_H, colGap: 26, rowGap: 32, padX: 20 }
}

function estimateTitleChipWidth(def: GroupDefinition): number {
  const codeChars = def.id === 'people' ? 0 : def.code.length + 1
  return Math.round((codeChars + def.label.length) * 7.6 + 54)
}

function computeExpandedHeight(groupId: FilterGroupId): number {
  const count = NODES_PER_GROUP_DEF[groupId].length
  const spec = GROUP_GRID_SPECS[groupId]
  const rows = Math.max(1, Math.ceil(count / spec.cols))
  return GROUP_PAD_TOP + rows * spec.nodeH + (rows - 1) * spec.rowGap + GROUP_PAD_BOTTOM
}

function dedupeSorted(values: number[], minDelta = 2): number[] {
  const sorted = [...values].sort((a, b) => a - b)
  const out: number[] = []
  for (const v of sorted) {
    const rounded = Math.round(v)
    if (out.length === 0 || Math.abs(rounded - out[out.length - 1]) >= minDelta) {
      out.push(rounded)
    }
  }
  return out
}

export function computeMapLayout(
  expandedGroups: ReadonlySet<FilterGroupId>,
  hiddenGroups: ReadonlySet<FilterGroupId> = new Set()
): MapLayout {
  const groups: MapGroup[] = []
  const nodes: MapNode[] = []
  const corridorsXRaw: number[] = [18, OUTER_MARGIN_X + CONTENT_W + 18]
  const corridorsYRaw: number[] = [16]

  const isVisible = (id: FilterGroupId) => !hiddenGroups.has(id)
  const isExpanded = (id: FilterGroupId) => expandedGroups.has(id)

  let cursorY = OUTER_MARGIN_Y

  const placeFullWidthTier = (groupId: FilterGroupId) => {
    if (!isVisible(groupId)) return
    const def = GROUP_DEF_BY_ID[groupId]
    const expanded = isExpanded(groupId)
    const h = expanded ? computeExpandedHeight(groupId) : COLLAPSED_GROUP_H
    const x = OUTER_MARGIN_X
    const y = cursorY
    const w = CONTENT_W

    const chipW = Math.min(w - 28, estimateTitleChipWidth(def))
    const group: MapGroup = {
      id: groupId,
      label: def.label,
      code: def.code,
      summary: def.summary,
      x,
      y,
      w,
      h,
      collapsed: !expanded,
      nodeCount: NODES_PER_GROUP_DEF[groupId].length,
      titleChip: { x: x + 14, y: y - 13, w: chipW, h: 26 }
    }
    groups.push(group)

    if (expanded) {
      const defs = NODES_PER_GROUP_DEF[groupId]
      const spec = GROUP_GRID_SPECS[groupId]
      const nodeW = Math.floor((w - spec.padX * 2 - (spec.cols - 1) * spec.colGap) / spec.cols)
      const gridTotalW = spec.cols * nodeW + (spec.cols - 1) * spec.colGap
      const startX = x + Math.round((w - gridTotalW) / 2)
      const rows = Math.ceil(defs.length / spec.cols)

      for (let c = 0; c < spec.cols - 1; c++) {
        corridorsXRaw.push(startX + (c + 1) * nodeW + c * spec.colGap + spec.colGap / 2)
      }
      for (let r = 0; r < rows - 1; r++) {
        corridorsYRaw.push(y + GROUP_PAD_TOP + (r + 1) * spec.nodeH + r * spec.rowGap + spec.rowGap / 2)
      }

      defs.forEach((nDef, idx) => {
        const col = idx % spec.cols
        const row = Math.floor(idx / spec.cols)
        const nx = startX + col * (nodeW + spec.colGap)
        const ny = y + GROUP_PAD_TOP + row * (spec.nodeH + spec.rowGap)
        nodes.push({
          ...nDef,
          x: nx,
          y: ny,
          w: nodeW,
          h: spec.nodeH
        })
      })
    }

    cursorY = y + h + TIER_GAP
    corridorsYRaw.push(y + h + TIER_GAP / 2)
  }

  // Tier 0: People
  placeFullWidthTier('people')
  // Tier 1: Shared Platform
  placeFullWidthTier('shared')

  // Tier 2: Middle 3-column tier (Live Broadcast, Public Surfaces, Admin Console)
  const midIds: FilterGroupId[] = (['live', 'public', 'admin'] as FilterGroupId[]).filter(isVisible)
  if (midIds.length > 0) {
    const defaultWeights: Record<'live' | 'public' | 'admin', number> = {
      live: 424,
      public: 448,
      admin: 424
    }
    const totalGap = (midIds.length - 1) * MID_COL_GAP
    const availW = CONTENT_W - totalGap
    const totalWeight = midIds.reduce(
      (sum, id) => sum + defaultWeights[id as 'live' | 'public' | 'admin'],
      0
    )

    const colWidths = midIds.map((id, idx) => {
      if (idx === midIds.length - 1) {
        const used = midIds
          .slice(0, -1)
          .reduce(
            (acc, prevId) =>
              acc + Math.round((availW * defaultWeights[prevId as 'live' | 'public' | 'admin']) / totalWeight),
            0
          )
        return availW - used
      }
      return Math.round((availW * defaultWeights[id as 'live' | 'public' | 'admin']) / totalWeight)
    })

    const tierH = Math.max(
      ...midIds.map((id) => (isExpanded(id) ? computeExpandedHeight(id) : COLLAPSED_GROUP_H))
    )

    let colX = OUTER_MARGIN_X
    midIds.forEach((groupId, idx) => {
      const def = GROUP_DEF_BY_ID[groupId]
      const expanded = isExpanded(groupId)
      const w = colWidths[idx]
      const h = expanded ? tierH : COLLAPSED_GROUP_H
      const x = colX
      const y = cursorY
      const chipW = Math.min(w - 28, estimateTitleChipWidth(def))

      groups.push({
        id: groupId,
        label: def.label,
        code: def.code,
        summary: def.summary,
        x,
        y,
        w,
        h,
        collapsed: !expanded,
        nodeCount: NODES_PER_GROUP_DEF[groupId].length,
        titleChip: { x: x + 14, y: y - 13, w: chipW, h: 26 }
      })

      if (expanded) {
        const defs = NODES_PER_GROUP_DEF[groupId]
        const spec = GROUP_GRID_SPECS[groupId]
        const rows = Math.ceil(defs.length / spec.cols)
        const nodeW = Math.floor((w - spec.padX * 2 - (spec.cols - 1) * spec.colGap) / spec.cols)
        const gridTotalW = spec.cols * nodeW + (spec.cols - 1) * spec.colGap
        const startX = x + Math.round((w - gridTotalW) / 2)
        const innerAvailH = h - GROUP_PAD_TOP - GROUP_PAD_BOTTOM
        const effectiveRowGap =
          rows > 1 ? Math.floor((innerAvailH - rows * spec.nodeH) / (rows - 1)) : 0

        for (let c = 0; c < spec.cols - 1; c++) {
          corridorsXRaw.push(startX + (c + 1) * nodeW + c * spec.colGap + spec.colGap / 2)
        }
        for (let r = 0; r < rows - 1; r++) {
          corridorsYRaw.push(
            y + GROUP_PAD_TOP + (r + 1) * spec.nodeH + r * effectiveRowGap + effectiveRowGap / 2
          )
        }

        defs.forEach((nDef, nIdx) => {
          const col = nIdx % spec.cols
          const row = Math.floor(nIdx / spec.cols)
          const isLastSingleRow =
            row === rows - 1 && defs.length % spec.cols === 1 && spec.cols === 2
          const nx = isLastSingleRow
            ? x + Math.round((w - nodeW) / 2)
            : startX + col * (nodeW + spec.colGap)
          const ny = y + GROUP_PAD_TOP + row * (spec.nodeH + effectiveRowGap)
          nodes.push({
            ...nDef,
            x: nx,
            y: ny,
            w: nodeW,
            h: spec.nodeH
          })
        })
      }

      if (idx < midIds.length - 1) {
        corridorsXRaw.push(x + w + MID_COL_GAP / 2)
      }
      colX += w + MID_COL_GAP
    })

    cursorY = cursorY + tierH + TIER_GAP
    corridorsYRaw.push(cursorY - TIER_GAP / 2)
  }

  // Tier 3: Data & Backend
  placeFullWidthTier('data')

  const totalWidth = OUTER_MARGIN_X * 2 + CONTENT_W
  const totalHeight = Math.max(220, cursorY - TIER_GAP + OUTER_MARGIN_Y)
  corridorsYRaw.push(totalHeight - 16)

  const groupsById: Record<string, MapGroup> = Object.fromEntries(groups.map((g) => [g.id, g]))
  const nodesById: Record<string, MapNode> = Object.fromEntries(nodes.map((n) => [n.id, n]))

  return {
    width: totalWidth,
    height: totalHeight,
    groups,
    groupsById,
    nodes,
    nodesById,
    corridorsX: dedupeSorted(corridorsXRaw, 4),
    corridorsY: dedupeSorted(corridorsYRaw, 4)
  }
}

// Default full-detail layout used as canonical reference for NODES, NODES_BY_ID, and metadata
const FULL_DETAIL_LAYOUT = computeMapLayout(new Set(ALL_GROUP_IDS))

export const CANVAS_W = FULL_DETAIL_LAYOUT.width
export const CANVAS_H = FULL_DETAIL_LAYOUT.height
export const GROUPS: readonly MapGroup[] = FULL_DETAIL_LAYOUT.groups
export const NODES: readonly MapNode[] = FULL_DETAIL_LAYOUT.nodes
export const NODES_BY_ID: Record<string, MapNode> = FULL_DETAIL_LAYOUT.nodesById

// Geometry helpers for orthogonal elbow routing
const rectCx = (r: Rect) => r.x + r.w / 2
const rectCy = (r: Rect) => r.y + r.h / 2

function rectsOverlap(a: Rect, b: Rect, pad = 0): boolean {
  return (
    a.x < b.x + b.w + pad &&
    a.x + a.w + pad > b.x &&
    a.y < b.y + b.h + pad &&
    a.y + a.h + pad > b.y
  )
}

function segmentIntersectsRect(p1: Point, p2: Point, r: Rect, pad: number): boolean {
  const minX = Math.min(p1.x, p2.x)
  const maxX = Math.max(p1.x, p2.x)
  const minY = Math.min(p1.y, p2.y)
  const maxY = Math.max(p1.y, p2.y)
  const rx1 = r.x - pad
  const ry1 = r.y - pad
  const rx2 = r.x + r.w + pad
  const ry2 = r.y + r.h + pad

  if (Math.abs(p1.y - p2.y) < 0.5) {
    // Horizontal segment
    const y = p1.y
    return y > ry1 && y < ry2 && maxX > rx1 && minX < rx2
  }
  if (Math.abs(p1.x - p2.x) < 0.5) {
    // Vertical segment
    const x = p1.x
    return x > rx1 && x < rx2 && maxY > ry1 && minY < ry2
  }
  return maxX > rx1 && minX < rx2 && maxY > ry1 && minY < ry2
}

function choosePortSides(a: Rect, b: Rect): [PortSide, PortSide] {
  const ax = rectCx(a)
  const ay = rectCy(a)
  const bx = rectCx(b)
  const by = rectCy(b)

  const verticalOverlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  const horizontalOverlap = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)

  if (verticalOverlap > -10) {
    return bx >= ax ? ['r', 'l'] : ['l', 'r']
  }
  if (horizontalOverlap > 24) {
    return by >= ay ? ['b', 't'] : ['t', 'b']
  }

  const dx = Math.abs(bx - ax)
  const dy = Math.abs(by - ay)
  if (dy >= dx * 0.55) {
    return by >= ay ? ['b', 't'] : ['t', 'b']
  }
  return bx >= ax ? ['r', 'l'] : ['l', 'r']
}

function getPortPoint(box: Rect, side: PortSide, fraction: number): Point {
  const f = 0.16 + 0.68 * fraction
  if (side === 't') return { x: Math.round(box.x + box.w * f), y: box.y }
  if (side === 'b') return { x: Math.round(box.x + box.w * f), y: box.y + box.h }
  if (side === 'l') return { x: box.x, y: Math.round(box.y + box.h * f) }
  return { x: box.x + box.w, y: Math.round(box.y + box.h * f) }
}

function getStubPoint(pt: Point, side: PortSide, dist: number): Point {
  if (side === 't') return { x: pt.x, y: pt.y - dist }
  if (side === 'b') return { x: pt.x, y: pt.y + dist }
  if (side === 'l') return { x: pt.x - dist, y: pt.y }
  return { x: pt.x + dist, y: pt.y }
}

function simplifyPolyline(pts: Point[]): Point[] {
  if (pts.length <= 2) return pts
  const deduped: Point[] = [pts[0]]
  for (let i = 1; i < pts.length; i++) {
    const prev = deduped[deduped.length - 1]
    if (Math.abs(pts[i].x - prev.x) > 0.5 || Math.abs(pts[i].y - prev.y) > 0.5) {
      deduped.push(pts[i])
    }
  }
  if (deduped.length <= 2) return deduped
  const out: Point[] = [deduped[0]]
  for (let i = 1; i < deduped.length - 1; i++) {
    const a = out[out.length - 1]
    const b = deduped[i]
    const c = deduped[i + 1]
    const sameX = Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - c.x) < 0.5
    const sameY = Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - c.y) < 0.5
    if (!sameX && !sameY) {
      out.push(b)
    }
  }
  out.push(deduped[deduped.length - 1])
  return out
}

function polylineToRoundedPath(rawPts: Point[], radius = 8): string {
  const pts = simplifyPolyline(rawPts)
  if (pts.length === 0) return ''
  if (pts.length === 1) return `M${pts[0].x} ${pts[0].y}`
  if (pts.length === 2) return `M${pts[0].x} ${pts[0].y} L${pts[1].x} ${pts[1].y}`

  let d = `M${pts[0].x} ${pts[0].y}`
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1]
    const curr = pts[i]
    const next = pts[i + 1]
    const dx1 = curr.x - prev.x
    const dy1 = curr.y - prev.y
    const dx2 = next.x - curr.x
    const dy2 = next.y - curr.y
    const len1 = Math.hypot(dx1, dy1)
    const len2 = Math.hypot(dx2, dy2)
    const r = Math.min(radius, len1 / 2, len2 / 2)
    if (r < 1) {
      d += ` L${curr.x} ${curr.y}`
      continue
    }
    const p1x = curr.x - (dx1 / len1) * r
    const p1y = curr.y - (dy1 / len1) * r
    const p2x = curr.x + (dx2 / len2) * r
    const p2y = curr.y + (dy2 / len2) * r
    d += ` L${p1x.toFixed(1)} ${p1y.toFixed(1)} Q${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`
  }
  const last = pts[pts.length - 1]
  d += ` L${last.x} ${last.y}`
  return d
}

interface ObstacleRect {
  id: string
  rect: Rect
  pad: number
}

function routeSingleOrthogonalEdge(
  startPt: Point,
  startSide: PortSide,
  endPt: Point,
  endSide: PortSide,
  sourceId: string,
  targetId: string,
  corridorsX: readonly number[],
  corridorsY: readonly number[],
  obstacles: readonly ObstacleRect[],
  usedSegments: Map<string, number>
): Point[] {
  const STUB = 14
  const stubA = getStubPoint(startPt, startSide, STUB)
  const stubB = getStubPoint(endPt, endSide, STUB)

  const activeObstacles = obstacles.filter((o) => o.id !== sourceId && o.id !== targetId)

  const isFree = (p1: Point, p2: Point): boolean => {
    for (const obs of activeObstacles) {
      if (segmentIntersectsRect(p1, p2, obs.rect, obs.pad)) {
        return false
      }
    }
    return true
  }

  // Fast-path: direct 1-bend or 2-bend orthogonal connection if obstacle-free
  const directCandidates: Point[][] = []
  if (Math.abs(stubA.x - stubB.x) < 1 || Math.abs(stubA.y - stubB.y) < 1) {
    directCandidates.push([stubA, stubB])
  } else {
    const midY = Math.round((stubA.y + stubB.y) / 2)
    const midX = Math.round((stubA.x + stubB.x) / 2)
    if (startSide === 'b' || startSide === 't') {
      directCandidates.push([stubA, { x: stubA.x, y: midY }, { x: stubB.x, y: midY }, stubB])
      directCandidates.push([stubA, { x: stubA.x, y: stubB.y }, stubB])
      directCandidates.push([stubA, { x: stubB.x, y: stubA.y }, stubB])
    } else {
      directCandidates.push([stubA, { x: midX, y: stubA.y }, { x: midX, y: stubB.y }, stubB])
      directCandidates.push([stubA, { x: stubB.x, y: stubA.y }, stubB])
      directCandidates.push([stubA, { x: stubA.x, y: stubB.y }, stubB])
    }
  }

  for (const cand of directCandidates) {
    let ok = true
    for (let i = 0; i < cand.length - 1; i++) {
      if (!isFree(cand[i], cand[i + 1])) {
        ok = false
        break
      }
    }
    if (ok) {
      return simplifyPolyline([startPt, ...cand, endPt])
    }
  }

  // Orthogonal grid A* over corridor coordinates + stub coordinates
  const xs = dedupeSorted([...corridorsX, stubA.x, stubB.x], 1)
  const ys = dedupeSorted([...corridorsY, stubA.y, stubB.y], 1)

  const findNearestIdx = (arr: number[], val: number) => {
    let best = 0
    let bestDist = Infinity
    for (let i = 0; i < arr.length; i++) {
      const d = Math.abs(arr[i] - val)
      if (d < bestDist) {
        bestDist = d
        best = i
      }
    }
    return best
  }

  const sx = findNearestIdx(xs, stubA.x)
  const sy = findNearestIdx(ys, stubA.y)
  const tx = findNearestIdx(xs, stubB.x)
  const ty = findNearestIdx(ys, stubB.y)

  const nx = xs.length
  const ny = ys.length
  // State index: (ix * ny + iy) * 2 + dir (0 = horizontal, 1 = vertical)
  const totalStates = nx * ny * 2
  const gScore = new Float64Array(totalStates)
  gScore.fill(Infinity)
  const parent = new Int32Array(totalStates)
  parent.fill(-1)
  const closed = new Uint8Array(totalStates)

  const stateId = (ix: number, iy: number, dir: number) => (ix * ny + iy) * 2 + dir
  const initDir = startSide === 'l' || startSide === 'r' ? 0 : 1
  const startState = stateId(sx, sy, initDir)
  const altStartState = stateId(sx, sy, 1 - initDir)

  interface HeapItem {
    id: number
    f: number
  }
  const open: HeapItem[] = []
  const pushHeap = (item: HeapItem) => {
    open.push(item)
    let i = open.length - 1
    while (i > 0) {
      const p = (i - 1) >> 1
      if (open[p].f <= open[i].f) break
      const tmp = open[p]
      open[p] = open[i]
      open[i] = tmp
      i = p
    }
  }
  const popHeap = (): HeapItem => {
    const top = open[0]
    const last = open.pop()!
    if (open.length > 0) {
      open[0] = last
      let i = 0
      const len = open.length
      while (true) {
        const l = i * 2 + 1
        const r = i * 2 + 2
        let sm = i
        if (l < len && open[l].f < open[sm].f) sm = l
        if (r < len && open[r].f < open[sm].f) sm = r
        if (sm === i) break
        const tmp = open[i]
        open[i] = open[sm]
        open[sm] = tmp
        i = sm
      }
    }
    return top
  }

  const hEst = (ix: number, iy: number) => Math.abs(xs[ix] - xs[tx]) + Math.abs(ys[iy] - ys[ty])

  gScore[startState] = 0
  pushHeap({ id: startState, f: hEst(sx, sy) })
  gScore[altStartState] = 36
  pushHeap({ id: altStartState, f: 36 + hEst(sx, sy) })

  const BEND_COST = 44
  let foundState = -1

  while (open.length > 0) {
    const curr = popHeap()
    if (closed[curr.id]) continue
    closed[curr.id] = 1

    const dir = curr.id & 1
    const cell = curr.id >> 1
    const ix = Math.floor(cell / ny)
    const iy = cell % ny

    if (ix === tx && iy === ty) {
      foundState = curr.id
      break
    }

    const p1: Point = { x: xs[ix], y: ys[iy] }
    const neighbors: Array<[number, number, number]> = []
    if (ix > 0) neighbors.push([ix - 1, iy, 0])
    if (ix < nx - 1) neighbors.push([ix + 1, iy, 0])
    if (iy > 0) neighbors.push([ix, iy - 1, 1])
    if (iy < ny - 1) neighbors.push([ix, iy + 1, 1])

    for (const [nix, niy, nDir] of neighbors) {
      const nState = stateId(nix, niy, nDir)
      if (closed[nState]) continue

      const p2: Point = { x: xs[nix], y: ys[niy] }
      if (!isFree(p1, p2)) continue

      const segLen = Math.abs(p2.x - p1.x) + Math.abs(p2.y - p1.y)
      const bend = nDir !== dir ? BEND_COST : 0
      const segKey =
        nDir === 0
          ? `h:${Math.round(p1.y)}:${Math.min(p1.x, p2.x)}:${Math.max(p1.x, p2.x)}`
          : `v:${Math.round(p1.x)}:${Math.min(p1.y, p2.y)}:${Math.max(p1.y, p2.y)}`
      const congestion = (usedSegments.get(segKey) ?? 0) * 18

      const tentative = gScore[curr.id] + segLen + bend + congestion
      if (tentative < gScore[nState]) {
        gScore[nState] = tentative
        parent[nState] = curr.id
        pushHeap({ id: nState, f: tentative + hEst(nix, niy) })
      }
    }
  }

  if (foundState === -1) {
    // Clean fallback L-elbow via outer corridor if completely blocked
    const midY = Math.round((stubA.y + stubB.y) / 2)
    return simplifyPolyline([
      startPt,
      stubA,
      { x: stubA.x, y: midY },
      { x: stubB.x, y: midY },
      stubB,
      endPt
    ])
  }

  const pathPts: Point[] = []
  let cur = foundState
  while (cur !== -1) {
    const cell = cur >> 1
    const ix = Math.floor(cell / ny)
    const iy = cell % ny
    pathPts.push({ x: xs[ix], y: ys[iy] })
    cur = parent[cur]
  }
  pathPts.reverse()

  // Record corridor usage for congestion spreading
  for (let i = 0; i < pathPts.length - 1; i++) {
    const a = pathPts[i]
    const b = pathPts[i + 1]
    const isH = Math.abs(a.y - b.y) < 0.5
    const segKey = isH
      ? `h:${Math.round(a.y)}:${Math.min(a.x, b.x)}:${Math.max(a.x, b.x)}`
      : `v:${Math.round(a.x)}:${Math.min(a.y, b.y)}:${Math.max(a.y, b.y)}`
    usedSegments.set(segKey, (usedSegments.get(segKey) ?? 0) + 1)
  }

  return simplifyPolyline([startPt, stubA, ...pathPts, stubB, endPt])
}

/**
 * Separates interior parallel segments that share the same corridor track so parallel
 * elbow connectors never stack on top of each other.
 */
function spreadParallelSegments(
  polylines: Point[][],
  obstacles: readonly ObstacleRect[]
): Point[][] {
  interface SegRef {
    polyIdx: number
    segIdx: number
    axis: 'h' | 'v'
    coord: number
    min: number
    max: number
  }

  const clone = polylines.map((pts) => pts.map((p) => ({ ...p })))
  const segs: SegRef[] = []

  clone.forEach((pts, polyIdx) => {
    // Only adjust interior segments (index 1 .. pts.length - 3) so ports stay pinned
    for (let i = 1; i < pts.length - 2; i++) {
      const a = pts[i]
      const b = pts[i + 1]
      if (Math.abs(a.y - b.y) < 0.5 && Math.abs(a.x - b.x) > 8) {
        segs.push({
          polyIdx,
          segIdx: i,
          axis: 'h',
          coord: Math.round(a.y),
          min: Math.min(a.x, b.x),
          max: Math.max(a.x, b.x)
        })
      } else if (Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) > 8) {
        segs.push({
          polyIdx,
          segIdx: i,
          axis: 'v',
          coord: Math.round(a.x),
          min: Math.min(a.y, b.y),
          max: Math.max(a.y, b.y)
        })
      }
    }
  })

  // Group by axis and coordinate bucket (within 3px)
  const buckets = new Map<string, SegRef[]>()
  for (const s of segs) {
    const key = `${s.axis}:${Math.round(s.coord / 3) * 3}`
    const list = buckets.get(key)
    if (list) list.push(s)
    else buckets.set(key, [s])
  }

  const TRACK_STEP = 7

  buckets.forEach((list) => {
    if (list.length <= 1) return
    // Find overlapping clusters by interval sweep
    const sorted = [...list].sort((a, b) => a.min - b.min)
    const clusters: SegRef[][] = []
    let current: SegRef[] = [sorted[0]]
    let curMax = sorted[0].max

    for (let i = 1; i < sorted.length; i++) {
      const s = sorted[i]
      if (s.min < curMax - 2) {
        current.push(s)
        curMax = Math.max(curMax, s.max)
      } else {
        clusters.push(current)
        current = [s]
        curMax = s.max
      }
    }
    clusters.push(current)

    for (const cluster of clusters) {
      if (cluster.length <= 1) continue
      const n = cluster.length
      cluster.forEach((seg, idx) => {
        const offset = Math.round((idx - (n - 1) / 2) * TRACK_STEP)
        if (offset === 0) return
        const pts = clone[seg.polyIdx]
        const p1 = pts[seg.segIdx]
        const p2 = pts[seg.segIdx + 1]
        const nextP1 =
          seg.axis === 'h' ? { x: p1.x, y: p1.y + offset } : { x: p1.x + offset, y: p1.y }
        const nextP2 =
          seg.axis === 'h' ? { x: p2.x, y: p2.y + offset } : { x: p2.x + offset, y: p2.y }

        const hitsObstacle = obstacles.some((o) =>
          segmentIntersectsRect(nextP1, nextP2, o.rect, Math.max(2, o.pad - 2))
        )
        if (!hitsObstacle) {
          p1.x = nextP1.x
          p1.y = nextP1.y
          p2.x = nextP2.x
          p2.y = nextP2.y
        }
      })
    }
  })

  return clone.map(simplifyPolyline)
}

function getObstaclesForLayout(layout: MapLayout, includeGroupFrames = false): ObstacleRect[] {
  const obs: ObstacleRect[] = []
  for (const node of layout.nodes) {
    obs.push({ id: node.id, rect: node, pad: 6 })
  }
  for (const group of layout.groups) {
    if (group.collapsed || includeGroupFrames) {
      obs.push({ id: `group:${group.id}`, rect: group, pad: 6 })
    }
    obs.push({ id: `chip:${group.id}`, rect: group.titleChip, pad: 4 })
  }
  return obs
}

function findPolylineMidpoint(pts: Point[]): Point {
  if (pts.length === 0) return { x: 0, y: 0 }
  if (pts.length === 1) return pts[0]
  let totalLen = 0
  const lens: number[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y)
    lens.push(l)
    totalLen += l
  }
  let target = totalLen / 2
  for (let i = 0; i < lens.length; i++) {
    if (target <= lens[i] || i === lens.length - 1) {
      const t = lens[i] > 0 ? target / lens[i] : 0.5
      return {
        x: Math.round(pts[i].x + (pts[i + 1].x - pts[i].x) * t),
        y: Math.round(pts[i].y + (pts[i + 1].y - pts[i].y) * t)
      }
    }
    target -= lens[i]
  }
  return pts[Math.floor(pts.length / 2)]
}

/**
 * Computes faint aggregated group-to-group connectors (used in Overview mode and when
 * nothing is selected in Detail mode).
 */
export function computeGroupSummaryEdges(layout: MapLayout): GroupSummaryEdge[] {
  const visibleGroupSet = new Set(layout.groups.map((g) => g.id))

  interface PairAgg {
    a: FilterGroupId
    b: FilterGroupId
    aToB: number
    bToA: number
  }
  const pairMap = new Map<string, PairAgg>()

  for (const edge of RAW_EDGES) {
    const aNode = NODES_BY_ID[edge.from]
    const bNode = NODES_BY_ID[edge.to]
    if (!aNode || !bNode) continue
    const ga = getNodeFilterGroup(aNode)
    const gb = getNodeFilterGroup(bNode)
    if (ga === gb || !visibleGroupSet.has(ga) || !visibleGroupSet.has(gb)) continue

    const [first, second] = ga < gb ? [ga, gb] : [gb, ga]
    const key = `${first}__${second}`
    let entry = pairMap.get(key)
    if (!entry) {
      entry = { a: first, b: second, aToB: 0, bToA: 0 }
      pairMap.set(key, entry)
    }
    if (ga === first) entry.aToB += 1
    else entry.bToA += 1
  }

  interface DraftSummary {
    key: string
    fromGroup: FilterGroupId
    toGroup: FilterGroupId
    forwardCount: number
    reverseCount: number
    bidirectional: boolean
    count: number
    boxA: Rect
    boxB: Rect
    sideA: PortSide
    sideB: PortSide
    ptA: Point
    ptB: Point
  }

  const drafts: DraftSummary[] = []
  const portBuckets: Record<string, Array<{ d: DraftSummary; end: 'a' | 'b'; other: Rect }>> = {}

  pairMap.forEach((agg) => {
    const forward = agg.aToB >= agg.bToA
    const fromGroup = forward ? agg.a : agg.b
    const toGroup = forward ? agg.b : agg.a
    const forwardCount = forward ? agg.aToB : agg.bToA
    const reverseCount = forward ? agg.bToA : agg.aToB
    const boxA = layout.groupsById[fromGroup]
    const boxB = layout.groupsById[toGroup]
    const [sideA, sideB] = choosePortSides(boxA, boxB)

    const draft: DraftSummary = {
      key: `${fromGroup}->${toGroup}`,
      fromGroup,
      toGroup,
      forwardCount,
      reverseCount,
      bidirectional: forwardCount > 0 && reverseCount > 0,
      count: forwardCount + reverseCount,
      boxA,
      boxB,
      sideA,
      sideB,
      ptA: { x: 0, y: 0 },
      ptB: { x: 0, y: 0 }
    }
    drafts.push(draft)

    const kA = `${fromGroup}:${sideA}`
    const kB = `${toGroup}:${sideB}`
    if (!portBuckets[kA]) portBuckets[kA] = []
    if (!portBuckets[kB]) portBuckets[kB] = []
    portBuckets[kA].push({ d: draft, end: 'a', other: boxB })
    portBuckets[kB].push({ d: draft, end: 'b', other: boxA })
  })

  Object.entries(portBuckets).forEach(([key, list]) => {
    const side = key.split(':')[1] as PortSide
    const horiz = side === 't' || side === 'b'
    list.sort((p, q) =>
      horiz ? rectCx(p.other) - rectCx(q.other) : rectCy(p.other) - rectCy(q.other)
    )
    list.forEach((item, idx) => {
      const box = item.end === 'a' ? item.d.boxA : item.d.boxB
      const frac = (idx + 1) / (list.length + 1)
      let pt = getPortPoint(box, side, frac)
      // Keep top ports clear of the group's top-left title chip
      if (side === 't') {
        const group = item.end === 'a' ? layout.groupsById[item.d.fromGroup] : layout.groupsById[item.d.toGroup]
        const chipRight = group.titleChip.x + group.titleChip.w + 18
        if (pt.x < chipRight) {
          const usableStart = Math.min(box.x + box.w - 24, chipRight)
          const usableW = Math.max(20, box.x + box.w - 24 - usableStart)
          pt = { x: Math.round(usableStart + usableW * frac), y: box.y }
        }
      }
      if (item.end === 'a') item.d.ptA = pt
      else item.d.ptB = pt
    })
  })

  // Route strictly outside all group frames
  const obstacles = getObstaclesForLayout(layout, true)
  const usedSegments = new Map<string, number>()

  const rawPolys = drafts.map((d) =>
    routeSingleOrthogonalEdge(
      d.ptA,
      d.sideA,
      d.ptB,
      d.sideB,
      `group:${d.fromGroup}`,
      `group:${d.toGroup}`,
      layout.corridorsX,
      layout.corridorsY,
      obstacles,
      usedSegments
    )
  )

  const spreadPolys = spreadParallelSegments(rawPolys, obstacles)
  const placedBadges: Rect[] = []

  return drafts.map((d, idx) => {
    const pts = spreadPolys[idx]
    const badgePos = findCollisionFreePointOnPolyline(
      pts,
      26,
      20,
      obstacles.map((o) => o.rect),
      placedBadges,
      layout.width,
      layout.height
    )
    placedBadges.push({ x: badgePos.x - 13, y: badgePos.y - 10, w: 26, h: 20 })

    return {
      key: d.key,
      fromGroup: d.fromGroup,
      toGroup: d.toGroup,
      count: d.count,
      forwardCount: d.forwardCount,
      reverseCount: d.reverseCount,
      bidirectional: d.bidirectional,
      d: polylineToRoundedPath(pts, 10),
      points: pts,
      badgeX: badgePos.x,
      badgeY: badgePos.y
    }
  })
}

/**
 * Routes a specific subset of raw edges (such as a selected node's direct edges or full chain)
 * on the current layout (handling both expanded nodes and collapsed group super-nodes).
 */
export function routeTraceEdges(
  edgeIndices: ReadonlySet<number>,
  layout: MapLayout
): RoutedTraceEdge[] {
  if (edgeIndices.size === 0) return []

  interface EndpointBox {
    id: string
    rect: Rect
    isGroup: boolean
  }

  const resolveEndpoint = (nodeId: string): EndpointBox | null => {
    const expandedNode = layout.nodesById[nodeId]
    if (expandedNode) {
      return { id: expandedNode.id, rect: expandedNode, isGroup: false }
    }
    const def = NODES_BY_ID[nodeId]
    if (!def) return null
    const group = layout.groupsById[getNodeFilterGroup(def)]
    if (!group) return null
    return { id: `group:${group.id}`, rect: group, isGroup: true }
  }

  interface DraftTrace {
    key: string
    edgeIndex: number
    fromId: string
    toId: string
    label: string
    dash: boolean
    count: number
    boxA: EndpointBox
    boxB: EndpointBox
    sideA: PortSide
    sideB: PortSide
    ptA: Point
    ptB: Point
  }

  // Deduplicate if multiple raw edges collapse onto the exact same (fromId, toId) pair via collapsed groups
  const merged = new Map<string, DraftTrace>()

  for (const idx of edgeIndices) {
    const raw = RAW_EDGES[idx]
    if (!raw) continue
    const boxA = resolveEndpoint(raw.from)
    const boxB = resolveEndpoint(raw.to)
    if (!boxA || !boxB || boxA.id === boxB.id) continue

    const key = boxA.isGroup || boxB.isGroup ? `${boxA.id}->${boxB.id}` : `e:${idx}`
    const existing = merged.get(key)
    if (existing) {
      existing.count += 1
      existing.label = `${existing.count} connections`
      existing.dash = existing.dash && Boolean(raw.dashed)
      continue
    }

    const [sideA, sideB] = choosePortSides(boxA.rect, boxB.rect)
    merged.set(key, {
      key,
      edgeIndex: idx,
      fromId: boxA.id,
      toId: boxB.id,
      label: raw.label,
      dash: Boolean(raw.dashed),
      count: 1,
      boxA,
      boxB,
      sideA,
      sideB,
      ptA: { x: 0, y: 0 },
      ptB: { x: 0, y: 0 }
    })
  }

  const drafts = Array.from(merged.values())
  const portBuckets: Record<string, Array<{ d: DraftTrace; end: 'a' | 'b'; other: Rect }>> = {}

  for (const d of drafts) {
    const kA = `${d.fromId}:${d.sideA}`
    const kB = `${d.toId}:${d.sideB}`
    if (!portBuckets[kA]) portBuckets[kA] = []
    if (!portBuckets[kB]) portBuckets[kB] = []
    portBuckets[kA].push({ d, end: 'a', other: d.boxB.rect })
    portBuckets[kB].push({ d, end: 'b', other: d.boxA.rect })
  }

  Object.entries(portBuckets).forEach(([key, list]) => {
    const side = key.slice(key.lastIndexOf(':') + 1) as PortSide
    const horiz = side === 't' || side === 'b'
    list.sort((p, q) =>
      horiz ? rectCx(p.other) - rectCx(q.other) : rectCy(p.other) - rectCy(q.other)
    )
    list.forEach((item, j) => {
      const box = item.end === 'a' ? item.d.boxA : item.d.boxB
      const frac = (j + 1) / (list.length + 1)
      let pt = getPortPoint(box.rect, side, frac)
      if (box.isGroup && side === 't') {
        const gId = box.id.replace('group:', '')
        const group = layout.groupsById[gId]
        if (group) {
          const chipRight = group.titleChip.x + group.titleChip.w + 16
          if (pt.x < chipRight) {
            const usableStart = Math.min(box.rect.x + box.rect.w - 20, chipRight)
            const usableW = Math.max(16, box.rect.x + box.rect.w - 20 - usableStart)
            pt = { x: Math.round(usableStart + usableW * frac), y: box.rect.y }
          }
        }
      }
      if (item.end === 'a') item.d.ptA = pt
      else item.d.ptB = pt
    })
  })

  const obstacles = getObstaclesForLayout(layout, false)
  const usedSegments = new Map<string, number>()

  const rawPolys = drafts.map((d) =>
    routeSingleOrthogonalEdge(
      d.ptA,
      d.sideA,
      d.ptB,
      d.sideB,
      d.fromId,
      d.toId,
      layout.corridorsX,
      layout.corridorsY,
      obstacles,
      usedSegments
    )
  )

  const spreadPolys = spreadParallelSegments(rawPolys, obstacles)

  return drafts.map((d, idx) => {
    const pts = spreadPolys[idx]
    return {
      key: d.key,
      edgeIndex: d.edgeIndex,
      fromId: d.fromId,
      toId: d.toId,
      label: d.label,
      dash: d.dash,
      count: d.count,
      d: polylineToRoundedPath(pts, 8),
      points: pts,
      labelWidth: Math.round(d.label.length * 6.3 + 18)
    }
  })
}

function findCollisionFreePointOnPolyline(
  pts: Point[],
  boxW: number,
  boxH: number,
  staticObstacles: readonly Rect[],
  placedLabels: readonly Rect[],
  canvasW: number,
  canvasH: number
): Point {
  const candidates: Array<{ x: number; y: number; score: number }> = []
  const mid = findPolylineMidpoint(pts)

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]
    const b = pts[i + 1]
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    if (len < 12) continue
    const isHoriz = Math.abs(a.y - b.y) < 1
    const samples = len > 120 ? [0.5, 0.35, 0.65, 0.22, 0.78] : [0.5, 0.3, 0.7]
    for (const t of samples) {
      const cx = Math.round(a.x + (b.x - a.x) * t)
      const cy = Math.round(a.y + (b.y - a.y) * t)
      const distToMid = Math.hypot(cx - mid.x, cy - mid.y)
      // Prefer horizontal segments and points near the middle of long free stretches
      const score = distToMid - (isHoriz ? 45 : 0) - Math.min(len, 160) * 0.2
      candidates.push({ x: cx, y: cy, score })
    }
  }

  candidates.sort((a, b) => a.score - b.score)

  const fitsCleanly = (cx: number, cy: number): boolean => {
    const rect: Rect = { x: cx - boxW / 2, y: cy - boxH / 2, w: boxW, h: boxH }
    if (rect.x < 8 || rect.y < 8 || rect.x + rect.w > canvasW - 8 || rect.y + rect.h > canvasH - 8) {
      return false
    }
    for (const obs of staticObstacles) {
      if (rectsOverlap(rect, obs, 5)) return false
    }
    for (const placed of placedLabels) {
      if (rectsOverlap(rect, placed, 6)) return false
    }
    return true
  }

  for (const c of candidates) {
    if (fitsCleanly(c.x, c.y)) return { x: c.x, y: c.y }
  }

  // Try perpendicular offsets around the best candidates
  const offsets = [16, -16, 28, -28, 40, -40]
  for (const c of candidates.slice(0, 6)) {
    for (const dy of offsets) {
      if (fitsCleanly(c.x, c.y + dy)) return { x: c.x, y: c.y + dy }
    }
    for (const dx of offsets) {
      if (fitsCleanly(c.x + dx, c.y)) return { x: c.x + dx, y: c.y }
    }
  }

  return {
    x: Math.max(boxW / 2 + 8, Math.min(canvasW - boxW / 2 - 8, mid.x)),
    y: Math.max(boxH / 2 + 8, Math.min(canvasH - boxH / 2 - 8, mid.y))
  }
}

export function resolveVisibleLabels(
  edges: readonly RoutedTraceEdge[],
  layout: MapLayout
): PositionedLabel[] {
  const staticObstacles: Rect[] = [
    ...layout.nodes,
    ...layout.groups.filter((g) => g.collapsed),
    ...layout.groups.map((g) => g.titleChip)
  ]
  const placedRects: Rect[] = []
  const result: PositionedLabel[] = []
  const LABEL_H = 20

  for (const edge of edges) {
    const pos = findCollisionFreePointOnPolyline(
      edge.points,
      edge.labelWidth,
      LABEL_H,
      staticObstacles,
      placedRects,
      layout.width,
      layout.height
    )
    placedRects.push({
      x: pos.x - edge.labelWidth / 2,
      y: pos.y - LABEL_H / 2,
      w: edge.labelWidth,
      h: LABEL_H
    })
    result.push({
      key: edge.key,
      edgeIndex: edge.edgeIndex,
      label: edge.label,
      x: pos.x,
      y: pos.y,
      width: edge.labelWidth
    })
  }

  return result
}

/**
 * Precomputed reference edge list (used for Inspector, Every Connection index, and chain BFS).
 */
export function computeAllEdges(): ComputedEdge[] {
  return RAW_EDGES.map((edge, i) => {
    const a = NODES_BY_ID[edge.from]
    const b = NODES_BY_ID[edge.to]
    return {
      i,
      f: edge.from,
      t: edge.to,
      label: edge.label,
      dash: Boolean(edge.dashed),
      a,
      b,
      d: '',
      points: [],
      mx: 0,
      my: 0,
      labelWidth: Math.round(edge.label.length * 6.3 + 18)
    }
  })
}

export function getTransitiveChain(
  startId: string,
  edges: readonly ComputedEdge[]
): { nodeIds: Set<string>; edgeIndices: Set<number> } {
  const nodeIds = new Set<string>([startId])
  const edgeIndices = new Set<number>()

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

export function findNearestNodeInDirection(
  currentId: string,
  direction: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight',
  visibleNodes: readonly MapNode[]
): MapNode | null {
  const current = visibleNodes.find((n) => n.id === currentId)
  if (!current) return null
  const sx = rectCx(current)
  const sy = rectCy(current)

  let best: MapNode | null = null
  let bestScore = Infinity

  for (const candidate of visibleNodes) {
    if (candidate.id === currentId) continue
    const dx = rectCx(candidate) - sx
    const dy = rectCy(candidate) - sy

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
