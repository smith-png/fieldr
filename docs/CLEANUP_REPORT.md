# Fieldr Code Health Check-Up & Cleanup Report

> **Audit Date:** 5 Dec 2026 *(Last updated: 18 Dec 2026)*  
> **Scope:** Full static audit, safe dead-code cleanup, and documentation sync of the Fieldr repository (`React 19 + Vite 8 + TypeScript 7 + Supabase`).  
> **Constraints honoured:** Live database is authoritative (no `/supabase/*.sql`, `LIVE_SCHEMA_SNAPSHOT.md`, RPC names, env var names, or DB column names touched); `manage-owner` Edge Function, `.github/workflows`, lockfiles, and `src/generated/testResults.ts` untouched; no behaviour, styling, or layout changes; uncertain items left untouched under **Questions for Decision**.

---

## Decisions Applied, 18 Dec 2026

All approved cleanup and reliability decisions (**A–G**) from **Questions for Decision** have been applied and verified, followed by syncing the System Map (`src/pages/public/systemMapData.ts`, `src/pages/public/systemMapJourneys.ts`) and reference docs:

- **A) D6 (Arcade prototype):** Deleted `src/pages/ArcadePage.tsx`, `src/lib/arcade/{game,nets,rally,stage,toss}.ts`, and `src/lib/arcade/arcade.test.ts` (10 tests), and removed unused `stagePillClass` from `src/components/stage/StageControls.tsx` (preserving `StageBtn`/`StageIconBtn` used by `CubePage`, `ChessPage`, and `Game1024Page`). Cleared all 3 `tsc --noEmit` errors.
- **B) D7 (Campus Dash prototype):** Deleted `src/pages/CampusPage.tsx`, `src/lib/campus/{animation,camera,campus.test,character,controls,scene,types}.ts` (8 tests), and `public/models/campus/*` (~11.8 MB). Kept `three` and shared dependencies used by `/cube`, `/chess`, and Projector Holo. Removed remaining Campus references across docs (`vercel.json`, `middleware.ts`, and `src/lib/seoRoutes.ts` had none).
- **C) D8 (Manual OG icon generator):** Kept `scripts/generate-og-icons.mjs` and `@resvg/resvg-js`. Added `"og:icons": "node scripts/generate-og-icons.mjs"` to `package.json` `scripts` (without adding it to `build`).
- **D) B3 (Legacy SW cleanup):** Removed `LEGACY_SW_CLEANUP_KEY` and `cleanupLegacyServiceWorkers()` from `src/main.tsx`. Kept font imports, CSS, and `<App />` mount unchanged.
- **E) C4 (`AdminSetup` unsaved Markdown guard):** Added per-field dirty tracking (`title` and `body` across `help_page`, `about_page`, `rules_page`, `privacy_page`) in `src/pages/admin/AdminSetup.tsx` so realtime `site_settings` updates refresh only non-dirty fields, while saving or switching tabs clears the dirty flags. Zero visual change.
- **F) D9 (`formatMoveNotation` split):** Extracted `formatMoveNotation` from `src/lib/chess/report.ts` into `src/lib/chess/notation.ts` and updated imports in `src/pages/ChessPage.tsx` and `src/lib/chess/report.ts` so `report.ts` stays cleanly lazy-loaded and Vite's `[INEFFECTIVE_DYNAMIC_IMPORT]` warning is gone.
- **G) Left as is (noted for reference):** `B4` (`ownerOverview.players_bought` fallback), `B6` (duplicate Admin confetti trigger), `B7` (`src/lib/data.ts` barrel), `C2` (Projector `usePublicResults()` poller & 5 channels), `C5` (`inlineEntryCss`), `C10` (5 remaining `react-hooks/exhaustive-deps` warnings), `C13` (`AdminSetup.tsx` size), `C14` (`ProjectorPage.tsx` & `DotMatrixBoard.tsx` size), `D10` (other files over 1,500 lines), and dormant registration email DB columns/RPC (`email`, `notify_consent`, `notified_at`, `notify_error`, `admin_get_registration_contacts`).

### Before vs After (18 Dec 2026 Decisions Pass)

| Check | Command | Baseline (18 Dec) | After Safe Cleanup (18 Dec) | After Decisions A–G (18 Dec) | Exit |
| --- | --- | --- | --- | --- | :---: |
| TypeScript | `npx tsc --noEmit` | 3 errors (`ArcadePage.tsx:125`) | 3 errors (`ArcadePage.tsx:125`) | **0 errors** | 0 |
| ESLint | `npx eslint src` | 1 error, 7 warnings | 0 errors, 5 warnings | **0 errors, 5 warnings** | 0 |
| Unit Tests | `npx vitest run` | 28 files, 326 tests | 28 files, 326 tests | **26 files, 308 tests passed** | 0 |
| Unused Code Scan | `npx --yes knip --no-progress` | 8 files, 2 devDeps, 51 exports, 21 types, 1 duplicate | 7 files, 2 devDeps, 20 exports, 8 types, 0 duplicates | **0 files, 1 devDep (`@typescript/typescript6` shim), 1 export (`getCanonicalUrl` for `build-og-pages.mjs`), 0 types, 0 duplicates** | 1* |
| Production Build | `npx vite build` | 18.19s; `dist/` = 19 MB; `dist/index.html` = 214 KB | 8.62s; `dist/` = 19 MB; `dist/index.html` = 214 KB | **4.60s; `dist/` = 7.4 MB; `dist/index.html` = 211 KB** *(0 dynamic-import warnings)* | 0 |
| `public/` Size | `du -sh public/` | 13 MB | 13 MB | **1.2 MB** | — |

*\*`knip` exit code 1 reflects only the known ESLint TS6 shim `devDependency` (`@typescript/typescript6`) and `getCanonicalUrl` (used dynamically by `scripts/build-og-pages.mjs`).*

---

## Follow-Up Audit, 18 Dec 2026

### Baseline vs Previous (11 Dec 2026 -> 18 Dec 2026)

| Check | Command | Previous (11 Dec 2026) | Baseline (18 Dec 2026) | Exit |
| --- | --- | --- | --- | :---: |
| TypeScript | `npx tsc --noEmit` | 0 errors | **3 errors** (all in unrouted `src/pages/ArcadePage.tsx:125`: `StageIcon.{coin,bat,ball}`) | 1 |
| ESLint | `npx eslint src` | 0 errors, 7 warnings | **1 error, 7 warnings** (`statusHealth.ts:9` unused `DAY_SECONDS` error + same 7 `react-hooks/exhaustive-deps` warnings) | 1 |
| Unit Tests | `npx vitest run` | 13 files, 147 tests passed | **28 test files, 326 tests passed** | 0 |
| Production Build | `npx vite build` | Built in 3.93s; `dist/` = 6.2 MB; `dist/index.html` = 171 KB | **Built in 18.19s; `dist/` = 19 MB; `dist/index.html` = 214 KB** (`index-*.css` = 211 KB; top JS: `RoomEnvironment-*.js` 586.68 kB, `vendor-react-*.js` 470.49 kB, `jspdf.es.min-*.js` 399.73 kB, `ChessPage-*.js` 342.99 kB, `index-*.js` 281.46 kB) | 0 |
| Unused Code Scan | `npx --yes knip --no-progress` | Clean (0 files/exports/types/duplicates; 1 false-positive devDep) | **8 unused files, 2 unused devDeps (`@resvg/resvg-js`, `@typescript/typescript6`), 51 unused exports, 21 unused exported types, 1 duplicate export (`Skeleton`)** | 1 |
| Dependency Scan | `npx --yes depcheck` | 0 unused runtime deps; 2 false-positive devDeps | **0 unused runtime deps**; 2 false-positive devDeps (`@typescript/typescript6`, `tailwindcss`) | 255 |

### Phase 1 Inventory (18 Dec 2026)

- **`TODO` / `FIXME` / `HACK` / `XXX` / `console.log` / commented-out code blocks in `src/`:** **0 matches** (`console.warn` / `console.error` only in `src/lib/logger.ts:2`, `src/components/layout/ErrorBoundary.tsx:95`, `src/lib/cube/report.ts:410,430`, `src/lib/cube/game.ts:171`, `src/pages/ChessPage.tsx:1269`, `src/pages/ArcadePage.tsx:115`, `src/pages/CubePage.tsx:127,180`).
- **Deleted-feature leftovers in `src/`:** Only the 2 pre-existing tracked items remain (`src/main.tsx:21-75` `cleanupLegacyServiceWorkers` [**B3**] and `src/pages/public/SeasonTeamDetailPage.tsx:625` `ownerOverview.players_bought` fallback [**B4**]). Zero leftovers for demo mode, rehearsal mode, volunteer roles, install prompts, old `/season` page, or old `/holo` route (`src/features/holo/` is live for Projector `holo` scene).
- **Files over 1,500 lines (15 files):** `src/components/public/DotMatrixBoard.tsx` (3,896), `src/pages/admin/AdminSetup.tsx` (3,444), `src/pages/public/ProjectorPage.tsx` (2,852), `src/pages/ChessPage.tsx` (2,706), `src/pages/admin/AdminProjectorControl.tsx` (2,620), `src/lib/campus/character.ts` (2,171), `src/pages/public/systemMapData.ts` (2,082), `src/pages/admin/AdminAuction.tsx` (1,839), `src/generated/testResults.ts` (1,785 — generated), `src/lib/chess/boardScene.ts` (1,743), `src/pages/public/SystemMapPage.tsx` (1,696), `src/pages/public/SeasonTeamDetailPage.tsx` (1,680), `src/pages/admin/AdminPlayers.tsx` (1,619), `src/pages/admin/AdminTeams.tsx` (1,593), `src/components/admin/AdminRegistrationsTab.tsx` (1,534).
- **Components never imported:** `src/components/home/AnimatedCounter.tsx` (**D2**).
- **Unrouted / test-only modules:**
  - `src/pages/ArcadePage.tsx` (0 importers; not routed in `src/App.tsx`; imports `src/lib/arcade/{game,nets,toss}.ts` which have no other callers; `src/lib/arcade/{rally,stage}.ts` are imported by `arcade.test.ts`). (**D6**)
  - `src/pages/CampusPage.tsx` (0 importers; not routed in `src/App.tsx`; imports `src/lib/campus/scene.ts` which has no other callers; `src/lib/campus/{animation,camera,character,controls,types}.ts` are imported by `campus.test.ts`). (**D7**)
  - `scripts/generate-og-icons.mjs` (0 callers in `package.json`; manual OG PNG generator). (**D8**)
- **`public/` assets with 0 direct string references:**
  - `public/assets/aistudio/Fieldr_System_Map__1__3d5867b0.html` (18 KB) — **0 references anywhere** across `src/`, `index.html`, `scripts/`, `middleware.ts`, `api/`, `vercel.json`, `metadata.json`, or `docs/` (**D5**).
  - *(Note: `public/images/fieldr-flame-loop*.webp` are referenced dynamically via `FooterMark.tsx:143`; `public/images/og/*.png` are referenced dynamically via `seoRoutes.ts:218`; `public/models/campus/*` are loaded by `character.ts` and `campus.test.ts`; `public/robots.txt` is served directly to crawlers.)*

### Re-Verification of Open, Needs-Decision & Deferred Items (from 11 Dec)

| ID | Item | Status (18 Dec 2026) | Evidence (`file:line`) |
| --- | --- | --- | --- |
| **A6** | Unreferenced `/public/images` JPEGs (`about.jpg`, `help.jpg`, `desktop.jpg`, `mobile.jpg`) | **Now done** | All 4 JPEGs are no longer present in `public/images/` (`find public -type f`). Only doc notes in `docs/PROJECT_REFERENCE.md:71, 747` remain to sync. |
| **B3** | Transitional PWA cleanup (`cleanupLegacyServiceWorkers`) | **Done (18 Dec 2026)** | Removed `LEGACY_SW_CLEANUP_KEY` and `cleanupLegacyServiceWorkers()` from `src/main.tsx`. |
| **B4** | Defensive `players_bought` fallback & `owner_shortlist` doc note | **Still open** *(Needs Decision)* | `src/pages/public/SeasonTeamDetailPage.tsx:625` still checks `ownerOverview.players_bought` in the live `owner_team_overview` RPC fallback chain. Leave untouched. |
| **B6** | Duplicate Confetti trigger controls in Admin UI | **Still open** *(Needs Decision)* | `src/pages/admin/AdminLayout.tsx:281` (`AdminConfettiButton`) and `src/pages/admin/AdminSetup.tsx:2897-2907` (`handleTestConfettiOnProjector` at `AdminSetup.tsx:1116`) both remain active. Leave untouched. |
| **B7** | Thin `src/lib/data.ts` barrel shim used inconsistently | **Still open** *(Needs Decision)* | `src/lib/data.ts:1-2` is still imported by ~21 admin/public files (`AdminPage`, `AdminAuction`, `AdminSetup`, `AdminProjectorControl`, `RegisterPage`, `ReelsPage`, etc.) while newer files import `src/lib/data/<domain>`. |
| **C2** | Projector overlapping `usePublicResults()`, 5 Realtime channels, 30s `site_settings` poller | **Still open** *(Needs Decision)* | `src/components/projector/AuctionTicker.tsx:2, 69` and `src/components/projector/SummaryScene.tsx:2, 189` still call `usePublicResults()`; `src/pages/public/ProjectorPage.tsx:1075-1077` still polls `readIdleStyleOnce()` every 30s. |
| **C4** | `AdminSetup` realtime subscription overwrites unsaved Markdown edits | **Done (18 Dec 2026)** | `src/pages/admin/AdminSetup.tsx` now tracks per-field dirty flags (`dirtyPageFieldsRef`) for `help_page`, `about_page`, `rules_page`, and `privacy_page`; realtime updates refresh only non-dirty fields and saving/tab switching clears flags. |
| **C5** | `inlineEntryCss` bloats `dist/index.html` (214 KB) & duplicates emitted CSS | **Still open** *(Needs Decision)* | `vite.config.ts:12-32` still inlines `dist/assets/index-*.css` (`211 KB`) into `dist/index.html` (`214 KB`). |
| **C10** | 7 ESLint `react-hooks/exhaustive-deps` warnings | **Partially Done (2/7 fixed — 18 Dec; 5 Needs Decision)** | Fixed `ProjectorPage.tsx:1201` (`readConfettiFallSpeedOnce` added to deps) and `AdminAuction.tsx:419` (`stagePlayer?.id` guard matches dep). 5 async initialiser/mount warnings remain (`AdminSetup.tsx:578`, `PlayerProfilePage.tsx:159`, `SeasonTeamDetailPage.tsx:323, 478`, `TeamsPage.tsx:149`). |
| **C13** | `AdminSetup.tsx` monolith size | **Still open** *(Deferred)* | Grew from 2,939 to **3,444 lines** (`AdminSetup-*.js` 105.07 kB). Deferred by guardrail. |
| **C14** | `ProjectorPage.tsx` & `DotMatrixBoard.tsx` size note | **Still open** *(Deferred)* | `src/pages/public/ProjectorPage.tsx` (**2,852 lines**, `110.60 kB`) and `src/components/public/DotMatrixBoard.tsx` (**3,896 lines**, `49.28 kB`). Deferred by guardrail. |

### New Findings (Phase 1 — 18 Dec 2026)

| ID | What | Evidence (`file:line`) | Risk | Status / Action |
| --- | --- | --- | --- | --- |
| **D1** | Unused constant `DAY_SECONDS` causing ESLint error | `src/lib/status/statusHealth.ts:9` (0 references anywhere) | **Safe** | **Done (18 Dec 2026):** Removed `const DAY_SECONDS = 86_400`. |
| **D2** | Unimported component `AnimatedCounter` | `src/components/home/AnimatedCounter.tsx:9-55` (0 importers in `src/` or tests) | **Safe** | **Done (18 Dec 2026):** Deleted `src/components/home/AnimatedCounter.tsx`. |
| **D3** | Duplicate `Skeleton` re-export alias of `SkeletonBlock` | `src/components/ui/Skeleton.tsx:19`, `src/components/ui/index.ts:10` (0 callers import `Skeleton`) | **Safe** | **Done (18 Dec 2026):** Removed `export const Skeleton = SkeletonBlock`. |
| **D4** | 4 dead unused symbols (`FACE_LETTER_BY_INDEX`, `MOTION_DURATION`, `MOTION_SPRING`, `SyncRequestPayload`) + internal-only `export` modifiers | `src/lib/motionTokens.ts`, `src/lib/cube/*`, `src/lib/chess/*`, `src/lib/auctionCancelled.ts`, `src/lib/exportSort.ts`, `src/lib/playerList.ts`, `src/lib/seoRoutes.ts`, `src/lib/status/*`, `src/lib/data/queueProposals.ts`, `src/lib/game1024/engine.ts`, `src/pages/Game1024Page.tsx`, `src/components/ui/ActionMenu.tsx`, `src/components/public/{StadiumRing,StatusChart}.tsx` (`getCanonicalUrl` kept exported for `scripts/build-og-pages.mjs`) | **Safe** | **Done (18 Dec 2026):** Deleted the 4 unreferenced declarations and dropped unused `export` modifiers on internal-only symbols. |
| **D5** | Unreferenced HTML snapshot in `public/assets/aistudio/` | `public/assets/aistudio/Fieldr_System_Map__1__3d5867b0.html` (18 KB; 0 references anywhere) | **Safe** | **Done (18 Dec 2026):** Deleted `public/assets/aistudio/Fieldr_System_Map__1__3d5867b0.html` (and empty `public/assets/aistudio`). |
| **D6** | Disconnected Arcade prototype (`ArcadePage.tsx`, `src/lib/arcade/*`, `stagePillClass`) with 3 `tsc` errors | `src/pages/ArcadePage.tsx`, `src/lib/arcade/*`, `src/components/stage/StageControls.tsx` (`stagePillClass`) | **Done** | **Done (18 Dec 2026):** Deleted `ArcadePage.tsx`, `src/lib/arcade/*` (incl. `arcade.test.ts`), and `stagePillClass`. |
| **D7** | Disconnected Campus Dash prototype (`CampusPage.tsx`, `src/lib/campus/*`, `public/models/campus/*`, ~11.8 MB) | `src/pages/CampusPage.tsx`, `src/lib/campus/*`, `public/models/campus/*` | **Done** | **Done (18 Dec 2026):** Deleted `CampusPage.tsx`, `src/lib/campus/*` (incl. `campus.test.ts`), and `public/models/campus/*`; kept `three`. |
| **D8** | Manual OG icon generator script (`scripts/generate-og-icons.mjs`) & `@resvg/resvg-js` | `scripts/generate-og-icons.mjs`, `package.json` | **Done** | **Done (18 Dec 2026):** Kept script & package; wired `"og:icons": "node scripts/generate-og-icons.mjs"` in `package.json` (not in `build`). |
| **D9** | Ineffective dynamic import of `src/lib/chess/report.ts` in `ChessPage.tsx` | `src/lib/chess/notation.ts`, `src/lib/chess/report.ts`, `src/pages/ChessPage.tsx` | **Done** | **Done (18 Dec 2026):** Split `formatMoveNotation` into `src/lib/chess/notation.ts`; dynamic `report.ts` import now builds cleanly without warning. |
| **D10** | 9 additional files exceeding 1,500 lines (beyond `C13`–`C14`; `campus/character.ts` removed in `D7`) | `ChessPage.tsx` (2,707), `AdminProjectorControl.tsx` (2,620), `systemMapData.ts` (2,100+), `AdminAuction.tsx` (1,839), `boardScene.ts` (1,743), `SystemMapPage.tsx` (1,697), `SeasonTeamDetailPage.tsx` (1,680), `AdminPlayers.tsx` (1,619), `AdminTeams.tsx` (1,593), `AdminRegistrationsTab.tsx` (1,534) | **Needs Decision** | Left as is: defer splitting until active feature work touches each area. |

### Baseline vs After (Phase 3 — 18 Dec 2026)

| Check | Command | Baseline (18 Dec 2026) | After Safe Cleanup (18 Dec 2026) | Exit |
| --- | --- | --- | --- | :---: |
| TypeScript | `npx tsc --noEmit` | 3 errors (`ArcadePage.tsx:125`) | **3 errors** (unchanged, pre-existing in untouched `ArcadePage.tsx:125`; 0 new errors) | 1 |
| ESLint | `npx eslint src` | 1 error, 7 warnings | **0 errors, 5 warnings** (`D1` error resolved; 2 safe `C10` hook warnings resolved) | 0 |
| Unit Tests | `npx vitest run` | 28 files, 326 tests passed | **28 files, 326 tests passed** | 0 |
| Production Build | `npx vite build` | 18.19s; `dist/` = 19 MB; `dist/index.html` = 214 KB | **8.62s; `dist/` = 19 MB; `dist/index.html` = 214 KB** | 0 |
| Unused Code Scan | `npx --yes knip --no-progress` | 8 unused files, 2 unused devDeps, 51 unused exports, 21 unused types, 1 duplicate export | **7 unused files, 2 unused devDeps, 20 unused exports, 8 unused types, 0 duplicate exports** *(remaining exports/files all belong to `D6`/`D7`/`D8`, plus `getCanonicalUrl` used dynamically by `scripts/build-og-pages.mjs`)* | 1 |

### Cleanup Completed (18 Dec 2026)

- **Deleted files:** `src/components/home/AnimatedCounter.tsx` (**D2**), `public/assets/aistudio/Fieldr_System_Map__1__3d5867b0.html` (**D5**).
- **Edited files:**
  - `src/lib/status/statusHealth.ts`: removed unused `DAY_SECONDS` (**D1**).
  - `src/components/ui/Skeleton.tsx`: removed duplicate `export const Skeleton = SkeletonBlock` (**D3**).
  - `src/lib/motionTokens.ts`, `src/lib/cube/engine.ts`, `src/lib/chess/onlineLogic.ts`: removed dead `MOTION_DURATION`, `MOTION_SPRING`, `FACE_LETTER_BY_INDEX`, and `SyncRequestPayload`, and unexported internal-only symbols (**D4**).
  - `src/lib/cube/session.ts`, `src/lib/chess/{aiSearch,clock,gameState,hints,report,types}.ts`, `src/lib/auctionCancelled.ts`, `src/lib/exportSort.ts`, `src/lib/playerList.ts`, `src/lib/seoRoutes.ts`, `src/lib/status/{statusApi,statusTypes}.ts`, `src/lib/data/queueProposals.ts`, `src/lib/game1024/engine.ts`, `src/pages/Game1024Page.tsx`, `src/components/ui/ActionMenu.tsx`, `src/components/public/{StadiumRing,StatusChart}.tsx`: dropped unused `export` modifiers on internal-only constants, helpers, and types (**D4**).
  - `src/pages/public/ProjectorPage.tsx`: added constant `readConfettiFallSpeedOnce` callback to `handleIncomingProjectorState` dependency array (**C10**).
  - `src/pages/admin/AdminAuction.tsx`: tightened `if (stagePlayer)` to `if (stagePlayer?.id)` matching the `stagePlayer?.id` effect dependency (**C10**).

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

### B3 — PWA leftover (`cleanupLegacyServiceWorkers`) — **Done (18 Dec 2026)**
- **File:Line:** `src/main.tsx`
- **Action Taken:** Removed `LEGACY_SW_CLEANUP_KEY` and `cleanupLegacyServiceWorkers()` from `src/main.tsx`. (`index.html` retains `apple-touch-icon` pointing to `icon-180.png`.)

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

### C4 — `AdminSetup` realtime subscription overwrites unsaved Markdown edits — **Done (18 Dec 2026)**
- **File:Line:** `src/pages/admin/AdminSetup.tsx`
- **Action Taken:** Added per-field dirty tracking (`dirtyPageFieldsRef` for `title` and `body` per public Markdown page `help_page`, `about_page`, `rules_page`, `privacy_page`). Realtime `site_settings` updates now refresh only non-dirty fields; saving or switching tabs clears the dirty flags.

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
| **A. Dead Code** | 6 (`A1`–`A6`) | 6 (`A1`–`A6`) | 0 | 0 | 0 |
| **B. Stale Code & Docs** | 7 (`B1`–`B7`) | 4 (`B1`, `B2`, `B3`, `B5`) | 0 | 0 | 3 (`B4`, `B6`, `B7`) |
| **C. Optimisation Candidates** | 10 (`C2`–`C5`, `C9`–`C14`) | 4 (`C4`, `C9`, `C11`, `C12`; prior `C1`, `C6`–`C8` done) | 2 (`C3`, `C10`) | 2 (`C13`, `C14`) | 2 (`C2`, `C5`) |
| **D. Follow-Up Audit (18 Dec)** | 10 (`D1`–`D10`) | 9 (`D1`–`D9`) | 0 | 0 | 1 (`D10`) |
| **Total** | **33** | **23** | **2** | **2** | **6** |

---

## Questions for Decision

*(Resolved items `D6`, `D7`, `D8`, `B3`, `C4`, and `D9` were completed on 18 Dec 2026 and removed from open questions; items `B4`, `B6`, `B7`, `C2`, `C5`, remaining `C10`, `C13`, `C14`, `D10`, and dormant email DB objects were left as is.)*

1. **Owner Panel `players_bought` fallback (`B4`):** Does the live `owner_team_overview` RPC ever emit `players_bought`, or can the defensive fallback key in `src/pages/public/SeasonTeamDetailPage.tsx:625` be removed later?
2. **Duplicate Confetti trigger (`B6`):** Keep both the floating top-right `AdminConfettiButton` (`AdminLayout.tsx:281`) and "Test on projector" (`AdminSetup.tsx:2897`) for speed testing beside the slider, or remove the one in `AdminSetup`?
3. **Inconsistent `src/lib/data.ts` barrel shim (`B7`):** Standardise all ~21 callers onto direct `src/lib/data/<domain>` imports and remove `src/lib/data.ts`, or leave as-is?
4. **Projector poller & channel consolidation (`C2`):** Feed live `players` and `teams` from `ProjectorPage` into `AuctionTicker` and `SummaryScene` (retiring `usePublicResults()` on `/projector`) and multiplex the realtime channels?
5. **CSS inlining in `vite.config.ts` (`C5`):** Keep `inlineEntryCss` (~211 KB `dist/index.html`) for single-request first paint, or switch to standard cached `index-*.css`?
6. **Remaining 5 `react-hooks/exhaustive-deps` async fetch warnings (`C10`):** Wrap/stabilise the mount & fetch callbacks in `AdminSetup.tsx:616`, `PlayerProfilePage.tsx:159`, `SeasonTeamDetailPage.tsx:323,478`, and `TeamsPage.tsx:149`, or leave them as intentional mount/key-driven effects?
7. **Large files (`C13`, `C14`, `D10`):** Confirm whether monolith splits stay deferred until active feature work touches each area.
8. **Unused live DB email-notification schema objects (carried forward):** Keep dormant `registrations` email columns (`email`, `notify_consent`, `notified_at`, `notify_error`) and `admin_get_registration_contacts` RPC in live Supabase, or retire in a future migration?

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
