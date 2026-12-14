export type GroupId = 'public' | 'owner' | 'admin' | 'projector' | 'data' | 'shared' | 'supabase' | 'tooling'
type FilterGroupId = GroupId
interface GroupDefinition { id: GroupId; label: string; code: string; summary: string }
export interface MapNode { id: string; label: string; file: string; description: string; g: GroupId; kind?: 'actor' | 'db' }
type MapNodeDefinition = MapNode
interface RawEdge { from: string; to: string; label: string; dashed?: boolean }

const GROUP_DEFINITIONS: readonly GroupDefinition[] = [
  {
    id: 'public',
    code: '01',
    label: 'Public Surfaces',
    summary: 'Home, rosters, teams, live results, athlete & reel status, docs, and /status'
  },
  {
    id: 'owner',
    code: '02',
    label: 'Owner Panel',
    summary: 'Franchise owner sign-in (@owners.fieldr.app) and private live team dashboard'
  },
  {
    id: 'admin',
    code: '03',
    label: 'Admin Console',
    summary: 'Dashboard, live auction room, athletes, teams, purses, seasons, setup, logs, support'
  },
  {
    id: 'projector',
    code: '04',
    label: 'Projector & Broadcast',
    summary: 'Projector remote, full-screen hall board, broadcast scenes, WebGPU Holo, image bridge'
  },
  {
    id: 'data',
    code: '05',
    label: 'Data Layer',
    summary: 'Domain-isolated Supabase client modules, storage helpers, and /api/status client'
  },
  {
    id: 'shared',
    code: '06',
    label: 'Shared Platform',
    summary: 'Routing shell, auth guards, theme/toasts/motion, caches, results poller, share cards'
  },
  {
    id: 'supabase',
    code: '07',
    label: 'Supabase',
    summary: 'Postgres tables, public views, atomic RPCs, Realtime, Storage, Auth & manage-owner'
  },
  {
    id: 'tooling',
    code: '08',
    label: 'Tooling & Deployment',
    summary: 'Vercel hosting & /api/status proxy, GitHub Actions workflows, Vite build, ESLint & Vitest'
  }
]

const NODE_DEFINITIONS: readonly MapNodeDefinition[] = [
  // 01 Public Surfaces
  {
    id: 'home',
    label: 'Home Overview',
    file: 'src/pages/public/HomePage.tsx',
    description:
      'Eager-loaded landing page supporting Classic and Loop (HomeLoopLayout) heroes, HeroBalls, SportArt, AthleteDeck, TickerStrip, and QuickLinks.',
    g: 'public'
  },
  {
    id: 'register',
    label: 'Athlete Registration & Status',
    file: 'src/pages/public/RegisterPage.tsx',
    description:
      'Time-windowed self-registration with portrait compression, HumanCheck, receipt code (P-0042), and /register/status lookup (PlayerRegistrationStatusPage.tsx).',
    g: 'public'
  },
  {
    id: 'teams',
    label: 'Teams & Squads',
    file: 'src/pages/public/TeamsPage.tsx',
    description:
      'Active-season franchise directory (/teams; /season redirects here) and public team pages (SeasonTeamDetailPage.tsx) with co-owners and squad share cards.',
    g: 'public'
  },
  {
    id: 'rosters',
    label: 'Rosters & Profiles',
    file: 'src/pages/public/RosterSportPage.tsx',
    description:
      'Sport selector (RostersPage.tsx), searchable role-filtered player pools with scouting modal, and permanent athlete profiles (PlayerProfilePage.tsx).',
    g: 'public'
  },
  {
    id: 'results',
    label: 'Live Results',
    file: 'src/pages/public/ResultsPage.tsx',
    description:
      'Public auction standings, spending analytics, dot-matrix banner, searchable sold/unsold/remaining feed via resultsPoller, and results share card export.',
    g: 'public'
  },
  {
    id: 'reels',
    label: 'Reels Hub & Status',
    file: 'src/pages/public/ReelsPage.tsx',
    description:
      'Reel competition hub and gallery, solo/team registration (ReelRegisterPage.tsx), and entrant status lookup/edit by reference code + WhatsApp (ReelStatusPage.tsx).',
    g: 'public'
  },
  {
    id: 'docs',
    label: 'Rules, Handbook & Info',
    file: 'src/pages/public/RulesPage.tsx',
    description:
      'Published rules PDFs, access-coded HandbookPage, CreditsPage with PNG export, SupportPage contacts, and Help/About/Privacy Markdown pages (ContentPage.tsx).',
    g: 'public'
  },
  {
    id: 'statusmap',
    label: 'Status, Login & System Map',
    file: 'src/pages/public/StatusPage.tsx',
    description:
      'Live uptime and latency dashboard (/status via /api/status), staff sign-in (LoginPage.tsx), and this unlisted architecture diagram (SystemMapPage.tsx).',
    g: 'public'
  },

  // 02 Owner Panel
  {
    id: 'ownerlogin',
    label: 'Owner Login',
    file: 'src/pages/public/OwnerLoginPage.tsx',
    description:
      'Dedicated team owner sign-in (/owner-login) converting plain login IDs to id@owners.fieldr.app, verifying owner role in profiles, and redirecting to /teams.',
    g: 'owner'
  },
  {
    id: 'ownerpanel',
    label: 'Owner Franchise Panel',
    file: 'src/pages/public/SeasonTeamDetailPage.tsx',
    description:
      'Confidential panel rendered inside /season/:id/teams/:teamId for the linked owner: live purse, academic-year breakdown, role coverage, and 20s-refreshed acquisition log.',
    g: 'owner'
  },

  // 03 Admin Console
  {
    id: 'admindash',
    label: 'Admin Shell & Dashboard',
    file: 'src/pages/admin/AdminPage.tsx',
    description:
      'Role-gated workspace (AdminLayout, AdminNav, AdminDashboard) hosting season switcher, online-admin presence, top-right confetti trigger, and live KPI metrics.',
    g: 'admin'
  },
  {
    id: 'adminauction',
    label: 'Live Auction Room',
    file: 'src/pages/admin/AdminAuction.tsx',
    description:
      'Per-sport player queue, staging, bid increments, clear/undo last bid, secure sale, mark unsold, undo last sale, SquadAlertsTable, and bid/sales history tables.',
    g: 'admin'
  },
  {
    id: 'adminathletes',
    label: 'Athletes, Players & Regs',
    file: 'src/pages/admin/AdminAthletes.tsx',
    description:
      'Master athlete directory, BulkRegisterPanel, season player pool (AdminPlayers.tsx), and pending self-registration review queue (AdminRegistrationsTab.tsx).',
    g: 'admin'
  },
  {
    id: 'adminteams',
    label: 'Teams, Co-Owners & Purses',
    file: 'src/pages/admin/AdminTeams.tsx',
    description:
      'Franchise CRUD, up to 4 co-owners per team, logo/owner uploads, owner login credentials via manage-owner, and purse ledger/resets (AdminPurses.tsx).',
    g: 'admin'
  },
  {
    id: 'adminseasons',
    label: 'Seasons & Backup',
    file: 'src/pages/admin/AdminSeasons.tsx',
    description:
      'Season creation, switching, renaming, deletion, JSON season snapshot export, and non-destructive restore into a new inactive season (seasonBackup.ts).',
    g: 'admin'
  },
  {
    id: 'adminsetup',
    label: 'Admin Setup & Cards',
    file: 'src/pages/admin/AdminSetup.tsx',
    description:
      'Six setup tabs: Display (homepage, auction room, confetti/Holo effects, PhotoOptimizerCard), Registration, Content & Credits, Reels, Rules/Handbooks, and Sports.',
    g: 'admin'
  },
  {
    id: 'adminlogs',
    label: 'Logs, Tests & Support',
    file: 'src/pages/admin/AdminLogs.tsx',
    description:
      'Active-season activity feed (/admin/logs), build-time Vitest report card (TestResultsCard.tsx), and public support contacts manager (AdminSupport.tsx, /admin/support).',
    g: 'admin'
  },
  {
    id: 'adminaccounts',
    label: 'Accounts & Realtime Sync',
    file: 'src/pages/admin/AdminAccounts.tsx',
    description:
      'Account and active admin session management, owner-only deletion, shared admin Realtime hub (useAdminRealtime.tsx), and cross-tab admin broadcast sync.',
    g: 'admin'
  },

  // 04 Projector & Broadcast
  {
    id: 'pctl',
    label: 'Projector Control',
    file: 'src/pages/admin/AdminProjectorControl.tsx',
    description:
      'Admin remote for idle style, auction ticker toggle, summary speed, live text banner, photo overlays, single/auto teams & player slideshows, Credits skip, and Holo.',
    g: 'projector'
  },
  {
    id: 'pboard',
    label: 'Projector Board',
    file: 'src/pages/public/ProjectorPage.tsx',
    description:
      'Full-screen venue display (/projector, admin/projector gated) synced in real time across all 12 PROJECTOR_MODES with projector theme toggle and ConnectionDot.',
    g: 'projector'
  },
  {
    id: 'pscenes',
    label: 'Broadcast Scenes & Ticker',
    file: 'src/components/projector/IdleBoard.tsx',
    description:
      'IdleBoard (Classic & Dot Board), AuctionTicker, SecuredSequence, SummaryScene, CreditsScene, and ProjectorConfetti celebration bursts.',
    g: 'projector'
  },
  {
    id: 'pholo',
    label: 'WebGPU Holo Scene',
    file: 'src/features/holo/index.tsx',
    description:
      'Lazy-loaded vgpu/WGSL WebGPU display scene rendered in projector holo mode and tuned via AdminHoloGlitterCard and AdminHoloPulsateCard.',
    g: 'projector'
  },
  {
    id: 'pimg',
    label: 'Image Broadcast Bridge',
    file: 'src/lib/data/projectorImage.ts',
    description:
      'Sends ephemeral broadcast photos over same-browser BroadcastChannel (up to 100 MB) or cloud Supabase Realtime (<= 180 KB) to BroadcastImageOverlay.',
    g: 'projector'
  },

  // 05 Data Layer
  {
    id: 'dclient',
    label: 'Client & Auth Data',
    file: 'src/lib/data/client.ts',
    description:
      'Singleton @supabase/supabase-js client configured from VITE_SUPABASE_* env vars plus fail-closed role verification in auth.ts.',
    g: 'data'
  },
  {
    id: 'dauction',
    label: 'Auction, Projector & Logs',
    file: 'src/lib/data/auction.ts',
    description:
      'Atomic auction & queue RPC wrappers, projector.ts stage subscriptions and broadcast/confetti/skip RPCs, and logs.ts activity feed queries.',
    g: 'data'
  },
  {
    id: 'dplayers',
    label: 'Players, Athletes & Regs',
    file: 'src/lib/data/players.ts',
    description:
      'Explicit-column player queries, athletes.ts career registry, registrations.ts submit/receipt/photo/status/review RPCs, and player realtime updates.',
    g: 'data'
  },
  {
    id: 'dseasons',
    label: 'Seasons, Teams & Purses',
    file: 'src/lib/data/seasons.ts',
    description:
      'Season CRUD, teams.ts franchise queries and manage-owner calls, coOwners.ts profiles, purses.ts transaction RPCs, and team realtime updates.',
    g: 'data'
  },
  {
    id: 'dsite',
    label: 'Site, Rules, Reels & Support',
    file: 'src/lib/data/site.ts',
    description:
      'Site settings, homepage ticker items, rules.ts PDFs, credits.ts people, reels.ts v2 registration/status/gallery RPCs, and support.ts contacts.',
    g: 'data'
  },
  {
    id: 'dstorage',
    label: 'Storage & Status Client',
    file: 'src/lib/data/storage.ts',
    description:
      'Bucket upload/delete helpers for fieldr-assets and client status fetcher/health calculators (src/lib/status/statusApi.ts, statusHealth.ts).',
    g: 'data'
  },

  // 06 Shared Platform
  {
    id: 'app',
    label: 'App Shell & Routing',
    file: 'src/App.tsx',
    description:
      'Entry bootstrap (main.tsx), static HomePage, lazyWithRetry code-split routes, ErrorBoundary, ScrollToTop, SiteFooter, and @vercel/analytics.',
    g: 'shared'
  },
  {
    id: 'auth',
    label: 'Auth Context & Guards',
    file: 'src/lib/AuthContext.tsx',
    description:
      'Tracks Supabase Auth sessions via onAuthStateChange and enforces admin, projector, and owner access inside RouteGuard.tsx.',
    g: 'shared'
  },
  {
    id: 'ui',
    label: 'Theme, Toasts & Motion',
    file: 'src/lib/theme.tsx',
    description:
      'Light/dark theme tokens, Sonner ToastContext, LazyMotion tokens (motionTokens.ts, useMotionOk, useShake), AnimatedNumber, SwapText, and UI primitives.',
    g: 'shared'
  },
  {
    id: 'cache',
    label: 'Cache, Prefetch & Polling',
    file: 'src/lib/queryCache.ts',
    description:
      'Client caches (queryCache, publicCache, pageContent), hover/focus route prefetching, useConnectionStatus health monitor, and version-gated resultsPoller.',
    g: 'shared'
  },
  {
    id: 'media',
    label: 'Media & Share Cards',
    file: 'src/lib/imageCompression.ts',
    description:
      'Browser portrait/logo/broadcast compression and HTML5 Canvas export generators (shareSquadImage, shareResultsImage, shareCreditsImage).',
    g: 'shared'
  },
  {
    id: 'publickit',
    label: 'Shared Public Widgets',
    file: 'src/components/public/DotMatrixBoard.tsx',
    description:
      'DotMatrixBoard canvas display, HumanCheck verification, MarkdownContent/MarkdownLite renderers, and shared registration status hero/tracker/code components.',
    g: 'shared'
  },

  // 07 Supabase
  {
    id: 'sbdb',
    label: 'Postgres Tables',
    file: 'Supabase Postgres (RLS)',
    description:
      'Core relational tables (seasons, sports, athletes, players, teams, projector_state, auction_*, purse_transactions, registrations, reel_*, site_settings, etc.).',
    g: 'supabase',
    kind: 'db'
  },
  {
    id: 'sbviews',
    label: 'Public Read Views',
    file: 'public_players, public_teams, public_squads, public_results',
    description:
      'Read-only views exposing public-safe columns while hiding private athlete roll numbers, franchise purses, and owner_user_id.',
    g: 'supabase',
    kind: 'db'
  },
  {
    id: 'sbrpc',
    label: 'Postgres RPCs',
    file: 'Supabase SQL Functions',
    description:
      'Row-locked atomic RPCs for live auction (including undo last bid/sale), queue, purses, owner_team_overview, registrations, reels v2, handbooks, backup restore, and keepalive.',
    g: 'supabase',
    kind: 'db'
  },
  {
    id: 'sbrealtime',
    label: 'Supabase Realtime',
    file: 'postgres_changes, broadcast, presence',
    description:
      'Live channels for projector_state, players, teams, auction_settings, cloud projector image broadcasts, and multi-admin sync + presence.',
    g: 'supabase'
  },
  {
    id: 'sbstorage',
    label: 'Supabase Storage',
    file: 'fieldr-assets, registration-pending, credits, rules, handbooks',
    description:
      'Public buckets for approved photos/logos/PDFs/credits and the private signed-URL registration-pending bucket for unreviewed portraits.',
    g: 'supabase'
  },
  {
    id: 'sbauth',
    label: 'Auth & manage-owner',
    file: 'Supabase Auth + Edge Function: manage-owner',
    description:
      'Email/password authentication, profiles role lookup, and the deployed manage-owner Edge Function that creates, resets, or removes owner logins.',
    g: 'supabase'
  },

  // 08 Tooling & Deployment
  {
    id: 'vercel',
    label: 'Vercel & /api/status',
    file: 'vercel.json, api/status.ts',
    description:
      'Production SPA hosting from main with security headers and the GET /api/status serverless proxy caching public cron-job.org monitor data.',
    g: 'tooling'
  },
  {
    id: 'wfapply',
    label: 'Apply Update Workflow',
    file: '.github/workflows/apply-update.yml',
    description:
      'Runs on push of root update.zip to main; applies files/ and DELETE.txt, removes update.zip, and commits back to trigger a Vercel deploy.',
    g: 'tooling'
  },
  {
    id: 'wfkeepalive',
    label: 'Keepalive Workflow',
    file: '.github/workflows/keepalive.yml',
    description:
      'Scheduled every 2 days at 06:00 UTC (plus manual dispatch) to POST the Supabase keepalive RPC so the free project stays active.',
    g: 'tooling'
  },
  {
    id: 'buildscript',
    label: 'Vite Build & Test Report',
    file: 'vite.config.ts, scripts/generate-test-report.mjs',
    description:
      'Vite 8 build with Tailwind v4, WGSL shader plugin, entry CSS inlining, Rolldown chunking, and build-time Vitest JSON report (src/generated/testResults.ts).',
    g: 'tooling'
  },
  {
    id: 'quality',
    label: 'ESLint, TypeScript & Vitest',
    file: 'eslint.config.js, vitest.config.ts',
    description:
      'TypeScript 7 typecheck (tsc --noEmit), ESLint 10 with @typescript/typescript6 shim, and Vitest 5 unit suite (14 files, 159 tests).',
    g: 'tooling'
  }
]

const RAW_EDGES: readonly RawEdge[] = [
  // Shared platform & routing
  { from: 'app', to: 'auth', label: 'provides auth & guards' },
  { from: 'app', to: 'ui', label: 'wraps theme, toasts & motion' },
  { from: 'app', to: 'home', label: 'routes public pages' },
  { from: 'app', to: 'ownerlogin', label: 'routes /owner-login' },
  { from: 'app', to: 'admindash', label: 'routes /admin' },
  { from: 'app', to: 'pboard', label: 'routes /projector' },
  { from: 'auth', to: 'dclient', label: 'validates session & role' },
  { from: 'cache', to: 'dclient', label: 'polls results version' },
  { from: 'cache', to: 'sbviews', label: 'reads public_results' },

  // Public surfaces
  { from: 'home', to: 'dplayers', label: 'reads deck & counts' },
  { from: 'home', to: 'dseasons', label: 'reads active season' },
  { from: 'home', to: 'dsite', label: 'reads ticker & layout' },
  { from: 'home', to: 'cache', label: 'caches & prefetches' },
  { from: 'register', to: 'dplayers', label: 'submits & checks reg', dashed: true },
  { from: 'register', to: 'media', label: 'compresses portrait' },
  { from: 'register', to: 'publickit', label: 'uses HumanCheck & tracker' },
  { from: 'register', to: 'cache', label: 'reads reg status' },
  { from: 'teams', to: 'dseasons', label: 'reads teams & co-owners' },
  { from: 'teams', to: 'dplayers', label: 'reads public squads' },
  { from: 'teams', to: 'media', label: 'exports squad card', dashed: true },
  { from: 'teams', to: 'cache', label: 'caches team queries' },
  { from: 'teams', to: 'ownerpanel', label: 'mounts Owner Panel' },
  { from: 'rosters', to: 'dplayers', label: 'reads rosters & profiles' },
  { from: 'rosters', to: 'dseasons', label: 'reads season & teams' },
  { from: 'rosters', to: 'cache', label: 'caches roster lists' },
  { from: 'results', to: 'cache', label: 'polls live results' },
  { from: 'results', to: 'publickit', label: 'renders DotMatrixBoard' },
  { from: 'results', to: 'media', label: 'exports results card', dashed: true },
  { from: 'reels', to: 'dsite', label: 'submits & checks reels', dashed: true },
  { from: 'reels', to: 'publickit', label: 'renders Markdown & tracker' },
  { from: 'reels', to: 'cache', label: 'caches reel settings' },
  { from: 'docs', to: 'dsite', label: 'reads rules, credits & support' },
  { from: 'docs', to: 'sbrpc', label: 'calls handbook_list' },
  { from: 'docs', to: 'sbstorage', label: 'loads PDFs & assets' },
  { from: 'docs', to: 'publickit', label: 'renders Markdown' },
  { from: 'docs', to: 'media', label: 'exports credits card', dashed: true },
  { from: 'statusmap', to: 'dstorage', label: 'fetches /api/status' },
  { from: 'statusmap', to: 'auth', label: 'authenticates staff', dashed: true },

  // Owner panel
  { from: 'ownerlogin', to: 'dclient', label: 'signs in owner', dashed: true },
  { from: 'ownerlogin', to: 'auth', label: 'refreshes owner session' },
  { from: 'ownerlogin', to: 'sbdb', label: 'verifies owner profile' },
  { from: 'ownerpanel', to: 'auth', label: 'gates by owner role' },
  { from: 'ownerpanel', to: 'sbrpc', label: 'calls owner_team_overview' },
  { from: 'ownerpanel', to: 'sbviews', label: 'reads public_results' },
  { from: 'ownerpanel', to: 'media', label: 'exports squad card', dashed: true },

  // Admin console
  { from: 'admindash', to: 'adminauction', label: 'hosts Auction tab' },
  { from: 'admindash', to: 'pctl', label: 'hosts Projector tab' },
  { from: 'admindash', to: 'adminathletes', label: 'hosts Athletes tab' },
  { from: 'admindash', to: 'adminteams', label: 'hosts Teams tab' },
  { from: 'admindash', to: 'adminseasons', label: 'hosts Seasons tab' },
  { from: 'admindash', to: 'adminsetup', label: 'hosts Setup tab' },
  { from: 'admindash', to: 'adminlogs', label: 'hosts Logs & Support' },
  { from: 'admindash', to: 'adminaccounts', label: 'hosts Accounts & sync' },
  { from: 'admindash', to: 'dauction', label: 'triggers confetti', dashed: true },
  { from: 'admindash', to: 'cache', label: 'caches admin bundle' },
  { from: 'adminauction', to: 'dauction', label: 'mutates bids, queue & sales', dashed: true },
  { from: 'adminauction', to: 'dplayers', label: 'reads season pool' },
  { from: 'adminauction', to: 'dseasons', label: 'reads teams & purses' },
  { from: 'adminauction', to: 'adminaccounts', label: 'broadcasts refresh', dashed: true },
  { from: 'adminathletes', to: 'dplayers', label: 'manages athletes & regs', dashed: true },
  { from: 'adminathletes', to: 'dstorage', label: 'uploads portraits', dashed: true },
  { from: 'adminathletes', to: 'media', label: 'compresses portraits' },
  { from: 'adminathletes', to: 'adminaccounts', label: 'subscribes to updates' },
  { from: 'adminteams', to: 'dseasons', label: 'edits teams, co-owners & purses', dashed: true },
  { from: 'adminteams', to: 'dstorage', label: 'uploads logos & photos', dashed: true },
  { from: 'adminteams', to: 'media', label: 'resizes logos & photos' },
  { from: 'adminseasons', to: 'dseasons', label: 'manages seasons', dashed: true },
  { from: 'adminseasons', to: 'sbdb', label: 'exports season tables' },
  { from: 'adminseasons', to: 'sbrpc', label: 'calls restore_season_backup', dashed: true },
  { from: 'adminsetup', to: 'dsite', label: 'edits settings, content & reels', dashed: true },
  { from: 'adminsetup', to: 'dauction', label: 'saves auction settings', dashed: true },
  { from: 'adminsetup', to: 'dstorage', label: 'manages PDFs & photos', dashed: true },
  { from: 'adminsetup', to: 'publickit', label: 'previews Markdown' },
  { from: 'adminsetup', to: 'pholo', label: 'tunes glitter & pulsate', dashed: true },
  { from: 'adminsetup', to: 'adminaccounts', label: 'subscribes to settings' },
  { from: 'adminlogs', to: 'dauction', label: 'reads activity log' },
  { from: 'adminlogs', to: 'dsite', label: 'edits support contacts', dashed: true },
  { from: 'adminlogs', to: 'buildscript', label: 'reads testResults.ts' },
  { from: 'adminaccounts', to: 'sbrpc', label: 'lists sessions & deletes owners', dashed: true },
  { from: 'adminaccounts', to: 'sbrealtime', label: 'subscribes hub & presence' },

  // Projector & broadcast
  { from: 'pctl', to: 'dauction', label: 'updates stage & slideshows', dashed: true },
  { from: 'pctl', to: 'pimg', label: 'sends photo overlay', dashed: true },
  { from: 'pctl', to: 'media', label: 'compresses cloud photo' },
  { from: 'pctl', to: 'dsite', label: 'reads credits & idle style' },
  { from: 'pboard', to: 'pscenes', label: 'renders stage scenes' },
  { from: 'pboard', to: 'pholo', label: 'lazy-loads Holo scene' },
  { from: 'pboard', to: 'pimg', label: 'subscribes photo overlay' },
  { from: 'pboard', to: 'dauction', label: 'subscribes stage & settings' },
  { from: 'pboard', to: 'dplayers', label: 'subscribes players' },
  { from: 'pboard', to: 'dseasons', label: 'subscribes teams' },
  { from: 'pboard', to: 'dsite', label: 'reads site settings' },
  { from: 'pboard', to: 'ui', label: 'uses theme & motion' },
  { from: 'pscenes', to: 'publickit', label: 'renders DotMatrixBoard' },
  { from: 'pscenes', to: 'cache', label: 'reads resultsPoller' },
  { from: 'pscenes', to: 'dsite', label: 'reads credits_people' },
  { from: 'pholo', to: 'dsite', label: 'reads Holo settings' },
  { from: 'pimg', to: 'sbrealtime', label: 'relays cloud image', dashed: true },

  // Data layer -> Supabase & API
  { from: 'dclient', to: 'sbdb', label: 'queries Postgres tables' },
  { from: 'dclient', to: 'sbviews', label: 'queries public views' },
  { from: 'dclient', to: 'sbrpc', label: 'invokes SQL RPCs', dashed: true },
  { from: 'dclient', to: 'sbauth', label: 'authenticates sessions' },
  { from: 'dauction', to: 'dclient', label: 'queries via' },
  { from: 'dauction', to: 'sbrpc', label: 'calls auction & projector RPCs', dashed: true },
  { from: 'dauction', to: 'sbrealtime', label: 'subscribes stage channels' },
  { from: 'dplayers', to: 'dclient', label: 'queries via' },
  { from: 'dplayers', to: 'sbviews', label: 'reads public_players & squads' },
  { from: 'dplayers', to: 'sbrpc', label: 'calls registration RPCs', dashed: true },
  { from: 'dplayers', to: 'sbstorage', label: 'stores registration & player photos', dashed: true },
  { from: 'dplayers', to: 'sbrealtime', label: 'subscribes player changes' },
  { from: 'dseasons', to: 'dclient', label: 'queries via' },
  { from: 'dseasons', to: 'sbviews', label: 'reads public_teams' },
  { from: 'dseasons', to: 'sbrpc', label: 'calls purse & season RPCs', dashed: true },
  { from: 'dseasons', to: 'sbauth', label: 'invokes manage-owner', dashed: true },
  { from: 'dseasons', to: 'sbrealtime', label: 'subscribes team changes' },
  { from: 'dsite', to: 'dclient', label: 'queries via' },
  { from: 'dsite', to: 'sbdb', label: 'reads & writes site/reels' },
  { from: 'dsite', to: 'sbrpc', label: 'calls reel v2 RPCs', dashed: true },
  { from: 'dsite', to: 'sbstorage', label: 'manages rules & credits files', dashed: true },
  { from: 'dstorage', to: 'dclient', label: 'uses storage client' },
  { from: 'dstorage', to: 'sbstorage', label: 'uploads & deletes assets', dashed: true },
  { from: 'dstorage', to: 'vercel', label: 'fetches /api/status' },

  // Supabase internals
  { from: 'sbrpc', to: 'sbdb', label: 'mutates with row locks', dashed: true },
  { from: 'sbviews', to: 'sbdb', label: 'projects safe columns' },
  { from: 'sbrealtime', to: 'sbdb', label: 'streams table changes' },
  { from: 'sbauth', to: 'sbdb', label: 'reads profiles & links owners', dashed: true },

  // Tooling & deployment
  { from: 'wfapply', to: 'vercel', label: 'commits to main, triggers deploy', dashed: true },
  { from: 'wfkeepalive', to: 'sbrpc', label: 'pings keepalive RPC', dashed: true },
  { from: 'buildscript', to: 'vercel', label: 'outputs dist/ bundle' },
  { from: 'buildscript', to: 'quality', label: 'runs Vitest report' },
  { from: 'quality', to: 'app', label: 'typechecks, lints & tests src/' }
]

export const GROUPS = GROUP_DEFINITIONS
export const NODES = NODE_DEFINITIONS
export const EDGES = RAW_EDGES
export const NODE = Object.fromEntries(NODES.map((n) => [n.id, n])) as Record<string, MapNode>
