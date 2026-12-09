import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore
} from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUpRight } from '@phosphor-icons/react'
import { HeaderBar } from '../../components/layout/HeaderBar'
import { LazyNavigationMenu } from '../../components/layout/LazyNavigationMenu'
import { HomeBackdrop } from '../../components/home/HomeBackdrop'
import { HeroWord } from '../../components/home/HeroWord'
import { HeroArc } from '../../components/home/HeroArc'
import { HeroBalls } from '../../components/home/HeroBalls'
import { TickerStrip } from '../../components/home/TickerStrip'
import { SportCardsGrid } from '../../components/home/SportCardsGrid'
import { QuickLinks } from '../../components/home/QuickLinks'
import { SiteFooter } from '../../components/layout/SiteFooter'
import { ErrorBoundary } from '../../components/layout/ErrorBoundary'
import {
  DEFAULT_TICKER_SPEED,
  FALLBACK_CAROUSEL_TEXTS,
  getCarouselItems,
  getHomeLayoutSetting,
  getHomeLayoutSnapshot,
  getTickerSpeedSetting,
  isHomeCacheFresh,
  normalizeTickerSpeed,
  readCachedPublicHome,
  readCachedPublicTicker,
  removeCachedPublicTicker,
  sanitizeTickerTexts,
  subscribeHomeLayout,
  writeCachedPublicHome,
  writeCachedPublicTicker
} from '../../lib/data/site'
import { getActiveSeason } from '../../lib/data/seasons'
import { getPublicPlayerSportRows } from '../../lib/data/players'
import { getSports } from '../../lib/data/teams'
import { hasDataChanged, publicCache } from '../../lib/publicCache'
import { prefetchRoute } from '../../lib/queryCache'
import { matchesSport } from '../../lib/utils'
import { logError } from '../../lib/logger'
import { lazyWithRetry } from '../../lib/lazyWithRetry'
import type { Season, Sport } from '../../types'
import type { SportSlug } from '../../lib/sports'

const loadAthleteDeck = () =>
  import('../../components/home/AthleteDeck').then((m) => ({
    default: m.AthleteDeck
  }))

const LazyAthleteDeck = lazyWithRetry(loadAthleteDeck)

const LazyHomeLoopLayout = lazyWithRetry(() =>
  import('../../components/home/HomeLoopLayout').then((m) => ({
    default: m.HomeLoopLayout
  }))
)

const AthleteDeckPlaceholder: React.FC = () => (
  <section
    aria-hidden="true"
    className="w-full max-w-7xl mx-auto px-6 md:px-16 lg:px-24 pb-16 md:pb-24"
  >
    <div className="h-[88px] sm:h-[96px] mb-8" />
    <div className="h-[388px] sm:h-[364px] md:h-[388px] lg:h-[408px]" />
    <div className="mt-5 h-11" />
  </section>
)

// Reserves the exact space of the desktop hero deck (stack + control row) so nothing shifts on load
const AthleteDeckHeroPlaceholder: React.FC = () => (
  <div aria-hidden="true" className="w-full max-w-[340px]">
    <div className="h-[388px]" />
    <div className="mt-5 h-11" />
  </div>
)

const DEFAULT_COUNTS: Record<SportSlug, number> = {
  cricket: 0,
  futsal: 0,
  volleyball: 0
}

const HERO_WORD = 'Fieldr'

let hasPlayedHomeHeroEntrance = false

export const HomePage: React.FC = () => {
  const homeLayout = useSyncExternalStore(subscribeHomeLayout, getHomeLayoutSnapshot)
  const initialHomeCache = useMemo(() => readCachedPublicHome(), [])
  const initialTickerCache = useMemo(() => readCachedPublicTicker(), [])

  const initialSeason = useMemo<Season | null>(() => {
    if (initialHomeCache?.activeSeason) {
      if (!publicCache.activeSeason.loaded) {
        publicCache.activeSeason = {
          loaded: true,
          value: initialHomeCache.activeSeason
        }
      }
      return initialHomeCache.activeSeason
    }
    return publicCache.activeSeason.value
  }, [initialHomeCache])

  const initialCounts = useMemo<Record<SportSlug, number>>(() => {
    if (initialHomeCache?.playerCounts) {
      if (
        initialHomeCache.activeSeason?.id &&
        !publicCache.playerCountsBySeason.has(initialHomeCache.activeSeason.id)
      ) {
        publicCache.playerCountsBySeason.set(
          initialHomeCache.activeSeason.id,
          initialHomeCache.playerCounts
        )
      }
      return initialHomeCache.playerCounts
    }
    if (initialSeason && publicCache.playerCountsBySeason.has(initialSeason.id)) {
      return publicCache.playerCountsBySeason.get(initialSeason.id) || DEFAULT_COUNTS
    }
    return DEFAULT_COUNTS
  }, [initialHomeCache, initialSeason])

  const initialSports = useMemo<Sport[]>(() => {
    if (initialHomeCache && initialHomeCache.sports.length > 0) {
      if (!publicCache.sports.loaded) {
        publicCache.sports = { loaded: true, value: initialHomeCache.sports }
      }
      return initialHomeCache.sports
    }
    if (publicCache.sports.loaded && publicCache.sports.value.length > 0) {
      return publicCache.sports.value
    }
    return []
  }, [initialHomeCache])

  const initialCarousel = useMemo<string[] | null>(() => {
    if (initialHomeCache && initialHomeCache.tickerItems.length > 0) {
      if (!publicCache.carouselItems.loaded) {
        publicCache.carouselItems = {
          loaded: true,
          value: initialHomeCache.tickerItems
        }
      }
      return initialHomeCache.tickerItems
    }
    if (initialTickerCache.items && initialTickerCache.items.length > 0) {
      if (!publicCache.carouselItems.loaded) {
        publicCache.carouselItems = {
          loaded: true,
          value: initialTickerCache.items
        }
      }
      return initialTickerCache.items
    }
    if (publicCache.carouselItems.loaded && publicCache.carouselItems.value.length > 0) {
      return publicCache.carouselItems.value
    }
    return null
  }, [initialHomeCache, initialTickerCache])

  const initialTickerSpeed = useMemo<number>(() => {
    if (initialHomeCache !== null) {
      return initialHomeCache.tickerSpeed
    }
    if (initialTickerCache.tickerSpeed !== null) {
      return initialTickerCache.tickerSpeed
    }
    if (
      publicCache.siteSettings.loaded &&
      publicCache.siteSettings.value &&
      publicCache.siteSettings.value.ticker_speed !== undefined
    ) {
      return normalizeTickerSpeed(publicCache.siteSettings.value.ticker_speed)
    }
    return DEFAULT_TICKER_SPEED
  }, [initialHomeCache, initialTickerCache])

  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [activeSeason, setActiveSeason] = useState<Season | null>(initialSeason)
  const [hasLoadedSeason, setHasLoadedSeason] = useState<boolean>(() =>
    Boolean(initialHomeCache?.activeSeason || publicCache.activeSeason.loaded)
  )
  const [carouselItems, setCarouselItems] = useState<string[] | null>(initialCarousel)
  const [tickerSpeed, setTickerSpeed] = useState<number>(initialTickerSpeed)
  const [playerCounts, setPlayerCounts] = useState<Record<SportSlug, number>>(initialCounts)
  const [hasLoadedCounts, setHasLoadedCounts] = useState<boolean>(() =>
    Boolean(
      initialHomeCache?.playerCounts ||
        (initialSeason?.id && publicCache.playerCountsBySeason.has(initialSeason.id))
    )
  )
  const [sports, setSports] = useState<Sport[]>(initialSports)
  const athleteDeckTriggerRef = useRef<HTMLDivElement>(null)
  const [shouldMountAthleteDeck, setShouldMountAthleteDeck] = useState(false)
  const [shouldReduceMotion, setShouldReduceMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  )

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setShouldReduceMotion(mq.matches)
    onChange()
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange)
      return () => mq.removeEventListener('change', onChange)
    }
    mq.addListener(onChange)
    return () => mq.removeListener(onChange)
  }, [])

  // Desktop (Tailwind lg, 1024px+): the athlete deck lives in the hero instead of its own section
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1024px)').matches
      : false
  )

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = () => setIsDesktop(mq.matches)
    onChange()
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange)
      return () => mq.removeEventListener('change', onChange)
    }
    mq.addListener(onChange)
    return () => mq.removeListener(onChange)
  }, [])

  const [animateHeroEntrance] = useState<boolean>(() => !hasPlayedHomeHeroEntrance)
  useEffect(() => {
    hasPlayedHomeHeroEntrance = true
  }, [])

  useEffect(() => {
    if (shouldMountAthleteDeck || typeof window === 'undefined') return
    let cancelled = false
    const activate = () => {
      if (!cancelled) setShouldMountAthleteDeck(true)
    }

    const el = athleteDeckTriggerRef.current
    let observer: IntersectionObserver | null = null
    if (el && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            activate()
            observer?.disconnect()
          }
        },
        { rootMargin: '400px 0px' }
      )
      observer.observe(el)
    }

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      cancelIdleCallback?: (id: number) => void
    }
    let idleId: number | null = null
    let timeoutId: number | null = null
    if (typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(activate, { timeout: 2500 })
    } else {
      timeoutId = window.setTimeout(activate, 1800)
    }

    return () => {
      cancelled = true
      observer?.disconnect()
      if (idleId !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId)
      }
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId)
      }
    }
  }, [shouldMountAthleteDeck])

  const handleOpenMenu = useCallback(() => {
    setIsMenuOpen(true)
  }, [])

  const handleCloseMenu = useCallback(() => {
    setIsMenuOpen(false)
  }, [])

  const handleScrollToRosters = useCallback(() => {
    const el = document.getElementById('rosters-section')
    if (el) {
      el.scrollIntoView({ behavior: shouldReduceMotion ? 'auto' : 'smooth' })
    }
  }, [shouldReduceMotion])

  useEffect(() => {
    // Skip background refetch if cached public home page data is fresh (< 5 minutes old)
    if (
      isHomeCacheFresh(initialHomeCache) &&
      initialHomeCache &&
      initialHomeCache.tickerItems.length > 0
    ) {
      return
    }

    let mounted = true

    async function loadData() {
      // Start all independent home page requests in parallel while always scoping player rows to the active season
      const seasonPromise = getActiveSeason()
      const knownSeasonId = initialSeason?.id ?? null
      const playerRowsPromise = knownSeasonId
        ? getPublicPlayerSportRows(knownSeasonId)
        : seasonPromise.then((season) =>
            season?.id ? getPublicPlayerSportRows(season.id) : []
          )

      const [
        seasonResult,
        playerRowsResult,
        sportsResult,
        carouselResult,
        tickerSpeedResult,
        homeLayoutResult
      ] = await Promise.allSettled([
        seasonPromise,
        playerRowsPromise,
        getSports(),
        getCarouselItems(true),
        getTickerSpeedSetting(),
        getHomeLayoutSetting()
      ])

      if (!mounted) return

      // 1. Resolve active season (fallback to cached season if request failed)
      let resolvedSeason: Season | null = initialSeason
      if (seasonResult.status === 'fulfilled') {
        resolvedSeason = seasonResult.value
        const prevSeason = publicCache.activeSeason.value
        const seasonChanged =
          !publicCache.activeSeason.loaded || hasDataChanged(prevSeason, resolvedSeason)
        publicCache.activeSeason = { loaded: true, value: resolvedSeason }
        if (seasonChanged) {
          setActiveSeason((prev) =>
            hasDataChanged(prev, resolvedSeason) ? resolvedSeason : prev
          )
        }
        setHasLoadedSeason(true)
      }

      // 2. Resolve player counts per sport (fallback to cached counts or 0 if failed)
      let resolvedCounts: Record<SportSlug, number> = initialCounts
      if (resolvedSeason && resolvedSeason.id) {
        let fetchedPlayerRows =
          playerRowsResult.status === 'fulfilled' && Array.isArray(playerRowsResult.value)
            ? playerRowsResult.value
            : null

        // If the active season changed since the cached seasonId, fetch rows for the new active season
        if (knownSeasonId && resolvedSeason.id !== knownSeasonId) {
          try {
            fetchedPlayerRows = await getPublicPlayerSportRows(resolvedSeason.id)
          } catch (err) {
            logError('Failed to load player sport rows for active season:', err)
            fetchedPlayerRows = []
          }
          if (!mounted) return
        }

        if (Array.isArray(fetchedPlayerRows)) {
          const seasonRows = fetchedPlayerRows.filter(
            (r) => r && (!r.season_id || r.season_id === resolvedSeason!.id)
          )
          const nextCounts: Record<SportSlug, number> = {
            cricket: seasonRows.filter((p) => matchesSport(p.sport, 'cricket')).length,
            futsal: seasonRows.filter((p) => matchesSport(p.sport, 'futsal')).length,
            volleyball: seasonRows.filter((p) => matchesSport(p.sport, 'volleyball')).length
          }
          resolvedCounts = nextCounts
          const prevCounts = publicCache.playerCountsBySeason.get(resolvedSeason.id)
          const countsChanged = !prevCounts || hasDataChanged(prevCounts, nextCounts)
          publicCache.playerCountsBySeason.set(resolvedSeason.id, nextCounts)
          if (countsChanged) {
            setPlayerCounts((prev) =>
              hasDataChanged(prev, nextCounts) ? nextCounts : prev
            )
          }
          setHasLoadedCounts(true)
        }
      } else if (seasonResult.status === 'fulfilled' && !resolvedSeason) {
        resolvedCounts = DEFAULT_COUNTS
        setPlayerCounts((prev) =>
          hasDataChanged(prev, DEFAULT_COUNTS) ? DEFAULT_COUNTS : prev
        )
        setHasLoadedCounts(true)
      }

      // 3. Resolve sports roles
      let resolvedSports: Sport[] = initialSports
      if (
        sportsResult.status === 'fulfilled' &&
        Array.isArray(sportsResult.value) &&
        sportsResult.value.length > 0
      ) {
        resolvedSports = sportsResult.value
        const prevSports = publicCache.sports.value
        const sportsChanged =
          !publicCache.sports.loaded || hasDataChanged(prevSports, resolvedSports)
        publicCache.sports = { loaded: true, value: resolvedSports }
        if (sportsChanged) {
          setSports((prev) =>
            hasDataChanged(prev, resolvedSports) ? resolvedSports : prev
          )
        }
      }

      // 4. Resolve ticker speed
      let resolvedSpeed = initialTickerSpeed
      if (
        tickerSpeedResult.status === 'fulfilled' &&
        tickerSpeedResult.value !== null
      ) {
        resolvedSpeed = normalizeTickerSpeed(tickerSpeedResult.value)
        setTickerSpeed((prev) => (prev !== resolvedSpeed ? resolvedSpeed : prev))
      }

      // 5. Resolve ticker items
      let cacheableTickerItems: string[] = initialCarousel ?? []
      if (carouselResult.status === 'fulfilled') {
        const clean = sanitizeTickerTexts(carouselResult.value)
        if (clean.length > 0) {
          cacheableTickerItems = clean
          writeCachedPublicTicker(clean, resolvedSpeed)
          const prevTexts = publicCache.carouselItems.value
          const changed =
            !publicCache.carouselItems.loaded || hasDataChanged(prevTexts, clean)
          publicCache.carouselItems = { loaded: true, value: clean }
          if (changed) {
            setCarouselItems((prev) => (hasDataChanged(prev, clean) ? clean : prev))
          }
        } else {
          cacheableTickerItems = []
          removeCachedPublicTicker(resolvedSpeed)
          publicCache.carouselItems = { loaded: true, value: FALLBACK_CAROUSEL_TEXTS }
          setCarouselItems((prev) =>
            hasDataChanged(prev, FALLBACK_CAROUSEL_TEXTS)
              ? FALLBACK_CAROUSEL_TEXTS
              : prev
          )
        }
      } else if (!initialCarousel || initialCarousel.length === 0) {
        publicCache.carouselItems = { loaded: true, value: FALLBACK_CAROUSEL_TEXTS }
        setCarouselItems((prev) =>
          hasDataChanged(prev, FALLBACK_CAROUSEL_TEXTS)
            ? FALLBACK_CAROUSEL_TEXTS
            : prev
        )
      }

      // 6. Save combined public home page cache with current timestamp
      if (
        seasonResult.status === 'fulfilled' ||
        carouselResult.status === 'fulfilled' ||
        playerRowsResult.status === 'fulfilled'
      ) {
        writeCachedPublicHome({
          activeSeason: resolvedSeason,
          playerCounts: resolvedCounts,
          sports: resolvedSports,
          tickerItems: cacheableTickerItems,
          tickerSpeed: resolvedSpeed,
          homeLayout:
            homeLayoutResult.status === 'fulfilled'
              ? homeLayoutResult.value
              : getHomeLayoutSnapshot()
        })
      }
    }

    loadData()

    return () => {
      mounted = false
    }
  }, [
    initialHomeCache,
    initialSeason,
    initialCounts,
    initialSports,
    initialCarousel,
    initialTickerSpeed
  ])

  const totalAthletes =
    (playerCounts.cricket || 0) +
    (playerCounts.futsal || 0) +
    (playerCounts.volleyball || 0)

  const cachedTeamsCount =
    activeSeason?.id && publicCache.teamsBySeason.has(activeSeason.id)
      ? publicCache.teamsBySeason.get(activeSeason.id)?.length ?? null
      : null

  const dataLineParts = useMemo(() => {
    if (!hasLoadedSeason && !hasLoadedCounts) return []
    const parts: React.ReactNode[] = []
    if (hasLoadedSeason && activeSeason?.name) {
      parts.push(<span key="season">{activeSeason.name}</span>)
    }
    if (hasLoadedCounts && totalAthletes > 0) {
      parts.push(
        <span key="athletes">
          <span className="font-mono tabular-nums text-text">
            {String(totalAthletes).padStart(2, '0')}
          </span>{' '}
          {totalAthletes === 1 ? 'athlete' : 'athletes'}
        </span>
      )
    }
    if (cachedTeamsCount !== null && cachedTeamsCount > 0) {
      parts.push(
        <span key="teams">
          <span className="font-mono tabular-nums text-text">
            {String(cachedTeamsCount).padStart(2, '0')}
          </span>{' '}
          {cachedTeamsCount === 1 ? 'team' : 'teams'}
        </span>
      )
    }
    return parts
  }, [hasLoadedSeason, hasLoadedCounts, activeSeason?.name, totalAthletes, cachedTeamsCount])

  const heroYear = useMemo(() => {
    const match = activeSeason?.name?.match(/\b(20\d{2})\b/)
    return match ? match[1] : '2026'
  }, [activeSeason?.name])

  const playHeroIntro = animateHeroEntrance && !shouldReduceMotion

  if (homeLayout === 'loop') {
    return (
      <Suspense fallback={<div className="min-h-dvh bg-bg" aria-hidden="true" />}>
        <LazyHomeLoopLayout
          activeSeason={activeSeason}
          hasLoadedSeason={hasLoadedSeason}
          carouselItems={carouselItems}
          tickerSpeed={tickerSpeed}
          playerCounts={playerCounts}
          hasLoadedCounts={hasLoadedCounts}
          sports={sports}
          isMenuOpen={isMenuOpen}
          onOpenMenu={handleOpenMenu}
          onCloseMenu={handleCloseMenu}
          onScrollToRosters={handleScrollToRosters}
          LazyAthleteDeck={LazyAthleteDeck}
        />
      </Suspense>
    )
  }

  return (
    <div
      className="min-h-dvh bg-bg text-text flex flex-col justify-between selection:bg-accent-bright selection:text-white relative overflow-x-clip"
    >
      {/* Muted inline vector sports backdrop */}
      <HomeBackdrop />

      {/* Desktop: the stadium arc is a fixed, viewport-centred backdrop that stays put while scrolling */}
      {isDesktop && <HeroArc fixed />}

      {/* Scroll-aware sticky Header */}
      <HeaderBar onOpenMenu={handleOpenMenu} />

      {/* Public Navigation Menu (lazy-loaded until opened) */}
      <LazyNavigationMenu
        isOpen={isMenuOpen}
        onClose={handleCloseMenu}
      />

      {/* Hero Fold: on mobile (<640px) fills 100svh minus header with ticker anchored at bottom */}
      <div className="hero-mobile-fold flex flex-col">
        {/* Main Hero Container wrapped in ErrorBoundary */}
        <ErrorBoundary name="HeroSection" fallback={null}>
          <main className="hero-mobile-main relative z-10 flex-1 sm:flex-initial flex flex-col px-5 sm:px-6 md:px-16 lg:px-24 sm:pt-8 lg:pt-10 sm:pb-12 lg:pb-14 max-w-7xl mx-auto w-full">
            {/* 1. Top Row (hairline hidden on mobile, preserved on sm+) */}
            <div className="relative z-10 shrink-0 flex items-center justify-between gap-4 pb-0 sm:pb-3.5 sm:border-b sm:border-border/60 min-h-[2rem]">
              <div className="flex items-center gap-2.5 font-sans text-[11px] sm:text-xs font-medium uppercase tracking-[0.2em] text-muted shrink-0">
                <span>LIVE PLAYER AUCTION</span>
              </div>
              <span className="sm:hidden font-sans text-[11px] font-medium uppercase tracking-[0.18em] text-text tabular-nums text-right shrink-0">
                {heroYear}
              </span>
              <span className="hidden sm:inline font-sans text-xs font-medium uppercase tracking-[0.18em] text-text truncate text-right min-h-[1rem]">
                {hasLoadedSeason && activeSeason?.name ? activeSeason.name : ''}
              </span>
            </div>

            {/* 2. Center: solid Syne 800 wordmark + sage echo + faint stadium arc + sport balls */}
            <div className="hero-mobile-center hero-desktop-split relative flex-1 sm:flex-initial flex flex-col items-center justify-center sm:py-10 lg:py-12 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)] lg:items-center lg:gap-10">
              {/* `contents` keeps the mobile/tablet layout untouched; on desktop this is the left-aligned column */}
              <div className="hero-desktop-left contents lg:flex lg:flex-col lg:items-start lg:min-w-0">
                <HeroWord word={HERO_WORD} playIntro={playHeroIntro} hideArc={isDesktop} />
                <HeroBalls playerCounts={playerCounts} countsLoaded={hasLoadedCounts} />
              </div>

              {/* Desktop only: swipeable athlete deck beside the wordmark */}
              {isDesktop && (
                <ErrorBoundary name="AthleteDeckHero" fallback={null}>
                  <div
                    ref={athleteDeckTriggerRef}
                    className="relative z-10 flex flex-col items-end justify-center min-w-0"
                  >
                    {shouldMountAthleteDeck ? (
                      <Suspense fallback={<AthleteDeckHeroPlaceholder />}>
                        <LazyAthleteDeck
                          variant="hero"
                          activeSeasonId={activeSeason?.id ?? null}
                          seasonLoaded={hasLoadedSeason}
                        />
                      </Suspense>
                    ) : (
                      <AthleteDeckHeroPlaceholder />
                    )}
                  </div>
                </ErrorBoundary>
              )}
            </div>

            {/* 3. Bottom Row (hairline and secondary metadata hidden on mobile, preserved on sm+) */}
            <div className="relative z-10 shrink-0 pt-0 sm:pt-5 sm:border-t sm:border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="hidden sm:flex min-h-[1.25rem] items-center flex-wrap font-sans text-[11px] sm:text-xs font-medium uppercase tracking-[0.16em] text-muted">
                {dataLineParts.map((part, idx) => (
                  <React.Fragment key={idx}>
                    {idx > 0 && (
                      <span aria-hidden="true" className="mx-2 text-muted/60 font-mono">
                        //
                      </span>
                    )}
                    {part}
                  </React.Fragment>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:flex items-center gap-3 w-full sm:w-auto shrink-0">
                <button
                  type="button"
                  onClick={handleScrollToRosters}
                  className="h-[52px] sm:h-auto sm:min-h-[44px] px-6 sm:py-2.5 rounded-full bg-btn-bg text-btn-fg font-sans font-semibold text-sm hover:opacity-90 active:scale-[0.985] transition-[opacity,transform] motion-reduce:transition-none inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright focus-visible:ring-offset-2 focus-visible:ring-offset-bg whitespace-nowrap"
                >
                  <span>Rosters</span>
                  <ArrowDown size={15} weight="bold" />
                </button>
                <Link
                  to="/teams"
                  onMouseEnter={() => prefetchRoute('/teams')}
                  onFocus={() => prefetchRoute('/teams')}
                  onTouchStart={() => prefetchRoute('/teams')}
                  className="h-[52px] sm:h-auto sm:min-h-[44px] px-6 sm:py-2.5 rounded-full bg-transparent hover:bg-surface-2 text-muted hover:text-text border border-border font-sans font-medium text-sm active:scale-[0.985] transition-[background-color,transform] motion-reduce:transition-none inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright whitespace-nowrap"
                >
                  <span>Teams</span>
                  <ArrowUpRight size={15} weight="bold" />
                </Link>
              </div>
            </div>
          </main>
        </ErrorBoundary>

        {/* Stadium Dot-Matrix Ticker wrapped in ErrorBoundary */}
        <ErrorBoundary name="TickerSection" fallback={null}>
          <div className="relative z-10 shrink-0">
            <TickerStrip
              items={carouselItems ?? undefined}
              speed={tickerSpeed}
              disableSelfFetch
            />
          </div>
        </ErrorBoundary>
      </div>

      {/* Rosters Section wrapped in ErrorBoundary */}
      <ErrorBoundary name="RostersSection" fallback={null}>
        <div className="relative z-10">
          <SportCardsGrid
            playerCounts={playerCounts}
            sports={sports}
            countsLoaded={hasLoadedCounts}
          />
        </div>
      </ErrorBoundary>

      {/* Meet the athletes interactive card hand (mobile/tablet only; desktop shows it in the hero) */}
      {!isDesktop && (
        <ErrorBoundary name="AthleteDeckSection" fallback={null}>
          <div ref={athleteDeckTriggerRef} className="relative z-10">
            {shouldMountAthleteDeck ? (
              <Suspense fallback={<AthleteDeckPlaceholder />}>
                <LazyAthleteDeck
                  activeSeasonId={activeSeason?.id ?? null}
                  seasonLoaded={hasLoadedSeason}
                />
              </Suspense>
            ) : (
              <AthleteDeckPlaceholder />
            )}
          </div>
        </ErrorBoundary>
      )}

      {/* Permanent quick links (destination pages handle their own locked state) */}
      <ErrorBoundary name="QuickLinksSection" fallback={null}>
        <div className="relative z-10">
          <QuickLinks />
        </div>
      </ErrorBoundary>

      {/* Calm, unpinned site footer wrapped in ErrorBoundary */}
      <ErrorBoundary name="FooterSection" fallback={null}>
        <div className="relative z-10">
          <SiteFooter />
        </div>
      </ErrorBoundary>
    </div>
  )
}



