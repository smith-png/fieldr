# Fieldr Project Reference

Fieldr is a live sports player auction and tournament operations web app built for college sports tournaments. It lets organisers manage tournament seasons, athlete self-registration with online registration status checks, franchise teams, purses, live bidding, a full-screen hall projector, public rosters and live results, access-coded handbooks, rules documents, public credits, and a reel competition. Team owners get a private franchise panel inside their team page showing live purse balances, squad breakdown by academic year, role coverage, and an acquisition log.

Last verified: 18 Dec 2026 against the repository

> **Live database note:** The live Supabase database is ahead of the historical files under `/supabase/*.sql` and `supabase/LIVE_SCHEMA_SNAPSHOT.md` (30 Nov 2026). Always treat the live database and `src/lib/data/` as authoritative, and never re-run `/supabase/*.sql`.

**Where to look**

- `supabase/LIVE_SCHEMA_SNAPSHOT.md`: Historical database snapshot exported from Supabase on 30 Nov 2026 (does not include later live changes; do not run `/supabase/*.sql` files to recreate it).
- `README.md`: Short setup guide for running the app locally and checking environment variables.
- `docs/CLEANUP_REPORT.md`: Full code-health audit history, including the **Follow-Up Audit, 18 Dec 2026** and open Questions for Decision.
- `docs/PROJECT_REFERENCE.md`: This full plain-language reference for organisers, handbook authors, and maintainers.

---

## 1. Overview

Fieldr runs an entire college sports player auction from preparation through auction day and post-auction reporting:

- **Before auction day**: Organisers create a season, configure sports and playing roles, publish rules PDFs/text and access-coded handbooks, open athlete self-registration with photo cropping and an organiser code, review and approve registrations, register franchises, allocate starting purses, and create team owner logins. Athletes receive a registration code after submitting and can check their review status online at `/register/status` (players are not notified automatically by email).
- **During auction day**: Organisers run the auction from the Admin Auction Room while a separate screen or browser tab displays the full-screen Projector (`/projector`). Every bid, sale, unsold call, and reversal runs inside atomic database functions on Supabase, updating team purses, player statuses, and the hall projector in real time. Spectators follow results on `/results` and squads on `/teams` and `/rosters`, while team owners sign in via `/owner-login` to monitor their live purse, squad by academic year, role coverage, and acquisition log.
- **After auction day**: Organisers can share squad, results, and credits cards, keep public rosters and results browsable across seasons, run a reel competition on `/reels` (with entrant status lookup and editing on `/reels/status`), display organiser credits on `/credits` and on the projector, and download a full JSON season backup from the Seasons tab.

---

## 2. Tech Stack

| Layer | Technology | Exact Version / Notes |
| --- | --- | --- |
| Front-end framework | React + React DOM | `react` and `react-dom` `^19.0.1` |
| Language & type-checking | TypeScript | `typescript` `^7.0.2` (with `@typescript/typescript6` `^6.0.2` used by ESLint via a resolver shim in `eslint.config.js`) |
| Build tool | Vite + `@vitejs/plugin-react` | `vite` `^8.3.0`, `@vitejs/plugin-react` `^6.1.1` |
| Routing | React Router | `react-router-dom` `^7.18.5` |
| Styling | Tailwind CSS v4 | `tailwindcss` `^4.3.3`, `@tailwindcss/vite` `^4.3.3` |
| Self-hosted fonts | Fontsource packages | `@fontsource/syne` `^5.3.0`, `@fontsource/dm-sans` `^5.3.0`, `@fontsource/dotgothic16` `^5.3.1` (imported in `src/main.tsx`, no external Google Fonts request) |
| Icons | Phosphor Icons | `@phosphor-icons/react` `^2.1.10` |
| Motion & animations | Motion | `motion` `^12.23.24` |
| Toast notifications | Sonner | `sonner` `^2.0.8` |
| Backend, auth, realtime & storage | Supabase JS SDK | `@supabase/supabase-js` `^2.119.0` |
| Markdown rendering | `react-markdown` + `remark-gfm` + `remark-breaks` | `react-markdown` `^10.1.0`, `remark-gfm` `^4.0.1`, `remark-breaks` `^4.0.0` (used on About, Help, Rules, Privacy, Reels, and Admin content preview) |
| WebGPU projector scene | vGPU | `vgpu` `^0.6.0` (WebGPU/WGSL renderer lazy-loaded only when the projector Holo scene is shown) |
| PDF export & sorting | `jspdf`, `jspdf-autotable`, `@dnd-kit/*` | `jspdf` `^4.2.1`, `jspdf-autotable` `^5.0.9`, `@dnd-kit/core` `^6.3.1`, `@dnd-kit/sortable` `^10.0.0` (used on `/player-list` for drag-ordering and export) |
| 3D & board libraries | Three.js & chess.js | `three` `^0.187.0` and `chess.js` `^1.4.0` (used by lazy-loaded standalone routes `/cube` and `/chess`, and unrouted `/campus` prototype) |
| Hosting & telemetry | Vercel | `@vercel/analytics` `^2.0.1`, static SPA config in `vercel.json` |
| Testing | Vitest | `vitest` `^5.1.2` (28 unit test files, 326 passing tests) |
| Linting | ESLint | `eslint` `^10.16.0`, `@eslint/js` `^10.0.1`, `typescript-eslint` `^8.74.0`, `eslint-plugin-react-hooks` `^7.1.1` |

---

## 3. Project Structure

| Path | Purpose |
| --- | --- |
| `index.html` | Single-page app entry HTML, inline theme-init script to avoid light/dark flash, title and metadata. |
| `src/main.tsx` | App entry point; imports self-hosted fonts (`dm-sans`, `syne`, `dotgothic16`), `src/index.css`, and mounts `<App />`. |
| `src/App.tsx` | All client-side routes, startup Supabase configuration guard, route guards, lazy loading, global error boundary, scroll-to-top, and analytics. |
| `src/index.css` | Tailwind CSS v4 import, light and dark CSS variables, typography tokens, frosted surface utilities, and reduced-motion rules. |
| `api/status.ts` | Vercel serverless `GET /api/status` proxy for the public cron-job.org status page, cached at the CDN for `/status`. |
| `src/pages/` | Standalone lazy-loaded stage routes (`CubePage.tsx`, `Game1024Page.tsx`, `ChessPage.tsx`) plus unrouted prototype pages (`ArcadePage.tsx`, `CampusPage.tsx`; see Section 19). |
| `src/pages/public/` | 23 public, owner, projector, player-list, and system-map page components (`HomePage`, `TeamsPage`, `SeasonTeamDetailPage`, `PlayerProfilePage`, `RostersPage`, `RosterSportPage`, `ResultsPage`, `RegisterPage`, `PlayerRegistrationStatusPage`, `ReelsPage`, `ReelRegisterPage`, `ReelStatusPage`, `RulesPage`, `HandbookPage`, `PlayerListPage`, `ContentPage`, `CreditsPage`, `SupportPage`, `StatusPage`, `SystemMapPage`, `LoginPage`, `OwnerLoginPage`, `ProjectorPage`, plus `systemMapData.ts` and `systemMapJourneys.ts`). |
| `src/pages/admin/` | 14 admin pages (`AdminPage`, `AdminLayout`, `AdminDashboard`, `AdminAuction`, `AdminProjectorControl`, `AdminAthletes`, `AdminPlayers`, `AdminTeams`, `AdminPurses`, `AdminSeasons`, `AdminLogs`, `AdminAccounts`, `AdminSupport`, `AdminSetup`). |
| `src/components/admin/` | Admin UI components (`AdminNav`, `AdminConfettiButton`, `AdminRegistrationsTab`, `BulkRegisterPanel`, `CreditsSetupCard`, `HandbookSetupCard`, `PhotoOptimizerCard`, `ReelsSetupCard`, `ReelSubmissionsCard`, `RegistrationSetupCard`, `RulesSetupCard`, `SquadAlertsTable`, `TestResultsCard`, `TickerItemDialog`, `AdminHoloGlitterCard`, `AdminHoloPulsateCard`, plus `auction/` components `QueueTable`, `QueueProposalBanner`, `BidHistoryTable`, `RecentSalesTable`) and `adminStyles.ts`. |
| `src/components/common/` | Shared Markdown renderers (`MarkdownContent` lazy-loaded with `react-markdown`, and `MarkdownLite` immediate zero-dependency fallback). |
| `src/components/projector/` | Projector display scenes and helpers (`IdleBoard`, `AuctionTicker`, `BroadcastImageOverlay`, `CreditsScene`, `ProjectorConfetti`, `SecuredSequence`, `SummaryScene`, `idleStyleSettings.ts`). |
| `src/components/public/` | 11 shared public UI components plus `publicStyles.ts` and `focusElement.ts`: dot-matrix canvas board (`DotMatrixBoard.tsx`), results widgets (`ResultLedgerRow`, `results/ResultsOverviewCard`, `results/SoldFeedSection`, `results/StatsSection`), `HumanCheck`, `ReelRegistrationFields`, and the shared registration status components (`RegistrationStatusHero`, `RegistrationStatusTracker`, `ReferenceCodeWell`, `RegistrationLookupFormParts`). |
| `src/components/layout/` | Shared navigation and shell components (`HeaderBar`, `NavigationMenu`, `LazyNavigationMenu`, `SiteFooter`, `BrandMark`, `FooterMark`, `RouteGuard`, `RouteTitle`, `ScrollToTop`, `SkipLink`, `ConnectionBanner`, `ConnectionDot`, `ErrorBoundary`). |
| `src/components/home/` | Home page hero wordmark, arc, balls, backdrop, Classic/Loop layouts, sport cards, ticker strip, quick links, and lazy-loaded athlete card deck (`AnimatedCounter.tsx` removed in 18 Dec 2026 cleanup). |
| `src/components/ui/` | Reusable buttons, dialogs, skeletons, empty/error states, pagination, back-to-top button, `FitText`, status chips, `Checkbox`, `ActionMenu`, and toast notifications. |
| `src/features/holo/` | Display-only WebGPU visual scene (`HoloScene`) lazy-loaded in `ProjectorPage` for the `holo` mode, with glitter and pulsate settings. |
| `src/hooks/` | Custom React hooks (`useAdminRealtime`, `useAutoSlideshow`, `useBodyScrollLock`, `useConnectionStatus`, `useDocumentTitle`, `useMotionOk`, `useShake`, `useVisibleSecondTick`). |
| `src/lib/` | Auth context, toast context, theme provider, motion tokens, error helpers, image compression, results polling, season backup/restore, share-image generators (`shareSquadImage`, `shareResultsImage`, `shareCreditsImage`, `shareCreditsLayout`), `playerList`, `queueProposalFormat`, `exportSort`, `rosterPaging`, `seoRoutes`, `auctionCancelled`, `creditsGroups`, privacy defaults, device data clearing, `pageContent` prefetch/cache, query cache, logger, `status/` (`/api/status` client & health helpers), game engines (`cube/`, `chess/`, `game1024/`), unrouted prototypes (`arcade/`, `campus/`), and constants. |
| `src/lib/data/` | Modular Supabase data layer (`client`, `auth`, `athletes`, `auction`, `coOwners`, `credits`, `logs`, `playerList`, `players`, `projector`, `projectorImage`, `purses`, `queueProposals`, `reels`, `registrations`, `rules`, `seasons`, `site`, `storage`, `support`, `teams`, `types`). |
| `src/generated/` | Auto-generated build-time files (`testResults.ts` written by `scripts/generate-test-report.mjs`). |
| `scripts/` | Build and asset scripts: `generate-test-report.mjs` (runs Vitest JSON summary for `/admin/logs`), `build-og-pages.mjs` (generates per-route Open Graph HTML pages during `npm run build`), and manual `generate-og-icons.mjs`. |
| `public/` | Static assets (`favicon.ico`, `robots.txt`, `fonts/`, `images/fieldr-flame-loop*.webp`, `images/fieldr-flame-still-*.png`, `images/icons/icon-{16,32,180}.png`, `images/og/*.png`, plus `models/campus/` used only by unrouted `CampusPage`). (`about.jpg`, `help.jpg`, `desktop.jpg`, `mobile.jpg` were previously removed; there is no `public/images/rosters/` directory.) |
| `supabase/` | Historical `LIVE_SCHEMA_SNAPSHOT.md` (30 Nov 2026) and reference SQL notes (`migration_credits_cap_12.sql`, `migration_credits_skip.sql`, `reel_registration_v2.sql`). The live database is ahead of these files; do not re-run them. Edge Function source code is not stored in this repository. |
| `.github/workflows/` | GitHub Actions workflows (`apply-update.yml` and `keepalive.yml`). |

---

## 4. Routes and Pages

All routes except `/` (`HomePage`) are code-split and lazy-loaded (`lazyWithRetry` in `src/App.tsx`). `/projector` uses a dedicated preloader (`projectorRouteComponent`) passed into `RouteGuard`. Unknown paths redirect to `/`.

| Route | Page Component | Loading Mode | Who Can Access | Purpose |
| --- | --- | --- | --- | --- |
| `/` | `HomePage` | Static (in entry bundle) | Public | Landing page with `Fieldr` hero wordmark, ticker strip, sport cards, athlete deck, and quick links. |
| `/teams` | `TeamsPage` | Lazy | Public | Lists franchise teams by season and sport. Owners land here after staff/owner login if they have multiple or no single auto-redirected team. |
| `/season` | Redirect to `/teams` | Redirect | Public | Legacy path redirect. |
| `/season/:id` | Redirect to `/teams` | Redirect | Public | Legacy path redirect. |
| `/season/:id/teams/:teamId` | `SeasonTeamDetailPage` | Lazy | Public (Owner Panel shown only to the team's signed-in owner) | Franchise roster grouped by playing role, shareable squad image, and confidential Owner Panel for the linked owner account. |
| `/players/:code` | `PlayerProfilePage` | Lazy | Public | Individual athlete profile page looked up by athlete code. |
| `/rosters` | `RostersPage` | Lazy | Public | Sport selector for browsing registered tournament rosters. |
| `/rosters/:sport` | `RosterSportPage` | Lazy | Public | All athletes registered in a chosen sport for the active or selected season. |
| `/results` | `ResultsPage` | Lazy | Public | Live auction overview, stats, dot-matrix board, and searchable/filterable feed of sold, unsold, and remaining players (auto-polled). |
| `/register` | `RegisterPage` | Lazy | Public | Self-registration form for athletes (when open and within the configured time window), confirmation receipt with registration code and copy/status links, and a `Check my registration` link when open or closed. |
| `/register/status` | `PlayerRegistrationStatusPage` | Lazy | Public (always reachable, even when registration is closed) | Look up an athlete registration using a registration code (`P-0042` style) or Player ID (`#0001` style) and 5-digit roll number. Displays a status hero, 3-step tracker, Player ID and profile link when confirmed, rejection reason when rejected, registration code well, and read-only sports/roles summary. |
| `/reels` | `ReelsPage` | Lazy | Public | Reel competition overview, rules, prizes, judging criteria, FAQs, and approved public gallery (when visible). |
| `/reels/register` | `ReelRegisterPage` | Lazy | Public | Reel competition registration form (when open). |
| `/reels/submit` | Redirect to `/reels/register` | Redirect | Public | Legacy reel submission route redirect. |
| `/reels/status` | `ReelStatusPage` | Lazy | Public | Look up a reel registration by reference code (`R-0012`, `r12`, or `12`) and lead WhatsApp number. Shows a status hero, 3-step tracker, reference code well with Copy and Copy status link, team members in a table, sticky Edit button on mobile, unsaved-changes guard (confirm dialog + browser leave warning), and edit form while edits are allowed. |
| `/rules` | `RulesPage` | Lazy | Public | Published tournament rules PDFs plus optional Markdown text (`rules_page`). |
| `/handbook` | `HandbookPage` | Lazy | Public with access code | Access-code gated organiser and team owner handbook PDFs. |
| `/player-list` | `PlayerListPage` | Lazy | Public with access code (unlisted) | Access-code gated player list export (printable/CSV) and queue-order proposal submission to `AdminAuction`. |
| `/help` | `ContentPage` (`help_page`) | Lazy | Public | Markdown help and instructions page edited in Admin Setup. |
| `/about` | `ContentPage` (`about_page`) | Lazy | Public | Markdown about page edited in Admin Setup. |
| `/credits` | `CreditsPage` | Lazy | Public | Public credits showcase for core organisers and contributors, with export-as-image (`shareCreditsImage.ts`). |
| `/support` | `SupportPage` | Lazy | Public | Public directory of tournament support contacts (`support_contacts`). |
| `/status` | `StatusPage` | Lazy | Public | Live system status, a stadium ring of uptime and response time with collapsible availability and latency graphs (1 day to 6 months), and incident feed fetched from `/api/status`. |
| `/system-map` | `SystemMapPage` | Lazy | Public (unlisted) | Hidden interactive architecture diagram showing pages, shared layers, admin workflows, Supabase services, and deployment workflows. |
| `/privacy` | `ContentPage` (`privacy_page`) | Lazy | Public | Markdown privacy policy edited in Admin Setup (with built-in defaults and a button to clear local Fieldr browser data). |
| `/login` | `LoginPage` | Lazy | Public | Staff sign-in page (email and password). Routes `admin` to `/admin`, `owner` to `/teams`, and other roles (such as `projector`) to `/projector`. |
| `/owner-login` | `OwnerLoginPage` | Lazy | Public | Team owner sign-in page (owner login ID or email, plus password). Converts plain login IDs to `<id>@owners.fieldr.app`, verifies the `owner` role, and redirects to `/teams`. |
| `/admin` | `AdminPage` | Lazy | `admin` only | Main organiser console (Dashboard, Auction, Projector, Athletes, Teams, Seasons, Logs, Accounts, Support, Setup). |
| `/admin/logs` | `AdminPage` (Logs tab) | Lazy | `admin` only | Direct link to the Admin Logs tab (Activity Log + Automated Tests card). |
| `/admin/support` | `AdminPage` (Support tab) | Lazy | `admin` only | Direct link to the Admin Support tab (manage public support contacts). |
| `/projector` | `ProjectorPage` | Lazy (preloaded by `RouteGuard`) | `admin`, `projector` | Full-screen hall display driven in real time by `projector_state`. |
| `/1024` | `Game1024Page` | Lazy | Public (unlisted, standalone) | Standalone 1024-tile puzzle page mounted outside `SiteLayout`. |
| `/cube` | `CubePage` | Lazy | Public (unlisted, standalone) | Standalone interactive 3D Rubik's Cube page mounted outside `SiteLayout`. |
| `/chess` | `ChessPage` | Lazy | Public (unlisted, standalone) | Standalone 3D chess page mounted outside `SiteLayout`. |

**Navigation menu loading**: All 18 public pages that mount the navigation drawer (`HomePage`, `TeamsPage`, `SeasonTeamDetailPage`, `ResultsPage`, `RegisterPage`, `PlayerRegistrationStatusPage`, `ReelsPage`, `ReelRegisterPage`, `ReelStatusPage`, `RostersPage`, `RosterSportPage`, `PlayerProfilePage`, `RulesPage`, `CreditsPage`, `SupportPage`, `StatusPage`, `SystemMapPage`, `ContentPage`) use `LazyNavigationMenu`, which lazy-loads `NavigationMenu` and prefetches it during browser idle time (`requestIdleCallback` / 1.2s fallback). `HandbookPage`, `PlayerListPage`, `LoginPage`, `OwnerLoginPage`, `ProjectorPage`, and the standalone pages (`/1024`, `/cube`, `/chess`) do not mount `NavigationMenu`. *(Note: `ArcadePage` and `CampusPage` exist in `src/pages/` with Vitest suites, but neither is wired into `src/App.tsx`; see `docs/CLEANUP_REPORT.md` findings `D6` and `D7`.)*

**Scroll behaviour**: `ScrollToTop` (mounted in `App.tsx`) sets `window.history.scrollRestoration = 'manual'` and jumps to the `#hash` target if present, or to the top of the page on route `pathname`/`hash` changes (ignoring query-string updates).

---

## 5. Roles and Access

Authentication uses Supabase Auth (email/password). Each user's role is stored in the `profiles` table (`role` column) and checked both in the React app (`RouteGuard`) and in PostgreSQL Row-Level Security (`is_admin()` and role-specific checks).

| Role | Sign-in Route | Allowed Protected Routes | Database Access Summary |
| --- | --- | --- | --- |
| Public (unauthenticated / `anon`) | None | Public routes only | Read-only access to public views (`public_players`, `public_teams`, `public_results`, `public_squads`), public metadata (`seasons`, `sports`, `site_settings`, `carousel_items`, `credits_people`, `rules_documents`, `reel_settings`, `support_contacts`, `team_co_owners`, non-admin `auction_settings`), and public/access-coded RPCs (`submit_athlete_registration`, `set_registration_receipt`, `attach_registration_photo`, `get_public_registration_config`, `get_player_registration`, `submit_reel_registration_v2`, `get_reel_registration`, `update_reel_registration`, `get_public_reel_gallery`, `handbook_list`, `player_list_export`, `queue_proposal_submit`, `get_public_results_version`, `keepalive`). |
| `owner` | `/owner-login` (also works on `/login`) | Public routes + Owner Panel on their own `/season/:id/teams/:teamId` | Can read their own `profiles` row, call `owner_team_overview()` for their own linked franchise (`teams.owner_user_id = auth.uid()`), and read/write their own rows in `owner_shortlist` (note: `owner_shortlist` is not referenced by any front-end code). Cannot access `/admin` or `/projector`. |
| `projector` | `/login` | Public routes + `/projector` | Can view `/projector` and read live projector/season data needed for the hall display (`projector_state`, `seasons`, `sports`, `teams`, `players`, `auction_settings`, `site_settings`, `credits_people`). Cannot run auction actions or access `/admin`. |
| `admin` | `/login` | All routes including `/admin`, `/admin/logs`, `/admin/support`, `/projector` | Full read/write access across admin tables (`queue_proposals`, etc.) and all admin RPCs (`is_admin()`). Can manage owner accounts via the `manage-owner` Edge Function and delete owner accounts (never admin accounts) via `admin_delete_account`. |

**Fail-closed sign-in (`src/lib/data/auth.ts`)**: When a user signs in, `fetchUserRole` reads `profiles.role` for that user. If the query fails or returns no valid role, `fetchUserRole` returns `null`, and `signIn` immediately signs the user back out and throws an error. It does not fall back to a default role.

**Owner login identifier handling (`OwnerLoginPage.tsx`)**: Owners enter either a plain login ID or an email address. Plain login IDs are converted client-side into a synthetic domain email format before signing in with Supabase Auth (exact domain pattern is in `src/pages/public/OwnerLoginPage.tsx`).

**Search engine rules (`public/robots.txt`)**: Crawlers are disallowed from `/admin`, `/owner`, `/owner-login`, `/projector`, and `/login`.

---

## 6. Data Layer

All Supabase calls live under `src/lib/data/`. Key design patterns verified in code:

- **Client initialization (`src/lib/data/client.ts`)**: Creates a single Supabase client using `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Exports `isSupabaseConfigured` so `App.tsx` can block rendering cleanly if environment variables are missing.
- **Realtime hub (`src/hooks/useAdminRealtime.tsx`, `src/lib/adminRealtime.ts`)**: Instead of opening separate channels per admin tab, admin pages share one realtime hub subscribed to active-season table changes (`projector_state`, `players`, `teams`, `purse_transactions`, `auction_queue`, `auction_settings`, `site_settings`, `registrations`, `seasons`, `sports`, `carousel_items`, `reel_submissions`, `handbooks`, `rules_documents`, `credits_people`), plus Supabase Presence to display how many admins are currently online. Events are debounced (~300ms per topic) and mirrored across same-browser tabs via `broadcastAdminSync`.
- **Connection health monitoring (`src/hooks/useConnectionStatus.ts`, `ConnectionBanner.tsx`, `ConnectionDot.tsx`)**: Checks `navigator.onLine` and `supabase.realtime.isConnected()` every 3 seconds with an 8-second grace period before marking realtime as down.
  - On Admin pages, `ConnectionBanner` stays hidden while healthy and displays `"Offline. Changes will not sync."` or `"Live updates are reconnecting."` (with `"Last synced ... ago"`) if disconnected.
  - On `/projector`, `ConnectionDot` renders a 6px corner dot: green (`#16a34a`) when connected, amber (`#f59e0b`) when reconnecting, red (`#dc2626`) when offline.
- **Public results polling (`src/lib/resultsPoller.ts`)**: `/results` does not keep an open realtime websocket for every spectator. Instead, it polls the lightweight `get_public_results_version()` RPC and only re-fetches `public_results` when the returned version changes.
- **Client caching (`src/lib/queryCache.ts`, `src/lib/publicCache.ts`)**: Caches public lookups (such as teams, rosters, and reel settings with a 60-second TTL) and prefetches admin tab chunks on hover/focus.
- **Stale-action protection (`src/lib/errors.ts`, `src/pages/admin/AdminAuction.tsx`)**: Auction and projector actions pass expected state (`p_expected_player_id`, `p_expected_bid`) or check timestamps. If another admin changed the stage in the meantime, the database raises an error beginning with `Stale:`, which the UI catches, closes any open confirmation dialog, shows a conflict toast, and refreshes live state.
- **Registration status lookups (`src/lib/data/registrations.ts`, `src/lib/data/reels.ts`)**: Player registration submit calls `submit_athlete_registration`, immediately requests a `P-`-style receipt code via `set_registration_receipt` (always passing `p_email: null` and `p_notify_consent: false`), then uploads the portrait and thumbnail and calls `attach_registration_photo`. Status lookup pages (`/register/status` via `get_player_registration` and `/reels/status` via `get_reel_registration`) keep roll numbers, codes, and WhatsApp numbers strictly in React component state (never written to `localStorage` or `sessionStorage`) and import their data submodules directly so they do not pull unrelated data modules.

---

## 7. Database in Words and Tables Only

Verified against `supabase/LIVE_SCHEMA_SNAPSHOT.md` (exported 30 Nov 2026: **30 relations** with **279 columns**, **66 RLS policies**, and **51 `public` functions**) plus post-snapshot live additions verified against the app code in `src/lib/data/` (`registrations.ts`, `playerList.ts`, `queueProposals.ts`).

Note on snapshot scope: `supabase/LIVE_SCHEMA_SNAPSHOT.md` lists all tables, views, columns, RLS policies, and SQL function bodies as of 30 Nov 2026, but does not include foreign-key declarations, indexes, CHECK constraints, SQL `CREATE VIEW` definitions, table-level `GRANT` statements, trigger bindings, or schema objects added to the live Supabase project after 30 Nov 2026 (such as registration receipt/status lookup objects, `player_list_export`, and `queue_proposals` objects noted below). Where any detail cannot be confirmed from code or the snapshot, it is noted as `"Not found in code"`.

### 7.1 Base Tables and Sequences (26 snapshot tables + post-snapshot live additions)

| Table / Sequence | Purpose | Exact Columns (from `LIVE_SCHEMA_SNAPSHOT.md` + confirmed live additions) |
| --- | --- | --- |
| `seasons` | Tournament seasons. (`is_rehearsal` still exists in the live database, though rehearsal mode is no longer a feature in the app UI.) | `id`, `name`, `is_active`, `created_at`, `start_date`, `end_date`, `description`, `is_rehearsal` (default `false`, legacy DB column unused by UI) |
| `sports` | Sports offered in the tournament and their ordered playing roles. | `id`, `name`, `roles` (text array) |
| `athletes` | Master athlete directory shared across seasons. | `id`, `athlete_code` (integer sequence), `name`, `photo_url`, `photo_thumb_url`, `roll_no`, `notes`, `created_at`, `academic_year` |
| `players` | Season-specific auction entries linking an athlete to a sport, role, base points, auction status, and winning team. | `id`, `season_id`, `name`, `sport`, `playing_role`, `year_batch`, `roll_no`, `photo_url`, `base_points` (default `100`), `status` (default `'available'`), `team_id`, `purchase_price`, `notes`, `created_at`, `academic_year`, `photo_thumb_url`, `player_code`, `athlete_id` |
| `teams` | Franchises registered for a season and sport, including purse and optional owner account link. | `id`, `season_id`, `sport`, `name`, `short_code`, `color`, `logo_url`, `owner_display_name`, `owner_user_id`, `starting_purse` (default `1000`), `current_purse` (default `1000`), `created_at`, `owner_photo_url` |
| `projector_state` | Single live stage and projector control row per season. | `season_id`, `mode` (default `'idle'`), `player_id`, `team_id`, `updated_at`, `current_bid`, `sale_event_id`, `sale_player_id`, `sale_team_id`, `sale_price`, `sale_at`, `auto_sport`, `auto_filter` (default `'all'`), `auto_interval_seconds` (default `8`), `auto_started_at`, `broadcast_message`, `confetti_at`, `credits_skip_at` |
| `auction_settings` | Per-season auction rules, UI increments, and projector secured-animation timings. | `season_id`, `bid_increments` (default `{5,10,25}`), `max_squad_size` (nullable integer), `updated_at`, `secured_enabled` (default `true`), `secured_duration_seconds` (default `5.6`), `price_countup_seconds` (default `1.8`), `bid_update_ms` (default `600`), `catchup_window_seconds` (default `15`) |
| `auction_queue` | Ordered queue of upcoming players per season and sport. | `id`, `season_id`, `sport`, `player_id`, `sort_order`, `added_at` |
| `queue_proposals` | Post-snapshot table storing submitted queue-order proposals from `/player-list` for admin review in `AdminAuction`. | Live columns read by `src/lib/data/queueProposals.ts`: `id`, `season_id`, `sport`, `player_ids`, `player_count`, `status`, `created_at`, `decided_at`, `decided_by`, `result` |
| `auction_bids` | Every bid placed on stage, with voiding support when cleared or re-staged. | `id`, `season_id`, `player_id`, `team_id`, `amount`, `voided`, `created_by`, `created_at` |
| `auction_sales` | Completed sales ledger supporting one-click reversal of the latest sale. | `id`, `season_id`, `player_id`, `team_id`, `price`, `sold_by`, `created_at`, `reversed_at` |
| `purse_transactions` | Audit ledger of every purse change (`initial`, `add`, `deduct`, `set`, `purchase`, `refund`). | `id`, `season_id`, `team_id`, `type`, `amount`, `balance_after`, `reason`, `created_at`, `created_by` |
| `profiles` | Maps Supabase Auth users to their Fieldr role (`admin`, `projector`, `owner`). | `id`, `role`, `created_at` |
| `owner_shortlist` | Per-owner player shortlist table present in the database (not referenced by any front-end code). | `id`, `owner_user_id`, `season_id`, `player_id`, `note`, `created_at`, `updated_at` |
| `registrations` | Athlete self-registration submissions awaiting review or already approved/rejected. | Snapshot columns: `id`, `season_id`, `full_name`, `roll_no`, `roll_no_norm`, `academic_year`, `sport_entries` (jsonb), `consent_given`, `pending_photo_path`, `pending_thumb_path`, `photo_uploaded`, `status` (default `'pending'`), `rejection_reason`, `approved_athlete_id`, `reviewed_at`, `reviewed_by`, `created_at`. Post-snapshot live columns: `reg_code` (active, `P-0001`-style receipt code generated via `registration_code_seq`), plus `email`, `notify_consent`, `notified_at`, `notify_error` (present in the live database, currently unused by the app). |
| `registration_code_seq` *(sequence)* | Live PostgreSQL sequence backing sequential `P-0001`-style `registrations.reg_code` receipt values (post-snapshot). | Sequence (`Not found in code` for exact start/increment options; assigned by `set_registration_receipt`). |
| `registration_settings` | Singleton controlling self-registration open/close toggle, schedule window, organiser code, accepted sports, default base points, and copy. | `id`, `is_open`, `opens_at`, `closes_at`, `registration_code`, `accepted_sports`, `default_base_points` (default `100`), `instructions_md`, `confirmation_message`, `updated_at` |
| `registration_attempts` | Rate-limiting log of self-registration attempts by normalised roll number. | `id`, `roll_no_norm`, `attempted_at` |
| `registration_lookup_attempts` | Post-snapshot live rate-limiting table for `/register/status` lookups (`get_player_registration`). No direct client table access (enforced via RLS/SECURITY DEFINER RPC). | Exact column definitions not in `LIVE_SCHEMA_SNAPSHOT.md` (`Not found in code`). |
| `player_code_counters` | Per-season counter table used to allocate sequential `player_code` values. | `season_id`, `last_value` |
| `reel_settings` | Singleton (`id = 1`) storing reel competition visibility, open window, rules markdown, prizes, judging criteria, FAQs, allowed URL hosts, limits, and gallery toggle. | `id`, `is_visible`, `is_open`, `opens_at`, `closes_at`, `title`, `tagline`, `theme`, `description_md`, `rules_md`, `eligibility_md`, `instructions_md`, `prizes`, `criteria`, `key_dates`, `faqs`, `contact_text`, `confirmation_message`, `closed_message`, `consent_text`, `categories`, `allowed_hosts`, `max_per_roll`, `max_team_size`, `show_gallery`, `updated_at` |
| `reel_submissions` | Submitted reel competition entries and admin moderation status. | `id`, `full_name`, `roll_no`, `academic_year`, `whatsapp`, `participation`, `team_name`, `team_members`, `reel_title`, `reel_url`, `category`, `description`, `music_credit`, `consent_original`, `consent_rules`, `consent_share`, `status` (default `'pending'`), `admin_note`, `created_at`, `reviewed_at` |
| `rules_documents` | Metadata for published rules PDFs stored in the `rules` bucket. | `id`, `title`, `file_path`, `created_at` |
| `handbooks` | Metadata for uploaded handbook PDFs stored in the `handbooks` bucket. | `id`, `title`, `file_path`, `created_at` |
| `handbook_settings` | Singleton (`id = 1`) storing the shared access code required to unlock `/handbook`. | `id`, `access_code` |
| `credits_people` | People displayed on `/credits` and the projector Credits scene (`core` capped at 12 by `MAX_CORE_PEOPLE` / `credits_limit_core`, plus `contributor`). | `id`, `kind`, `name`, `role`, `description`, `photo_url`, `sort_order`, `created_at` |
| `carousel_items` | Scrolling ticker messages shown on the public homepage. | `id`, `text`, `sort_order`, `active`, `season_id`, `created_at` |
| `site_settings` | Key-value JSON settings for display, content pages, projector idle style, and projector Holo scene effects. | `key`, `value`, `updated_at` |

### 7.2 Public Views (4 views)

These 4 read-only views expose public-safe fields without private columns such as athlete roll numbers, team purses, or owner auth IDs. Their underlying SQL `CREATE VIEW` definitions are not exported in `LIVE_SCHEMA_SNAPSHOT.md` (`"Not found in code"`).

| View | Columns Exposed (from `LIVE_SCHEMA_SNAPSHOT.md`) | Used By |
| --- | --- | --- |
| `public_players` | `id`, `player_code`, `athlete_code`, `name`, `photo_thumb_url`, `photo_url`, `academic_year`, `sport`, `playing_role`, `season_id`, `athlete_id` | Rosters, player profiles, home athlete deck, projector player lookup |
| `public_teams` | `id`, `season_id`, `sport`, `name`, `short_code`, `color`, `logo_url`, `owner_display_name`, `created_at`, `owner_photo_url` | Public teams directory and franchise pages (hides purse balances and `owner_user_id`) |
| `public_squads` | `player_id`, `season_id`, `sport`, `player_code`, `name`, `photo_thumb_url`, `photo_url`, `academic_year`, `playing_role`, `purchase_price`, `team_id`, `team_name`, `team_short_code`, `team_color`, `team_logo_url` | Public squad rosters and team share cards |
| `public_results` | `season_id`, `season_name`, `player_id`, `athlete_code`, `name`, `photo_thumb_url`, `sport`, `playing_role`, `base_points`, `status`, `team_name`, `team_color`, `sale_price`, `sold_at` | Live public results page (`/results`) |

### 7.3 SQL Functions / RPCs (51 snapshot functions + post-snapshot registration-status RPCs)

| Group | Exact Function Names | Purpose |
| --- | --- | --- |
| Live auction (6 snapshot + 1 live) | `auction_bring_to_stage`, `auction_place_bid`, `auction_clear_bid`, `auction_undo_last_bid`, `auction_secure`, `auction_mark_unsold`, `auction_undo_last_sale` | Atomic, row-locked stage, bidding, undo last bid, sale, unsold, and undo last sale operations (detailed in Section 10). |
| Auction queue (5 snapshot + 3 live additions) | `queue_add_player`, `queue_add_by_codes`, `queue_remove`, `queue_clear`, `queue_move`, plus post-snapshot `queue_proposal_submit`, `queue_proposal_accept`, `queue_proposal_reject` | Manage per-sport auction queues in `auction_queue` and review submitted queue-order proposals (`queue_proposals`). |
| Projector controls (3) | `set_broadcast_message`, `trigger_confetti`, `skip_credits_roll` | Update `projector_state.broadcast_message`, update `projector_state.confetti_at` to trigger confetti, or set `projector_state.credits_skip_at` to jump straight to the static credits list. |
| Purses & player unassignment (3) | `execute_purse_transaction`, `reset_all_purses`, `unassign_player_from_team` | Atomic purse add/deduct/set, global purse reset, and manual player unassignment with optional refund. (Note: `assign_player_to_team` is called by `src/lib/data/players.ts` but is absent from `LIVE_SCHEMA_SNAPSHOT.md`.) |
| Seasons & sports (4) | `rename_season`, `delete_season`, `restore_season_backup`, `rename_sport_role` | Safe season rename, cascade delete, non-destructive JSON backup restore into a new inactive season, and role rename across `sports` and `players`. |
| Self-registration (10 snapshot + 3 live additions) | `get_public_registration_config`, `submit_athlete_registration`, `set_registration_receipt`, `attach_registration_photo`, `can_upload_registration_pending_object`, `get_player_registration`, `get_pending_registrations_count`, `list_admin_registrations`, `approve_athlete_registration`, `reject_athlete_registration`, `clear_registration_history`, `purge_registrations`, plus `admin_get_registration_contacts` *(unused)* | Complete self-registration lifecycle, receipt code generation (`set_registration_receipt`, called with `p_email: null` and `p_notify_consent: false` to obtain `reg_code`), public status lookup (`get_player_registration`, rate-limited via `registration_lookup_attempts`), storage upload check, admin review, and cleanup. `admin_get_registration_contacts` (admin-only) and the email columns (`email`, `notify_consent`, `notified_at`, `notify_error`) exist in the live database but are currently unused by the app. (Legacy database checks still ignore rows where `seasons.is_rehearsal = true`.) |
| Owner portal & accounts (4) | `owner_team_overview`, `admin_list_accounts`, `admin_list_admin_sessions`, `admin_delete_account` | Live franchise purse/roster overview for owners, account listing, active admin session listing, and owner-only account deletion. |
| Reels, handbooks, player list & public polling (5 snapshot + post-snapshot additions) | `submit_reel_entry` / `submit_reel_registration_v2`, `get_reel_registration`, `update_reel_registration`, `get_public_reel_gallery`, `handbook_list`, `player_list_export`, `get_public_results_version`, `keepalive` | Reel submission, status lookup, self-edit, and public gallery, access-code verified handbook and player-list lookups (`handbook_list`, `player_list_export`), lightweight results change version check (legacy DB filter still ignores `seasons.is_rehearsal = true`), and database keepalive ping. |
| Activity log & auth helpers (5) | `admin_activity_log`, `is_admin`, `handbook_is_admin`, `is_authenticated`, `is_owner_in_season` | Live season activity feed unioning `auction_bids`, `auction_sales`, and `purse_transactions` (up to 1,000 rows per call), plus role/auth helper predicates used by RLS and RPCs. |
| Trigger & maintenance functions (7) | `aq_cleanup`, `credits_limit_core`, `prevent_athlete_code_update`, `set_player_code`, `sync_athlete_name_to_players`, `sync_player_name`, `sync_year_batch` | Automatic database invariants (removing sold/unsold players from `auction_queue` via `aq_cleanup`, capping `credits_people` `kind = 'core'` rows at 12 via `credits_limit_core`, preventing `athlete_code` mutation, assigning `player_code`, and syncing athlete names and year batches). Note: exact table trigger attachments are not listed in `LIVE_SCHEMA_SNAPSHOT.md`. |

### 7.4 Storage Buckets

| Bucket Name | Access Level | Used For | Client-Side Validation & Compression |
| --- | --- | --- | --- |
| `fieldr-assets` | Public read, admin write | Approved athlete photos (`players/originals/v2-...`, `players/thumbnails/v2-...`), team logos (`team-logos/`), owner photos (`team-owners/`). | Originals up to 1600px long side (recompressed at 0.86 quality if over 500 KB, max upload 5 MB, JPEG/PNG/WebP); thumbnails 240px width at 0.8 quality; `cacheControl: '31536000'`. Team logos resized to 400px, owner photos to 600px (0.85 JPEG). |
| `registration-pending` | Private (signed URLs for admin review) | Temporary athlete self-registration portraits and thumbnails before approval. | Client enforces portrait orientation (`width <= height`), min 200x250, max input 20 MB, centre-cropped to 1000x1250 (4:5), JPEG `<= 400 KB`, plus 240px thumbnail. SQL `attach_registration_photo` verifies `image/jpeg` and `<= 614400` bytes (600 KB) within 1 hour. |
| `credits` | Public read, admin write | Organiser and contributor photos for the projector Credits scene. | `core` photos resized to 900px, `contributor` photos to 400px (0.85 JPEG). |
| `rules` | Public read, admin write | Tournament rules PDFs shown on `/rules`. | Client checks PDF MIME/extension and `MAX_PDF_BYTES` (20 MB). |
| `handbooks` | Public URL after access-code verification, admin write | Organiser and team owner handbook PDFs unlocked on `/handbook`. | Client checks PDF MIME/extension and `MAX_PDF_BYTES` (20 MB). |

Server-side Supabase bucket file-size limits and MIME restrictions (outside `attach_registration_photo`) are configured in the Supabase dashboard and are `"Not found in code"`.

---

## 8. Supabase Edge Functions

| Function Name | Called From | Purpose |
| --- | --- | --- |
| `manage-owner` | `src/lib/data/teams.ts` (`manageOwnerLogin`) used by `AdminTeams.tsx` | Manages team owner auth accounts for a franchise with three actions: `status` (check if an owner login exists), `set` (create or update an owner login ID and password and link `teams.owner_user_id`), and `remove` (unlink/remove the owner login). |

The server-side TypeScript/Deno source code for `manage-owner` is not stored in this repository (`"Not found in code"`). No `notify-registration` Edge Function is in use by the application; players are not emailed automatically on review and check their status on `/register/status`.

---

## 9. Admin Features, Page by Page

The Admin console (`/admin`) uses a collapsible sidebar (`AdminNav.tsx`) with four sections (`Dashboard`, `LIVE`: `Auction` & `Projector`, `DATA`: `Athletes`, `Teams`, `Seasons`, `SYSTEM`: `Logs`, `Accounts`, `Support`, `Setup`), plus an active season switcher, online-admins presence indicator, Appearance switcher (System / Light / Dark), Sign out, Launch Projector link, and a floating top-right **Confetti** button (`AdminLayout.tsx`, 4-second cooldown, triggers `trigger_confetti`).

| Sidebar Item | Component(s) | What Organisers Can Do |
| --- | --- | --- |
| **Dashboard** | `AdminDashboard.tsx` | View active-season counts (athletes, sold/unsold/available, franchises, total purse) and manage the rest of the season from the quick links. |
| **Auction** | `AdminAuction.tsx`, `SquadAlertsTable.tsx`, `auction/QueueTable.tsx`, `auction/QueueProposalBanner.tsx`, `auction/BidHistoryTable.tsx`, `auction/RecentSalesTable.tsx` | Live auction room: select sport tab, review and accept/reject submitted queue proposals (`QueueProposalBanner`), manage the per-sport player queue (search-add, bulk-add by athlete codes, reorder up/down, remove, clear), bring a player to stage, adjust bid amount using `bid_increments` shortcut buttons or manual entry, place bids for eligible sport teams, clear/undo current bid, secure sale, mark unsold, return stage to idle, monitor **Squad Alerts** (any franchise with 4 or more sold players from one academic year), inspect bid history and recent sales, and undo the last sale. |
| **Projector** | `AdminProjectorControl.tsx` | Control the hall projector (`/projector`): choose Idle Broadcast style (**Classic strip** or **Dot Board**), toggle the **Auction ticker** on live auction screens, choose an optional Summary sport filter (`All sports` default or a single sport via `projector_state.auto_sport`, with live **Update** while Summary is active) and rotation speed (4-20s), send/clear a live text announcement (up to 200 chars), send/clear an ephemeral broadcast photo (never stored in database; local same-browser `BroadcastChannel` up to 100 MB / 60 MP or cloud Realtime broadcast compressed under 180 KB for files `<= 5 MB`), run single or auto-rotating Teams & Purses slideshows, run single or auto-rotating Player Spotlights (filtered by All/Available/Sold/Unsold, 3-120s interval), switch to Summary, Credits (including **Skip rolling** via `skip_credits_roll`), or Holo card scenes, with an Auction Stage Guard warning whenever an auction is live. |
| **Athletes** | `AdminAthletes.tsx`, `AdminPlayers.tsx`, `AdminRegistrationsTab.tsx`, `BulkRegisterPanel.tsx` | Combines the master athlete directory, season player pool, and pending self-registration queue. Add/edit athletes, upload photos, bulk-register athletes into the active season, review/edit/approve/reject self-registrations (approving assigns or links a Player ID and updates the status visible on `/register/status`; rejecting records an optional reason shown to the athlete on `/register/status`), clear approved history or purge rejected/incomplete registrations, and manage season player base points and assignments. No automatic notification is sent on review. (Note: manual team assignment calls `assign_player_to_team`, which is missing from `LIVE_SCHEMA_SNAPSHOT.md`; see Section 19.) |
| **Teams** | `AdminTeams.tsx`, `AdminPurses.tsx` | Combines franchise management and purse management. Create/edit/delete teams, manage up to 4 co-owners per team (`team_co_owners`), upload team logos (400px) and owner photos (600px), set/reset/remove owner login credentials via `manage-owner`, adjust individual purses (`Add`, `Deduct`, `Set`), view per-team purse transaction history, and run **Reset All Purses** for the season. |
| **Seasons** | `AdminSeasons.tsx` | Create a new season, switch the active season, rename or delete a season, export a full JSON season backup, and restore a backup JSON into a brand-new inactive season without overwriting existing data. |
| **Logs** | `AdminLogs.tsx`, `TestResultsCard.tsx` | Browse the active season's live activity feed returned by `admin_activity_log` (bids placed/cleared, sales, sale reversals, and purse transactions), and inspect the **Automated tests** card displaying the latest Vitest build report from `src/generated/testResults.ts` (noting that SQL auction tests are run manually in Supabase). |
| **Accounts** | `AdminAccounts.tsx` | View all accounts (`admin_list_accounts`), inspect active admin sessions (`admin_list_admin_sessions`), sign out other devices for the current admin, and delete `owner` accounts via `admin_delete_account` (admin accounts cannot be deleted here). |
| **Support** | `AdminSupport.tsx` | Add, edit, reorder, and delete public support contact entries (`support_contacts`) displayed on `/support`. |
| **Setup** | `AdminSetup.tsx` + setup cards | Six top-level tabs: **Display** (sub-groups: *Homepage* ticker items/speed/primary icon, *Auction room* bid increments & max squad size, *Effects* confetti fall speed, secured animation preview, projector Holo scene glitter & pulsate controls, *Media* Photo Optimizer), **Registration** (`RegistrationSetupCard`), **Content** (Help, About, Rules Text, and Privacy Policy Markdown editor + `CreditsSetupCard`), **Reels** (`ReelsSetupCard` + `ReelSubmissionsCard`), **Documents** (`RulesSetupCard` + `HandbookSetupCard`), and **Sports** (add, rename, reorder, delete playing roles per sport). |

---

## 10. Auction Flow in Detail

Every live auction rule below is verified directly against the SQL function bodies in `supabase/LIVE_SCHEMA_SNAPSHOT.md`. All six auction RPCs check `is_admin()` first and lock affected rows with `FOR UPDATE` so two admins cannot corrupt purses or double-sell a player.

### 10.1 Bringing a Player to Stage (`auction_bring_to_stage`)

1. Locks the `players` row for `p_player_id`. Raises `'Player not found'` if missing.
2. Checks `coalesce(status, 'available') in ('available', 'unsold')`. Already-sold players cannot be brought to stage (`'Player is not available for auction (status: ...)'`).
3. Marks any existing non-voided rows in `auction_bids` for that player as `voided = true`.
4. Updates (or inserts) `projector_state` for the player's `season_id`:
   - `mode = 'auction'`
   - `player_id = p_player_id`
   - `team_id = null` (no leading team yet)
   - `current_bid = coalesce(base_points, 0)`
   - `updated_at = now()`
5. Does **not** remove the player from `auction_queue`, does **not** change `players.status`, and does **not** touch any team purse.

In the UI (`AdminAuction.tsx`), if another player currently has an active bid on stage, clicking a new player asks for confirmation before replacing the stage.

### 10.2 Placing a Bid (`auction_place_bid`)

1. Looks up `p_team_id` in `teams` (raises `'Team not found'` if missing) and locks `projector_state` for that team's `season_id`.
2. Checks `mode = 'auction'` and `player_id is not null` (`'No player is on stage'`).
3. **Stale check**: If `p_expected_player_id` is supplied and differs from `projector_state.player_id`, raises `'Stale: the player on stage has changed. Refresh and check before retrying.'`.
4. Checks the team's sport matches the staged player's sport (case-insensitive; otherwise raises `'This team plays ..., but the player is in ...'`).
5. **Amount rule**:
   - **Opening bid** (when `projector_state.team_id is null`): `p_amount` must be `>= coalesce(player.base_points, 0)` (`'Opening bid must be at least ...'`).
   - **Subsequent bids** (when a team is already leading): `p_amount` must be strictly `> coalesce(projector_state.current_bid, 0)` (`'Bid must be higher than the current bid of ...'`).
   - **Important**: The SQL function does **not** enforce fixed step sizes from `auction_settings.bid_increments`. Increments in `auction_settings` are UI shortcut buttons only; any valid number meeting the opening or strictly-higher rule is accepted by the database.
6. **Purse check**: `p_amount` must be `<= team.current_purse` (`'Team purse is too low (... available)'`).
7. **Squad-size check**: Reads `max_squad_size` from `auction_settings` for the season. If non-null, counts `players` where `team_id = p_team_id and status = 'sold'`. If the count is `>= max_squad_size`, raises `'Squad is full (... of ... players)'`.
8. Inserts a row into `auction_bids` (`created_by = auth.uid()`) and updates `projector_state` (`team_id = p_team_id`, `current_bid = p_amount`, `updated_at = now()`).
9. Does **not** deduct the team's purse yet; purses only change when the sale is secured.

### 10.3 Clearing the Current Bid (`auction_clear_bid`)

1. Locks `projector_state` for `p_season_id` and checks `mode = 'auction'` and `player_id is not null` (`'No player is on stage'`).
2. **Stale checks**: Verifies both `p_expected_player_id` (`'Stale: the player on stage has changed...'`) and `p_expected_bid` (`'Stale: the bid has changed. Refresh and check before retrying.'`).
3. Marks all non-voided `auction_bids` for the staged player as `voided = true`.
4. Resets `projector_state.team_id = null` and `projector_state.current_bid = coalesce(player.base_points, 0)`, keeping the player on stage in `mode = 'auction'`.

### 10.4 Securing a Sale (`auction_secure`)

1. Locks `projector_state` for `p_season_id`, verifies a player is on stage, runs both stale checks (`p_expected_player_id` and `p_expected_bid`), and verifies `team_id is not null` (`'No bid has been placed yet'`).
2. Locks the `players` row and verifies `status` is `'available'` or `'unsold'` (`'Player is already ...'`).
3. Locks the winning `teams` row and verifies same season (`'Player and team must belong to this season'`) and same sport (`'Team and player sports do not match'`).
4. Re-verifies `current_bid <= team.current_purse` and `max_squad_size` (in case purse or squad changed while bidding was open).
5. Updates `players`: `status = 'sold'`, `team_id = winning team`, `purchase_price = sale price`. (The `aq_cleanup()` trigger function removes sold or unsold players from `auction_queue`.)
6. Deducts `sale price` from `teams.current_purse` and records a `purse_transactions` row (`type = 'purchase'`, `reason = 'Auction: ' || player.name`, `created_by = auth.uid()::text`).
7. Inserts a row into `auction_sales` (`sold_by = auth.uid()`).
8. Updates `projector_state`: `mode = 'sold'`, generates a new `sale_event_id` (`gen_random_uuid()`), sets `sale_player_id`, `sale_team_id`, `sale_price`, and `sale_at = now()`.
9. Returns `{ sale_id, player_id, team_id, price, balance_after }`.

### 10.5 Marking a Player Unsold (`auction_mark_unsold`)

1. Locks `projector_state` for `p_season_id`, checks a player is on stage, and runs both stale checks (`p_expected_player_id` and `p_expected_bid`).
2. Updates `players`: `status = 'unsold'`, `team_id = null`, `purchase_price = null`. (Triggers `aq_cleanup()` queue removal.)
3. Voids all non-voided `auction_bids` for that player.
4. Updates `projector_state`: `mode = 'unsold'`, `team_id = null` (leaving `player_id` and `current_bid` populated so the projector can display the unsold player card).

### 10.6 Undoing the Last Sale (`auction_undo_last_sale`)

1. Locks the single most recent unreversed row in `auction_sales` for `p_season_id` (`reversed_at is null`, ordered by `created_at desc limit 1`). Raises `'There is no sale to undo'` if none exists.
2. Locks the winning `teams` row.
3. Resets the sold `players` row to `status = 'available'`, `team_id = null`, `purchase_price = null`.
4. Refunds `sale.price` to `teams.current_purse` and inserts a `purse_transactions` row (`type = 'refund'`, `reason = 'Sale reversed: ' || player_name`, `created_by = auth.uid()::text`).
5. Marks `auction_sales.reversed_at = now()`.
6. If `projector_state` is currently displaying that exact player in `mode = 'sold'`, resets `projector_state` to `mode = 'idle'` with `player_id = null`, `team_id = null`, `current_bid = null`.
7. Returns `{ player_id, team_id, refunded, balance_after }`.
8. **Important**: Undoing a sale does **not** put the player back into `auction_queue` and does **not** restore previous bids; organisers re-add or bring the player to stage manually if needed.

### 10.7 Returning to Idle (`auctionBackToIdle`)

Clicking **Back to idle** or **Next player** updates `projector_state` to `mode = 'idle'`, clearing `player_id`, `team_id`, and `current_bid` without changing any player status or purse.

---

## 11. Projector

The full-screen hall display lives at `/projector` (`src/pages/public/ProjectorPage.tsx`) and is accessible only to `admin` and `projector` accounts. It has its own light/dark theme toggle (`fieldr-projector-theme` in `localStorage`), a fullscreen toggle, a bottom-right `ConnectionDot`, and a client-side LRU photo cache (up to 40 decoded images, waiting up to 2 seconds to decode an incoming player's photo before swapping cards).

### 11.1 Projector Modes (`PROJECTOR_MODES`)

| Mode | Triggered From | What Shows on the Hall Screen |
| --- | --- | --- |
| `idle` | Default / Back to idle / Projector control | Idle screen showing the tournament brand and any active broadcast message in either **Classic strip** or **Dot Board** (`IdleBoard.tsx`) style. |
| `auction` | Admin Auction (`auction_bring_to_stage`, `auction_place_bid`, `auction_clear_bid`) | Live player photo, code, name, sport, role, academic year, base points, current bid, leading team badge/color, and optional bottom `AuctionTicker`. |
| `sold` | Admin Auction (`auction_secure`) | Animated `SecuredSequence` celebration displaying the winning franchise and final points, triggered once per `sale_event_id`. |
| `unsold` | Admin Auction (`auction_mark_unsold`) | Unsold banner over the staged player card. |
| `roster` / `teams` | Admin Projector Control | Single franchise squad and purse view. |
| `roster_auto` | Admin Projector Control | Auto-rotating slideshow of all franchises for a chosen sport (3-120s interval, `fade`/`slide`/`zoom` transition stored locally). |
| `player` | Admin Projector Control | Single player spotlight looked up by sport and athlete code. |
| `player_auto` | Admin Projector Control | Auto-rotating slideshow of players for a sport filtered by `all`, `available`, `sold`, or `unsold` (3-120s interval). |
| `summary` | Admin Projector Control | Dot-matrix auction summary screen (`SummaryScene.tsx`) rotating stats every 4-20 seconds (default 7s). Uses `projector_state.auto_sport` as an optional sport filter (`null` = all sports). |
| `credits` | Admin Projector Control | Full-screen credits showcase (`CreditsScene.tsx`) displaying `credits_people` (`core` and `contributor` groups). |
| `holo` | Admin Projector Control | Full-screen looping WebGPU holographic card and starfield (`HoloScene`, lazy-loaded on demand), configured via Admin Setup -> Display -> Effects (`holo_glitter`, `holo_pulsate`). |

### 11.2 Overlays and Live Effects

- **Confetti (`ProjectorConfetti.tsx`)**: Triggered by any admin using the floating **Confetti** button (`trigger_confetti` updates `projector_state.confetti_at`). Fall speed is configured in Admin Setup (`confetti_fall_speed`, default `5`).
- **Ephemeral Photo Broadcast (`projectorImage.ts`, `BroadcastImageOverlay.tsx`)**: Admins can project a temporary image (with an optional 80-character caption and duration of 10s, 20s, 30s, 60s, or Until cleared) without saving it to database or storage.
  - **Local route (same browser)**: Probes for a projector tab on `BroadcastChannel` (`fieldr-projector-image-<seasonId>`). If found, sends the original file directly (JPG/PNG/WebP/GIF/AVIF up to 100 MB and 60 megapixels).
  - **Cloud route (separate device)**: For files `<= 5 MB`, compresses the image client-side to max 1280px and `< 180 KB` and sends it over a private Supabase Realtime broadcast channel (`projector_image_<seasonId>`). Files over 5 MB require a local projector tab in the same browser.

---

## 12. Public Site

- **Home (`/`)**: Displays the `Fieldr` hero wordmark with top kicker `LIVE PLAYER AUCTION`, floating sport balls (`HeroBalls`), scrolling `TickerStrip` (from active `carousel_items`), `SportCardsGrid`, a lazy-loaded `AthleteDeck` showcasing registered athletes, `QuickLinks`, and `SiteFooter`.
- **Teams (`/teams` and `/season/:id/teams/:teamId`)**: Lists franchises for each season and sport. Each team page groups its drafted roster by the sport's configured playing roles and lets anyone generate a shareable squad image. Public views hide purse balances.
- **Rosters (`/rosters`, `/rosters/:sport`) and Player Profiles (`/players/:code`)**: Browsable directory of registered athletes per sport and individual athlete cards.
- **Live Results (`/results`)**: Shows overall progress (sold, unsold, remaining), per-sport breakdowns, an auction summary `DotMatrixBoard` (lazy-loaded), and a filterable feed (default filter `sold`, 20 items per page) with an `"Updated M:SS ago"` timer powered by `resultsPoller.ts`.
- **Self-Registration (`/register`) and Status Check (`/register/status`)**: Public form gated by `registration_settings` (`is_open`, `opens_at`, `closes_at`, and organiser `registration_code`). Athletes enter full name, a 5-digit roll number, academic year, one or more sports with playing roles, and a portrait photo (cropped to 4:5), then submit via `submit_athlete_registration`, obtain a `P-0001`-style **Registration code** via `set_registration_receipt`, and finalize the photo via `attach_registration_photo`. The confirmation screen displays the registration code inside `ReferenceCodeWell` with **Copy**, **Copy status link**, and **Check status** buttons. Both the open `/register` header and the closed `/register` screen include a **Check my registration** link to `/register/status`, which stays reachable even when registration is closed. On `/register/status`, athletes look up their entry using their registration code (`P-0042` style) or Player ID (`#0001` style) plus their 5-digit roll number and human check to see their status hero, 3-step tracker, Player ID and profile link (when confirmed), or rejection reason and next-step button (when rejected).
- **Reels (`/reels`, `/reels/register`, `/reels/status`)**: Competition information page, registration form (`/reels/submit` redirects to `/reels/register`), and reference-code status/edit lookup gated by `reel_settings` (`is_visible`, `is_open`, `opens_at`, `closes_at`). Supports solo or team entries (up to `max_team_size`, default 4), per-roll entry caps (`max_per_roll`, default 1), and allowed video hosts (defaults: `instagram.com`, `youtube.com`, `youtu.be`, `drive.google.com`). Both `/reels` and `/reels/register` link to `/reels/status` (`Check my registration`), where entrants verify their reference code (`R-0012`, `r12`, or `12`) and 10-digit lead WhatsApp number to view the status hero, 3-step tracker, `Copy` and `Copy status link` code well, team members table, and edit form (with a sticky mobile Edit button and unsaved-changes guard) while editing is open. Approved entries appear in the public gallery when `show_gallery` is enabled.
- **Rules (`/rules`)**: Lists rules PDFs uploaded in Admin Setup (`rules_documents`) alongside optional Markdown rules text (`rules_page`).
- **Handbooks (`/handbook`)**: Prompts for the shared access code (`handbook_settings.access_code`) and calls `handbook_list(p_code)` to unlock uploaded handbook PDFs (`handbooks`) without exposing the code client-side.
- **Credits (`/credits`)**: Public showcase of core organisers (up to 12) and contributors from `credits_people`, with an **Export as image** button (`shareCreditsImage.ts`).
- **Support (`/support`)**: Public contact directory loaded from `support_contacts` and managed in Admin Support.
- **Help (`/help`), About (`/about`), and Privacy (`/privacy`)**: Markdown pages edited in Admin Setup (`help_page`, `about_page`, and `privacy_page` in `site_settings`). `/privacy` falls back to built-in defaults and includes a button to clear Fieldr browser data (`clearFieldrDeviceData`).

---

## 13. Owner Panel

When a team owner signs in at `/owner-login` (or `/login`) and opens their franchise page (`/season/:id/teams/:teamId`), a **Confidential Franchise Portal / Owner Panel** renders above the public squad roster (`SeasonTeamDetailPage.tsx`). Other visitors and other team owners never see this panel.

What the Owner Panel shows:

- **Live Purse Block**: Purse Remaining, Purse Spent, a visual spend progress bar, Roster Count, a `LIVE` badge, an `"Updated ..."` timestamp (auto-refreshed every 20 seconds), manual **Refresh**, **Share squad** (exports a squad card with spent/remaining stats), and **Sign out**.
- **Squad by Year**: Pill counters for each academic year (`1st`, `2nd`, `3rd`, `Final`) based on the team's drafted squad, highlighting counts over 3.
- **Role Coverage**: Pill counters for each configured playing role in that team's sport so owners can track positional gaps.
- **Acquisition Log**: Newest-first table of players acquired by the franchise showing Player, athlete ID, Points paid, and sale timestamp.

---

## 14. Design System

- **Typography**:
  - Headings: `Syne` (`font-syne`, weights 500, 600, 700, 800).
  - Home hero tagline: uses `Syne` at a lighter weight (`500`).
  - Body text: `DM Sans` (`font-sans`, weights 300, 400, 400 italic, 500, 600, 700).
  - Small labels, codes, and dot-matrix accents: `DotGothic16` and monospace tabular numerals (`tabular-nums`).
  - All three font families are bundled locally via `@fontsource/*` in `src/main.tsx`.
- **Themes**: Supports Light, Dark, and System preference (`fieldr-theme` in `localStorage`) with an inline script in `index.html` that applies the theme before first paint. The Projector stores its own independent theme (`fieldr-projector-theme`).
- **Accessibility & Motion**: Includes a `SkipLink`, semantic ARIA tablists/radiogroups/alerts, focus rings, and `prefers-reduced-motion` / `prefers-reduced-transparency` overrides across CSS and Motion animations.

---

## 15. Startup Configuration Check

At startup, `src/App.tsx` checks `isSupabaseConfigured` (from `src/lib/data/client.ts`). If `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY` is missing, Fieldr stops before mounting the router or auth provider and renders a full-screen card stating:

> **Fieldr is not configured: missing Supabase settings**  
> Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to connect Fieldr to Supabase.

---

## 16. Settings and Configuration

### 16.1 Environment Variables (names only)

| Variable Name | Where Used | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Frontend (`src/lib/data/client.ts`, `.env.example`) | Supabase project API URL for the web app. |
| `VITE_SUPABASE_ANON_KEY` | Frontend (`src/lib/data/client.ts`, `.env.example`) | Public Supabase anon key for browser requests (protected by RLS). |
| `SUPABASE_URL` | GitHub Action (`.github/workflows/keepalive.yml`) | Repository secret used by the scheduled keepalive job. |
| `SUPABASE_ANON_KEY` | GitHub Action (`.github/workflows/keepalive.yml`) | Repository secret used by the scheduled keepalive job. |

### 16.2 `site_settings` Keys

| Key | Edited In | Purpose / Default |
| --- | --- | --- |
| `ticker_speed` | Admin Setup -> Display -> Homepage | Homepage ticker scroll speed multiplier. |
| `primary_icon` | Admin Setup -> Display -> Homepage | Brand emblem animation style (`classic`, `floodlights`, or `flames`). |
| `confetti_fall_speed` | Admin Setup -> Display -> Effects | Projector confetti fall speed (default `5`). |
| `holo_glitter` | Admin Setup -> Display -> Effects | Starfield glitter parameters for the projector Holo scene. |
| `holo_pulsate` | Admin Setup -> Display -> Effects | Loop timing parameters for the projector Holo scene. |
| `projector_idle_style` | Admin Projector Control | JSON object `{ style: 'classic' | 'board', summarySeconds: 4..20 (default 7), ticker: boolean (default false) }`. |
| `help_page` | Admin Setup -> Content | Title and Markdown body for `/help`. |
| `about_page` | Admin Setup -> Content | Title and Markdown body for `/about`. |
| `rules_page` | Admin Setup -> Content | Optional heading and Markdown body displayed on `/rules`. |
| `privacy_page` | Admin Setup -> Content | Title and Markdown body for `/privacy`. |

### 16.3 `auction_settings` Columns (per season)

| Column | Edited In | Purpose / Default |
| --- | --- | --- |
| `bid_increments` | Admin Setup -> Display -> Auction room | Array of quick-increment point buttons shown in Admin Auction (default `{5, 10, 25}`; UI shortcut only, not enforced by SQL). |
| `max_squad_size` | Admin Setup -> Display -> Auction room | Optional hard cap on sold players per team, enforced by `auction_place_bid` and `auction_secure`. |
| `secured_enabled` | Admin Setup -> Display -> Auction room | Enables or disables the full projector `SecuredSequence` celebration on sale (default `true`). |
| `secured_duration_seconds` | Admin Setup -> Display -> Auction room | Total duration of the projector secured celebration in seconds (default `5.6`). |
| `price_countup_seconds` | Admin Setup -> Display -> Auction room | Duration of the price count-up animation during the secured celebration (default `1.8`). |
| `bid_update_ms` | Admin Setup -> Display -> Auction room | Bid animation update duration in milliseconds (default `600`). |
| `catchup_window_seconds` | Admin Setup -> Display -> Auction room | Window in seconds for late-joining projector screens to still play a recent sale animation (default `15`). |

---

## 17. Deployment

- **Hosting (`vercel.json`)**: Deployed as a static Vite SPA on Vercel.
  - SPA rewrite rule: `/((?!assets/|images/).*)` rewrites to `/index.html` (so missing asset/image paths do not return HTML).
  - Cache headers: `/assets/*` cached 1 year (`immutable`); `/images/*` cached 1 day with 7-day `stale-while-revalidate`.
  - Security headers on all responses: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'`, and `Content-Security-Policy-Report-Only` (reports violations without blocking requests).
- **Build pipeline (`package.json`)**: `npm run build` runs `node scripts/generate-test-report.mjs && vite build && node scripts/build-og-pages.mjs`. The test-report script runs Vitest and writes `src/generated/testResults.ts` so the Admin Logs page can show test status (falling back to `status: 'unavailable'` if Vitest cannot run), and `build-og-pages.mjs` generates per-route HTML shells with Open Graph metadata.
- **GitHub Actions (`.github/workflows/`)**:
  - `apply-update.yml`: When an `update.zip` archive is pushed to `main`, extracts `files/` (and applies optional `DELETE.txt`), rejects absolute paths, `..`, `.git`, and `.github`, deletes `update.zip`, and commits `"Apply update.zip"`.
  - `keepalive.yml`: Runs on schedule (`0 6 */2 * *`, every two days at 06:00 UTC) and calls the `keepalive` RPC using `SUPABASE_URL` and `SUPABASE_ANON_KEY` secrets to prevent free-tier database pausing (noted in workflow comments as removable after upgrading to Supabase Pro).

---

## 18. Performance and Quality Work Done

### 18.1 Performance Optimisations Verified in Code

- **Route-level code splitting**: Every page except `HomePage` is lazy-loaded via `lazyWithRetry` (which reloads cleanly if a stale deployment chunk fails to fetch).
- **Deferred navigation menu**: All 17 public pages with the navigation drawer load `NavigationMenu` lazily and prefetch it during browser idle time (`LazyNavigationMenu.tsx`).
- **Direct submodule imports on status pages**: `/register/status` (`PlayerRegistrationStatusPage`) and `/reels/status` (`ReelStatusPage`) import data submodules directly (`src/lib/data/registrations.ts`, `src/lib/data/reels.ts`, `src/lib/data/client.ts`), share a standalone `focusElementById` helper (`src/components/public/focusElement.ts`), and keep `normaliseReelRefCode` in `src/lib/reelFormat.ts` so neither status page pulls the `src/lib/data` barrel chain and `/register/status` never pulls `ReelRegistrationFields`.
- **Early content prefetch & instant Markdown fallback**: `src/lib/pageContent.ts` prefetches `site_settings` pages on initial route load for `/help`, `/about`, `/rules`, and `/privacy` with `localStorage` caching, while `MarkdownLite` renders immediately as the `Suspense` fallback until `MarkdownContent` (`react-markdown`) finishes loading.
- **Self-hosted fonts**: Bundled via `@fontsource/*` with zero third-party font network round-trips.
- **Image compression & long-lived caching**: Player photos are stored as both 240px thumbnails and capped 1600px originals with 1-year cache headers; an Admin **Photo Optimizer** (`PhotoOptimizerCard.tsx`) rebuilds older unoptimized photos.
- **Projector image preloading**: `ProjectorPage` preloads thumbnails in batches (concurrency 4, up to 28 background thumbnails) and maintains a 40-image decoded LRU cache with a 2-second decode gate before swapping player cards.
- **Debounced shared admin realtime**: One hub channel per admin session instead of per-component subscriptions; `/results` polls a version RPC instead of opening spectator websockets.
- **Synchronous action mutexes**: Critical buttons in `AdminAuction`, `AdminProjectorControl`, and `AdminPurses` use `useRef` in-flight locks to block accidental double-clicks.

### 18.2 Automated Unit Tests (`npx vitest run`)

All **28 test files / 326 tests** pass:

| Test File | Tests | What It Covers |
| --- | --- | --- |
| `src/lib/utils.test.ts` | 36 | Points formatting, initials, team color validation, and `validatePdfFile` / `MAX_PDF_BYTES` (20 MB). |
| `src/lib/chess/chess.test.ts` | 35 | Chess move legality, 0x88 AI search engine, clocks, hints, and game-state rules. |
| `src/lib/cube/cube.test.ts` | 34 | Rubik's Cube move engine, scrambling, session averages, and HTML/PDF report builder. |
| `src/components/home/athleteDeckUtils.test.ts` | 26 | Homepage athlete card deck shuffling, filtering, and layout helpers. |
| `src/lib/errors.test.ts` | 20 | Error message normalization and `Stale:` conflict detection. |
| `src/lib/reelFormat.test.ts` | 19 | Reel URL host validation, phone/name normalization, and formatting helpers. |
| `src/lib/playerList.test.ts` | 15 | `/player-list` access-code formatting, row normalization, sorting, and ID extraction. |
| `src/lib/exportSort.test.ts` | 12 | Export table column comparison and empty-value sort ordering. |
| `src/lib/queryCache.test.ts` | 11 | Client-side cache TTL, invalidation, and request deduplication. |
| `src/lib/rosterPaging.test.ts` | 11 | Roster pagination calculations and bounds handling. |
| `src/lib/seoRoutes.test.ts` | 11 | Canonical route metadata and Open Graph route lookups. |
| `src/lib/arcade/arcade.test.ts` | 10 | Unrouted arcade prototype rally/stage rules. |
| `src/lib/game1024/engine.test.ts` | 9 | 1024 sliding-tile merge engine and win/loss detection. |
| `src/lib/status/statusHealth.test.ts` | 9 | `/status` uptime aggregation and bucket health status calculation. |
| `src/components/home/heroViewport.test.ts` | 8 | Home hero viewport scaling across desktop, tablet, and phone sizes and browser zoom levels. |
| `src/lib/campus/campus.test.ts` | 8 | Unrouted Campus Dash rigged character asset binding, slimming, garments, camera, and controls. |
| `src/lib/csv.test.ts` | 7 | CSV field escaping and export formatting. |
| `src/lib/queueProposalFormat.test.ts` | 7 | Queue proposal validation and formatting helpers. |
| `src/lib/shareCreditsLayout.test.ts` | 7 | Shareable credits card layout calculations. |
| `src/lib/data/registrations.test.ts` | 5 | Registration roll-number validation, reel reference code normalization, and player lookup code normalization. |
| `src/components/projector/SummaryScene.test.ts` | 4 | Projector Summary Dot Board stats filtering (all sports vs single sport). |
| `src/components/ui/FitText.test.ts` | 4 | Dynamic single-line fit-text sizing helpers. |
| `src/lib/auctionCancelled.test.ts` | 4 | Auction cancellation gate and flag helpers. |
| `src/lib/academicYears.test.ts` | 3 | Academic year label formatting. |
| `src/lib/data/reels.test.ts` | 3 | Reel data normalization and validation helpers. |
| `src/lib/data/rosterSort.test.ts` | 3 | Roster sort option normalization and comparison helpers. |
| `src/lib/data/support.test.ts` | 3 | Support contact normalization and ordering helpers. |
| `src/lib/creditsGroups.test.ts` | 2 | Grouping and splitting credits people into core and contributor sections. |

Database SQL tests for the auction functions are not in the Vitest suite and are run manually in Supabase (noted in `TestResultsCard.tsx`).

---

## 19. Known Limits

- **Missing SQL RPC (`assign_player_to_team`)**: `src/lib/data/players.ts` (called by `AdminPlayers.tsx`) invokes `supabase.rpc('assign_player_to_team', ...)`, but `assign_player_to_team` is not present among the 51 functions in `supabase/LIVE_SCHEMA_SNAPSHOT.md`. (`unassign_player_from_team` is present.) Manual assignment outside the live auction room will fail unless that function is added to Supabase.
- **Unrouted prototype pages (`ArcadePage`, `CampusPage`)**: `src/pages/ArcadePage.tsx` (with 3 pre-existing `StageIcon.{coin,bat,ball}` TypeScript errors) and `src/pages/CampusPage.tsx` (`~11 MB` of GLTF/GLB assets in `public/models/campus/`) exist in the repo with tests, but are not routed in `src/App.tsx` (tracked in `docs/CLEANUP_REPORT.md` findings `D6` and `D7`).
- **Unused database table (`owner_shortlist`)**: The `owner_shortlist` table and its RLS policies exist in Supabase, but no front-end UI reads or writes it.
- **Legacy `seasons.is_rehearsal` column**: The `seasons.is_rehearsal` column still exists in the live Supabase database, though rehearsal mode has been removed from the app UI.
- **Dirty indicator on Admin Setup -> Display -> Effects**: `displayGroupDirty.effects` in `AdminSetup.tsx` only tracks `isConfettiSpeedDirty`; unsaved edits inside `AdminHoloGlitterCard` or `AdminHoloPulsateCard` do not trigger the tab's unsaved-changes dot.
- **Ephemeral projector images over 5 MB**: Cloud broadcast to a projector on a different device is capped at 5 MB input (compressed under 180 KB). Larger images (up to 100 MB / 60 MP) work only when the projector tab is open in the same browser (`BroadcastChannel`).
- **CSP is report-only**: `vercel.json` sends `Content-Security-Policy-Report-Only`, which logs violations without enforcing them.
- **Database metadata outside the repo**: Foreign keys, indexes, CHECK constraints, view SQL bodies, trigger bindings, storage bucket server limits, and the `manage-owner` Edge Function source are maintained directly in Supabase (`"Not found in code"`).
- **Auction undo scope**: `auction_undo_last_sale` reverses only the single most recent unreversed sale for a season; it does not restore bid history or re-insert the player into `auction_queue`.

---

## 20. Operating Procedures (source notes for the handbooks)

These procedures translate the verified code and database behaviour into step-by-step source notes for the upcoming **Organiser Handbook** and **Team Owner Handbook**. Any policy choice that lives outside the app is marked `"To be confirmed by organisers"`.

### (a) Setting up a new season

1. Sign in at `/login` with an `admin` account and open **Seasons** in the sidebar.
2. Create the tournament season and switch it to **Active** (only one season is active at a time).
3. Open **Setup -> Sports** to verify the sports list and each sport's ordered playing roles (renaming a role updates existing players via `rename_sport_role`).
4. Open **Setup -> Display -> Auction room** to configure `bid_increments` (quick-add buttons) and optional `max_squad_size` (enforced by SQL during bidding and securing).
5. *To be confirmed by organisers*: Exact naming convention for seasons, official `bid_increments` values, and whether a `max_squad_size` cap applies to each sport.

### (b) Opening, reviewing, approving/rejecting, and closing athlete self-registration

1. Ensure the tournament season is active.
2. Open **Setup -> Registration** (`RegistrationSetupCard`):
   - Set an organiser **Registration Code** (`registration_code`).
   - Optionally set **Opens at** and **Closes at** timestamps.
   - Toggle registration **Open** and save.
3. Share the `/register` link and the organiser registration code with students. Athletes must submit:
   - Full name, a 5-digit roll number, academic year, one or more sport + playing role entries, the organiser code, and a **portrait** photo (`width <= height`, at least 200x250, under 20 MB; automatically centre-cropped to 4:5 and compressed under 400 KB).
4. Review incoming submissions under **Athletes -> Registrations** (`AdminRegistrationsTab`):
   - Preview the cropped portrait (loaded via signed URL from `registration-pending`).
   - Use **Approve** (single or bulk select for entries with uploaded photos) or **Edit & Approve** to correct name, roll number, academic year, sports/roles, or photo replacement before approval. Approval copies the photo into `fieldr-assets`, creates or links the `athletes` record, assigns a sequential `athlete_code` (Player ID), and inserts `players` rows for the active season.
   - Use **Reject** with a clear reason for invalid or duplicate entries; that reason is displayed verbatim to the athlete on `/register/status`.
5. **Communicating status updates (no automatic notifications)**: Fieldr does **not** send automatic email or WhatsApp notifications when a registration is approved or rejected. Organisers should share the `/register/status` link and tell athletes to check back there using their registration code (or Player ID once confirmed) and 5-digit roll number.
   - **What players see on `/register/status` in each status**:
     - *Pending*: Status chip `Pending` ("Registration received"), 3-step tracker highlighting **Under review**, their registration code well (`Copy` and `Copy status link`), and a read-only summary of their submitted sports and roles.
     - *Confirmed (Approved)*: Status chip `Confirmed` ("Registration confirmed"), all 3 tracker steps marked complete with the review timestamp, a highlighted **Player ID** card (`#0001`) with a **View player profile** button, their registration code well, and their sports/roles summary.
     - *Rejected*: Status chip `Rejected` ("Registration not approved"), tracker ending on **Rejected** with the review timestamp, the organiser's rejection reason (when provided), and either a **Register again** button (if registration is still open) or a **Contact the organizers** link to `/support` (if registration is closed).
   - **Helping a player who lost their registration code**:
     - If the registration has already been **approved**, the player does not need their `P-` registration code — they can look up their status using their **Player ID** (`#0001` from `/rosters` or `/players`) plus their 5-digit roll number.
     - If the registration is still **pending** or **rejected** (or the receipt call failed during submission), there is no self-service code recovery. Ask the player for their name and 5-digit roll number, look up their row in **Athletes -> Registrations** (Pending or History tab), and tell them their status or review the entry directly.
   - **What to tell a rejected player**:
     - Direct them to `/register/status` to read the rejection reason (for example, landscape/blurry photo or wrong sport/role selection).
     - If registration is still open, tell them to tap **Register again** on `/register/status` (or open `/register`) and submit a corrected entry.
     - If registration is closed, direct them to `/support` to ask organisers whether a late correction or manual entry in **Athletes** is allowed.
6. Close registration in **Setup -> Registration** by toggling it off (or letting `closes_at` pass). Note that `/register/status` stays accessible even after registration closes.
7. Clean up old records using the **Clear** menu: **Clear approved history** (`clear_registration_history`), **Purge rejected & incomplete** (`purge_registrations`), or delete individual reviewed entries.
8. *To be confirmed by organisers*: Registration open/close dates, how the registration code is distributed to students, photo dress-code or clarity standards, default base points per athlete/role, and whether late manual additions or re-submissions after close are allowed.

### (b-2) Checking registration status (Player and Reel Team guide)

Fieldr does not send automatic notifications when entries are reviewed, so participants should save their confirmation code and check back online.

1. **Athlete registration status (`/register/status`)**:
   - After submitting `/register`, copy your **Registration code** (`P-0042` style) using **Copy** or save a bookmark with **Copy status link** (which pre-fills your code).
   - Open `/register/status` (also linked from **Check my registration** on `/register`, even when registration is closed).
   - Enter your registration code (`P-0042` style) or, once confirmed, your Player ID (`#0001` style), plus the 5-digit roll number you used when registering (digits only; not saved on your device).
   - Complete the quick human check and tap **Check registration** to view your status hero, 3-step tracker, Player ID and profile link (if confirmed), or rejection reason and next steps (if rejected).
2. **Reel competition registration status (`/reels/status`)**:
   - After submitting `/reels/register`, copy your **Reference code** (`R-0012` style) or use **Copy status link**.
   - Open `/reels/status` (linked from **Check my registration** on `/reels` and `/reels/register`).
   - Enter your reference code (`R-0012`, `r12`, and `12` all work) and the 10-digit team lead WhatsApp number used when registering (without `+91`; not saved on your device).
   - Complete the quick human check and tap **Check registration** to view your status hero, 3-step tracker, lead details, and team members table.
   - While editing is still open, tap **Edit registration** (also pinned at the bottom of the screen on phones) to update your details; the page warns you before discarding unsaved edits.

### (c) Creating franchises, funding purses, and managing owner accounts

1. Open **Teams** in the sidebar.
2. Create each franchise with its name, short code, sport, team color, optional logo (resized to 400px), owner name, and optional owner photo (resized to 600px).
3. In the **Purses & Balances** section (`AdminPurses`), either click **Reset All Purses** to initialize every franchise in the active season to the same starting points, or use per-team **Add**, **Deduct**, and **Set** controls (each change writes a `purse_transactions` entry with an optional reason).
4. To create or reset a franchise owner's login:
   - Open the team's owner login controls in **Teams** (calls the `manage-owner` Edge Function with `action: 'set'`, a login ID, and a password).
   - Share the `/owner-login` link and credentials privately with that team owner.
   - Use `action: 'remove'` in **Teams** or delete the owner account in **Accounts** (`AdminAccounts`) to revoke access. (Admin accounts cannot be deleted from **Accounts**.)
5. *To be confirmed by organisers*: Starting purse per sport, whether mid-auction purse adjustments are allowed, password distribution and handover process for owners, and when owner logins should be revoked after the tournament.

### (d) Running the live auction room and hall projector

1. **Before doors open**:
   - On the hall display computer, sign in at `/login` with a `projector` (or `admin`) account, open `/projector`, choose dark or light projector theme, and click fullscreen. Confirm the bottom-right `ConnectionDot` is green.
   - On the operator laptop(s), sign in at `/login` with an `admin` account. Verify no disconnect warning appears in `ConnectionBanner` and check online admins in the sidebar.
   - Open **Projector** (`AdminProjectorControl`), choose **Classic strip** or **Dot Board** idle style, set whether the live **Auction ticker** should appear, and test a welcome broadcast message (up to 200 chars) or idle photo overlay.
2. **Building the queue**:
   - Open **Auction** (`AdminAuction`) and pick the sport tab.
   - Add players one by one via search or paste comma-separated athlete codes into bulk-add (`queue_add_by_codes`). Reorder with up/down arrows as needed.
3. **Running each lot**:
   - Click a queued player to bring them to stage (`auction_bring_to_stage`). The projector switches automatically to the live `auction` scene and the bid box pre-fills with `base_points`.
   - Record each bid by checking/adjusting the bid amount (via increment buttons or typing a custom number) and clicking the bidding franchise (`auction_place_bid`). The database blocks wrong-sport teams, bids below minimum, teams with insufficient purse, and teams at `max_squad_size`.
   - If a bid was clicked by mistake, click **Clear bid** (`auction_clear_bid`) to void bids for the current lot and return to `base_points`.
   - When bidding closes with a winner, click **Secure** and confirm (`auction_secure`). The projector plays the `SecuredSequence`, deducts the purse, marks the player `sold`, and removes them from the queue.
   - If nobody bids, click **Unsold** and confirm (`auction_mark_unsold`). The player becomes `unsold` (eligible to be queued again later) and leaves the queue.
   - Click **Next player** or **Back to idle** when ready, or click the next queued player directly.
4. **Handling mistakes or multi-admin conflicts**:
   - If two admins act at once, the database rejects the slower action with a `Stale:` error; the UI closes the dialog, shows a warning toast, and refreshes live state. Re-check the stage before retrying.
   - If the most recent sale was secured in error, click **Undo last sale** (`auction_undo_last_sale`). This refunds the purse, resets the player to `available`, and clears the sold screen if still shown. Re-queue or re-stage the player manually if they need to be auctioned again.
5. **During breaks**:
   - Use **Projector** to run **Teams & Purses** slideshows, **Player Spotlight** slideshows, **Summary** dot-matrix stats, **Credits**, or an ephemeral photo overlay. (An **Auction Stage Guard** banner warns you if an auction is still on stage.)
   - Use the top-right **Confetti** button in the Admin shell for celebration moments (4-second cooldown).
6. *To be confirmed by organisers*: Who acts as auctioneer vs primary operator vs backup operator, gavel/countdown callout procedure (the app does not auto-sell on a timer), policy for re-auctioning unsold players, and break schedule for projector slideshows.

### (e) Using the Owner Panel during the auction (Team Owner Handbook source)

1. Open `/owner-login` on a phone, tablet, or laptop and sign in with the login ID and password issued by the organisers.
2. Fieldr opens your franchise page (`/season/:id/teams/:teamId`) with the **Owner Panel** at the top. (If you are sent to `/teams`, tap your team card.)
3. Watch **Purse Remaining**, **Purse Spent**, and **Roster Count** update automatically (refreshed every 20 seconds). Use **Refresh** if your mobile network momentarily drops.
4. Check **Squad by Year** to monitor your academic-year distribution (counts over 3 are highlighted) and **Role Coverage** to track how many players you have bought in each playing role.
5. Review the **Acquisition Log** for a newest-first record of every player bought, their athlete ID, points paid, and sale time.
6. Tap **Share squad** at any time to generate a shareable squad summary card (with spent and remaining purse). Tap **Sign out** when finished on a shared device.
7. *To be confirmed by organisers*: Whether owners may share their login across co-owners, official paddle/bidding rules in the hall, and whether any minimum role or year quotas are enforced by tournament rules (Fieldr displays year and role counts only and does not block bids by role or year).

### (f) Publishing rules PDFs and access-coded handbooks

1. **Public Rules (`/rules`)**:
   - Open **Setup -> Documents** (`RulesSetupCard`).
   - Upload a PDF (`<= 20 MB`) with a title. It is stored in the `rules` bucket (`rules_documents`) and appears on `/rules`.
2. **Access-coded Handbooks (`/handbook`)**:
   - Open **Setup -> Documents** (`HandbookSetupCard`).
   - Set the shared handbook **access code** (`handbook_settings.access_code`) and upload one or more handbook PDFs (`<= 20 MB`, stored in the `handbooks` bucket and `handbooks` table).
   - Distribute `/handbook` and the access code to authorised recipients. Anyone entering the matching code unlocks the uploaded handbook PDFs via `handbook_list`.
3. *To be confirmed by organisers*: Who prepares and approves the PDFs, what access code is chosen, who receives it, and how often handbooks are updated.

### (g) Running the Reel competition

1. Open **Setup -> Reels** (`ReelsSetupCard`):
   - Fill in title, tagline, theme, rules/eligibility/instructions Markdown, prizes, judging criteria, key dates, FAQs, categories, allowed video hosts, `max_per_roll`, and `max_team_size`.
    - Toggle **Visible** so `/reels` is viewable, and toggle **Open** (plus optional `opens_at` / `closes_at`) to accept registrations at `/reels/register` (with status and edit lookup at `/reels/status`).
2. Review submitted entries in **Setup -> Reels** (`ReelSubmissionsCard`), verify the link and roll numbers, add admin notes if needed, and approve or reject entries.
3. Toggle **Show gallery** when ready to display approved entries publicly on `/reels` (`get_public_reel_gallery`).
4. *To be confirmed by organisers*: Theme, judging panel and rubric weights, prize details, submission deadlines, and whether the public gallery opens before or after winners are announced.

### (h) Managing public site content, credits, and media optimization

1. **Homepage ticker & brand icon**: Open **Setup -> Display -> Homepage** to add, edit, reorder, or toggle `carousel_items`, adjust `ticker_speed`, and select `primary_icon` (`classic`, `floodlights`, or `flames`).
2. **Help, About, Rules Text, & Privacy Policy pages**: Open **Setup -> Content**, pick the page, edit the Markdown with live preview, and save.
3. **Credits (`/credits` & Projector Credits)**: Open **Setup -> Content** (`CreditsSetupCard`) to add organisers (`core`, maximum 12 enforced by `MAX_CORE_PEOPLE` / `credits_limit_core`, resized to 900px) and `contributor` members (resized to 400px). People appear on `/credits` (with export-as-image) and in the Projector **Credits** scene (which supports **Skip rolling** via `skip_credits_roll`).
4. **Photo Optimizer**: Open **Setup -> Display -> Media** (`PhotoOptimizerCard`) if older player photos were imported without thumbnails or 1600px optimization; run the optimizer to rebuild them in `fieldr-assets` with long-lived cache headers.
5. *To be confirmed by organisers*: Who owns homepage ticker copy, Help/About/Privacy text, and the final list of names/roles for Credits.

### (i) Backups, logs, automated tests, and admin session hygiene

1. **Season backups**: Before and after major milestones (after approving registrations, before auction start, and after auction completion), open **Seasons** and download a full JSON season backup (`seasonBackup.ts`, schema version 1, max 25 MB on restore).
   - What a backup includes: `season`, `auction_settings`, `teams` (excluding auth secrets/passwords), `athletes`, `players`, `purse_transactions`, `auction_queue`, `auction_bids`, and `auction_sales` (`restore_season_backup`).
   - What a backup does **not** include: `sports` definitions, Supabase Auth user accounts/passwords, storage bucket binary files (it stores URLs/paths only), self-registration rows, reel submissions, handbooks, or rules PDFs.
   - Restoring a backup always creates a **new inactive season**; it never overwrites the live season.
2. **Monitoring logs & test health**: Open **Logs** (`/admin/logs`) to review the active season's activity log (`admin_activity_log`: bids placed/cleared, sales, sale reversals, and purse transactions) and confirm the **Automated tests** card shows the latest build's Vitest pass count (326 tests across 28 files once regenerated by a standard production build). Remember that SQL auction tests are run manually in Supabase.
3. **Admin session hygiene**: Open **Accounts** (`AdminAccounts`) before auction day to verify who holds `admin` or `projector` roles, review active admin sessions, and sign out any stale devices.
4. *To be confirmed by organisers*: Backup storage location (for example, shared organiser drive), backup schedule during auction day, and who is authorised to hold `admin` credentials.

---

## 21. Glossary

- **Active season**: The single tournament season currently live across Admin, Projector, and public pages.
- **Athlete vs Player**: An **athlete** (`athletes`) is a person in the master directory with a permanent numeric `athlete_code`. A **player** (`players`) is that athlete's entry for a specific season and sport, with `base_points`, `status`, and optional winning team.
- **Base points**: Minimum opening bid required to start bidding on a player.
- **Bid increments**: Quick-add point buttons configured in `auction_settings.bid_increments` to speed up operator entry; not enforced as fixed steps by SQL.
- **BroadcastChannel**: A browser API used to send temporary projector images (up to 100 MB) directly between an Admin tab and a Projector tab in the same browser without uploading to the cloud.
- **Dot Board**: The canvas-based dot-matrix display (`DotMatrixBoard.tsx`) used for the projector's Dot Board idle style, auction ticker, summary screen, and public `/results` banner.
- **Edge Function (`manage-owner`)**: A server-side Supabase function called by Admin Teams to create, check, reset, or remove team owner login accounts.
- **Owner Panel**: The private franchise dashboard shown at the top of `/season/:id/teams/:teamId` only to that franchise's signed-in owner.
- **Player ID**: The permanent 4-digit numeric athlete code (`#0001` style, stored as `athletes.athlete_code`) assigned when an athlete is approved or created. Used on `/players/:code`, `/rosters`, the auction room, and as an alternative lookup key on `/register/status` once approved.
- **Purse**: A franchise's available points budget (`teams.current_purse`), tracked by an audit ledger in `purse_transactions`.
- **Reference code**: The `R-0012`-style confirmation code issued to a reel competition entry on `/reels/register`. Used with the team lead's 10-digit WhatsApp number on `/reels/status` (short forms like `r12` and `12` are normalised automatically).
- **Registration code**: The `P-0042`-style receipt code generated by `set_registration_receipt` (`registrations.reg_code`) when an athlete submits `/register`. Used with the athlete's 5-digit roll number on `/register/status` to check pending, confirmed, or rejected status.
- **RLS (Row-Level Security)**: PostgreSQL security rules on Supabase tables that enforce what public visitors, owners, projector screens, and admins can read or write.
- **RPC**: A PostgreSQL function on Supabase called directly from the app to perform validated, atomic multi-step updates (such as securing a sale).
- **Secured / Sold**: Finalising the winning bid for a staged player via `auction_secure`, which marks the player `sold`, deducts the team's purse, logs the sale, and plays the projector celebration.
- **Stage Guard**: Warning banner and confirmation dialog in Admin Projector Control when switching projector scenes while an auction is active on stage.
- **Stale error**: A database rejection whose message starts with `Stale:`, raised when another admin changed the player or bid on stage before your click completed.
- **Status tracker**: The shared 3-step visual progress indicator (`RegistrationStatusTracker.tsx`) used on both `/register/status` and `/reels/status` showing **Registered**, **Under review**, and **Confirmed** (or **Rejected**) with timestamps.

---

## 22. Cleanup and Optimization Audits

### Follow-Up Audit Summary (18 Dec 2026)

Comprehensive code-health pass executed sequentially across Phase 1 (read-only baseline), Phase 2 (report sync), Phase 3 (safe dead-code removal only), Phase 4 (System Map sync), and Phase 5 (reference documentation sync). Full metrics, line-level evidence, completed file lists, and open Questions for Decision are maintained in the **Follow-Up Audit, 18 Dec 2026** section of `docs/CLEANUP_REPORT.md`.

- **Baseline -> After (Phase 3):** `tsc --noEmit` stays at 3 pre-existing errors in untouched unrouted `ArcadePage.tsx` (0 new errors); `npx eslint src` improved from **1 error, 7 warnings** to **0 errors, 5 warnings**; `npx vitest run` passes **28 files / 326 tests**; `npx vite build` produces `dist/` (`19 MB`, `dist/index.html` `214 KB`); `npx knip` unused exports/types/duplicates dropped from `51 / 21 / 1` to `20 / 8 / 0` (remaining items belong only to unrouted prototypes `D6`/`D7`/`D8`, plus `getCanonicalUrl` used dynamically by `scripts/build-og-pages.mjs`).
- **Safe cleanups applied:** Deleted unimported `src/components/home/AnimatedCounter.tsx` (**D2**) and unreferenced `public/assets/aistudio/Fieldr_System_Map__1__3d5867b0.html` (**D5**); removed unused `DAY_SECONDS` in `src/lib/status/statusHealth.ts` (**D1**); removed duplicate `Skeleton` alias in `src/components/ui/Skeleton.tsx` (**D3**); removed 4 dead internal symbols (`MOTION_DURATION`, `MOTION_SPRING`, `FACE_LETTER_BY_INDEX`, `SyncRequestPayload`) and unexported internal-only symbols across 20 modules (**D4**); resolved 2 zero-risk `react-hooks/exhaustive-deps` warnings in `ProjectorPage.tsx` and `AdminAuction.tsx` (**C10**).

### 22.0 Audit Summary (11 Dec 2026)

Four-part cumulative pass covering status-page copy refinements, safe unused-export cleanup, bundle/chunk optimization on the two status pages, and handbook reference updates (zero database, Edge Function, workflow, dependency, or layout changes).

#### Baseline vs After

| Check | Before (11 Dec 2026) | After (11 Dec 2026) |
| --- | --- | --- |
| `npx tsc --noEmit` | 0 errors | 0 errors |
| `npx eslint src` | 0 errors, 10 warnings | 0 errors, 7 warnings (3 zero-risk hook warnings resolved) |
| `npx vitest run` | 13 files, 145 tests passed | 13 files, 147 tests passed (+2 normalisation edge-case tests) |
| `npx vite build` | Passed (4.36s, `dist/` 6.2 MB) | Passed (4.26s, `dist/` 6.2 MB) |
| `npx knip --no-progress` | 20 unused exports, 12 unused exported types, 1 duplicate export, 1 known false-positive devDep (`@typescript/typescript6`) | 0 unused exports, 0 unused exported types, 0 duplicate exports, 1 known false-positive devDep (`@typescript/typescript6`) |
| `npx depcheck` | 0 unused runtime deps (2 known false-positive devDeps: `@typescript/typescript6`, `tailwindcss`) | Unchanged |

#### Chunk & Optimization Measurements

- **Entry bundle (`index-*.js`)**: `257.98 kB` (gzip `64.06 kB`) -> `257.97 kB` (gzip `64.10 kB`). Confirmed `/register/status` (`PlayerRegistrationStatusPage`, `17.23 kB` / `4.70 kB` gzip) and shared status components (`RegistrationStatusTracker` chunk `7.31 kB` / `2.17 kB` gzip, `ReferenceCodeWell` `6.19 kB` / `2.02 kB` gzip) stay lazy-loaded and add 0 bytes to the entry chunk.
- **Decoupled `/register/status` from `ReelRegistrationFields` and `src/lib/data` barrel**: Extracted `focusElementById` into `src/components/public/focusElement.ts` (`0.31 kB`) and switched `PlayerRegistrationStatusPage.tsx` to direct submodule imports (`src/lib/data/client.ts`, `src/lib/data/registrations.ts`). Removed the `ReelRegistrationFields` chunk (`25.32 kB`) and the `data` barrel chain (`~67 kB` across `data`, `auction`, `athletes`, `site`, `credits`, `support`, `coOwners`, `rules`) from `/register/status` route loads (~92 kB less raw JS loaded on `/register/status`).
- **Decoupled `/reels/status` from `registrations` and `src/lib/data` barrel**: Moved `normaliseReelRefCode` into `src/lib/reelFormat.ts` and switched `ReelStatusPage.tsx` to direct imports from `src/lib/data/reels.ts` and `src/lib/reelFormat.ts`. Removed the `registrations` chunk (`15.87 kB`) and unrelated `data` barrel modules from `/reels/status` route loads (loading only `reels-*.js`, `12.87 kB`, directly).
- **Direct imports in `AdminRegistrationsTab.tsx`**: Switched from `src/lib/data` barrel to direct `src/lib/data/client.ts` and `src/lib/data/registrations.ts` imports.
- **Confirmed no email notification code remains**: Verified `notify-registration` and `admin_get_registration_contacts` have zero code references; `set_registration_receipt` remains internal in `src/lib/data/registrations.ts` with `p_email: null` and `p_notify_consent: false` solely to obtain `reg_code`.
- **Safe cleanup follow-up batch (11 Dec 2026)**:
  - Exported `SPORT_ORDER` from `src/lib/sports.ts` and removed duplicates in `TeamsPage.tsx`, `ResultsPage.tsx`, and `AdminTeams.tsx`.
  - Replaced wildcard admin selects on `players` in `src/lib/data/players.ts` with an explicit `PLAYER_COLUMNS` constant (including `playing_role_2`) alongside the unchanged `athletes(...)` join.
  - Consolidated the two 1-second timers on `/results` (`UpdatedAgoText` and `ResultLedgerRow` `soldTickTimer`) into `src/hooks/useVisibleSecondTick.ts` (pauses while hidden).
  - Memoised derived/sorted/grouped lists in `TeamsPage.tsx` and `SeasonTeamDetailPage.tsx` without altering `useEffect` dependencies.
  - Switched `MarkdownContent` in `ContentPage.tsx` and `RulesPage.tsx` from raw `React.lazy` to `lazyWithRetry`, matching `App.tsx`.

---

## 22.1–22.3 Earlier Cleanup and Optimization Audit (8 Dec 2026)

Full read-only repository audit followed by strictly guarded SAFE fixes only (zero behaviour, visual, database, dependency, or exported-signature changes).

### 22.1 SAFE Changes Applied

- `public/images/icons/icon-192.png`: Deleted unreferenced 37 KB legacy PWA icon after full-repo verification (0 code/HTML/config references).
- `public/images/icons/icon-512.png`: Deleted unreferenced 173 KB legacy PWA icon after full-repo verification (0 code/HTML/config references).
- `src/pages/public/ReelRegisterPage.tsx`: Tracked the copy-reference `setTimeout` in a ref and cleared it on repeat clicks and component unmount.
- `src/pages/public/ReelStatusPage.tsx`: Tracked the copy-reference `setTimeout` in a ref and cleared it on repeat clicks and component unmount.
- `src/components/home/AthleteDeck.tsx`: Tracked focus `requestAnimationFrame` and drag-reset `setTimeout` handles and cancelled/cleared them on reschedule and unmount.
- `src/components/layout/FooterMark.tsx`: Added explicit `width={size}` and `height={size}` attributes to the two fixed-size `.fmk-fire` `<img>` elements.
- `src/pages/admin/AdminProjectorControl.tsx`: Added `decoding="async"` to the selected broadcast preview `<img>` element.
- `docs/PROJECT_REFERENCE.md`: Corrected stale page/module/test/route/header documentation and appended this dated audit section.
- `docs/CLEANUP_REPORT.md`: Updated inaccurate entries for `B3` (`icon-180.png` / deleted PWA icons) and `C9` (`reels.ts` explicit columns).
- `README.md`: Updated the project structure tree to reflect current public/admin pages, components, and data modules.
- `src/pages/public/HomePage.tsx` (8 Dec 2026): Wrapped `getPublicPlayerSportRows(resolvedSeason.id)` in `try/catch`, logging via `logError` and falling back to an empty array on failure.
- `src/pages/public/ReelsPage.tsx` (8 Dec 2026): Guarded gallery `item.reel_url` links to allow only trimmed `http://` or `https://` URLs and omit the anchor otherwise.
- `src/pages/public/SupportPage.tsx` (8 Dec 2026): Deduplicated `window` focus and `document` visibilitychange refetches within a 1s window while preserving unmount cleanup.

### 22.2 NEEDS APPROVAL

| File | Issue | Risk | Suggested Fix | Effort |
| --- | --- | --- | --- | --- |
| `src/pages/public/ProjectorPage.tsx`, `src/components/projector/AuctionTicker.tsx`, `src/components/projector/SummaryScene.tsx` | Overlapping `usePublicResults()` poller + 30s `site_settings` poller + 5 separate Realtime channels on `/projector` while `ProjectorPage` already receives live `players` and `teams`. | Medium (live hall display sync) | Pass live `players`/`teams` into `AuctionTicker` and `SummaryScene` and multiplex the 4 `postgres_changes` subscriptions onto 1 channel. | Medium-Large |
| `vite.config.ts` (`inlineEntryCss`) | Inlines ~169 KB compiled CSS into uncached `dist/index.html` (~171 KB) while also emitting `dist/assets/index-*.css`, inflating every cold HTML load on `/`, `/help`, `/about`. | Medium (changes cold first-paint waterfall and cache behaviour) | Remove `inlineEntryCss` or restrict inlining to critical above-the-fold styles so `index.html` stays small and `index-*.css` is cached for 1 year. | Small |
| `public/images/about.jpg`, `help.jpg`, `desktop.jpg`, `mobile.jpg` *(Historical — removed prior to 18 Dec)* | Were flagged as four unreferenced JPEGs (~1.35 MB total); already deleted from `public/images/`. | — | Verified removed on 18 Dec 2026 (`A6` closed in `docs/CLEANUP_REPORT.md`). | — |
| `src/pages/admin/AdminPage.tsx` | Passes full 6-table `onRefresh={loadAllData}` to `AdminSeasons`, `AdminTeams`, `AdminPurses`, `AdminAthletes`, `AdminPlayers`, `AdminProjectorControl`, and `AdminSetup`. | Medium (admin state freshness across tabs) | Pass slice-specific refresh callbacks (`refreshTeamsOnly`, `refreshPlayersOnly`, `refreshSeasonsOnly`) where full reloads are unnecessary. | Medium |
| `src/pages/admin/AdminSetup.tsx` | Realtime subscription on `site_settings` unconditionally calls `loadSettings()`, which can overwrite unsaved local Markdown edits; file is a ~2,900-line monolith re-rendering on keystrokes/slider ticks. | Medium (editing workflow and state isolation) | Guard `loadSettings()` against dirty content fields (or prompt before overwriting) and split setup tab sections into memoised child components. | Medium-Large |
| 6 pages with 7 ESLint `react-hooks/exhaustive-deps` warnings (`AdminAuction`, `AdminSetup`, `PlayerProfilePage`, `ProjectorPage`, `SeasonTeamDetailPage` x2, `TeamsPage`) | Missing hook dependencies on async fetch callbacks/state guards (`AdminProjectorControl` `safeTeams` and `ProjectorPage` `broadcastStripEase` warnings were resolved 11 Dec 2026). | Low-Medium (hook dependency changes can alter effect cadence) | Stabilize callbacks (`useCallback` / ref patterns) to reach 0 ESLint warnings without triggering refetch loops. | Small-Medium |
| `src/lib/data/support.ts` (line 201), `src/lib/data/coOwners.ts` (line 126) | Sequential `for`-loop updates execute N round-trips one by one when reordering support contacts or saving up to 4 co-owners. | Low-Medium (partial failure semantics) | Batch concurrent updates with `Promise.all` (or atomic backend operation if later approved). | Small |
| 9 components using `prefers-reduced-motion` | `prefers-reduced-motion` `matchMedia` listener boilerplate duplicated across ~9 components (`SPORT_ORDER` duplication was resolved 11 Dec 2026 via `src/lib/sports.ts`). | Low (refactor touches multiple files) | Extract a shared `usePrefersReducedMotion()` hook. | Small-Medium |
| `src/main.tsx` (lines 21-75) | `cleanupLegacyServiceWorkers()` still executes on first visit for returning devices after PWA removal. | Low | Decide whether enough time has elapsed since PWA removal to delete the legacy unregister routine. | Small |
| `vercel.json` | `Content-Security-Policy-Report-Only` logs CSP violations without enforcing them. | Medium (enforcing CSP can block third-party/storage URLs if incomplete) | Audit production CSP reports and promote to enforcing `Content-Security-Policy` once clean. | Small |
| `src/lib/data/players.ts` (line 670) | Calls `assign_player_to_team` RPC, which is absent from `LIVE_SCHEMA_SNAPSHOT.md`. | Medium (manual player assignment path) | Verify existence in live Supabase project or hide/guard manual assignment if deprecated. | Small |
| `src/lib/data/players.ts`, `src/components/roster/RosterPlayerCard.tsx`, `src/components/common/MarkdownLite.tsx`, `src/pages/admin/AdminTeams.tsx`, `src/pages/public/HomePage.tsx`, `src/hooks/useAdminRealtime.tsx` | 8 non-null assertions (`!`) and 1 `as unknown as PublicPlayer` cast. | Low (defensive runtime safety) | Replace non-null assertions with explicit guards and narrow types cleanly. | Small |
| ~93 exported symbols across `src/` | Exported types, interfaces, functions, and constants have zero external imports (used only inside their defining files); left intact per file-signature guardrail. | Low | Strip unused `export` keywords in a dedicated API-surface cleanup pass once approved. | Small |
| `src/pages/public/ProjectorPage.tsx`, `src/components/public/DotMatrixBoard.tsx` | Large lazy-loaded modules (~2,770 and ~3,900 lines). | High (live broadcast canvas & scene timing) | Keep intact unless projector frame drops or maintenance friction justify splitting. | Large |

### 22.3 INFO Notes

- **Dependency audit (read-only)**: All 16 runtime dependencies in `package.json` are actively imported and used (`vgpu` powers the lazy projector `holo` scene). Note that `@number-flow/react` is not present in `package.json` (already absent before this audit). `@typescript/typescript6` (loaded dynamically by `eslint.config.js`) and `tailwindcss` (loaded via `@tailwindcss/vite`) are active devDependencies.
- **Static code hygiene**: Zero unused source files, zero unused local variables/imports/parameters (`tsc --noEmit --noUnusedLocals --noUnusedParameters` passes with 0 errors), zero `TODO`/`FIXME`/`HACK` markers, zero commented-out code blocks, and zero `console.log` statements in `src/` (only intentional `console.error` in `src/lib/logger.ts` and `src/components/layout/ErrorBoundary.tsx`; `scripts/generate-test-report.mjs` uses `console.log` intentionally for build CLI status). Only 1 `eslint-disable` / `any` exists (`src/lib/lazyWithRetry.ts:88-89` generic `ComponentType<any>`).
- **Security hygiene (read-only)**: Zero hardcoded Supabase URLs, keys, JWTs, or old project IDs in the repo; environment variables are accessed strictly via `import.meta.env`. Zero `service_role` usage on the client. Zero `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval`, or `new Function`. `MarkdownContent` disables `img` elements and relies on `react-markdown` default URL sanitization; `MarkdownLite` blocks unsafe link schemes (`https?://`, `mailto:`, `/`, `#` only).
- **Render-blocking check on `/`, `/help`, `/about`**:
  - Fonts (`@fontsource/dm-sans`, `@fontsource/syne`, `@fontsource/dotgothic16`) are self-hosted with zero external Google Fonts blocking requests.
  - `HomePage` stays in the entry bundle for immediate paint, lazy-loads `AthleteDeck` and `LazyNavigationMenu`, and defers athlete deck data fetches via `requestIdleCallback`.
  - `/help` and `/about` (`ContentPage`) prefetch content early via `src/lib/pageContent.ts` with `localStorage` caching and render `MarkdownLite` immediately while `MarkdownContent` (`react-markdown`) lazy-loads.
  - The main remaining cold-load overhead on `/`, `/help`, and `/about` is `inlineEntryCss` (~169 KB CSS embedded into uncached `dist/index.html`, listed under NEEDS APPROVAL).
- **Test & lint baseline**: TypeScript (`npx tsc --noEmit`) passes with 0 errors; ESLint passes with 0 errors and 7 pre-existing `react-hooks/exhaustive-deps` warnings; Vitest passes all 13 test files / 147 tests.
