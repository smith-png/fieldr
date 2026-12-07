import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Gavel } from '@phosphor-icons/react'
import { HeaderBar } from '../../components/layout/HeaderBar'
import { LazyNavigationMenu } from '../../components/layout/LazyNavigationMenu'
import { SiteFooter } from '../../components/layout/SiteFooter'
import {
  PUBLIC_ERROR_BANNER,
  PUBLIC_FOLIO,
  PUBLIC_KICKER,
  PUBLIC_MAIN,
  PUBLIC_PAGE_SHELL,
  PUBLIC_PAGE_TITLE,
  PUBLIC_SECTION_HEADER,
  PUBLIC_SECTION_TITLE
} from '../../components/public/publicStyles'
import { ResultsOverviewCard } from '../../components/public/results/ResultsOverviewCard'
import {
  SoldFeedSection,
  type ResultsStatusFilter
} from '../../components/public/results/SoldFeedSection'
import {
  StatsSection,
  type ResultsAuctionStats
} from '../../components/public/results/StatsSection'
import { EmptyState, SkeletonBlock, SkeletonText } from '../../components/ui'
import {
  usePublicResults,
  type PublicResultRow,
  type PublicResultStatus
} from '../../lib/resultsPoller'
import { useToast } from '../../lib/ToastContext'

const DotMatrixBoard = React.lazy(() => import('../../components/public/DotMatrixBoard'))

const FEED_PAGE_SIZE = 20
const DEFAULT_FEED_LIMIT = 5
const SPORT_ORDER = ['Cricket', 'Futsal', 'Volleyball']

type StatusFilter = ResultsStatusFilter

function parseStatusParam(raw: string | null): StatusFilter {
  const value = (raw || '').trim().toLowerCase()
  if (value === 'sold' || value === 'unsold' || value === 'available' || value === 'all') {
    return value
  }
  if (value === 'remaining') return 'available'
  return 'sold'
}

function formatElapsedClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

function useVisibleNowMs(enabled: boolean): number {
  const [nowMs, setNowMs] = useState<number>(() => Date.now())

  useEffect(() => {
    if (!enabled) return
    let intervalId: ReturnType<typeof setInterval> | null = null

    const startTick = () => {
      if (intervalId !== null) return
      setNowMs(Date.now())
      intervalId = setInterval(() => {
        setNowMs(Date.now())
      }, 1000)
    }

    const stopTick = () => {
      if (intervalId !== null) {
        clearInterval(intervalId)
        intervalId = null
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        stopTick()
      } else {
        startTick()
      }
    }

    if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
      startTick()
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility)
    }

    return () => {
      stopTick()
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility)
      }
    }
  }, [enabled])

  return nowMs
}

const UpdatedAgoText: React.FC<{ lastCheckedAt: number }> = ({ lastCheckedAt }) => {
  const nowMs = useVisibleNowMs(true)
  return (
    <span className="font-mono text-xs tabular-nums text-muted">
      Updated {formatElapsedClock(nowMs - lastCheckedAt)} ago
    </span>
  )
}

function sortSportsList(sports: string[]): string[] {
  return [...sports].sort((a, b) => {
    const ia = SPORT_ORDER.findIndex((s) => s.toLowerCase() === a.toLowerCase())
    const ib = SPORT_ORDER.findIndex((s) => s.toLowerCase() === b.toLowerCase())
    if (ia !== -1 && ib !== -1) return ia - ib
    if (ia !== -1) return -1
    if (ib !== -1) return 1
    return a.localeCompare(b)
  })
}

const ResultsLoadingSkeleton: React.FC = () => (
  <div aria-hidden="true" className="space-y-16 sm:space-y-24">
    {/* Overview card skeleton */}
    <div className="space-y-5">
      <div className={PUBLIC_SECTION_HEADER}>
        <div className="flex items-baseline gap-3">
          <SkeletonBlock className="w-5 h-4 rounded" />
          <SkeletonBlock className="w-28 h-7 rounded-lg" />
        </div>
      </div>
      <div className="bg-surface border border-border rounded-2xl p-6 sm:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          <div className="lg:col-span-5 pb-7 lg:pb-0 border-b lg:border-b-0 lg:border-r border-border lg:pr-8">
            <div className="grid grid-cols-3 gap-3 sm:gap-6">
              {[0, 1, 2].map((i) => (
                <div key={i} className="space-y-1.5 min-w-0">
                  <SkeletonText width="w-14" className="h-3.5" />
                  <SkeletonBlock className="w-14 h-7 min-[400px]:h-8 sm:h-9 rounded-lg" />
                </div>
              ))}
            </div>
            <div className="mt-6 pt-5 border-t border-border/70 space-y-2">
              <div className="flex items-baseline justify-between gap-3">
                <SkeletonText width="w-24" className="h-3.5" />
                <SkeletonText width="w-24" className="h-3.5" />
              </div>
              <SkeletonBlock className="w-full h-2 rounded-full" />
            </div>
          </div>
          <div className="lg:col-span-7 space-y-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <SkeletonText width="w-24" className="h-4" />
                  <SkeletonText width="w-40" className="h-3.5" />
                </div>
                <SkeletonBlock className="w-full h-1.5 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>

    {/* Feed & compact filter bar skeleton */}
    <div className="space-y-6">
      <div className={PUBLIC_SECTION_HEADER}>
        <div className="flex items-baseline gap-3">
          <SkeletonBlock className="w-5 h-4 rounded" />
          <SkeletonBlock className="w-32 h-7 rounded-lg" />
        </div>
        <SkeletonBlock className="w-14 h-4 rounded-lg" />
      </div>

      {/* Mobile filter button skeleton */}
      <div className="sm:hidden">
        <SkeletonBlock className="w-24 h-11 rounded-full" />
      </div>

      {/* Desktop single-row filter skeleton */}
      <div className="hidden sm:grid grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-1">
            <SkeletonText width="w-12" className="h-3.5" />
            <SkeletonBlock className="h-[44px] rounded-2xl" />
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:gap-3.5">
        {Array.from({ length: DEFAULT_FEED_LIMIT }).map((_, idx) => (
          <div key={idx} className="bg-surface border border-border rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3 sm:gap-5">
              <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                <SkeletonBlock className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl shrink-0" />
                <div className="space-y-1 flex-1 min-w-0">
                  <SkeletonText width="w-40" className="h-5 sm:h-6" />
                  <SkeletonText width="w-28" className="h-4 sm:h-5" />
                  <SkeletonBlock className="w-12 h-5 rounded-md" />
                </div>
              </div>
              <SkeletonBlock className="hidden sm:block w-28 h-7 rounded-full shrink-0" />
              <div className="space-y-1 flex flex-col items-end shrink-0 sm:min-w-[104px]">
                <SkeletonBlock className="w-20 h-5 sm:h-6 rounded-md" />
                <SkeletonText width="w-12" className="hidden sm:block h-3.5" />
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-border/70 flex items-center justify-between gap-3 sm:hidden">
              <SkeletonBlock className="w-28 h-7 rounded-full" />
              <SkeletonText width="w-12" className="h-3.5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
)

export const ResultsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const { success, error: showError } = useToast()
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [visibleCount, setVisibleCount] = useState(FEED_PAGE_SIZE)
  const [isSharingResults, setIsSharingResults] = useState(false)
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  const results = usePublicResults()

  // URL-synced filters
  const rawSportParam = (searchParams.get('sport') || '').trim()
  const rawTeamParam = (searchParams.get('team') || '').trim()
  const selectedStatus = parseStatusParam(searchParams.get('status'))

  const availableSports = useMemo(() => {
    const set = new Set<string>()
    for (const row of results.rows) {
      if (row.sport) set.add(row.sport)
    }
    return sortSportsList(Array.from(set))
  }, [results.rows])

  const selectedSport = useMemo(() => {
    if (!rawSportParam || rawSportParam.toLowerCase() === 'all') return 'all'
    const matched = availableSports.find(
      (s) => s.toLowerCase() === rawSportParam.toLowerCase()
    )
    return matched || rawSportParam
  }, [rawSportParam, availableSports])

  const availableTeams = useMemo(() => {
    const map = new Map<string, string | null>()
    for (const row of results.rows) {
      if (!row.team_name) continue
      if (
        selectedSport !== 'all' &&
        row.sport.toLowerCase() !== selectedSport.toLowerCase()
      ) {
        continue
      }
      if (!map.has(row.team_name)) {
        map.set(row.team_name, row.team_color)
      }
    }
    return Array.from(map.entries())
      .map(([name, color]) => ({ name, color }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [results.rows, selectedSport])

  const selectedTeam = useMemo(() => {
    if (!rawTeamParam || rawTeamParam.toLowerCase() === 'all') return 'all'
    const matched = availableTeams.find(
      (t) => t.name.toLowerCase() === rawTeamParam.toLowerCase()
    )
    return matched ? matched.name : rawTeamParam
  }, [rawTeamParam, availableTeams])

  const updateFilters = useCallback(
    (patch: { sport?: string; team?: string; status?: StatusFilter }) => {
      const nextSport = patch.sport !== undefined ? patch.sport : selectedSport
      let nextTeam = patch.team !== undefined ? patch.team : selectedTeam
      let nextStatus = patch.status !== undefined ? patch.status : selectedStatus

      // Clear team if switching sport makes it invalid
      if (patch.sport !== undefined && patch.team === undefined && nextTeam !== 'all') {
        const teamStillValid = results.rows.some(
          (r) =>
            r.team_name &&
            r.team_name.toLowerCase() === nextTeam.toLowerCase() &&
            (nextSport === 'all' || r.sport.toLowerCase() === nextSport.toLowerCase())
        )
        if (!teamStillValid) {
          nextTeam = 'all'
        }
      }

      // If filtering by a specific team while on unsold/remaining, switch to sold
      if (
        patch.team !== undefined &&
        nextTeam !== 'all' &&
        (nextStatus === 'unsold' || nextStatus === 'available')
      ) {
        nextStatus = 'sold'
      }

      // If switching to unsold/remaining, clear team filter
      if (
        patch.status !== undefined &&
        (nextStatus === 'unsold' || nextStatus === 'available')
      ) {
        nextTeam = 'all'
      }

      const nextParams = new URLSearchParams()
      if (nextSport && nextSport !== 'all') nextParams.set('sport', nextSport)
      if (nextTeam && nextTeam !== 'all') nextParams.set('team', nextTeam)
      if (nextStatus !== 'sold') nextParams.set('status', nextStatus)

      setVisibleCount(FEED_PAGE_SIZE)
      setSearchParams(nextParams, { replace: true })
    },
    [selectedSport, selectedTeam, selectedStatus, results.rows, setSearchParams]
  )

  const clearFilters = useCallback(() => {
    setVisibleCount(FEED_PAGE_SIZE)
    setSearchParams(new URLSearchParams(), { replace: true })
  }, [setSearchParams])

  // Summary counts & per-sport progress
  const summary = useMemo(() => {
    let sold = 0
    let unsold = 0
    let remaining = 0
    const bySport = new Map<
      string,
      { sport: string; sold: number; unsold: number; remaining: number; total: number }
    >()

    for (const row of results.rows) {
      const sportKey = row.sport || 'Other'
      let entry = bySport.get(sportKey)
      if (!entry) {
        entry = { sport: sportKey, sold: 0, unsold: 0, remaining: 0, total: 0 }
        bySport.set(sportKey, entry)
      }
      entry.total += 1
      if (row.status === 'sold') {
        sold += 1
        entry.sold += 1
      } else if (row.status === 'unsold') {
        unsold += 1
        entry.unsold += 1
      } else {
        remaining += 1
        entry.remaining += 1
      }
    }

    const orderedSports = sortSportsList(Array.from(bySport.keys())).map(
      (key) => bySport.get(key)!
    )

    return {
      sold,
      unsold,
      remaining,
      total: results.rows.length,
      perSport: orderedSports
    }
  }, [results.rows])

  // Filtered & sorted feed rows (newest sold first)
  const filteredRows = useMemo(() => {
    const statusRank: Record<PublicResultStatus, number> = {
      sold: 0,
      unsold: 1,
      available: 2
    }

    const matched = results.rows.filter((row) => {
      if (
        selectedSport !== 'all' &&
        row.sport.toLowerCase() !== selectedSport.toLowerCase()
      ) {
        return false
      }
      if (selectedTeam !== 'all') {
        if (!row.team_name || row.team_name.toLowerCase() !== selectedTeam.toLowerCase()) {
          return false
        }
      }
      if (selectedStatus !== 'all' && row.status !== selectedStatus) {
        return false
      }
      return true
    })

    return matched.sort((a, b) => {
      if (selectedStatus === 'all' && a.status !== b.status) {
        return statusRank[a.status] - statusRank[b.status]
      }
      if (a.status === 'sold' && b.status === 'sold') {
        const ta = a.sold_at ? Date.parse(a.sold_at) : 0
        const tb = b.sold_at ? Date.parse(b.sold_at) : 0
        if (tb !== ta) return tb - ta
      }
      return a.athlete_code - b.athlete_code
    })
  }, [results.rows, selectedSport, selectedTeam, selectedStatus])

  const hasActiveFilters =
    selectedSport !== 'all' || selectedTeam !== 'all' || selectedStatus !== 'sold'
  const isDefaultView = !hasActiveFilters

  // Keep visibleCount bounded if filter shrinks list
  useEffect(() => {
    setVisibleCount(FEED_PAGE_SIZE)
  }, [selectedSport, selectedTeam, selectedStatus])

  const visibleRows = useMemo(
    () =>
      filteredRows.slice(0, isDefaultView ? DEFAULT_FEED_LIMIT : visibleCount),
    [filteredRows, isDefaultView, visibleCount]
  )
  const hasMore = !isDefaultView && visibleCount < filteredRows.length
  const showTeamsClosingBlock =
    isDefaultView && filteredRows.length > DEFAULT_FEED_LIMIT

  // Infinite scroll: load 20 more as user scrolls near sentinel (filtered views only)
  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel || !hasMore) return
    if (typeof IntersectionObserver === 'undefined') return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) => Math.min(prev + FEED_PAGE_SIZE, filteredRows.length))
        }
      },
      {
        // Filtered views list inside a scrollable box: watch that box, not the page
        root: sentinel.closest('[data-feed-scroll]'),
        rootMargin: '240px 0px'
      }
    )

    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [hasMore, filteredRows.length])

  const auctionHasNotBegun =
    !results.isLoading &&
    !results.error &&
    summary.sold === 0 &&
    summary.unsold === 0

  const feedTitle =
    selectedStatus === 'sold'
      ? 'Sold so far'
      : selectedStatus === 'unsold'
      ? 'Unsold'
      : selectedStatus === 'available'
      ? 'Remaining'
      : 'All players'

  // Auction stats computed purely in browser from already-loaded results.rows
  const auctionStats = useMemo<ResultsAuctionStats | null>(() => {
    const soldRows = results.rows.filter((row) => row.status === 'sold')
    if (soldRows.length === 0) return null

    let totalSpent = 0
    for (const row of soldRows) {
      totalSpent += row.sale_price ?? 0
    }
    const averagePrice = totalSpent / soldRows.length

    const mostExpensive = [...soldRows]
      .sort((a, b) => {
        const pa = a.sale_price ?? 0
        const pb = b.sale_price ?? 0
        if (pb !== pa) return pb - pa
        const ta = a.sold_at ? Date.parse(a.sold_at) : 0
        const tb = b.sold_at ? Date.parse(b.sold_at) : 0
        if (tb !== ta) return tb - ta
        return a.athlete_code - b.athlete_code
      })
      .slice(0, 5)

    const biggestPremium = soldRows
      .map((row) => {
        const price = row.sale_price ?? 0
        const base = row.base_points ?? 0
        const premium = price - base
        const multiplier = base > 0 ? price / base : null
        return { row, price, base, premium, multiplier }
      })
      .filter((item) => item.premium > 0)
      .sort((a, b) => {
        if (b.premium !== a.premium) return b.premium - a.premium
        if (b.price !== a.price) return b.price - a.price
        return a.row.athlete_code - b.row.athlete_code
      })
      .slice(0, 3)

    // Average price by sport
    const sportMap = new Map<string, { total: number; count: number }>()
    for (const row of soldRows) {
      const key = row.sport || 'Other'
      const cur = sportMap.get(key) || { total: 0, count: 0 }
      cur.total += row.sale_price ?? 0
      cur.count += 1
      sportMap.set(key, cur)
    }
    const avgBySport = sortSportsList(Array.from(sportMap.keys())).map((sport) => {
      const entry = sportMap.get(sport)!
      return {
        sport,
        avgPrice: entry.total / entry.count,
        count: entry.count
      }
    })
    const maxSportAvg = Math.max(1, ...avgBySport.map((s) => s.avgPrice))

    // Average price by role (primary role only so a multi-role sale is never counted twice)
    const roleMap = new Map<string, { total: number; count: number }>()
    for (const row of soldRows) {
      const role = row.playing_role.trim()
      if (!role) continue
      const cur = roleMap.get(role) || { total: 0, count: 0 }
      cur.total += row.sale_price ?? 0
      cur.count += 1
      roleMap.set(role, cur)
    }
    const avgByRole = Array.from(roleMap.entries())
      .map(([role, entry]) => ({
        role,
        avgPrice: entry.total / entry.count,
        count: entry.count
      }))
      .sort((a, b) => b.avgPrice - a.avgPrice || a.role.localeCompare(b.role))
    const maxRoleAvg = Math.max(1, ...avgByRole.map((r) => r.avgPrice))

    // Spend per team
    const teamMap = new Map<
      string,
      { teamName: string; teamColor: string | null; totalSpend: number; playerCount: number }
    >()
    for (const row of soldRows) {
      if (!row.team_name) continue
      const cur = teamMap.get(row.team_name) || {
        teamName: row.team_name,
        teamColor: row.team_color,
        totalSpend: 0,
        playerCount: 0
      }
      cur.totalSpend += row.sale_price ?? 0
      cur.playerCount += 1
      if (!cur.teamColor && row.team_color) {
        cur.teamColor = row.team_color
      }
      teamMap.set(row.team_name, cur)
    }
    const spendPerTeam = Array.from(teamMap.values()).sort(
      (a, b) => b.totalSpend - a.totalSpend || a.teamName.localeCompare(b.teamName)
    )
    const maxTeamSpend = Math.max(1, ...spendPerTeam.map((t) => t.totalSpend))

    return {
      soldCount: soldRows.length,
      totalSpent,
      averagePrice,
      highestBuyPrice: mostExpensive[0]?.sale_price ?? 0,
      mostExpensive,
      biggestPremium,
      avgBySport,
      maxSportAvg,
      avgByRole,
      maxRoleAvg,
      spendPerTeam,
      maxTeamSpend,
      soldVsUnsoldBySport: summary.perSport
    }
  }, [results.rows, summary.perSport])

  const handleShareResults = useCallback(async () => {
    if (!auctionStats || isSharingResults) return
    try {
      setIsSharingResults(true)
      const { shareResultsImage } = await import('../../lib/shareResultsImage')
      const outcome = await shareResultsImage({
        seasonName: results.seasonName,
        totalSpent: auctionStats.totalSpent,
        soldCount: summary.sold,
        unsoldCount: summary.unsold,
        remainingCount: summary.remaining,
        averagePrice: auctionStats.averagePrice,
        topBuys: auctionStats.mostExpensive.slice(0, 3).map((row) => ({
          name: row.name,
          role: row.playing_role,
          role2: row.playing_role_2,
          sport: row.sport,
          teamName: row.team_name,
          teamColor: row.team_color,
          price: row.sale_price ?? 0,
          photoUrl: row.photo_thumb_url
        })),
        teamSpends: auctionStats.spendPerTeam
      })
      if (outcome.outcome === 'downloaded') {
        success('Results card downloaded')
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to generate results card'
      showError(msg)
    } finally {
      setIsSharingResults(false)
    }
  }, [
    auctionStats,
    isSharingResults,
    results.seasonName,
    summary.sold,
    summary.unsold,
    summary.remaining,
    success,
    showError
  ])

  const isLiveError = Boolean(results.error)
  const isLivePolling = !results.isLoading && !isLiveError

  return (
    <div className={PUBLIC_PAGE_SHELL}>
      <HeaderBar onOpenMenu={() => setIsMenuOpen(true)} />
      <LazyNavigationMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />

      <main className={PUBLIC_MAIN}>
        {/* 1. Page Header */}
        <header className="pub-rule pub-enter flex flex-col sm:flex-row sm:items-end justify-between gap-5 pb-7 mb-12 sm:mb-16">
          <div className="min-w-0 space-y-1.5">
            <span className={PUBLIC_KICKER}>LIVE AUCTION FEED</span>
            <h1 className={PUBLIC_PAGE_TITLE}>Results</h1>
          </div>

          <div className="flex flex-col sm:items-end gap-1.5 min-h-[2.75rem] shrink-0">
            {results.isLoading ? (
              <>
                <SkeletonBlock className="w-36 h-6 rounded-lg" />
                <SkeletonBlock className="w-40 h-4 rounded-lg" />
              </>
            ) : (
              <>
                {results.seasonName && (
                  <div className="font-syne font-bold text-lg sm:text-xl text-text tracking-tight leading-tight">
                    {results.seasonName}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                  <span
                    className={`inline-flex items-center gap-1.5 font-mono font-medium ${
                      isLiveError ? 'text-error' : 'text-accent-bright'
                    }`}
                  >
                    <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                      {isLivePolling && results.isRefreshing && (
                        <span className="absolute inline-flex h-full w-full rounded-full bg-accent-bright opacity-75 animate-ping motion-reduce:animate-none" />
                      )}
                      <span
                        className={`relative inline-flex h-2 w-2 rounded-full ${
                          isLiveError ? 'bg-error' : 'bg-accent-bright'
                        }`}
                      />
                    </span>
                    <span>
                      {isLiveError
                        ? 'Reconnecting'
                        : results.isRefreshing
                        ? 'Updating'
                        : 'Live'}
                    </span>
                  </span>

                  {results.lastCheckedAt !== null && (
                    <>
                      <span aria-hidden="true" className="text-muted/60">
                        ·
                      </span>
                      <UpdatedAgoText lastCheckedAt={results.lastCheckedAt} />
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </header>

        {/* 2. Dot Matrix Board (Green Palette & Trimmed Feed) */}
        <div className="mb-14 sm:mb-20">
          <Suspense
            fallback={
              <div
                aria-hidden="true"
                className="w-full aspect-[4/3] sm:aspect-[16/9] min-h-[240px] sm:min-h-[320px] rounded-[14px] border-2 border-[rgba(40,205,150,0.55)] bg-[#0B100D] shadow-[inset_1px_1px_0_color-mix(in_srgb,var(--on-media)_10%,transparent)]"
              />
            }
          >
            <DotMatrixBoard
              seasonName={results.seasonName}
              rows={results.rows}
              isLoading={results.isLoading}
            />
          </Suspense>
        </div>

        {results.error && (
          <div className={`${PUBLIC_ERROR_BANNER} mb-10`} role="alert">
            <span>{results.error}</span>
          </div>
        )}

        {results.isLoading ? (
          <ResultsLoadingSkeleton />
        ) : auctionHasNotBegun && !hasActiveFilters ? (
          <div className="space-y-14 sm:space-y-16">
            {summary.total > 0 && (
              <section aria-label="Auction overview" className="space-y-5">
                <div className={PUBLIC_SECTION_HEADER}>
                  <div className="flex items-baseline gap-3">
                    <span className={PUBLIC_FOLIO}>01</span>
                    <h2 className={PUBLIC_SECTION_TITLE}>Overview</h2>
                  </div>
                </div>
                <ResultsOverviewCard summary={summary} />
              </section>
            )}

            <EmptyState
              icon={Gavel}
              statusLabel="AWAITING LOT"
              title="Auction Has Not Begun"
              description="Live lot results will appear here once the first bid closes."
            />
          </div>
        ) : (
          <div className="space-y-16 sm:space-y-24">
            {/* 3. Unified Overview Section */}
            <section aria-label="Auction overview" className="space-y-5">
              <div className={PUBLIC_SECTION_HEADER}>
                <div className="flex items-baseline gap-3">
                  <span className={PUBLIC_FOLIO}>01</span>
                  <h2 className={PUBLIC_SECTION_TITLE}>Overview</h2>
                </div>
              </div>
              <ResultsOverviewCard summary={summary} />
            </section>

            {/* 4 & 5. Compact Filters + Sold So Far Feed */}
            <SoldFeedSection
              feedTitle={feedTitle}
              totalMatchingCount={filteredRows.length}
              visibleRows={visibleRows as PublicResultRow[]}
              selectedSport={selectedSport}
              selectedTeam={selectedTeam}
              selectedStatus={selectedStatus}
              availableSports={availableSports}
              availableTeams={availableTeams}
              hasActiveFilters={hasActiveFilters}
              showTeamsClosingBlock={showTeamsClosingBlock}
              hasMore={hasMore}
              remainingToLoad={filteredRows.length - visibleCount}
              noActivityYet={summary.sold === 0 && summary.unsold === 0}
              sentinelRef={sentinelRef}
              onUpdateFilters={updateFilters}
              onClearFilters={clearFilters}
              onLoadMore={() =>
                setVisibleCount((prev) => Math.min(prev + FEED_PAGE_SIZE, filteredRows.length))
              }
            />

            {/* 6. Auction Stats Section */}
            {auctionStats && (
              <StatsSection
                auctionStats={auctionStats}
                isSharingResults={isSharingResults}
                onShareResults={() => void handleShareResults()}
              />
            )}
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  )
}
