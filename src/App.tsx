import React, { Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Analytics } from '@vercel/analytics/react'
import { LazyMotion, domAnimation } from 'motion/react'
import { AuthProvider } from './lib/AuthContext'
import { isSupabaseConfigured } from './lib/data/client'
import { ToastProvider } from './lib/ToastContext'
import { ThemeProvider } from './lib/theme'
import { lazyWithRetry, retryDynamicImport } from './lib/lazyWithRetry'
import { RouteGuard, type PreloadableRouteComponent } from './components/layout/RouteGuard'
import { ErrorBoundary, ErrorFallbackCard } from './components/layout/ErrorBoundary'
import {
  AdminShellSkeleton,
  AdminTableSkeleton,
  PublicPageSkeleton
} from './components/ui/Skeleton'
import { AppToaster } from './components/ui/Toast'
import { RouteTitle } from './components/layout/RouteTitle'
import { ScrollToTop } from './components/layout/ScrollToTop'
import { SiteAmbientBackground } from './components/layout/SiteAmbientBackground'
import { SiteFooter } from './components/layout/SiteFooter'
import { AuctionCancelledGate } from './components/layout/AuctionCancelledGate'
import { SkipLink } from './components/layout/SkipLink'

import { DEFAULT_PRIVACY_TITLE } from './lib/privacyDefaults'
import { HomePage } from './pages/public/HomePage'
const LoginPage = lazyWithRetry(() =>
  import('./pages/public/LoginPage').then((m) => ({ default: m.LoginPage }))
)
const OwnerLoginPage = lazyWithRetry(() =>
  import('./pages/public/OwnerLoginPage').then((m) => ({ default: m.OwnerLoginPage }))
)
const AdminPage = lazyWithRetry(() =>
  import('./pages/admin/AdminPage').then((m) => ({ default: m.AdminPage }))
)
let cachedProjectorPage: React.ComponentType | null = null
let projectorPagePromise: Promise<React.ComponentType> | null = null

const projectorRouteComponent: PreloadableRouteComponent = {
  getCached: () => cachedProjectorPage,
  load: () => {
    if (cachedProjectorPage) return Promise.resolve(cachedProjectorPage)
    if (!projectorPagePromise) {
      projectorPagePromise = retryDynamicImport(() => import('./pages/public/ProjectorPage'))
        .then((m) => {
          cachedProjectorPage = m.ProjectorPage
          return m.ProjectorPage
        })
        .catch((err) => {
          projectorPagePromise = null
          throw err
        })
    }
    return projectorPagePromise
  }
}
const TeamsPage = lazyWithRetry(() =>
  import('./pages/public/TeamsPage').then((m) => ({ default: m.TeamsPage }))
)
const SeasonTeamDetailPage = lazyWithRetry(() =>
  import('./pages/public/SeasonTeamDetailPage').then((m) => ({
    default: m.SeasonTeamDetailPage
  }))
)
const PlayerProfilePage = lazyWithRetry(() =>
  import('./pages/public/PlayerProfilePage').then((m) => ({
    default: m.PlayerProfilePage
  }))
)
const RostersPage = lazyWithRetry(() =>
  import('./pages/public/RostersPage').then((m) => ({ default: m.RostersPage }))
)
const RosterSportPage = lazyWithRetry(() =>
  import('./pages/public/RosterSportPage').then((m) => ({ default: m.RosterSportPage }))
)
const ContentPage = lazyWithRetry(() =>
  import('./pages/public/ContentPage').then((m) => ({ default: m.ContentPage }))
)
const HandbookPage = lazyWithRetry(() =>
  import('./pages/public/HandbookPage').then((m) => ({ default: m.HandbookPage }))
)
const PlayerListPage = lazyWithRetry(() =>
  import('./pages/public/PlayerListPage').then((m) => ({ default: m.PlayerListPage }))
)
const RulesPage = lazyWithRetry(() =>
  import('./pages/public/RulesPage').then((m) => ({ default: m.RulesPage }))
)
const ResultsPage = lazyWithRetry(() =>
  import('./pages/public/ResultsPage').then((m) => ({ default: m.ResultsPage }))
)
const RegisterPage = lazyWithRetry(() =>
  import('./pages/public/RegisterPage').then((m) => ({ default: m.RegisterPage }))
)
const PlayerRegistrationStatusPage = lazyWithRetry(() =>
  import('./pages/public/PlayerRegistrationStatusPage').then((m) => ({
    default: m.PlayerRegistrationStatusPage
  }))
)
const ReelsPage = lazyWithRetry(() =>
  import('./pages/public/ReelsPage').then((m) => ({ default: m.ReelsPage }))
)
const ReelRegisterPage = lazyWithRetry(() =>
  import('./pages/public/ReelRegisterPage').then((m) => ({ default: m.ReelRegisterPage }))
)
const ReelStatusPage = lazyWithRetry(() =>
  import('./pages/public/ReelStatusPage').then((m) => ({ default: m.ReelStatusPage }))
)
const CreditsPage = lazyWithRetry(() =>
  import('./pages/public/CreditsPage').then((m) => ({ default: m.CreditsPage }))
)
const SupportPage = lazyWithRetry(() =>
  import('./pages/public/SupportPage').then((m) => ({ default: m.SupportPage }))
)
const SystemMapPage = lazyWithRetry(() =>
  import('./pages/public/SystemMapPage').then((m) => ({ default: m.SystemMapPage }))
)
const StatusPage = lazyWithRetry(() =>
  import('./pages/public/StatusPage').then((m) => ({ default: m.StatusPage }))
)
const CubePage = lazyWithRetry(() => import('./pages/CubePage'))
const Game1024Page = lazyWithRetry(() => import('./pages/Game1024Page'))
const ChessPage = lazyWithRetry(() => import('./pages/ChessPage'))
const CampusPage = lazyWithRetry(() => import('./pages/CampusPage'))

function SiteLayout() {
  return (
    <>
      <SiteAmbientBackground />
      <RouteTitle />
      <ScrollToTop />
      <SkipLink />
      <AuthProvider>
        <ToastProvider>
          <div className="min-h-dvh flex flex-col">
            <div className="flex-1 flex flex-col">
              <AuctionCancelledGate />
            </div>
            <ErrorBoundary name="FooterSection" fallback={null}>
              <SiteFooter />
            </ErrorBoundary>
          </div>
          <AppToaster />
        </ToastProvider>
      </AuthProvider>
    </>
  )
}

export default function App() {
  if (!isSupabaseConfigured) {
    return (
      <ThemeProvider>
        <div className="min-h-dvh bg-bg text-text flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-surface border border-border rounded-2xl p-8 text-center space-y-4 shadow-xl">
            <span className="w-2.5 h-2.5 rounded-full bg-error inline-block" />
            <h1 className="font-syne font-bold text-xl text-text">
              Fieldr is not configured: missing Supabase settings
            </h1>
            <p className="text-xs text-muted">
              Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to connect Fieldr to Supabase.
            </p>
          </div>
        </div>
      </ThemeProvider>
    )
  }

  return (
    <ErrorBoundary
      name="GlobalApp"
      fallback={(fallbackProps) => <ErrorFallbackCard {...fallbackProps} />}
    >
      <ThemeProvider>
        <LazyMotion features={domAnimation}>
          <BrowserRouter>
            <Routes>
              <Route element={<SiteLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route
                  path="/teams"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="cards" />}>
                      <TeamsPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/results"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="cards" />}>
                      <ResultsPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/register"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="content" />}>
                      <RegisterPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/register/status"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="content" />}>
                      <PlayerRegistrationStatusPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/reels"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="content" />}>
                      <ReelsPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/reels/register"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="content" />}>
                      <ReelRegisterPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/reels/status"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="content" />}>
                      <ReelStatusPage />
                    </Suspense>
                  }
                />
                <Route path="/reels/submit" element={<Navigate to="/reels/register" replace />} />
                <Route path="/season" element={<Navigate to="/teams" replace />} />
                <Route path="/season/:id" element={<Navigate to="/teams" replace />} />
                <Route
                  path="/season/:id/teams/:teamId"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="cards" />}>
                      <SeasonTeamDetailPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/players/:code"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="profile" />}>
                      <PlayerProfilePage />
                    </Suspense>
                  }
                />
                <Route
                  path="/rosters"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="cards" />}>
                      <RostersPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/rosters/:sport"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="cards" />}>
                      <RosterSportPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/help"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="content" />}>
                      <ContentPage pageKey="help_page" fallbackTitle="Help & Instructions" />
                    </Suspense>
                  }
                />
                <Route
                  path="/about"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="content" />}>
                      <ContentPage pageKey="about_page" fallbackTitle="About Fieldr" />
                    </Suspense>
                  }
                />
                <Route
                  path="/credits"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="content" />}>
                      <CreditsPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/support"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="cards" />}>
                      <SupportPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/privacy"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="content" />}>
                      <ContentPage pageKey="privacy_page" fallbackTitle={DEFAULT_PRIVACY_TITLE} />
                    </Suspense>
                  }
                />
                <Route
                  path="/rules"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="content" />}>
                      <RulesPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/handbook"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="content" />}>
                      <HandbookPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/player-list"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="content" />}>
                      <PlayerListPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/login"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="content" />}>
                      <LoginPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/owner-login"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="content" />}>
                      <OwnerLoginPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/status"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="content" />}>
                      <StatusPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/system-map"
                  element={
                    <Suspense fallback={<PublicPageSkeleton variant="content" />}>
                      <SystemMapPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/admin"
                  element={
                    <RouteGuard allowedRoles={['admin']}>
                      <Suspense fallback={<AdminShellSkeleton />}>
                        <AdminPage />
                      </Suspense>
                    </RouteGuard>
                  }
                />
                <Route
                  path="/admin/logs"
                  element={
                    <RouteGuard allowedRoles={['admin']}>
                      <Suspense
                        fallback={
                          <AdminShellSkeleton>
                            <AdminTableSkeleton rows={8} columns={5} />
                          </AdminShellSkeleton>
                        }
                      >
                        <AdminPage />
                      </Suspense>
                    </RouteGuard>
                  }
                />
                <Route
                  path="/admin/support"
                  element={
                    <RouteGuard allowedRoles={['admin']}>
                      <Suspense
                        fallback={
                          <AdminShellSkeleton>
                            <AdminTableSkeleton rows={6} columns={5} />
                          </AdminShellSkeleton>
                        }
                      >
                        <AdminPage />
                      </Suspense>
                    </RouteGuard>
                  }
                />
                <Route
                  path="/projector"
                  element={
                    <RouteGuard
                      allowedRoles={['admin', 'projector']}
                      preloadComponent={projectorRouteComponent}
                    />
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
              <Route
                path="/1024"
                element={
                  <Suspense fallback={null}>
                    <Game1024Page />
                  </Suspense>
                }
              />
              <Route
                path="/cube"
                element={
                  <Suspense fallback={null}>
                    <CubePage />
                  </Suspense>
                }
              />
              <Route
                path="/chess"
                element={
                  <Suspense fallback={null}>
                    <ChessPage />
                  </Suspense>
                }
              />
              <Route
                path="/campus"
                element={
                  <Suspense fallback={null}>
                    <CampusPage />
                  </Suspense>
                }
              />
            </Routes>
          </BrowserRouter>
        </LazyMotion>
        <Analytics />
      </ThemeProvider>
    </ErrorBoundary>
  )
}
