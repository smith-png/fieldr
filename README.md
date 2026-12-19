# Fieldr

Fieldr is a multi-sport tournament, live player auction, and venue broadcast platform built for DRGMC Amravati covering Cricket, Futsal, and Volleyball. It manages seasonal tournament operations end to end—from athlete self-registration and public status lookups to franchise purses, atomic live auction bidding, a synchronized full-screen hall projector, public rosters and live results, access-coded handbooks, organizer credits, and a reel competition.

## Live Site

https://fieldr-auction.vercel.app

## Features by Audience

### Public

- **Home (`/`)**: Switchable Classic and Loop hero layouts (`HomeLoopLayout`), animated Fieldr wordmark, scrolling announcement ticker, interactive athlete card deck, sport breakdown cards, and quick links.
- **Teams & Squads (`/teams`, `/season/:id/teams/:teamId`)**: Active-season franchise directory by sport, individual squad rosters grouped by playing role, co-owner details, and client-side downloadable squad share cards.
- **Rosters & Athlete Profiles (`/rosters`, `/rosters/:sport`, `/players/:code`)**: Searchable and role-filterable sport rosters with scouting modals and permanent athlete profile pages looked up by athlete code.
- **Live Results (`/results`)**: Auto-polled live auction overview, spending stats, dot-matrix board, searchable sold/unsold/remaining feed, and downloadable results share cards.
- **Athlete Registration & Status (`/register`, `/register/status`)**: Time-windowed and code-gated athlete self-registration with client-side 4:5 portrait cropping/compression and human verification, issuing a `P-`-style registration code for online status tracking at `/register/status` (no automatic email notifications).
- **Reel Competition (`/reels`, `/reels/register`, `/reels/status`)**: Competition rules, prizes, judging criteria, FAQs, public approved gallery, solo/team registration, and entrant status lookup and editing by reference code (`R-` style) and lead WhatsApp number.
- **Rules, Handbook, Info & Status (`/rules`, `/handbook`, `/help`, `/about`, `/credits`, `/support`, `/privacy`, `/status`, `/system-map`)**: Published rules PDFs, access-code gated handbook PDFs, Markdown info pages, organizer credits with shareable image export, support contact directory, live uptime/latency status page powered by `/api/status`, and an unlisted interactive architecture diagram (`/system-map`).

### Team Owners

- **Owner Sign-In (`/owner-login`)**: Dedicated login accepting a plain owner login ID (converted to `<id>@owners.fieldr.app`) or email address plus password, redirecting signed-in owners to `/teams`.
- **Owner Panel (inside `/season/:id/teams/:teamId`)**: Private franchise dashboard visible only to the linked team's signed-in owner, displaying live purse remaining, purse spent, roster count, squad breakdown by academic year, role coverage, newest-first acquisition log (auto-refreshed every 20 seconds), and shareable squad card export.

### Admins

- **Dashboard & Seasons (`/admin`)**: Active-season metrics, season creation/renaming/deletion, active season switching, and full JSON season backup export and non-destructive restore into a new inactive season.
- **Live Auction Room**: Per-sport player queue (search-add, bulk-add by athlete codes, reorder, remove, clear), staging, configurable bid increment shortcuts, bid placement with stale-state conflict guards, clear bid, undo last bid, secure sale, mark unsold, undo last sale, squad year-concentration alerts (`SquadAlertsTable`), bid history, and recent sales.
- **Projector Remote**: Live control of projector idle style (Classic strip or Dot Board), auction ticker toggle, summary rotation speed, live text broadcast messages, ephemeral photo overlays (same-browser `BroadcastChannel` or cloud Supabase Realtime), single and auto-rotating teams/player slideshows, Summary, Credits (with skip-rolling trigger), and WebGPU Holo scenes, guarded when a live auction is on stage.
- **Athletes, Players & Registrations**: Master athlete registry, bulk season registration, player pool and base-point editing, pending self-registration review (approve/reject with optional reason), and registration cleanup.
- **Teams, Co-Owners & Purses**: Franchise CRUD, up to 4 co-owners per team, logo and owner portrait uploads, team owner login management via the `manage-owner` Edge Function, per-team purse transactions (`Add`, `Deduct`, `Set`), purse history, and season-wide purse reset.
- **Logs, Accounts, Support & Setup (`/admin/logs`, `/admin/support`, Setup tab)**: Active-season activity log (`admin_activity_log`), build-time Vitest report card (`TestResultsCard`), account and active admin session management (with owner-only deletion), public support directory management, and a 6-tab Setup console covering Display (homepage layout/ticker/icon, auction rules, confetti & Holo effects, Photo Optimizer), Registration settings, Markdown Content & Credits, Reels settings & submissions, Rules/Handbook PDFs, and Sport playing roles.

### Projector

- **Full-Screen Hall Display (`/projector`)**: Role-gated display (`admin` or `projector`) synchronized in real time to `projector_state` with light/dark projector theme toggle, fullscreen mode, and a subtle corner connection health dot (`ConnectionDot`).
- **Supported Scenes (`PROJECTOR_MODES`)**: `idle` (Classic strip or Dot Board + live broadcast banner), `auction` (live lot with animated bid counter and optional `AuctionTicker`), `sold` (`SecuredSequence` reveal), `unsold`, `teams` (teams & purses view), `roster` / `roster_auto` (single or auto-rotating team squad slideshows), `player` / `player_auto` (single or auto-rotating player spotlight slideshows filtered by status), `summary` (`SummaryScene` dot-matrix stats), `credits` (`CreditsScene` rolling/static organizer showcase), and `holo` (lazy-loaded WebGPU/WGSL `HoloScene`), plus floating `ProjectorConfetti` bursts and `BroadcastImageOverlay` ephemeral photos.

## Roles and Access

| Role | How They Sign In | What They Can Access |
| --- | --- | --- |
| Public (signed out) | No sign-in required | All public pages (`/`, `/teams`, `/season/:id/teams/:teamId` public view, `/rosters`, `/rosters/:sport`, `/players/:code`, `/results`, `/register`, `/register/status`, `/reels`, `/reels/register`, `/reels/status`, `/rules`, `/handbook` with access code, `/help`, `/about`, `/credits`, `/support`, `/privacy`, `/status`, `/system-map`). Read-only access to public views and public RPCs. |
| `owner` | `/owner-login` using login ID (`<id>@owners.fieldr.app`) or email and password (also accepted on `/login`) | All public pages plus the confidential Owner Panel inside their own franchise's `/season/:id/teams/:teamId` page (`owner_team_overview`). Cannot access `/admin` or `/projector`. |
| `projector` | `/login` using email and password | Public pages plus `/projector` (read-only live hall display). Cannot access `/admin` or run auction mutations. |
| `admin` | `/login` using email and password | Full access to `/admin`, `/admin/logs`, `/admin/support`, `/projector`, all admin RPCs/tables/buckets, and team owner login management via `manage-owner`. |

## Tech Stack

| Layer | Technology | Version (`package.json`) |
| --- | --- | --- |
| UI Framework | React & React DOM | `^19.0.1` |
| Language | TypeScript | `^7.0.2` (`@typescript/typescript6` `^6.0.2` for ESLint) |
| Build Tool | Vite & `@vitejs/plugin-react` | `^8.3.0` / `^6.1.1` |
| Styling | Tailwind CSS v4 & `@tailwindcss/vite` | `^4.3.3` |
| Routing | React Router DOM | `^7.18.5` |
| Animation | Motion (`motion/react`, `LazyMotion`) | `^12.23.24` |
| Icons | Phosphor Icons (`@phosphor-icons/react`) | `^2.1.10` |
| Notifications | Sonner | `^2.0.8` |
| Self-Hosted Fonts | `@fontsource/dm-sans`, `@fontsource/syne`, `@fontsource/dotgothic16` | `^5.3.0`, `^5.3.0`, `^5.3.1` |
| Markdown | `react-markdown`, `remark-gfm`, `remark-breaks` | `^10.1.0`, `^4.0.1`, `^4.0.0` |
| WebGPU Scene | `vgpu` (WGSL shader for projector `holo` scene) | `^0.6.0` |
| Backend Platform | Supabase (`@supabase/supabase-js`: Auth, Postgres, Realtime, Storage, `manage-owner` Edge Function) | `^2.119.0` |
| Hosting & Analytics | Vercel (static SPA + `/api/status` serverless route) & `@vercel/analytics` | `^2.0.1` |
| Testing & Linting | Vitest, ESLint, `typescript-eslint`, `eslint-plugin-react-hooks` | `^5.1.2`, `^10.16.0`, `^8.74.0`, `^7.1.1` |

## Project Structure

```text
fieldr/
├── api/
│   └── status.ts                     # Vercel GET /api/status proxy for public uptime/latency data
├── .github/
│   └── workflows/
│       ├── apply-update.yml          # Applies root update.zip (files/ & DELETE.txt) and commits to main
│       └── keepalive.yml             # Scheduled ping to Supabase keepalive RPC every 2 days
├── docs/
│   ├── PROJECT_REFERENCE.md          # Full domain, workflow, and live schema reference
│   └── CLEANUP_REPORT.md             # Code health audit and optimization record
├── public/
│   ├── favicon.ico / robots.txt      # Favicon and crawler rules (disallows admin/owner/projector/login)
│   └── images/                       # Brand flame assets and icons (16, 32, 180)
├── scripts/
│   └── generate-test-report.mjs      # Runs Vitest during build and writes src/generated/testResults.ts
├── supabase/
│   ├── LIVE_SCHEMA_SNAPSHOT.md       # Historical read-only DB snapshot (30 Nov 2026); live DB is ahead
│   ├── migration_credits_cap_12.sql  # Reference SQL note for core credits cap
│   ├── migration_credits_skip.sql    # Reference SQL note for skipping projector credits roll
│   └── reel_registration_v2.sql      # Reference SQL note for reel registration v2 RPCs
├── src/
│   ├── main.tsx                      # Entry point, self-hosted Fontsource imports, legacy SW cleanup, prefetch
│   ├── App.tsx                       # All routes, Supabase config guard, RouteGuard, lazy loading, ErrorBoundary
│   ├── index.css                     # Tailwind v4 entry, light/dark CSS tokens, glass utilities, motion rules
│   ├── generated/
│   │   └── testResults.ts            # Build-generated Vitest report displayed in Admin Logs
│   ├── pages/
│   │   ├── public/                   # 22 public, owner, projector, and unlisted pages (Home, Teams, Results,
│   │   │                             # Register, PlayerRegistrationStatus, Reels, ReelRegister, ReelStatus,
│   │   │                             # Rosters, RosterSport, PlayerProfile, SeasonTeamDetail, Rules, Handbook,
│   │   │                             # Content, Credits, Support, Status, SystemMap, Login, OwnerLogin, Projector)
│   │   └── admin/                    # 14 admin console views (AdminPage, AdminLayout, Dashboard, Auction,
│   │                                 # ProjectorControl, Athletes, Players, Teams, Purses, Seasons, Logs,
│   │                                 # Accounts, Support, Setup)
│   ├── components/
│   │   ├── AnimatedNumber.tsx / SwapText.tsx / SuccessCheck.tsx  # Shared motion micro-interaction components
│   │   ├── admin/                    # AdminNav, setup cards, AdminRegistrationsTab, BulkRegisterPanel,
│   │   │                             # SquadAlertsTable, TestResultsCard, Holo cards, auction/* tables
│   │   ├── common/                   # MarkdownContent (lazy react-markdown) & MarkdownLite (instant fallback)
│   │   ├── credits/                  # CreditsSection shared display
│   │   ├── home/                     # Classic & Loop hero layouts, HeroBalls, SportArt, AthleteDeck, TickerStrip, QuickLinks
│   │   ├── layout/                   # HeaderBar, NavigationMenu, SiteFooter, RouteGuard, ErrorBoundary, ConnectionBanner/Dot
│   │   ├── projector/                # IdleBoard, AuctionTicker, SecuredSequence, SummaryScene, CreditsScene, Confetti, Overlay
│   │   ├── public/                   # DotMatrixBoard, HumanCheck, ReelRegistrationFields, shared registration status UI, results/*
│   │   ├── roster/                   # RosterPlayerCard, RosterScoutModal, PhotoPlaceholder
│   │   └── ui/                       # Button, Checkbox, ActionMenu, Dialog, Skeleton, EmptyState, ErrorState, FitText, Toast
│   ├── features/
│   │   └── holo/                     # Lazy-loaded WebGPU/WGSL projector Holo scene, glitter & pulsate settings
│   ├── hooks/                        # useAdminRealtime, useAutoSlideshow, useBodyScrollLock, useConnectionStatus,
│   │                                 # useDocumentTitle, useMotionOk, useShake, useVisibleSecondTick
│   ├── lib/
│   │   ├── data/                     # Modular Supabase data layer (client, auth, auction, athletes, coOwners, credits,
│   │   │                             # logs, players, projector, projectorImage, purses, reels, registrations, rules,
│   │   │                             # seasons, site, storage, support, teams, types)
│   │   ├── status/                   # statusApi.ts, statusHealth.ts, statusTypes.ts for /status
│   │   ├── AuthContext.tsx / ToastContext.tsx / theme.tsx / motionTokens.ts
│   │   ├── queryCache.ts / publicCache.ts / pageContent.ts / resultsPoller.ts / registrationStatusStore.ts
│   │   ├── imageCompression.ts / seasonBackup.ts / sports.ts / errors.ts / lazyWithRetry.ts / logger.ts
│   │   └── shareCanvasUtils.ts / shareSquadImage.ts / shareResultsImage.ts / shareCreditsImage.ts / shareCreditsLayout.ts
│   └── types/                        # Shared TypeScript domain interfaces
├── index.html                        # SPA HTML entry with anti-flash theme init script
├── package.json                      # Dependencies and npm/bun scripts
├── bun.lock                          # Bun lockfile
├── vite.config.ts                    # Vite 8 config, Tailwind, WGSL plugin, entry CSS inlining, Rolldown chunking
├── vitest.config.ts                  # Vitest 5 test configuration (src/**/*.test.ts)
├── eslint.config.js                  # ESLint 10 flat config with @typescript/typescript6 resolver shim
├── tsconfig.json                     # TypeScript 7 compiler config
├── vercel.json                       # Vercel SPA rewrites (preserving /api/*) and security/cache headers
└── .env.example                      # Template for required client environment variables
```

## Data and Realtime Flow

All Supabase access is isolated in `src/lib/data/` using a single client configured in `src/lib/data/client.ts`.

- **Admin mutations to Postgres**: Live auction actions (`auction_bring_to_stage`, `auction_place_bid`, `auction_clear_bid`, `auction_undo_last_bid`, `auction_secure`, `auction_mark_unsold`, `auction_undo_last_sale`), queue actions, purse changes, and projector commands run as row-locked PostgreSQL RPCs with `Stale:` conflict checks so concurrent operators cannot overwrite each other.
- **Admin to Admin sync**: `AdminPage` mounts `AdminRealtimeProvider` (`src/hooks/useAdminRealtime.tsx`), which shares one debounced Supabase Realtime hub across admin tabs, mirrors changes across same-browser tabs (`src/lib/adminRealtime.ts`), and tracks online operators via Supabase Presence.
- **Admin to Projector**: `ProjectorPage` subscribes to `projector_state`, `players`, `teams`, and `auction_settings` over Supabase Realtime so stage transitions, bids, sales, confetti bursts, and credits skips appear immediately in the hall. Ephemeral broadcast photos (`src/lib/data/projectorImage.ts`) are never written to the database—they travel over local `BroadcastChannel` when Admin and Projector share a browser (up to 100 MB) or over a private Supabase Realtime broadcast channel (compressed under 180 KB) across separate devices.
- **Public pages and `/results` polling**: Public pages read from safe Postgres views (`public_players`, `public_teams`, `public_squads`, `public_results`) and cache responses in `src/lib/queryCache.ts` and `src/lib/publicCache.ts` (with hover/focus route prefetching). Rather than holding an open Realtime WebSocket per spectator, `/results` uses `src/lib/resultsPoller.ts` to poll the lightweight `get_public_results_version()` RPC and only re-fetches `public_results` when the version changes.
- **Owner Panel**: Signed-in team owners call `owner_team_overview()` directly from `SeasonTeamDetailPage` on a 20-second refresh cadence with manual refresh support.
- **System Status**: `/status` fetches `/api/status` (`api/status.ts`), a Vercel serverless proxy that queries the public cron-job.org status API server-side and caches responses at the CDN (`s-maxage=60, stale-while-revalidate=300`).

## Environment Variables

Configure client variables in `.env` (for local development) and in Vercel project settings (for production). Use only the Supabase publishable/anon key on the client—never expose a `service_role` key in browser code or `VITE_*` variables.

| Variable | Scope | Required | Purpose |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | Client (Vite / Vercel) | Yes | Base URL of the Supabase project used by `src/lib/data/client.ts` and `index.html` preconnect hints. |
| `VITE_SUPABASE_ANON_KEY` | Client (Vite / Vercel) | Yes | Public anon/publishable API key for Supabase Auth, PostgREST, Realtime, and Storage. |
| `CRONJOB_STATUS_DOMAIN` | Server (`api/status.ts`, Vercel) | Optional | Overrides the public cron-job.org status page domain queried by `/api/status`. |
| `CRONJOB_STATUS_API_URL` | Server (`api/status.ts`, Vercel) | Optional | Overrides the upstream cron-job.org API endpoint queried by `/api/status`. |
| `SUPABASE_URL` | GitHub Actions secret | Workflow (`keepalive.yml`) | Supabase project URL used by the scheduled keep-alive workflow. |
| `SUPABASE_ANON_KEY` | GitHub Actions secret | Workflow (`keepalive.yml`) | Supabase anon/publishable key sent to `/rest/v1/rpc/keepalive` by `keepalive.yml`. |
| `VERCEL_GIT_COMMIT_SHA` / `GITHUB_SHA` | CI / Build (`scripts/generate-test-report.mjs`) | Automatic | Optional commit SHA stamped onto `src/generated/testResults.ts` during builds. |

## Local Setup and Scripts

### Prerequisites

- **Bun** (lockfile is `bun.lock`) or **Node.js 22+** (Vite 8 and Vitest 5 require Node 20.19+ / 22.12+).
- Access to an existing configured Supabase project.

### Install and Run

```bash
# Install dependencies
bun install
# or: npm install

# Copy environment template and fill in your Supabase URL and anon key
cp .env.example .env

# Start development server on http://localhost:3000
bun run dev
# or: npm run dev
```

### Scripts (`package.json`)

| Command | Script | What It Does |
| --- | --- | --- |
| `bun run dev` / `npm run dev` | `vite --port=3000 --host=0.0.0.0` | Starts the local Vite development server on port 3000. |
| `bun run build` / `npm run build` | `node scripts/generate-test-report.mjs && vite build` | Generates `src/generated/testResults.ts` from Vitest, then builds `dist/`. |
| `bun run preview` / `npm run preview` | `vite preview` | Serves the production `dist/` bundle locally. |
| `bun run lint` / `npm run lint` | `tsc --noEmit` | Runs full TypeScript 7 type checking. |
| `bun run lint:eslint` / `npm run lint:eslint` | `eslint src` | Runs ESLint 10 across `src/`. |
| `bun run test` / `npm test` | `vitest run` | Runs the Vitest unit test suite once. |
| `bun run og:icons` / `npm run og:icons` | `node scripts/generate-og-icons.mjs` | Regenerates `public/images/og/*.png` social card icons on demand. |

## Database Notes

- The files in `/supabase` (`LIVE_SCHEMA_SNAPSHOT.md`, `migration_credits_cap_12.sql`, `migration_credits_skip.sql`, `reel_registration_v2.sql`) are **reference snapshots only**.
- The live Supabase database is ahead of `/supabase` (for example, post-snapshot registration receipt/status lookup objects and `auction_undo_last_bid`).
- **Do not run the files in `/supabase` to initialize or reset a database.** All new database schema, RLS policy, and RPC changes are applied manually in the Supabase SQL Editor.
- The `manage-owner` Supabase Edge Function is deployed directly in Supabase; its server-side source is not stored in this repository.

## Deployment

- **Production hosting**: Vercel deploys automatically from the `main` branch (`vercel.json` serves the static SPA with rewrites that preserve `/assets/*`, `/images/*`, and `/api/*`, plus security headers and 1-year immutable asset caching).
- **Zip-based update flow (`.github/workflows/apply-update.yml`)**: Pushing an `update.zip` archive to the repository root on `main` triggers this workflow. The zip must contain a `files/` directory mirroring repository paths to add or overwrite and/or a `DELETE.txt` file listing paths to remove (unsafe paths like `.git`, `.github`, absolute paths, and `..` are rejected). The workflow applies the changes, deletes `update.zip`, and commits back to `main`, which triggers the standard Vercel deployment.
- **Database keep-alive (`.github/workflows/keepalive.yml`)**: Runs on a schedule (`0 6 */2 * *`, every 2 days at 06:00 UTC) and via manual `workflow_dispatch`, posting to `/rest/v1/rpc/keepalive` so a free-tier Supabase project does not pause from inactivity.
- **Rollback**: Open the Vercel project dashboard, select the last known good deployment, and click **Promote to Production**.

## Testing and Quality

- **Type checking**: `npm run lint` (`tsc --noEmit`).
- **Linting**: `npm run lint:eslint` (`eslint src`, using `eslint.config.js` with `@typescript/typescript6` shimmed for `typescript-eslint` while builds run on TypeScript 7).
- **Unit tests**: `npm test` (`vitest run`) currently runs **26 test files with 308 passing tests** covering utilities, errors, query cache, academic years, reel formatting, registration/reel/support data helpers, status health calculations, FitText, credits grouping/layout, home hero/deck logic, `/player-list`, Summary scene sport filtering, and `/1024`, `/cube`, `/chess` engines. During `npm run build`, `scripts/generate-test-report.mjs` writes the JSON run summary to `src/generated/testResults.ts` for display on `/admin/logs` (never failing the build if unavailable).
- **SQL auction tests**: Database-level auction concurrency and RLS tests are not stored in this repository and are run manually in the Supabase SQL Editor.

## Documentation Index

- [`docs/PROJECT_REFERENCE.md`](docs/PROJECT_REFERENCE.md): Plain-language domain reference covering routes, roles, data flow, live schema, auction rules, admin workflows, and glossary.
- [`docs/CLEANUP_REPORT.md`](docs/CLEANUP_REPORT.md): Code health check-up, dead-code removal log, bundle measurements, and optimization audit history.
- [`supabase/LIVE_SCHEMA_SNAPSHOT.md`](supabase/LIVE_SCHEMA_SNAPSHOT.md): Historical read-only database schema, RLS, and function snapshot (reference only; live DB is ahead).

## Copyright & License

**Copyright © 2026 Smit Narendra Bhute. All Rights Reserved.**

This repository is published publicly for viewing and portfolio reference only. It is **not** open-source software.

- **Ownership:** All original source code, system architecture, database schemas, UI designs, documentation, and custom assets are the copyrighted intellectual property of **Smit Narendra Bhute**. Portions of the codebase were developed with AI coding assistance and curated, integrated, and authored by the copyright holder.
- **Restrictions:** Viewing and forking on GitHub are permitted solely under GitHub's Terms of Service. Copying, modifying, deploying, redistributing, or using any protected part of this codebase without prior written permission from the copyright holder is prohibited.
- **Third-Party Software:** Underlying packages and dependencies remain subject to their respective open-source licenses.

See the `LICENCE` file for full terms.
