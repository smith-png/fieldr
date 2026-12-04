# Fieldr Phase 1 Cleanup & Optimisation Audit Report

> **Scope:** Read-only audit of the Fieldr repository (`React 19 + Vite 8 + TypeScript 6 + Supabase`). No source files, workflows, lockfiles, or `package.json` entries were modified.
> **Constraints honoured:** Live database is authoritative (no `/supabase/*.sql` or `LIVE_SCHEMA_SNAPSHOT.md` changes proposed); `manage-owner` Edge Function untouched; no hardcoded Supabase URLs/keys; uncertain items flagged for decision.

---

## 1. Read-Only Baseline Checks

| Check | Command | Exit | Result |
| --- | --- | --- | --- |
| TypeScript | `npx tsc --noEmit` | 0 | 0 errors |
| ESLint | `npx eslint src` | 0 | **0 errors, 10 warnings** (all `react-hooks/exhaustive-deps`; detailed in **C10**) |
| Unit Tests | `npx vitest run` | 0 | **8 test files, 100 tests passed** (2.50s) |
| Production Build | `npx vite build` *(run directly rather than `npm run build` so `scripts/generate-test-report.mjs` did not overwrite `src/generated/testResults.ts`)* | 0 | Built in 4.07s; `dist/` = 5.7 MB (`dist/assets/` = 3.5 MB) |
| Unused Code Scan | `npx --yes knip --no-progress` | 1 | 0 unused files; 1 false-positive devDep (`@typescript/typescript6`); 76 unused exports, 37 unused exported types, 5 duplicate default+named exports |
| Dependency Scan | `npx --yes depcheck` | 1 | 0 unused runtime deps; 2 false-positive devDeps (`@typescript/typescript6` dynamically loaded by `eslint.config.js:12`; `tailwindcss` loaded via `@tailwindcss/vite` & `@import "tailwindcss"`) |

### Unit Test Suite Breakdown (`npx vitest run`)
- `src/lib/utils.test.ts` (29)
- `src/components/home/athleteDeckUtils.test.ts` (26)
- `src/lib/errors.test.ts` (20)
- `src/lib/queryCache.test.ts` (11)
- `src/lib/reelFormat.test.ts` (8)
- `src/lib/academicYears.test.ts` (3)
- `src/lib/creditsGroups.test.ts` (2)
- `src/lib/data/registrations.test.ts` (1)

### Production Build Chunk Sizes (`npx vite build`)

| Output Asset | Raw Size | Gzip Size | Notes |
| --- | ---: | ---: | --- |
| `vendor-react-*.js` | 470.32 kB | 143.07 kB | React, ReactDOM, React Router |
| `index-*.js` | 245.60 kB | 61.21 kB | Entry shell + eager `HomePage` + shared lib |
| `holo-*.js` | 236.07 kB | 73.20 kB | Lazy `/holo` route (`vgpu` WebGPU/WGSL) |
| `vendor-supabase-*.js` | 216.00 kB | 55.68 kB | `@supabase/supabase-js` |
| `MarkdownContent-*.js` | 198.65 kB | 58.09 kB | Lazy `react-markdown` + `remark-gfm` + `remark-breaks` |
| `dist/index.html` *(inlined CSS)* | **170.00 kB** | — | Contains entire **171.10 kB** `index-*.css` inlined by `inlineEntryCss` plugin (**C5**); `dist/assets/index-*.css` (168 kB) is also emitted |
| `react-*.js` (`motion/react`) | 123.37 kB | 40.51 kB | Lazy Motion chunk |
| `AdminSetup-*.js` | 114.91 kB | 22.88 kB | Monolithic 2,899-line component + eager Holo/FooterMark cards (**C6**, **C13**) |
| `ProjectorPage-*.js` | 107.75 kB | 23.87 kB | Lazy `/projector` |
| `AdminProjectorControl-*.js` | 82.09 kB | 17.52 kB | Lazy Admin Projector tab |
| `AdminAthletes-*.js` | 74.14 kB | 14.94 kB | Lazy Admin Athletes tab |
| `ResultsPage-*.js` | 72.62 kB | 14.57 kB | Lazy `/results` |
| `AdminPage-*.js` | 68.28 kB | 17.49 kB | Lazy `/admin` shell |
| `AdminAuction-*.js` | 68.25 kB | 12.77 kB | Lazy Admin Auction tab |
| `DotMatrixBoard-*.js` | 49.28 kB | 15.43 kB | Lazy dot-matrix renderer |
| `AdminPlayers-*.js` | 44.17 kB | 9.41 kB | Lazy Admin Players tab |
| `AthleteDeck-*.js` | 43.07 kB | 10.98 kB | Lazy homepage athlete deck |
| `AdminSeasons-*.js` | 42.37 kB | 9.20 kB | Lazy Admin Seasons tab |
| `SeasonTeamDetailPage-*.js` | 41.27 kB | 9.02 kB | Lazy team detail + Owner Panel (includes eager `NavigationMenu`, **C7**) |
| `AdminTeams-*.js` | 37.19 kB | 8.12 kB | Lazy Admin Teams tab |
| `RegisterPage-*.js` | 30.95 kB | 7.82 kB | Lazy `/register` |
| `ReelsSetupCard-*.js` | 29.76 kB | 6.07 kB | Lazy Reels setup card |
| `AdminLogs-*.js` | 28.45 kB | 7.54 kB | Lazy Admin Logs tab |
| `ReelSubmitPage-*.js` | 27.07 kB | 6.16 kB | Lazy `/reels/submit` |
| `RosterSportPage-*.js` | 25.48 kB | 6.80 kB | Lazy `/rosters/:sport` |

---

## A. Dead Code

### A1 — Unused UI component: `PageHeader`
- **File:Line:** `src/components/ui/PageHeader.tsx:1-54`, `src/components/ui/index.ts:7`
- **Evidence:** `grep -rn 'PageHeader' src/` matches only `PageHeader.tsx` and the barrel re-export in `src/components/ui/index.ts:7`. Flagged by `knip` (`PageHeader`, `PageHeaderProps`).
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Delete `src/components/ui/PageHeader.tsx` and remove `export * from './PageHeader'` from `src/components/ui/index.ts`.
- **Estimated Size:** Small (~55 lines removed)

### A2 — Unused UI component: `SegmentedControl`
- **File:Line:** `src/components/ui/SegmentedControl.tsx:1-76`, `src/components/ui/index.ts:9`
- **Evidence:** `grep -rn 'SegmentedControl' src/` matches only `SegmentedControl.tsx` and the barrel re-export in `src/components/ui/index.ts:9`. Meanwhile `AdminProjectorControl.tsx:248` implements its own local `PillRadioGroup`. Flagged by `knip` (`SegmentedControl`, `SegmentedControlOption`, `SegmentedControlProps`).
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Delete `src/components/ui/SegmentedControl.tsx` and remove its re-export from `src/components/ui/index.ts` (or consolidate with `PillRadioGroup` if you want a shared control — see **B10**).
- **Estimated Size:** Small (~77 lines removed)

### A3 — Unused CSS selector: `.athlete-card-back-mark`
- **File:Line:** `src/index.css:1022-1032`
- **Evidence:** `grep -rn 'athlete-card-back-mark' src/` returns 0 references outside `src/index.css`. `src/components/home/AthleteCard.tsx` uses `.athlete-card-back-lockup` with a text span instead of an SVG mark.
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Remove `.athlete-card-back-mark` and `[data-theme="dark"] .athlete-card-back-mark` rules from `src/index.css`.
- **Estimated Size:** Tiny (~12 lines removed)

### A4 — Computed-but-unused `purse_after` fields in Owner Panel RPC mapping
- **File:Line:** `src/pages/public/SeasonTeamDetailPage.tsx:811-828`
- **Evidence:** Inside the `ownerOverview` mapping, `rawPurseAfter`, `explicitPurseAfter`, and the returned object property `purse_after: explicitPurseAfter` on each `boughtPlayers` entry are computed and never read anywhere in `SeasonTeamDetailPage.tsx` (lines 778–1145 only read `id`, `name`, `sport`, `playing_role`, `academic_year`, `athlete_code`, `price`, `photo_url`, and `sold_at`).
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Remove `rawPurseAfter`, `explicitPurseAfter`, and `purse_after` from the `boughtPlayers` mapping.
- **Estimated Size:** Tiny (~12 lines removed)

### A5 — Dead public registration cache and unused `getPublicRegistrationConfig`
- **File:Line:** `src/lib/data/registrations.ts:41-58, 176-177, 186-187, 191-222`
- **Evidence:** `grep -rnE 'getPublicRegistrationConfig|getCachedPublicRegistrationConfig|invalidatePublicRegistrationConfigCache' src/` shows zero external callers. `src/lib/registrationStatusStore.ts` calls `fetchPublicRegistrationConfigStrict()` directly and manages its own cache/store. `invalidatePublicRegistrationConfigCache()` is only called internally on line 450 to clear the dead variables and forward to `invalidateRegistrationStatus()`.
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Remove `PUBLIC_CONFIG_TTL_MS`, `cachedPublicConfig`, `cachedPublicConfigAt`, `pendingPublicConfigPromise`, `getCachedPublicRegistrationConfig`, `getPublicRegistrationConfig`, and `invalidatePublicRegistrationConfigCache`; call `invalidateRegistrationStatus()` directly at `registrations.ts:450`.
- **Estimated Size:** Small (~55 lines removed)

### A6 — Dead service method and export: `getActiveTeams`
- **File:Line:** `src/lib/data/teams.ts:266-270, 490`, `src/lib/data/types.ts:60`
- **Evidence:** `grep -rn 'getActiveTeams' src/` matches only its declaration in `types.ts:60`, method body in `teams.ts:266`, and wrapper export in `teams.ts:490`. Zero callers across `src/`. Flagged by `knip`.
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Remove `getActiveTeams` from `TeamsService` (`types.ts:60`) and `src/lib/data/teams.ts`.
- **Estimated Size:** Tiny (~7 lines removed)

### A7 — Unreachable `is_rehearsal` branches in `AdminSeasons` and `RegistrationSetupCard`
- **File:Line:** `src/pages/admin/AdminSeasons.tsx:400-402, 435-448`, `src/components/admin/RegistrationSetupCard.tsx:151-157, 182-187`
- **Evidence:** `Season` in `src/types/index.ts:25-33` does not define `is_rehearsal`, and `SEASON_COLS` in `src/lib/data/seasons.ts:21-22` (`id, name, is_active, start_date, end_date, description, created_at`) never selects `is_rehearsal`. Both components cast `season as unknown as { is_rehearsal?: boolean }`, so `isRehearsal` is permanently `false` and the `Rehearsal` badge / `else if (activeSeason.is_active && isRehearsal)` branch are unreachable dead code (and leftovers of removed rehearsal mode — see **B1**).
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Remove the `isRehearsal` casts, dead badge JSX, and unreachable `isRehearsal` branches (along with the stale copy in **B1**).
- **Estimated Size:** Small (~30 lines removed)

### A8 — Unused fetch result (`getActiveSeason()`) in `PlayerProfilePage`
- **File:Line:** `src/pages/public/PlayerProfilePage.tsx:116-123`
- **Evidence:** `loadData` awaits `getActiveSeason()` alongside `getAthleteCareerByCode`, caches it into `publicCache.activeSeason`, and never reads `active` anywhere in `PlayerProfilePage.tsx`.
- **Confidence:** Likely | **Risk:** Low
- **Proposed Action:** Remove the unused `getActiveSeason()` call from `PlayerProfilePage.tsx` (unless intentional background warm-up for navigating away to `/rosters` or `/teams`).
- **Estimated Size:** Tiny (~10 lines removed)

### A9 — Duplicate import from `../../lib/utils` in `SeasonTeamDetailPage`
- **File:Line:** `src/pages/public/SeasonTeamDetailPage.tsx:43, 55`
- **Evidence:** Line 43 imports `getValidTeamColor, isRecord` from `'../../lib/utils'`; line 55 imports `formatPoints, getInitials` from `'../../lib/utils'`.
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Merge lines 43 and 55 into a single import statement.
- **Estimated Size:** Tiny (1 line removed)

### A10 — Unused `useTheme` re-export shim in `src/hooks/useTheme.ts`
- **File:Line:** `src/hooks/useTheme.ts:1-6`
- **Evidence:** `knip` flags `useTheme`, `ThemePreference`, and `ResolvedTheme` as unused exports from `src/hooks/useTheme.ts`. Every consumer of `useTheme` imports directly from `src/lib/theme`; the only caller of `src/hooks/useTheme.ts` is `ProjectorPage.tsx:55` importing `useProjectorTheme`.
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Point `ProjectorPage.tsx:55` to `../../lib/theme` and delete `src/hooks/useTheme.ts`.
- **Estimated Size:** Tiny (~7 lines removed)

### A11 — Duplicate default + named exports (5 files)
- **File:Line:** `src/components/projector/AuctionTicker.tsx:215`, `src/components/projector/CreditsScene.tsx:1146`, `src/components/projector/IdleBoard.tsx:43`, `src/components/projector/SummaryScene.tsx:226`, `src/features/holo/index.tsx:514`
- **Evidence:** `knip` reports 5 duplicate exports: the 4 projector scenes are only imported by named export (default export is unused), while `HoloPage` is only imported by default export via `App.tsx` lazy route (named export `HoloPage` is unused).
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Drop the 4 unused `export default` lines in `src/components/projector/*` and remove `export` from the named `function HoloPage` in `src/features/holo/index.tsx` (keeping `export default HoloPage`).
- **Estimated Size:** Tiny (5 lines changed)

### A12 — Unnecessarily exported internal helpers, `*Service` singletons, `constants.ts` values, and 37 unused exported types
- **File:Line:** Across `src/lib/data/*.ts`, `src/lib/constants.ts:1,42,59,67`, `src/lib/theme.tsx:14-81`, `src/lib/lazyWithRetry.ts:3-63`, `src/lib/imageCompression.ts:7-8,125`, `src/lib/seasonBackup.ts:7,668`, `src/lib/shareCanvasUtils.ts:243`, `src/lib/resultsPoller.ts:328-332`, `src/lib/registrationStatusStore.ts:384-388`, `src/components/admin/AdminNav.tsx:37-48`, `src/components/public/DotMatrixBoard.tsx:6,72-87,2508`, `src/components/projector/*`, `src/components/credits/CreditsSection.tsx:9`, `src/components/home/SportArt.tsx:5`, `src/types/index.ts:273`
- **Evidence:** `knip` identified 76 unused exports and 37 unused exported types. Note: **most of these functions are actively used internally within their own modules** (e.g., `sendProjectorImage`, `clearProjectorImage`, `sendProjectorImageLocal`, `clearProjectorImageLocal`, `isBroadcastChannelSupported` in `projectorImage.ts` are called by `sendProjectorImageAuto`/`clearProjectorImageAuto`; `buildQueueBulkAddSummary` in `auction.ts:657` is called at line 738; `parseReelSettings` in `reels.ts:87` is called at lines 171/197/238; `validateSeasonBackup` in `seasonBackup.ts:668` is called at line 665; the 11 `*Service` objects are used by their own module wrappers). Only the `export` keyword is unused.
- **Confidence:** Certain (internal usage verified) | **Risk:** Low
- **Proposed Action:** Un-export internal-only helpers/constants/types (do **not** delete their bodies). Keep `export` on any helper intentionally exposed for future unit tests if desired.
- **Estimated Size:** Medium (~80 `export` keyword removals across ~25 files)

### A13 — Unreferenced images in `/public/images` (~1.35 MB) — *Needs Decision*
- **File:Line:** `public/images/about.jpg` (328 KB), `public/images/help.jpg` (339 KB), `public/images/desktop.jpg` (359 KB), `public/images/mobile.jpg` (323 KB)
- **Evidence:** `grep -rnE 'about\.jpg|help\.jpg|desktop\.jpg|mobile\.jpg' src/ index.html vercel.json` returns 0 matches. They are only mentioned in `docs/PROJECT_REFERENCE.md:68`. *(By contrast, all 8 `fieldr-flame-loop*.webp` and 2 `fieldr-flame-still-*.png` assets ARE referenced dynamically in `src/components/layout/FooterMark.tsx:140-144`.)*
- **Confidence:** Unsure *(Markdown stored in the live Supabase `site_settings` rows `about_page` / `help_page` could reference `/images/about.jpg` or `/images/help.jpg` at runtime)* | **Risk:** Medium
- **Proposed Action:** Confirm whether live CMS markdown (`about_page` / `help_page` in Supabase `site_settings`) or external links reference these 4 JPEGs; delete any confirmed unused (~1.35 MB saved in `dist/`).
- **Estimated Size:** Small (4 binary files, ~1.35 MB)

### A14 — Direct `console.error` call bypassing `logError`
- **File:Line:** `src/features/holo/index.tsx:658`
- **Evidence:** `grep -rn 'console\.' src/ scripts/` shows 0 `console.log` calls in `src/` (only in `scripts/generate-test-report.mjs`). All error logging in `src/` goes through `logError` (`src/lib/logger.ts:2`) except `ErrorBoundary.tsx:95` (intentional React boundary) and `src/features/holo/index.tsx:658` (`console.error(...)`).
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Route `src/features/holo/index.tsx:658` through `logError` for consistency.
- **Estimated Size:** Tiny (2 lines changed)

---

## B. Stale Code and Docs

### Removed-Features Leftover Checklist

| Removed Feature | Status in Code | Status in Docs | Finding ID |
| --- | --- | --- | --- |
| Owner announcements (admin card, owner strip, realtime topic, docs) | **Clean** (`OwnerAnnouncementStrip.tsx` deleted; remaining `announcement` matches are Projector broadcast announcements & Homepage ticker) | **Clean** | — |
| Max Bid calculator on Owner Panel | **Clean** in UI (`max_squad_size` in Admin Setup is still live for SQL bidding cap) | **Heavily stale** in `docs/PROJECT_REFERENCE.md` | **B3** |
| Players Bought & Shortlist sections | Minor leftover: unused `purse_after` calc (**A4**) + defensive `ownerOverview.players_bought` fallback (`SeasonTeamDetailPage.tsx:781`) | `owner_shortlist` noted as unused DB table (`docs/PROJECT_REFERENCE.md:116, 165, 486`) | **A4, B4** |
| Demo mode | **Clean** (0 references) | **Clean** | — |
| PWA support | Transitional cleanup (`main.tsx:19-75`) + `apple-touch-icon` (`index.html:27`, `icon-192.png`) — *Needs Decision* | **Clean** | **B2** |
| Rehearsal mode | **Leftovers present** in `RegistrationSetupCard.tsx` (live admin UI copy + dead branch) and `AdminSeasons.tsx` (dead badge) | **Heavily stale** in `docs/PROJECT_REFERENCE.md` | **A7, B1, B5** |
| Volunteer roles | **Clean** (0 references) | **Clean** | — |
| Console shortcuts | **Clean** (0 references; all `keydown` handlers are accessible widget Escape/Arrow handlers) | **Clean** | — |

*(Also checked `TODO` / `FIXME` / `HACK` / `XXX` across `src/`: 0 matches.)*

### B1 — Rehearsal mode copy & dead logic leftovers in Admin UI
- **File:Line:** `src/components/admin/RegistrationSetupCard.tsx:151-157, 182-187, 375, 390`, `src/pages/admin/AdminSeasons.tsx:400-402, 435-448`
- **Evidence:** Visible admin UI labels still read `"Target Season (Active Non-Rehearsal)"` (`RegistrationSetupCard.tsx:375`) and `"No active non-rehearsal season..."` (`RegistrationSetupCard.tsx:390`), alongside unreachable `isRehearsal` checks in both components (see **A7**).
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Remove the unreachable `isRehearsal` code and update the two labels to `"Target Season (Active)"` / `"No active season..."`.
- **Estimated Size:** Small (~35 lines changed/removed)

### B2 — PWA leftovers (`cleanupLegacyServiceWorkers` and `apple-touch-icon`) — *Needs Decision*
- **File:Line:** `src/main.tsx:19-75`, `index.html:27`, `public/images/icons/icon-192.png`
- **Evidence:** `src/main.tsx` runs `cleanupLegacyServiceWorkers()` on every boot (gated by `localStorage` key `fieldr_legacy_sw_cleaned_v1`) to unregister old PWA service workers and clear `caches`. `index.html:27` still links `<link rel="apple-touch-icon" href="/images/icons/icon-192.png" />` pointing to the old PWA icon directory.
- **Confidence:** Unsure *(keeping `cleanupLegacyServiceWorkers` may still be desired for returning users who have not visited since PWA removal, and `apple-touch-icon` still provides an icon for iOS home-screen bookmarks)* | **Risk:** Low
- **Proposed Action:** Confirm with owner whether (a) enough time has elapsed to delete `cleanupLegacyServiceWorkers` from `src/main.tsx`, and (b) `apple-touch-icon` / `public/images/icons/icon-192.png` should stay or be removed.
- **Estimated Size:** Small (~60 lines + 1 icon file if removed)

### B3 — `docs/PROJECT_REFERENCE.md` still describes the old Owner Panel (Max Bid Calculator)
- **File:Line:** `docs/PROJECT_REFERENCE.md:3, 20, 367-377, 431, 508, 568-571, 625`
- **Evidence:**
  - Lines 3 & 20 describe "remaining squad slots" and "max-bid math".
  - **Section 13 (lines 367–377)** documents the removed **Max Bid Calculator** (formula, Target squad size stepper, warning states) and omits the current Owner Panel sections (**Squad by Year**, **Acquisition Log**, **Squad Share Card**, **Role Coverage**).
  - Lines 431 & 508 state `max_squad_size` is "used by the Owner Panel Max Bid calculator".
  - **Section 20(e) Team Owner Handbook source (lines 568–571)** still instructs team owners to check **Max Bid** and adjust **Target squad size** before raising their paddle.
  - **Glossary (line 625)** still defines **Max Bid**.
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Rewrite Section 13, Section 20(e), lines 3/20/431/508, and Glossary to accurately describe the current Owner Panel (`SeasonTeamDetailPage.tsx`).
- **Estimated Size:** Medium (~45 lines edited)

### B4 — Defensive `players_bought` fallback & `owner_shortlist` doc references — *Needs Decision*
- **File:Line:** `src/pages/public/SeasonTeamDetailPage.tsx:781`, `docs/PROJECT_REFERENCE.md:116, 165, 486`
- **Evidence:** `SeasonTeamDetailPage.tsx:781` reads `ownerOverview.bought_players ?? ownerOverview.players_bought` when parsing the live `owner_team_overview` RPC response. `docs/PROJECT_REFERENCE.md` still documents the unused `owner_shortlist` table (already accurately marked as unused in UI).
- **Confidence:** Unsure *(cannot inspect live RPC body to know if `players_bought` key is ever returned)* | **Risk:** Medium
- **Proposed Action:** Leave `SeasonTeamDetailPage.tsx:781` untouched unless confirmed the live `owner_team_overview` RPC always returns `bought_players`; keep or trim `owner_shortlist` doc note per preference.
- **Estimated Size:** Tiny (1–4 lines)

### B5 — `docs/PROJECT_REFERENCE.md` still documents Rehearsal Mode as a live feature
- **File:Line:** `docs/PROJECT_REFERENCE.md:19, 153, 199, 201, 240, 357-358, 500-509, 513, 628`
- **Evidence:** Mentions `is_rehearsal` on `seasons`, claims Rehearsal seasons are created in Admin Seasons, and devotes **Section 20(a) (lines 500–509)** and **Glossary (line 628)** to running a rehearsal season.
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Remove rehearsal workflow steps and glossary entry from `docs/PROJECT_REFERENCE.md`; keep Section 20(a) focused on creating and activating a real season.
- **Estimated Size:** Medium (~30 lines edited)

### B6 — General drift in `docs/PROJECT_REFERENCE.md` (tech stack, routes, credits, tests, fixed bugs)
- **File:Line:** `docs/PROJECT_REFERENCE.md:41, 54, 63, 68, 175, 243, 467, 485, 525, 599, 609` + Section 1 (Tech Stack) & Section 4 (Routes)
- **Evidence:**
  1. **Tech Stack:** Lists `three ^0.183.2` (not installed — `/holo` uses `vgpu ^0.6.0` WebGPU/WGSL) and `eslint-plugin-react-refresh` (not in `package.json`); omits `sonner` and `remark-breaks`; lists outdated versions for `react`, `@vitejs/plugin-react`, `react-router-dom`, `tailwindcss`, `motion`, `@supabase/supabase-js`, `vitest`, `eslint`, `typescript-eslint`.
  2. **Public routes/pages:** Claims **16** public pages (line 54 & Section 4); misses `/credits` (`CreditsPage.tsx`), `/privacy` (`ContentPage` with `privacy_page`), and `rules_page` in `site_settings` (actual count: 17 public pages).
  3. **Credits cap & skip:** Lines 175, 243, 599 say `core` is capped at **5**; `src/lib/creditsConfig.ts` sets `MAX_CORE_PEOPLE = 12`. Also omits `/credits` public page and `projector_state.credits_skip_at` / skip-roll feature.
  4. **Test count:** Lines 41, 467, 609 say **6 files / 94 tests**; actual suite is **8 files / 100 tests** (missing `creditsGroups.test.ts` and `registrations.test.ts`).
  5. **Already-fixed bug listed as Known Limit:** Lines 485 & 525 warn that `deleteReviewedRegistrationEntry` targets `athlete_registrations`; `src/lib/data/registrations.ts:817` already targets `.from('registrations')`.
  6. **File inventory:** `src/hooks/` (line 63) omits `useDocumentTitle.ts`; `DotMatrixBoard.tsx` line count says 3,871 (actual 3,896); `supabase/` mentions only `LIVE_SCHEMA_SNAPSHOT.md` despite migration SQL files.
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Update these sections in `docs/PROJECT_REFERENCE.md` to match the current codebase.
- **Estimated Size:** Medium (~60 lines edited)

### B7 — Drift in `README.md`
- **File:Line:** `README.md:25, 32, 42, 45, 69, 101`
- **Evidence:**
  - Line 25 describes `ResultsPage.tsx` as "match scoreboards" (it is the live auction results & stats page).
  - Line 32 lists `AdminRegistrationsTab.tsx` under `src/pages/admin/` (actually `src/components/admin/AdminRegistrationsTab.tsx`).
  - Line 42 lists unused `SegmentedControl` in the UI kit overview.
  - Line 45 omits `shareCreditsImage.ts` alongside other share-image helpers.
  - Line 69 instructs running SQL files in `/supabase` to initialise the database (contradicts the standing rule that `/supabase/*.sql` does not match the live DB).
  - Line 101 references `LICENSE`, while the repo file is `LICENCE`.
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Fix the 6 inaccurate lines in `README.md`.
- **Estimated Size:** Small (~10 lines edited)

### B8 — Duplicated `LazyNavigationMenu` logic in `HomePage.tsx`
- **File:Line:** `src/pages/public/HomePage.tsx:38-43, 234-255, 567-574` vs `src/components/layout/LazyNavigationMenu.tsx`
- **Evidence:** `HomePage.tsx` defines its own `lazy(() => import('../../components/layout/NavigationMenu'))`, `menuLoaded` state, and `<Suspense>` wrapper, duplicating `LazyNavigationMenu` used by every other public page.
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Replace the inline lazy wrapper in `HomePage.tsx` with `<LazyNavigationMenu />`.
- **Estimated Size:** Small (~25 lines removed)

### B9 — Duplicated `SPORT_ORDER` constants & `prefers-reduced-motion` listeners
- **File:Line:**
  - `SPORT_ORDER = ['Cricket', 'Futsal', 'Volleyball']` duplicated in `src/pages/public/TeamsPage.tsx:65`, `src/pages/public/ResultsPage.tsx:38`, `src/pages/admin/AdminTeams.tsx:49` (and `KNOWN_SPORT_SLUGS` in `src/pages/public/RosterSportPage.tsx:38`) alongside canonical `SPORTS` in `src/lib/sports.ts`.
  - `window.matchMedia('(prefers-reduced-motion: reduce)')` listener boilerplate duplicated across 9 files (`theme.tsx`, `BackToTopButton.tsx`, `HeroWord.tsx`, `TickerStrip.tsx`, `FooterMark.tsx`, `ProjectorConfetti.tsx`, `DotMatrixBoard.tsx`, `HomePage.tsx`, `holo/index.tsx`).
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Derive `SPORT_ORDER` from `SPORTS` in `src/lib/sports.ts` (and optionally add a shared `usePrefersReducedMotion()` hook).
- **Estimated Size:** Small (~40 lines deduplicated)

### B10 — Local `PillRadioGroup` duplicates unused `SegmentedControl`
- **File:Line:** `src/pages/admin/AdminProjectorControl.tsx:240-275` vs `src/components/ui/SegmentedControl.tsx:20-76`
- **Evidence:** `AdminProjectorControl.tsx` implements its own generic `PillRadioGroup<T>` (used 8 times on lines 1351–2351) instead of using or deleting `SegmentedControl`.
- **Confidence:** Likely | **Risk:** Low
- **Proposed Action:** Either delete `SegmentedControl.tsx` (**A2**) and keep `PillRadioGroup` local, or promote `PillRadioGroup` into `SegmentedControl.tsx` if reused elsewhere.
- **Estimated Size:** Small

### B11 — Duplicate Confetti trigger controls in Admin UI — *Needs Decision*
- **File:Line:** `src/pages/admin/AdminLayout.tsx:108, 300`, `src/pages/admin/AdminSetup.tsx:929, 2365`
- **Evidence:** `AdminLayout` renders a persistent floating Confetti button across all admin tabs, while `AdminSetup` (`Display -> Effects`) also maintains its own cooldown/error state and `triggerConfetti` "Test Confetti" button right next to the fall-speed slider.
- **Confidence:** Unsure *(the Effects card test button next to the speed slider is likely intentional UX)* | **Risk:** Low
- **Proposed Action:** Confirm whether keeping both is intentional; if kept, no change needed (optionally share cooldown helper).
- **Estimated Size:** Tiny (if changed)

### B12 — Thin `src/lib/data.ts` barrel shim used inconsistently
- **File:Line:** `src/lib/data.ts:1-2` (imported by 22 files in `src/pages/admin/*`, `src/components/admin/*`, `RegisterPage`, `ReelsPage`, `ReelSubmitPage`), while newer public pages import directly from `src/lib/data/*`
- **Evidence:** `src/lib/data.ts` is a 2-line re-export of `./data/index` which star-exports all 17 data modules. Importing from `src/lib/data` works via tree-shaking in Rollup, but widens the module graph for TypeScript/Vite HMR and pulls barrel re-exports unnecessarily.
- **Confidence:** Likely | **Risk:** Low
- **Proposed Action:** Low priority — keep as-is unless standardising imports to direct `src/lib/data/<domain>` paths.
- **Estimated Size:** Medium (22 import updates if consolidated)

---

## C. Optimisation Candidates

### Per-Page Realtime & Polling Inventory

| Page / Route | Supabase Realtime Channels | `BroadcastChannel` | Polling / Timer `setInterval`s | Overlap / Redundancy Flagged |
| --- | --- | --- | --- | --- |
| **Owner Panel** (`/seasons/:seasonId/teams/:teamId` when signed in as owner) | **0** | 0 | **1 data poller (20s)** (`SeasonTeamDetailPage.tsx:398`) | **YES (Severe):** Every 20s fires **7 Supabase queries** (`owner_team_overview` RPC + `public_results` sale times + `getActiveSeason` + `getSeason` + `getPublicTeams` + `getPublicPlayersBySeason` [all sports!] + `getSports`). See **C1**. |
| **Projector** (`/projector`) | **5** (`projector_state_${seasonId}`, `auction_settings_${seasonId}`, `teams_${seasonId}`, `players_${seasonId}`, `projector_image_${seasonId}`) | **1** (`fieldr-projector-image-${seasonId}`) | **1 data poller (30s)** `readIdleStyleOnce` (`ProjectorPage.tsx:1040`) + **1 data poller (20s–120s)** via `usePublicResults()` in `AuctionTicker` & `SummaryScene` + **1 status poller (3s)** (`ConnectionDot` -> `useConnectionStatus`) | **YES (High):** `AuctionTicker` (in `auction` mode) and `SummaryScene` (in `summary` mode) poll `public_results` every 20s even though `ProjectorPage` already receives live `players` and `teams` via realtime! Plus 4 `postgres_changes` channels could be multiplexed into 1, and `site_settings` (`idle_style`) is polled instead of subscribed. See **C2**. |
| **Results** (`/results`) | **0** | 0 | **1 data poller (20s -> 120s backoff)** (`resultsPoller.ts`, pauses when hidden) + **2 separate 1s UI timers** (`UpdatedAgoText` `ResultsPage.tsx:68` & `soldTickTimer` `ResultLedgerRow.tsx:39,49`) | **Minor:** Data polling is well-designed (version-checked + backoff), but two independent 1s `setInterval`s tick concurrently while visible (**C12**). |
| **Admin** (`/admin`, all tabs) | **2** (`admin_db_sync_${seasonId}` with 8 `postgres_changes` listeners + `admin-sync` Broadcast/Presence) | 0 | **1 status poller (3s)** (`ConnectionBanner` -> `useConnectionStatus`) + **1 UI timer (1s)** (`ConnectionBanner.tsx:23` when offline) | **YES (High):** `useAdminRealtime` ignores `markLocalMutation`, causing double/triple refetches after every admin action; `teams` + `purse_transactions` topics both call `getTeams(seasonId)` in parallel; `onRefresh={loadAllData}` refetches all 6 admin tables on single-slice edits (**C3**, **C4**). |
| **Reels** (`/reels`) | **0** | 0 | **1 UI timer (30s)** (`ReelsPage.tsx:102` phase clock) | Clean. |
| **Home / Rosters / Teams / Player Profile / Credits / Rules / Register** | **0** | 0 | **0** | Clean (in-memory + `localStorage` caching). |

---

### C1 — Owner Panel 20s polling fires 7 Supabase queries (including static metadata & full-season roster)
- **File:Line:** `src/pages/public/SeasonTeamDetailPage.tsx:243-374, 381-403`
- **Evidence:** Every 20 seconds (`OWNER_PANEL_REFRESH_MS = 20_000`), `runRefresh` executes `Promise.all([fetchOwnerOverview({ silent: true }), loadData({ force: true })])`. `fetchOwnerOverview` runs 2 queries (`owner_team_overview` RPC + `public_results` sale timestamps), and `loadData({ force: true })` runs **5 more queries**: `getActiveSeason()`, `getSeason(seasonId)`, `getPublicTeams(seasonId)`, `getPublicPlayersBySeason(seasonId)` (every player across **all sports**), and `getSports()`. Static metadata (`activeSeason`, `season`, `sports`, `teams`) never changes during live bidding, and `public_players` for other sports is unnecessary every 20s.
- **Confidence:** Certain | **Risk:** Medium
- **Proposed Action:** Split live Owner Panel refresh from initial page metadata load: on the 20s timer, only call `fetchOwnerOverview({ silent: true })` (or gate with a lightweight version check like `resultsPoller`), and update `teamPlayers` from the overview payload or only refetch `getPublicPlayersBySeason` when `bought_players.length` changes. This cuts Owner Panel polling traffic by **~70%** and eliminates unnecessary full-roster JSON diffs every 20s.
- **Estimated Size:** Medium (~40 lines changed)

### C2 — Projector: overlapping `usePublicResults()` poller + 5 separate Realtime channels + 30s `site_settings` poller + full-table refetches
- **File:Line:**
  - `src/components/projector/AuctionTicker.tsx:184` & `src/components/projector/SummaryScene.tsx:189` (`usePublicResults()` 20s polling)
  - `src/pages/public/ProjectorPage.tsx:1040-1055` (`30s` `setInterval` polling `site_settings` for `idle_style`)
  - `src/pages/public/ProjectorPage.tsx:1369-1396` (4 separate `postgres_changes` channels + 1 broadcast channel = 5 Supabase Realtime channels)
  - `src/lib/data/players.ts:710-747` (`subscribeToPlayers`) & `src/lib/data/teams.ts:424-461` (`subscribeToTeams`) (full-season refetch on every single row change, no resync on channel reconnect)
- **Evidence:** While `/projector` is open in `auction` (with ticker) or `summary` mode, `ProjectorPage` already holds live `players` and `teams` synced by Realtime, yet `AuctionTicker` and `SummaryScene` start `resultsPoller.ts`, issuing extra `get_public_results_version` + paginated `public_results` queries every 20s. Meanwhile 4 separate Supabase channels listen to the same `season_id` (unlike `useAdminRealtime`, which multiplexes 8 table listeners onto 1 channel).
- **Confidence:** Certain | **Risk:** Medium
- **Proposed Action:**
  1. Pass `players` and `teams` (or derived summary/ticker rows) from `ProjectorPage` into `AuctionTicker` and `SummaryScene` instead of running `usePublicResults()` (or only fetch sale timestamps once if needed for recency sorting).
  2. Multiplex the 4 `postgres_changes` subscriptions (`projector_state`, `auction_settings`, `teams`, `players`, plus `site_settings` for `idle_style`) onto **1** Supabase Realtime channel on `ProjectorPage`, eliminating 3 channels and the 30s `site_settings` polling timer.
  3. Consider patching single-row `payload.new` updates for `teams` (purse changes) and `projector_state` instead of full-table refetches on every bid/sale.
- **Estimated Size:** Large (~120 lines across `ProjectorPage.tsx`, `AuctionTicker.tsx`, `SummaryScene.tsx`)

### C3 — Admin double/triple fetching after mutations & overlapping realtime handlers
- **File:Line:**
  - `src/hooks/useAdminRealtime.tsx:163-250` (does **not** check `isRealtimeSuppressed`, even though 30+ call sites invoke `markLocalMutation(...)`)
  - `src/pages/admin/AdminPage.tsx:125-126, 366-394` (`refreshTeamsOnly` and `refreshTransactionsOnly` both call `getTeams(seasonId)` in parallel when a sale or purse change triggers both `teams` and `purse_transactions` topics)
  - `src/pages/admin/AdminPage.tsx:461, 475, 487, 501, 511, 526, 540` (passes full 6-table `onRefresh={loadAllData}` to 7 admin tabs)
  - `src/pages/admin/AdminAuction.tsx:617, 641, 657, 674` (after mutations, runs `fetchLiveAuctionState()` + sometimes `onRefresh()`, then realtime refetches again 300ms later)
- **Evidence:** `grep -rn 'isRealtimeSuppressed' src/` proves `isRealtimeSuppressed` is only checked in `subscribeToPlayers`/`subscribeToTeams`/`subscribeToAuction` (used by `ProjectorPage`), **never** in `useAdminRealtime.tsx`. Every admin write therefore triggers (1) an immediate manual refresh (`fetchLiveAuctionState` or 6-table `loadAllData`) AND (2) a duplicate realtime refresh 300ms later, plus duplicate `getTeams()` calls when `teams` and `purse_transactions` fire together.
- **Confidence:** Certain | **Risk:** Medium
- **Proposed Action:**
  1. Remove the redundant `getTeams(seasonId)` call inside `refreshTransactionsOnly` (`AdminPage.tsx:383`) since `teams` topic already refreshes teams (or coalesce `teams` + `purse_transactions` into a single debounced refresh).
  2. Wire `isRealtimeSuppressed` (or a per-topic timestamp) into `useAdminRealtime.tsx` for self-originated mutations that already refreshed locally, OR remove redundant `onRefresh()` calls where realtime handles the update.
  3. Pass slice-specific refresh callbacks (`refreshTeamsOnly`, `refreshPlayersOnly`, `refreshSeasonsOnly`) instead of full 6-table `loadAllData` to `AdminTeams`, `AdminPurses`, `AdminPlayers`, `AdminSeasons`, `AdminSetup`, and `AdminProjectorControl`.
- **Estimated Size:** Medium (~80 lines across `AdminPage.tsx`, `useAdminRealtime.tsx`, `AdminAuction.tsx`)

### C4 — `AdminSetup` realtime subscription can overwrite unsaved Markdown edits
- **File:Line:** `src/pages/admin/AdminSetup.tsx:493-495`
- **Evidence:** `useAdminRealtimeTopics(['site_settings'], () => { void loadSettings() })` unconditionally reloads all `site_settings` and calls `setPageTitle`/`setPageBody` (`AdminSetup.tsx:444-456`), even if the admin is mid-edit on a Markdown page (About/Help/Rules/Privacy) and another admin toggles a different `site_settings` key (like ticker speed or confetti speed).
- **Confidence:** Likely | **Risk:** Medium
- **Proposed Action:** Guard `setPageTitle`/`setPageBody` (and other dirty form fields) inside `loadSettings()` so remote updates do not clobber dirty local drafts.
- **Estimated Size:** Small (~15 lines changed)

### C5 — `inlineEntryCss` bloats `dist/index.html` to 170 KB & duplicates emitted CSS
- **File:Line:** `vite.config.ts:12-32`, `src/index.css` (171 KB compiled; includes ~10.6 KB of 428 `--sa-*` SportArt CSS variables only used on Home/Rosters)
- **Evidence:** `npx vite build` produces a **170 KB** `dist/index.html` because `inlineEntryCss` replaces `<link rel="stylesheet">` with an inline `<style>` containing the entire Tailwind + custom CSS bundle, while still leaving `dist/assets/index-*.css` (168 KB) on disk. Because `index.html` is never long-term cached (`Cache-Control: no-cache` on Vercel), every hard reload or fresh visit re-downloads ~170 KB of CSS inside HTML instead of serving an immutable cached stylesheet (gzipped ~24 KB) from CDN.
- **Confidence:** Likely | **Risk:** Medium *(affects first-paint strategy vs repeat-visit caching)*
- **Proposed Action:** Measure FCP vs repeat-load cost; if repeat-visit bandwidth matters more than avoiding 1 CSS request, remove `inlineEntryCss` (letting Vite serve immutable hashed `index-*.css`). Separately, code-split the 428 `--sa-*` SportArt rules into a CSS file imported only by `SportArt.tsx` so non-Home/Rosters pages don't parse them.
- **Estimated Size:** Small (~25 lines in `vite.config.ts` / `SportArt`)

### C6 — `AdminSetup` eagerly bundles Holo effects cards & `FooterMark` into its 114.91 kB chunk
- **File:Line:** `src/pages/admin/AdminSetup.tsx:61-62` (`AdminHoloGlitterCard`, `AdminHoloPulsateCard`, `FooterMark`)
- **Evidence:** `AdminSetup-*.js` is the largest admin page chunk (**114.91 kB**). `AdminHoloGlitterCard` (650 lines), `AdminHoloPulsateCard` (355 lines), and `FooterMark` are statically imported at the top of `AdminSetup.tsx`, even though they are only rendered when the admin clicks `Display -> Effects` or `Display -> Homepage`.
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Lazy-load `AdminHoloGlitterCard`, `AdminHoloPulsateCard`, and `FooterMark` with `lazyWithRetry` inside `AdminSetup.tsx` (matching how `CreditsSetupCard`, `ReelsSetupCard`, `RulesSetupCard`, and `HandbookSetupCard` are already lazy-loaded).
- **Estimated Size:** Small (~15 lines changed; trims ~25–35 kB from `AdminSetup` chunk)

### C7 — `SeasonTeamDetailPage` eagerly imports `NavigationMenu` instead of `LazyNavigationMenu`
- **File:Line:** `src/pages/public/SeasonTeamDetailPage.tsx:14, 577`
- **Evidence:** Every other public page uses `LazyNavigationMenu` so `NavigationMenu` (10.49 kB) only loads when the user opens the menu. `SeasonTeamDetailPage.tsx` statically imports `NavigationMenu` directly.
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Switch `SeasonTeamDetailPage.tsx` to `LazyNavigationMenu`.
- **Estimated Size:** Tiny (2 lines changed)

### C8 — `AthleteCard` on Homepage loads full-resolution `photo_url` on small deck cards
- **File:Line:** `src/components/home/AthleteCard.tsx:82`
- **Evidence:** `const photoSrc = player.photo_url || player.photo_thumb_url || ''` prefers the full-size image (up to 1600px JPEG/WebP) over `photo_thumb_url` (optimized 400px thumbnail) on small homepage deck cards (~200–340px wide), whereas `RosterPlayerCard.tsx:24`, `ResultLedgerRow.tsx:164`, and `SeasonTeamDetailPage.tsx:798` all prefer `photo_thumb_url`.
- **Confidence:** Likely | **Risk:** Low *(visual crispness on high-DPI desktop cards should be checked — 400px thumb is sharp at 200px 2x, slightly soft if card renders >300px at 2x)*
- **Proposed Action:** Prefer `photo_thumb_url || photo_url` on `AthleteCard.tsx` (or use `srcSet` with `photo_thumb_url 400w, photo_url 1200w` and `sizes="(max-width: 640px) 220px, 300px"` so the browser chooses optimally).
- **Estimated Size:** Tiny (~5 lines changed)

### C9 — Oversized / silently-truncated Supabase queries (`getPublicPlayerSportRows`, `.select('*')`)
- **File:Line:**
  - `src/lib/data/players.ts:885-895` (`getPublicPlayerSportRows` fetches up to 1,000 rows from `public_players` just to count Cricket/Futsal/Volleyball on `HomePage` and `RostersPage`, and silently truncates if a database exceeds 1,000 rows across seasons!)
  - `src/lib/data/players.ts:232, 403, 495, 565, 631, 678` (`.select('*, athletes(...)')` fetches all columns including `notes` and timestamps even where not displayed)
  - `src/lib/data/reels.ts:362, 389` (`.select('*')` on `reel_submissions`)
- **Confidence:** Certain | **Risk:** Low–Medium
- **Proposed Action:**
  1. Filter `getPublicPlayerSportRows(seasonId)` by `.eq('season_id', seasonId)` in SQL (currently it fetches **all seasons** and filters `r.season_id === active.id` client-side in `HomePage.tsx` and `RostersPage.tsx` — fixing this avoids multi-season row bloat and the 1,000-row cap!).
  2. Replace `.select('*')` in `reels.ts:362, 389` with explicit column lists; trim unused columns in `players.ts` where safe.
- **Estimated Size:** Small (~20 lines changed)

### C10 — 10 ESLint `react-hooks/exhaustive-deps` warnings (broken memoisation & stale-closure risks)
- **File:Line:**
  1. `src/pages/admin/AdminProjectorControl.tsx:321` — `safeTeams` fallback array is recreated each render, invalidating `useMemo` at line 835 on **every single render**!
  2. `src/pages/admin/AdminAuction.tsx:376` — missing dep `'stagePlayer'`
  3. `src/pages/admin/AdminSetup.tsx:487` — missing deps `'loadCarousel'`, `'loadSettings'`, `'loadSportsAndUsage'`
  4. `src/pages/public/PlayerProfilePage.tsx:168` — missing dep `'loadData'`
  5. `src/pages/public/ProjectorPage.tsx:1166` — missing dep `'readConfettiFallSpeedOnce'`
  6. `src/pages/public/ProjectorPage.tsx:1914` — missing dep `'broadcastStripEase'`
  7. `src/pages/public/ProjectorPage.tsx:1955` — missing dep `'broadcastStripEase'`
  8. `src/pages/public/SeasonTeamDetailPage.tsx:241` — missing dep `'fetchOwnerOverview'`
  9. `src/pages/public/SeasonTeamDetailPage.tsx:374` — missing dep `'loadData'`
  10. `src/pages/public/TeamsPage.tsx:150` — missing dep `'teams.length'`
- **Confidence:** Certain | **Risk:** Low–Medium *(must preserve mount-only or non-looping semantics carefully when stabilizing callbacks with `useCallback` / refs / module constants)*
- **Proposed Action:** Stabilize `safeTeams` with `useMemo` (or module-level `EMPTY_TEAMS` constant), move constant `broadcastStripEase` outside the component, and wrap/stabilize the remaining callbacks so `npx eslint src` passes with **0 warnings**.
- **Estimated Size:** Small–Medium (~40 lines across 7 files)

### C11 — Missing memoisation & per-render work in `SeasonTeamDetailPage` and `TeamsPage`
- **File:Line:**
  - `src/pages/public/SeasonTeamDetailPage.tsx:105` (calls `getCachedTeamDetail` on every render instead of `useMemo`/initializer)
  - `src/pages/public/SeasonTeamDetailPage.tsx:778-1145` (runs JSX IIFEs computing `boughtPlayers`, `yearCounts`, `acquisitionLog`, `roleCoverageCounts`, and grouped rosters on every render — including whenever the navigation menu or modal opens/closes)
  - `src/pages/public/TeamsPage.tsx:153-170` (computes `knownSports`, `extraSports`, and `groupedSports` on every render without `useMemo`)
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Extract the derived `boughtPlayers`, `yearCounts`, `acquisitionLog`, `roleCoverageCounts`, and `groupedSports` computations into `useMemo` hooks; memoize or lazy-init `cachedDetail`.
- **Estimated Size:** Medium (~60 lines refactored)

### C12 — Two concurrent 1-second `setInterval` timers on `ResultsPage`
- **File:Line:** `src/pages/public/ResultsPage.tsx:68` (`UpdatedAgoText`) & `src/components/public/ResultLedgerRow.tsx:39, 49` (`soldTickTimer`)
- **Evidence:** When `/results` is visible, `UpdatedAgoText` ticks every 1s to update `"Updated Xs ago"` while `ResultLedgerRow`'s shared external store also ticks every 1s to update `"Sold Xs ago"` labels across all rows. Both already pause when hidden, which is good, but they wake the main thread on two unsynchronised 1s timers (and after 60s, `"Xm ago"` only needs 15s–30s granularity).
- **Confidence:** Certain | **Risk:** Low
- **Proposed Action:** Share one visibility-aware 1s clock store between `UpdatedAgoText` and `ResultLedgerRow` (removing one timer and aligning React state updates into a single commit).
- **Estimated Size:** Small (~20 lines changed)

### C13 — `AdminSetup.tsx` (2,899 lines) monolith re-renders on every keystroke/slider tick
- **File:Line:** `src/pages/admin/AdminSetup.tsx:1-2899`
- **Evidence:** `AdminSetup.tsx` holds ~60 `useState` hooks in one component. Typing a character into a Markdown editor (`pageBody`) or dragging the ticker/confetti slider re-evaluates all derived state and JSX for the entire Setup component.
- **Confidence:** Likely | **Risk:** Medium
- **Proposed Action:** Split `AdminSetup.tsx` into focused, lazy-loaded tab components (`SetupHomepageSection`, `SetupAuctionSection`, `SetupEffectsSection`, `SetupContentSection`, `SetupSportsSection`, `SetupSeasonToolsSection`), matching the existing pattern used for `CreditsSetupCard`, `ReelsSetupCard`, `RulesSetupCard`, and `HandbookSetupCard`.
- **Estimated Size:** Large (multi-file refactor; defer to a dedicated batch)

### C14 — `ProjectorPage.tsx` (2,650+ lines) & `DotMatrixBoard.tsx` (3,896 lines) size note
- **File:Line:** `src/pages/public/ProjectorPage.tsx`, `src/components/public/DotMatrixBoard.tsx`
- **Evidence:** Both are already lazy-loaded on their own chunks (`ProjectorPage` = 107.75 kB, `DotMatrixBoard` = 49.28 kB), so they do **not** impact initial public load. Internally, `ProjectorPage` has heavy scene JSX in one component where sub-scene memoisation could help if frame drops occur during animations.
- **Confidence:** Likely | **Risk:** High *(complex live-stage choreography)*
- **Proposed Action:** Leave structural splitting out of cleanup unless projector frame timing issues are observed; focus projector work on **C2** and **C10**.
- **Estimated Size:** Large (optional / deferred)

---

## Suggested Batches (Safest First)

| Batch | Focus | Included Finding IDs | Overall Risk | Estimated Effort |
| --- | --- | --- | --- | --- |
| **Batch 1** | Zero-risk dead code, dead UI files, dead CSS, dead registration cache, duplicate imports, unused `useTheme` shim, rehearsal UI cleanup | `A1`, `A2`, `A3`, `A4`, `A5`, `A6`, `A7`, `A9`, `A10`, `A11`, `A14`, `B1` | **Low** | Small (~300 lines removed) |
| **Batch 2** | Documentation alignment (`PROJECT_REFERENCE.md` + `README.md`) — Owner Panel, Rehearsal, Tech Stack, Routes, Credits, Tests | `B3`, `B5`, `B6`, `B7` | **Low** | Medium (~145 lines edited in docs only) |
| **Batch 3** | Small, high-value frontend wins: lazy-loading, deduplication, ESLint 0-warning cleanup, memoisation, query filtering, image `srcSet` | `A8`, `B8`, `B9`, `C6`, `C7`, `C8`, `C9`, `C10`, `C11`, `C12` | **Low–Medium** | Medium (~200 lines changed) |
| **Batch 4** | Internal export hygiene (`knip` unused `export` keywords & unused exported types) | `A12` | **Low** | Medium (~80 `export` modifiers removed) |
| **Batch 5** | High-impact network & realtime optimisations (Owner Panel polling, Projector channel multiplexing & poller removal, Admin double-fetch & dirty-edit guard) | `C1`, `C2`, `C3`, `C4` | **Medium** | Medium–Large (~255 lines changed) |
| **Batch 6** | Architectural / decision-dependent items (CSS inlining strategy, `AdminSetup` split, optional assets/PWA removal once decided) | `A13`*, `B2`*, `B4`*, `B10`, `B11`*, `B12`, `C5`, `C13` | **Medium** | Variable (*items with `*` require decision first*) |

---

## Summary Table

| Category | Findings | Certain | Likely | Unsure | Low Risk | Medium Risk | High Risk |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **A. Dead Code** | 14 (`A1`–`A14`) | 12 | 1 | 1 | 13 | 1 | 0 |
| **B. Stale Code & Docs** | 12 (`B1`–`B12`) | 7 | 2 | 3 | 11 | 1 | 0 |
| **C. Optimisation Candidates** | 14 (`C1`–`C14`) | 10 | 4 | 0 | 6 | 7 | 1 |
| **Total** | **40** | **29** | **7** | **4** | **30** | **9** | **1** |

---

## Questions for Decision (Items Marked `Unsure` or Requiring Sign-Off)

1. **Unreferenced `/public/images` JPEGs (`A13` — 1.35 MB):** Do your live Supabase `site_settings` (`about_page` / `help_page` Markdown) or any external links reference `/images/about.jpg`, `/images/help.jpg`, `/images/desktop.jpg`, or `/images/mobile.jpg`? If not, should we delete them?
2. **Legacy PWA service-worker cleanup (`B2`):** Should `cleanupLegacyServiceWorkers()` in `src/main.tsx:19-75` stay for a while longer to catch returning visitors who previously installed the PWA, or is it safe to remove now?
3. **iOS `apple-touch-icon` (`B2`):** Should `<link rel="apple-touch-icon" href="/images/icons/icon-192.png" />` (`index.html:27`) and `public/images/icons/icon-192.png` be kept for iOS home-screen bookmarks, or removed as a PWA leftover?
4. **Owner Panel RPC key fallback & `owner_shortlist` doc note (`B4`):** Can you confirm whether the live `owner_team_overview` RPC ever returns `players_bought` (if unsure, we will leave `SeasonTeamDetailPage.tsx:781` untouched), and should `docs/PROJECT_REFERENCE.md` keep the note that `owner_shortlist` still exists as an unused DB table?
5. **CSS inlining in `vite.config.ts` (`C5`):** `inlineEntryCss` currently embeds the full 168 KB CSS directly into `dist/index.html` (170 KB). Was that done deliberately for single-request FCP on cold visits, or would you prefer standard cached `index-*.css` + code-splitting SportArt CSS?
6. **Duplicate Confetti button (`B11`) & `SegmentedControl` vs `PillRadioGroup` (`A2` / `B10`):** Should we keep the "Test Confetti" button in `AdminSetup -> Display -> Effects` alongside the floating Confetti button in `AdminLayout`, and should we simply delete `SegmentedControl.tsx` (keeping `PillRadioGroup` local in `AdminProjectorControl.tsx`)?
7. **Batch Approval:** Which batches (e.g., `Batch 1, Batch 2, Batch 3`) or individual finding IDs would you like me to execute in Phase 2?
