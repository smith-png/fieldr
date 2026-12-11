# Fieldr Code Health Check-Up & Cleanup Report

> **Audit Date:** 5 Dec 2026 *(Last updated: 11 Dec 2026)*  
> **Scope:** Full static audit, safe dead-code cleanup, and documentation sync of the Fieldr repository (`React 19 + Vite 8 + TypeScript 7 + Supabase`).  
> **Constraints honoured:** Live database is authoritative (no `/supabase/*.sql`, `LIVE_SCHEMA_SNAPSHOT.md`, RPC names, env var names, or DB column names touched); `manage-owner` Edge Function, `.github/workflows`, lockfiles, and `src/generated/testResults.ts` untouched; no behaviour, styling, or layout changes; uncertain items left untouched under **Questions for Decision**.

---

## 1. Read-Only Baseline Checks (Original vs Current)

| Check | Command | Before (5 Dec 2026) | Current (11 Dec 2026) | Exit |
| --- | --- | --- | --- | :---: |
| TypeScript | `npx tsc --noEmit` | 0 errors | **0 errors** | 0 |
| ESLint | `npx eslint src` | 0 errors, 10 warnings (all `react-hooks/exhaustive-deps`) | **0 errors, 7 warnings** (all `react-hooks/exhaustive-deps`, see **C10**) | 0 |
| Unit Tests | `npx vitest run` | 8 test files, 100 tests passed (2.69s) | **13 test files, 147 tests passed** | 0 |
| Production Build | `npx vite build` *(run directly, not `npm run build`, so `src/generated/testResults.ts` is not overwritten)* | Built in 5.79s; `dist/` = 5.7 MB; `dist/index.html` = 172 KB; `dist/assets/index-*.css` = 169 KB | **Built in 3.93s**; `dist/` = 6.2 MB | 0 |
| Unused Code Scan | `npx --yes knip --no-progress` | 0 unused files; 1 false-positive devDep (`@typescript/typescript6`); **65 unused exports, 33 unused exported types**, 0 duplicate exports | 0 unused files; 1 false-positive devDep (`@typescript/typescript6`); **0 unused exports, 0 unused exported types, 0 duplicate exports** | 1* |
| Dependency Scan | `npx --yes depcheck` | 0 unused runtime deps; 2 false-positive devDeps (`@typescript/typescript6` loaded dynamically by `eslint.config.js`; `tailwindcss` loaded via `@tailwindcss/vite` & `@import "tailwindcss"`) | **0 unused runtime deps**; same 2 false-positive devDeps (`vgpu` verified live in `src/features/holo/`) | 1* |

*\*Exit code 1 reflects only the known false-positive `devDependencies` (`@typescript/typescript6` and `tailwindcss`); zero real unused code or runtime dependencies remain.*

### Unit Test Suite Breakdown (`npx vitest run` — 13 files, 147 tests)
- `src/lib/utils.test.ts` (36)
- `src/components/home/athleteDeckUtils.test.ts` (26)
- `src/lib/errors.test.ts` (20)
- `src/lib/reelFormat.test.ts` (19)
- `src/lib/queryCache.test.ts` (11)
- `src/components/home/heroViewport.test.ts` (8)
- `src/lib/shareCreditsLayout.test.ts` (7)
- `src/lib/data/registrations.test.ts` (5)
- `src/components/ui/FitText.test.ts` (4)
- `src/lib/academicYears.test.ts` (3)
- `src/lib/data/reels.test.ts` (3)
- `src/lib/data/support.test.ts` (3)
- `src/lib/creditsGroups.test.ts` (2)

### Production Build Chunk Sizes (`npx vite build` — Post-Cleanup)

| Output Asset | Raw Size | Gzip Size | Notes |
| --- | ---: | ---: | --- |
| `vendor-react-*.js` | 470.32 kB | 143.07 kB | React, ReactDOM, React Router |
| `index-*.js` | 247.54 kB | 61.26 kB | Entry shell + eager `HomePage` + shared lib |
| `holo-*.js` | 232.70 kB | 72.17 kB | Lazy projector `holo` scene (`vgpu` WebGPU/WGSL) |
| `vendor-supabase-*.js` | 216.00 kB | 55.68 kB | `@supabase/supabase-js` |
| `MarkdownContent-*.js` | 198.65 kB | 58.09 kB | Lazy `react-markdown` + `remark-gfm` + `remark-breaks` |
| `dist/index.html` *(inlined CSS)* | **171 KB** | — | Contains full `index-*.css` (169 KB) inlined by `inlineEntryCss` plugin (**C5**); `dist/assets/index-*.css` is also emitted |
| `react-*.js` (`motion/react`) | 123.37 kB | 40.51 kB | Lazy Motion chunk |
| `ProjectorPage-*.js` | 108.75 kB | 24.14 kB | Lazy `/projector` |
| `AdminSetup-*.js` | 90.65 kB | 17.90 kB | Lazy Admin Setup tab (Holo cards already lazy-loaded; 2,939 lines, see **C13**) |
| `AdminProjectorControl-*.js` | 84.64 kB | 17.81 kB | Lazy Admin Projector tab |
| `AdminAuction-*.js` | 75.78 kB | 14.63 kB | Lazy Admin Auction tab (1,709 lines + `SquadAlertsTable` + `auction/*` tables) |
| `AdminAthletes-*.js` | 74.15 kB | 14.95 kB | Lazy Admin Athletes tab |
| `AdminPage-*.js` | 73.37 kB | 19.26 kB | Lazy `/admin` shell |
| `ResultsPage-*.js` | 73.14 kB | 14.59 kB | Lazy `/results` |
| `DotMatrixBoard-*.js` | 49.23 kB | 15.40 kB | Lazy dot-matrix renderer |
| `SeasonTeamDetailPage-*.js` | 48.86 kB | 9.96 kB | Lazy team detail + Owner Panel |
| `AthleteDeck-*.js` | 45.45 kB | 11.32 kB | Lazy homepage athlete deck |
| `AdminPlayers-*.js` | 44.17 kB | 9.41 kB | Lazy Admin Players tab |
| `AdminSeasons-*.js` | 42.11 kB | 9.15 kB | Lazy Admin Seasons tab |
| `AdminTeams-*.js` | 37.19 kB | 8.11 kB | Lazy Admin Teams tab |
| `RegisterPage-*.js` | 30.91 kB | 7.80 kB | Lazy `/register` |
| `ReelsSetupCard-*.js` | 29.76 kB | 6.07 kB | Lazy Reels setup card |
| `AdminLogs-*.js` | 28.45 kB | 7.53 kB | Lazy Admin Logs tab |
| `ReelSubmitPage-*.js` | 27.02 kB | 6.15 kB | Lazy `/reels/submit` |
| `RosterSportPage-*.js` | 25.38 kB | 6.77 kB | Lazy `/rosters/:sport` |

---

## A. Dead Code

*(Previously audited items `A1` `PageHeader`, `A2` `SegmentedControl`, `A4` `purse_after`, `A5` `getPublicRegistrationConfig`, `A6` `getActiveTeams`, `A7` `is_rehearsal`, `A8` unused `getActiveSeason` in `PlayerProfilePage`, `A9` duplicate utils import, `A10` `src/hooks/useTheme.ts`, `A11` duplicate default+named exports, and `A14` direct `console.error` were already cleaned in earlier passes and are no longer present in the codebase.)*

### A1 — Unused card-back wordmark CSS rule and tokens — **Done (5 Dec 2026)**
- **File:Line:** `src/index.css:42, 86, 1141-1143`
- **Evidence:** After replacing the `"Fieldr"` wordmark on `AthleteCardBack` with `.athlete-card-back-f`, `.athlete-card-back-mark` and `--deck-back-mark` (light and dark definitions) had zero references outside `src/index.css`.
- **Action Taken:** Removed `.athlete-card-back-mark` and both `--deck-back-mark` CSS variable declarations.

### A2 — Dead helper function `blobToDataUrl` — **Done (5 Dec 2026)**
- **File:Line:** `src/lib/imageCompression.ts:125-132`
- **Evidence:** Flagged by `knip` and confirmed by grep to have zero callers anywhere in `src/` or `scripts/`.
- **Action Taken:** Deleted `blobToDataUrl` from `src/lib/imageCompression.ts`.

### A3 — Redundant `SquadAlertsTable` re-export shim file — **Done (5 Dec 2026)**
- **File:Line:** `src/components/admin/auction/SquadAlertsTable.tsx`, `src/pages/admin/AdminAuction.tsx:59`
- **Evidence:** 1-line re-export shim of `../SquadAlertsTable` whose `SquadAlertsTableProps` re-export was flagged unused by `knip`. Only `AdminAuction.tsx` imported from it.
- **Action Taken:** Deleted `src/components/admin/auction/SquadAlertsTable.tsx` and pointed `AdminAuction.tsx` directly to `../../components/admin/SquadAlertsTable`.

### A4 — Four runtime-unused constant objects in `src/lib/constants.ts` — **Done (5 Dec 2026)**
- **File:Line:** `src/lib/constants.ts:1, 43, 60, 68`
- **Evidence:** `PLAYER_STATUS`, `PURSE_TX_TYPES`, `USER_ROLES`, and `ADMIN_TABS` were flagged unused as exports by `knip` and used strictly via `typeof` to derive union types (`PlayerStatus`, `PurseTransactionType`, `UserRole`, `AdminTab`).
- **Action Taken:** Replaced the four runtime objects with equivalent union type aliases (`PlayerStatus`, `PurseTransactionType`, `UserRole`, `AdminTab`).

### A5 — Internal-only unused `export` modifiers (60 values, 34 types across 41 files) — **Done (5 Dec 2026)**
- **File:Line:** Across `src/components/admin/AdminNav.tsx`, `src/components/admin/SquadAlertsTable.tsx`, `src/components/credits/CreditsSection.tsx`, `src/components/home/SportArt.tsx`, `src/components/projector/*`, `src/components/public/DotMatrixBoard.tsx`, `src/components/public/results/ResultsOverviewCard.tsx`, `src/components/ui/{Button,Skeleton,StatusChip}.tsx`, `src/features/holo/energyRelease.ts`, `src/lib/{adminRealtime,imageCompression,lazyWithRetry,registrationStatusStore,resultsPoller,seasonBackup,shareCanvasUtils,shareResultsImage,shareSquadImage,testReport,theme}.ts(x)`, `src/lib/data/*.ts`, `src/types/index.ts`.
- **Evidence:** Verified by `knip` and repository-wide grep to have zero external imports while actively used internally within their defining modules.
- **Action Taken:** Removed only the unused `export` keyword (preserving all function/constant/type bodies and internal behaviour). `knip` now reports 0 unused exports and 0 unused exported types.

### A6 — Unreferenced images in `/public/images` (~1.35 MB) — **Needs Decision**
- **File:Line:** `public/images/about.jpg` (328 KB), `public/images/help.jpg` (339 KB), `public/images/desktop.jpg` (359 KB), `public/images/mobile.jpg` (323 KB)
- **Evidence:** `grep -rnE 'about\.jpg|help\.jpg|desktop\.jpg|mobile\.jpg' src/ index.html vercel.json` returns 0 matches. They are only mentioned in `docs/PROJECT_REFERENCE.md:69`. *(All 8 `fieldr-flame-loop*.webp` and 2 `fieldr-flame-still-*.png` assets ARE referenced dynamically in `src/components/layout/FooterMark.tsx`.)*
- **Confidence:** Unsure *(Markdown stored in live Supabase `site_settings` rows `about_page` / `help_page` could reference `/images/about.jpg` or `/images/help.jpg` at runtime)* | **Risk:** Medium
- **Status:** Left untouched — see **Questions for Decision (#1)**.

---

## B. Stale Code and Docs

### Removed-Features Leftover Checklist

| Removed / Changed Feature | Status in Code | Status in Docs | Finding ID |
| --- | --- | --- | --- |
| Public `/holo` route (moved to Projector `holo` scene) | **Clean** (`vgpu` & `src/features/holo/` remain live for Projector `holo` scene; stale `/holo` comments in `energyRelease.ts` fixed in **B1**) | **Clean** (`docs/PROJECT_REFERENCE.md` accurately describes Projector `holo` scene) | **B1** (Done) |
| Old card-back `"Fieldr"` wordmark | **Clean** (`.athlete-card-back-mark` and `--deck-back-mark` removed in **A1**) | **Clean** | **A1** (Done) |
| Old Auction redesign `StageCard` & shim | **Clean** (`StageCard.tsx` already deleted; `auction/SquadAlertsTable.tsx` shim deleted in **A3**) | **Updated** in `docs/PROJECT_REFERENCE.md` (**B2**) | **A3, B2** (Done) |
| Owner announcements | **Clean** (0 leftovers) | **Clean** | — |
| Max Bid calculator on Owner Panel | **Clean** (0 leftovers) | **Clean** | — |
| Players Bought & Shortlist sections | Defensive `ownerOverview.players_bought` fallback remains (`SeasonTeamDetailPage.tsx:1013`) — *Needs Decision* | `owner_shortlist` accurately noted as unused DB table | **B4** |
| Demo mode | **Clean** (0 references) | **Clean** | — |
| Rehearsal mode | **Clean** (0 UI leftovers) | **Clean** (accurately noted as legacy DB column only) | — |
| Volunteer roles | **Clean** (0 references) | **Clean** | — |
| Console shortcuts | **Clean** (0 references) | **Clean** | — |
| PWA support | Transitional cleanup (`src/main.tsx:21-75`) — *Needs Decision* (`icon-192.png`/`icon-512.png` removed 8 Dec 2026; `index.html` links `icon-180.png` for iOS bookmarks) | **Clean** | **B3** |

*(Checked `TODO` / `FIXME` / `HACK` / `XXX` and `console.log` across `src/`: **0 matches**. Only `src/lib/logger.ts:2` and `src/components/layout/ErrorBoundary.tsx:95` call `console.error`.)*

### B1 — Stale comments in `energyRelease.ts` and `imageCompression.ts` — **Done (5 Dec 2026)**
- **File:Line:** `src/features/holo/energyRelease.ts:2, 4`, `src/lib/imageCompression.ts:264`
- **Evidence:** `energyRelease.ts` still described the starfield canvas as `"for /holo"` / `"entire time /holo is open"` after `/holo` moved to the projector scene; `imageCompression.ts:264` described `THUMB_MAX_WIDTH` as `400px` when it is `240`.
- **Action Taken:** Updated comments to match current behaviour.

### B2 — Minor drift in `docs/PROJECT_REFERENCE.md` — **Done (5 Dec 2026)**
- **File:Line:** `docs/PROJECT_REFERENCE.md:5, 57, 238`
- **Evidence:** Verification date was 4 Dec 2026; Section 3 and Section 9 omitted `AdminConfettiButton`, `SquadAlertsTable`, and `src/components/admin/auction/{QueueTable,BidHistoryTable,RecentSalesTable}.tsx` (plus the Squad Alerts feature). `README.md` was re-verified and matches current code.
- **Action Taken:** Updated the verification date and Sections 3 & 9 in `docs/PROJECT_REFERENCE.md`.

### B3 — PWA leftover (`cleanupLegacyServiceWorkers`) — **Needs Decision**
- **File:Line:** `src/main.tsx:21-75`
- **Evidence:** `src/main.tsx` runs `cleanupLegacyServiceWorkers()` on every boot (gated by `fieldr_legacy_sw_cleaned_v1`) to unregister legacy service workers. (`index.html` now links `apple-touch-icon` to `icon-180.png`, and the unreferenced `public/images/icons/icon-192.png` and `icon-512.png` files were deleted on 8 Dec 2026.)
- **Confidence:** Unsure *(retaining `cleanupLegacyServiceWorkers` helps returning devices that have not visited since PWA removal)* | **Risk:** Low
- **Status:** Left untouched — see **Questions for Decision (#2)**.

### B4 — Defensive `players_bought` fallback & `owner_shortlist` doc note — **Needs Decision**
- **File:Line:** `src/pages/public/SeasonTeamDetailPage.tsx:1013`, `docs/PROJECT_REFERENCE.md:118, 167, 491`
- **Evidence:** `SeasonTeamDetailPage.tsx:1013` still checks `ownerOverview.players_bought` as a fallback key when parsing the live `owner_team_overview` RPC payload.
- **Confidence:** Unsure *(live RPC body is authoritative in Supabase)* | **Risk:** Medium
- **Status:** Left untouched — see **Questions for Decision (#4)**.

### B5 — Duplicated `SPORT_ORDER` constants — **Done (11 Dec 2026)** *(optional `prefers-reduced-motion` hook deferred)*
- **File:Line:** `src/lib/sports.ts`, `src/pages/public/TeamsPage.tsx`, `src/pages/public/ResultsPage.tsx`, `src/pages/admin/AdminTeams.tsx`.
- **Action Taken:** Exported `SPORT_ORDER` derived from `SPORTS` (`['Cricket', 'Futsal', 'Volleyball']`) in `src/lib/sports.ts` and replaced the 3 duplicated local arrays in `TeamsPage.tsx`, `ResultsPage.tsx`, and `AdminTeams.tsx`. The optional `usePrefersReducedMotion()` refactor across 9 components remains deferred.

### B6 — Duplicate Confetti trigger controls in Admin UI — **Needs Decision**
- **File:Line:** `src/pages/admin/AdminLayout.tsx:281` (`AdminConfettiButton`), `src/pages/admin/AdminSetup.tsx` (`Display -> Effects` "Test Confetti")
- **Evidence:** `AdminLayout` renders the persistent floating top-right `AdminConfettiButton` across all admin tabs, while `AdminSetup` also provides a "Test Confetti" trigger next to the fall-speed slider.
- **Confidence:** Unsure *(likely intentional UX for testing speed right beside the slider)* | **Risk:** Low
- **Status:** Left untouched — see **Questions for Decision (#6)**.

### B7 — Thin `src/lib/data.ts` barrel shim used inconsistently — **Open (Low Priority)**
- **File:Line:** `src/lib/data.ts:1-2` (imported by admin pages/components and a few public pages, while newer pages import directly from `src/lib/data/<domain>`)
- **Confidence:** Likely | **Risk:** Low
- **Proposed Action:** Keep as-is unless standardising all imports onto direct `src/lib/data/<domain>` paths.

---

## C. Optimisation Candidates

### Per-Page Realtime & Polling Inventory

| Page / Route | Supabase Realtime Channels | `BroadcastChannel` | Polling / Timer `setInterval`s | Overlap / Redundancy Status |
| --- | --- | --- | --- | --- |
| **Owner Panel** (`/season/:id/teams/:teamId` when signed in as owner) | **0** | 0 | **1 data poller (20s)** (`SeasonTeamDetailPage.tsx`) | **Improved (C1 Done):** 20s tick now calls `owner_team_overview` first, computes a full team+players signature, and only runs `public_results` sale-time + strict `loadData({ force: true })` when the signature changes. |
| **Projector** (`/projector`) | **5** (`projector_state_${seasonId}`, `auction_settings_${seasonId}`, `teams_${seasonId}`, `players_${seasonId}`, `projector_image_${seasonId}`) | **1** (`fieldr-projector-image-${seasonId}`) | **1 data poller (30s)** `readIdleStyleOnce` + **1 data poller (20s–120s)** via `usePublicResults()` in `AuctionTicker` & `SummaryScene` + **1 status poller (3s)** (`ConnectionDot`) | **Open (High — C2):** `AuctionTicker` and `SummaryScene` still poll `public_results` even though `ProjectorPage` already receives live `players` and `teams` via realtime; 4 `postgres_changes` channels could be multiplexed onto 1. |
| **Results** (`/results`) | **0** | 0 | **1 data poller (20s -> 120s backoff)** (`resultsPoller.ts`, pauses when hidden) + **1 shared 1s UI timer** (`useVisibleSecondTick`, pauses when hidden) | **Improved (C12 Done — 11 Dec 2026):** `UpdatedAgoText` and `ResultLedgerRow` `SoldTimeAgo` now share one visibility-aware 1s tick subscription. |
| **Admin** (`/admin`, all tabs) | **2** (`admin_db_sync_${seasonId}` + `admin-sync` Broadcast/Presence) | 0 | **1 status poller (3s)** (`ConnectionBanner`) + **1 UI timer (1s)** when offline | **Improved (C3 Partial):** `AdminPage.refreshTransactionsOnly` no longer double-fetches `getTeams`, and `AdminAuction` coalesces `players`/`teams`/`purse_transactions` refetches with a 150ms trailing timer + request-id guard. `onRefresh={loadAllData}` still passes full 6-table reloads to tabs. |
| **Reels** (`/reels`) | **0** | 0 | **1 UI timer (30s)** (`ReelsPage.tsx` phase clock) | Clean. |
| **Home / Rosters / Teams / Player Profile / Credits / Rules / Register** | **0** | 0 | **0** | Clean (in-memory + `localStorage` caching). |

*(Previously audited optimisations **C1** Owner Panel signature-gated 20s polling, **C6** lazy-loading `AdminHoloGlitterCard`/`AdminHoloPulsateCard` in `AdminSetup`, **C7** `LazyNavigationMenu` on `SeasonTeamDetailPage`, **C8** `photo_thumb_url` preference on `AthleteCard`, and **C9 part 1** `getPublicPlayerSportRows(seasonId)` season filtering are already implemented in live code.)*

### C2 — Projector: overlapping `usePublicResults()` poller + 5 separate Realtime channels + 30s `site_settings` poller — **Open**
- **File:Line:** `src/components/projector/AuctionTicker.tsx`, `src/components/projector/SummaryScene.tsx`, `src/pages/public/ProjectorPage.tsx`, `src/lib/data/{players,teams}.ts`
- **Confidence:** Certain | **Risk:** Medium
- **Proposed Action:** Feed live `players`/`teams` from `ProjectorPage` into `AuctionTicker` and `SummaryScene` instead of running `usePublicResults()`, and multiplex the 4 `postgres_changes` subscriptions (+ `site_settings` for `idle_style`) onto 1 channel.

### C3 — Admin `onRefresh={loadAllData}` full 6-table reloads — **Partially Done**
- **Completed:** Removed duplicate `getTeams` call from `AdminPage.refreshTransactionsOnly` and debounced `AdminAuction.refreshRosterAndPursesOnly` (150ms trailing timer + request-id guard).
- **Remaining:** `AdminPage.tsx` still passes full 6-table `onRefresh={loadAllData}` to admin tabs where slice-specific refreshes (`refreshTeamsOnly`, `refreshPlayersOnly`, `refreshSeasonsOnly`) would suffice.
- **Confidence:** Certain | **Risk:** Medium

### C4 — `AdminSetup` realtime subscription can overwrite unsaved Markdown edits — **Open**
- **File:Line:** `src/pages/admin/AdminSetup.tsx:494-496`
- **Evidence:** `useAdminRealtimeTopics(['site_settings'], () => { void loadSettings() })` reloads `site_settings` unconditionally, which can overwrite dirty local Markdown drafts if another admin saves a different `site_settings` key.
- **Confidence:** Likely | **Risk:** Medium

### C5 — `inlineEntryCss` bloats `dist/index.html` to 171 KB & duplicates emitted CSS — **Needs Decision**
- **File:Line:** `vite.config.ts:12-32`, `src/index.css` (169 KB compiled)
- **Evidence:** `inlineEntryCss` embeds the entire compiled stylesheet directly inside `dist/index.html` (171 KB, `no-cache`) while also emitting `dist/assets/index-*.css` (169 KB).
- **Confidence:** Likely | **Risk:** Medium — see **Questions for Decision (#5)**.

### C9 — Remaining wildcard table queries in `src/lib/data/players.ts` — **Done (11 Dec 2026)**
- **Completed:** `getPublicPlayerSportRows(seasonId)` filters by `season_id` on the server, `src/lib/data/reels.ts` uses explicit `REEL_SUBMISSION_COLUMNS`, and all 7 wildcard admin `players` selects (across 6 methods in `src/lib/data/players.ts`) now use explicit `PLAYER_COLUMNS` (including `playing_role_2`) with the joined `athletes(...)` selection unchanged.

### C10 — 7 ESLint `react-hooks/exhaustive-deps` warnings — **Open**
- **File:Line:** *(3 zero-risk warnings in `AdminProjectorControl` and `ProjectorPage` were resolved on 11 Dec 2026; 7 remain)*
  1. `src/pages/admin/AdminAuction.tsx:421` — missing dep `'stagePlayer'`
  2. `src/pages/admin/AdminSetup.tsx:533` — missing deps `'loadCarousel'`, `'loadSettings'`, `'loadSportsAndUsage'`
  3. `src/pages/public/PlayerProfilePage.tsx:159` — missing dep `'loadData'`
  4. `src/pages/public/ProjectorPage.tsx:1201` — missing dep `'readConfettiFallSpeedOnce'`
  5. `src/pages/public/SeasonTeamDetailPage.tsx:322` — missing dep `'fetchOwnerOverview'`
  6. `src/pages/public/SeasonTeamDetailPage.tsx:477` — missing dep `'loadData'`
  7. `src/pages/public/TeamsPage.tsx:148` — missing dep `'teams.length'`
- **Confidence:** Certain | **Risk:** Low–Medium

### C11 — Missing memoisation & per-render work in `SeasonTeamDetailPage` and `TeamsPage` — **Done (11 Dec 2026)**
- **File:Line:** `src/pages/public/TeamsPage.tsx`, `src/pages/public/SeasonTeamDetailPage.tsx`
- **Action Taken:** Wrapped `groupedSports` and `playerCountByTeamId` in `useMemo` in `TeamsPage.tsx`, and wrapped `squadRoleGroups` and `ownerPanelData` (`boughtPlayers`, `yearCounts`, `acquisitionLog`, `roleCoverageCounts`) in `useMemo` in `SeasonTeamDetailPage.tsx` without modifying any `useEffect` dependencies.

### C12 — Two concurrent 1-second `setInterval` timers on `ResultsPage` — **Done (11 Dec 2026)**
- **File:Line:** `src/hooks/useVisibleSecondTick.ts`, `src/pages/public/ResultsPage.tsx`, `src/components/public/ResultLedgerRow.tsx`
- **Action Taken:** Merged `UpdatedAgoText` and `ResultLedgerRow` `soldTickTimer` into one shared visibility-aware `useVisibleSecondTick` hook (pauses while `document.visibilityState === 'hidden'`).

### C13 — `AdminSetup.tsx` (2,939 lines) monolith re-renders on every keystroke/slider tick — **Open**
- **File:Line:** `src/pages/admin/AdminSetup.tsx` (98.19 kB chunk)
- **Confidence:** Likely | **Risk:** Medium

### C14 — `ProjectorPage.tsx` (2,769 lines) & `DotMatrixBoard.tsx` (3,896 lines) size note — **Deferred**
- **File:Line:** `src/pages/public/ProjectorPage.tsx` (109.67 kB), `src/components/public/DotMatrixBoard.tsx` (49.23 kB)
- **Confidence:** Likely | **Risk:** High *(already lazy-loaded; keep out of cleanup unless projector frame drops are observed)*

---

## Suggested Batches (Remaining Items)

| Batch | Focus | Included Finding IDs | Overall Risk | Estimated Effort |
| --- | --- | --- | --- | --- |
| **Done (5 Dec 2026)** | Safe dead code, unused CSS/shim/function, constant objects, 94 internal-only exports, stale comments, doc sync | `A1`, `A2`, `A3`, `A4`, `A5`, `B1`, `B2` | **Low** | Complete |
| **Done (11 Dec 2026)** | `SPORT_ORDER` dedup, explicit `PLAYER_COLUMNS` in `players.ts`, `ResultsPage` shared 1s timer, `TeamsPage`/`SeasonTeamDetailPage` memoisation, `lazyWithRetry` for `MarkdownContent` on `ContentPage`/`RulesPage`, 3 zero-risk ESLint fixes | `B5`, `C9`, `C11`, `C12` | **Low** | Complete |
| **Next Batch 1** | Remaining 7 ESLint `react-hooks/exhaustive-deps` warnings (`AdminAuction`, `AdminSetup`, `PlayerProfilePage`, `ProjectorPage`, `SeasonTeamDetailPage`, `TeamsPage`) | `C10` | **Low–Medium** | Small–Medium |
| **Next Batch 2** | Realtime & network optimisations (Projector channel multiplexing + ticker/summary poller removal, Admin slice-specific `onRefresh`, `AdminSetup` dirty-edit guard) | `C2`, `C3`, `C4` | **Medium** | Medium–Large (~200 lines) |
| **Next Batch 3** | Decision-dependent & structural items (unreferenced JPEGs, legacy PWA cleanup, `players_bought` fallback, `inlineEntryCss`, duplicate Confetti button, `AdminSetup` split) | `A6`*, `B3`*, `B4`*, `B6`*, `B7`, `C5`*, `C13` | **Medium** | Variable (*items with `*` require sign-off*) |

---

## Summary Table

| Category | Total Tracked | Done | Partial | Open | Needs Decision |
| --- | ---: | ---: | ---: | ---: | ---: |
| **A. Dead Code** | 6 (`A1`–`A6`) | 5 (`A1`–`A5`) | 0 | 0 | 1 (`A6`) |
| **B. Stale Code & Docs** | 7 (`B1`–`B7`) | 3 (`B1`, `B2`, `B5`) | 0 | 1 (`B7`) | 3 (`B3`, `B4`, `B6`) |
| **C. Optimisation Candidates** | 10 (`C2`–`C5`, `C9`–`C14`) | 3 (`C9`, `C11`, `C12`; prior `C1`, `C6`–`C8` completed earlier) | 1 (`C3`) | 5 (`C2`, `C4`, `C10`, `C13`, `C14`) | 1 (`C5`) |
| **Total** | **23** | **11** | **1** | **6** | **5** |

---

## Questions for Decision

1. **Unreferenced `/public/images` JPEGs (`A6` — 1.35 MB):** Do your live Supabase `site_settings` (`about_page` / `help_page` Markdown) or any external links reference `/images/about.jpg`, `/images/help.jpg`, `/images/desktop.jpg`, or `/images/mobile.jpg`? If not, should they be deleted?
2. **Legacy PWA service-worker cleanup (`B3`):** Should `cleanupLegacyServiceWorkers()` in `src/main.tsx:21-75` remain for returning visitors who previously installed the PWA, or is it safe to remove now?
3. **iOS `apple-touch-icon` (`B3`):** Resolved for `icon-192.png` / `icon-512.png` (unreferenced files deleted 8 Dec 2026); `index.html` links `<link rel="apple-touch-icon" sizes="180x180" href="/images/icons/icon-180.png" />` for iOS home-screen bookmarks.
4. **Owner Panel `players_bought` key fallback & `owner_shortlist` doc note (`B4`):** Does the live `owner_team_overview` RPC ever return `players_bought` (otherwise `SeasonTeamDetailPage.tsx:1013` stays untouched), and should `docs/PROJECT_REFERENCE.md` keep noting the unused `owner_shortlist` table?
5. **CSS inlining in `vite.config.ts` (`C5`):** `inlineEntryCss` embeds 169 KB of CSS into `dist/index.html` (171 KB, `no-cache`). Keep it for single-request cold first paint, or switch to standard cached `index-*.css`?
6. **Duplicate Confetti trigger (`B6`):** Keep the "Test Confetti" button in `AdminSetup -> Display -> Effects` alongside the floating top-right `AdminConfettiButton` in `AdminLayout`, or remove the duplicate in `AdminSetup`?
7. **Unused live DB email-notification schema objects (11 Dec 2026):** The `registrations` email columns (`email`, `notify_consent`, `notified_at`, `notify_error`) and the `admin_get_registration_contacts` RPC remain in the live Supabase database, though no app code uses them (`set_registration_receipt` always passes `p_email: null`, `p_notify_consent: false`). Keep them dormant in Supabase or retire them in a future SQL migration?

---

## Follow-Up Safe Fix Batch — Done (8 Dec 2026)

- **Done (8 Dec 2026) — `src/pages/public/HomePage.tsx`:** Wrapped `getPublicPlayerSportRows(resolvedSeason.id)` in `try/catch`, logging via `logError` and falling back to an empty array on failure.
- **Done (8 Dec 2026) — `src/pages/public/ReelsPage.tsx`:** Guarded gallery `item.reel_url` links to allow only trimmed `http://` or `https://` URLs and hide the anchor otherwise.
- **Done (8 Dec 2026) — `src/pages/public/SupportPage.tsx`:** Deduplicated `window` focus and `document` visibilitychange refetches within a 1s window while preserving unmount cleanup.

---

## Follow-Up Audit, Cleanup & Optimization — Done (11 Dec 2026)

### Baseline vs After (11 Dec 2026)

| Check | Command | Before (11 Dec 2026) | After (11 Dec 2026) | Exit |
| --- | --- | --- | --- | :---: |
| TypeScript | `npx tsc --noEmit` | 0 errors | **0 errors** | 0 |
| ESLint | `npx eslint src` | 0 errors, 10 warnings | **0 errors, 7 warnings** (3 zero-risk hook warnings fixed; 7 `useEffect`/`useCallback` fetch-dependency warnings left untouched) | 0 |
| Unit Tests | `npx vitest run` | 13 test files, 145 tests passed | **13 test files, 147 tests passed** (+2 normalisation edge-case tests) | 0 |
| Production Build | `npx vite build` | Built in 4.36s; `dist/` = 6.2 MB | **Built in 4.26s**; `dist/` = 6.2 MB | 0 |
| Unused Code Scan | `npx --yes knip --no-progress` | 20 unused exports, 12 unused exported types, 1 duplicate export, 1 false-positive devDep (`@typescript/typescript6`) | **0 unused exports, 0 unused exported types, 0 duplicate exports**, 1 false-positive devDep (`@typescript/typescript6`) | 1* |
| Dependency Scan | `npx --yes depcheck` | 0 unused runtime deps, 2 false-positive devDeps (`@typescript/typescript6`, `tailwindcss`) | **0 unused runtime deps**, same 2 false-positive devDeps | 1* |

### Cleanup Completed (11 Dec 2026)

- **Email notification removal verified:** Confirmed zero references to `notify-registration` or `admin_get_registration_contacts` remain in `src/`. Kept `set_registration_receipt` (unexported, internal to `submitPublicRegistration` in `src/lib/data/registrations.ts`) calling `p_email: null` and `p_notify_consent: false` solely to obtain `reg_code`.
- **Removed 20 unused exports, 12 unused exported types, 3 dead constants, and 1 duplicate default export:**
  - `src/components/public/ReelRegistrationFields.tsx`: unexported internal `REEL_ROLL_REGEX`, `REEL_INSTAGRAM_REGEX`, `cleanInstagram`.
  - `src/lib/data/registrations.ts`: unexported internal `setRegistrationReceipt`.
  - `src/lib/data/site.ts`: unexported internal `DEFAULT_HERO_SWEEP`.
  - `src/lib/shareCanvasUtils.ts`: unexported internal `EXPORT_SCALE_STEPS`, `MIN_PREFERRED_EXPORT_SCALE`, `MAX_EXPORT_CANVAS_WIDTH`, `MAX_EXPORT_CANVAS_PIXELS`, `getExportScaleCandidates`.
  - `src/lib/shareResultsImage.ts`: unexported internal `COLORS`, `drawTopDotMatrixBand`, `drawCircularAvatarOrInitials`, `fitSyneHeadlineSize`.
  - `src/lib/shareCreditsLayout.ts`: unexported internal types `MeasureTextFn`, `SectionTypography`, `MeasuredPersonCell`, `MeasuredRow`.
  - `src/pages/public/systemMapData.ts`: unexported internal types/constants (`NodeKind`, `PortSide`, `Rect`, `Point`, `GroupDefinition`, `MapNodeDefinition`, `MapGroup`, `RawEdge`, `GROUP_DEFINITIONS`, `NODE_DEFINITIONS`, `RAW_EDGES`) and removed dead unreferenced `CANVAS_W`, `CANVAS_H`, `GROUPS`.
  - `src/pages/public/SystemMapPage.tsx`: removed duplicate `export default SystemMapPage` (named export is used in `src/App.tsx`).
- **Resolved 3 zero-risk ESLint warnings (10 -> 7):**
  - `src/pages/admin/AdminProjectorControl.tsx`: wrapped `safeTeams` fallback in `useMemo(() => (Array.isArray(teams) ? teams : []), [teams])`.
  - `src/pages/public/ProjectorPage.tsx`: hoisted static `broadcastStripEase` tuple to module scope (resolves 2 `useMemo` warnings).
  - Remaining 7 `react-hooks/exhaustive-deps` warnings (`AdminAuction`, `AdminSetup`, `PlayerProfilePage`, `ProjectorPage`, `SeasonTeamDetailPage` x2, `TeamsPage`) involve async fetch callbacks/state guards and were left untouched to avoid changing effect timing.

### Optimizations & Measured Chunk Effects (11 Dec 2026)

- **Entry chunk check (`index-*.js`):** `257.98 kB` (gzip `64.06 kB`) -> `257.97 kB` (gzip `64.10 kB`). `/register/status` (`PlayerRegistrationStatusPage`, `17.23 kB` / `4.70 kB` gzip) and shared status components (`RegistrationStatusTracker` chunk `7.31 kB` / `2.17 kB` gzip, `ReferenceCodeWell` `6.19 kB` / `2.02 kB` gzip) remain lazy-loaded with zero entry-chunk growth.
- **Extracted `focusElementById` to `src/components/public/focusElement.ts` (`0.31 kB`) & replaced barrel imports in `src/pages/public/PlayerRegistrationStatusPage.tsx`:** Previously `/register/status` imported `focusElementById` from `ReelRegistrationFields.tsx` (pulling `ReelRegistrationFields-*.js`, `25.32 kB`) and imported helpers from the `src/lib/data` barrel (pulling `data-*.js` plus 7 unrelated data chunks totaling `~67 kB`). After switching to `focusElement.ts`, `src/lib/data/client.ts`, and `src/lib/data/registrations.ts`, `/register/status` no longer loads `ReelRegistrationFields` or the `data` barrel chain (**~92 kB less raw JS loaded on `/register/status`**).
- **Moved `normaliseReelRefCode` to `src/lib/reelFormat.ts` & replaced barrel imports in `src/pages/public/ReelStatusPage.tsx`:** Previously `/reels/status` pulled `registrations-*.js` (`15.87 kB`) solely for `normaliseReelRefCode` plus the `data-*.js` barrel chain. After moving `normaliseReelRefCode` to `reelFormat.ts` and importing reel functions directly from `src/lib/data/reels.ts`, `/reels/status` drops `registrations-*.js` and unrelated barrel chunks and loads only `reels-*.js` (`12.87 kB`).
- **Direct submodule imports in `src/components/admin/AdminRegistrationsTab.tsx`:** Replaced `../../lib/data` barrel import with direct imports from `../../lib/data/client` and `../../lib/data/registrations`.
- **Unit tests extended (`src/lib/data/registrations.test.ts`):** Expanded from 3 to 5 tests covering `normaliseReelRefCode` (`R-0012`, `r12`, `12`, whitespace, zero/invalid inputs) and `normalisePlayerLookupCode` (`P-0042`, `p42`, `#0001`, whitespace, zero/invalid inputs).

---

## Safe Cleanup Batch — Done (11 Dec 2026)

- **Done (11 Dec 2026) — `B5` (`src/lib/sports.ts`, `src/pages/public/TeamsPage.tsx`, `src/pages/public/ResultsPage.tsx`, `src/pages/admin/AdminTeams.tsx`):** Exported `SPORT_ORDER` derived from `SPORTS` (`['Cricket', 'Futsal', 'Volleyball']`) and replaced all 3 duplicated local arrays.
- **Done (11 Dec 2026) — `C9` (`src/lib/data/players.ts`):** Replaced all 7 wildcard admin selects (across 6 methods) on `players` with one explicit `PLAYER_COLUMNS` constant (including `playing_role_2`) while keeping the joined `athletes(...)` selection unchanged.
- **Done (11 Dec 2026) — `C12` (`src/hooks/useVisibleSecondTick.ts`, `src/pages/public/ResultsPage.tsx`, `src/components/public/ResultLedgerRow.tsx`):** Merged `UpdatedAgoText` and `ResultLedgerRow` `soldTickTimer` into one shared visibility-aware 1-second tick hook (`useVisibleSecondTick`).
- **Done (11 Dec 2026) — `C11` (`src/pages/public/TeamsPage.tsx`, `src/pages/public/SeasonTeamDetailPage.tsx`):** Memoised derived/sorted/grouped lists (`groupedSports` and `playerCountByTeamId` in `TeamsPage.tsx`; `squadRoleGroups` and `ownerPanelData` in `SeasonTeamDetailPage.tsx`) without changing any `useEffect` dependencies.
- **Done (11 Dec 2026) — Chunk retry consistency (`src/pages/public/ContentPage.tsx`, `src/pages/public/RulesPage.tsx`):** Switched `MarkdownContent` from raw `React.lazy` to `lazyWithRetry`, matching `App.tsx`.
- **Verification (11 Dec 2026):** `npx tsc --noEmit` (0 errors), `npx eslint src` (0 errors, 7 warnings — unchanged), `npx vitest run` (13 files, 147 tests passed), `npx vite build` (built in 3.93s, `dist/` 6.2 MB), `npx --yes knip --no-progress` (0 unused files/exports/types, 1 known false-positive devDep `@typescript/typescript6`).
