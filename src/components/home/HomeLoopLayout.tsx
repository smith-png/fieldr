import React, { Suspense, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUpRight } from '@phosphor-icons/react'
import { HeaderBar } from '../layout/HeaderBar'
import { LazyNavigationMenu } from '../layout/LazyNavigationMenu'
import { ErrorBoundary } from '../layout/ErrorBoundary'
import { HomeBackdrop } from './HomeBackdrop'
import { renderBallSvg } from './HeroBalls'
import {
  HERO_PHONE_MAX_WIDTH,
  computeHeroScale,
  measureHeaderHeight,
  measureStableViewportHeight
} from './heroViewport'
import { TickerStrip } from './TickerStrip'
import { HeroWordmark } from './HeroWordmark'
import { SportCardsGrid } from './SportCardsGrid'
import { QuickLinks } from './QuickLinks'
import { prefetchRoute } from '../../lib/queryCache'
import { getHeroSweepSnapshot, subscribeHeroSweep } from '../../lib/data/site'
import type { SportSlug } from '../../lib/sports'
import type { Season, Sport } from '../../types'

interface LazyAthleteDeckComponentProps {
  activeSeasonId: string | null
  seasonLoaded: boolean
  variant?: 'section' | 'hero'
  centered?: boolean
  onActiveIndexChange?: (index: number) => void
}

export interface HomeLoopLayoutProps {
  activeSeason: Season | null
  hasLoadedSeason: boolean
  carouselItems: string[] | null
  tickerSpeed: number
  playerCounts: Record<SportSlug, number>
  hasLoadedCounts: boolean
  sports: Sport[]
  isMenuOpen: boolean
  onOpenMenu: () => void
  onCloseMenu: () => void
  onScrollToRosters: () => void
  LazyAthleteDeck: React.LazyExoticComponent<React.ComponentType<LazyAthleteDeckComponentProps>>
}

const LOOP_BALL_CLASS = 'home-loop-ball shrink-0'

// Hero (header to ticker) uses this share of the available screen height
const HERO_TIGHTEN = 0.88

const LOOP_HERO_ACTION_CLASS =
  'home-loop-action-btn glass-pill rounded-full font-sans font-medium active:scale-[0.985] transition-[background-color,color,transform] motion-reduce:transition-none inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright focus-visible:ring-offset-2 focus-visible:ring-offset-bg whitespace-nowrap cursor-pointer touch-manipulation'

const LoopDeckPlaceholder: React.FC = () => (
  <div aria-hidden="true" className="w-full mx-auto">
    <div className="home-loop-deck-stage relative flex items-center justify-center">
      <div className="home-loop-deck-card aspect-[5/7] rounded-[12px] athlete-card-rim athlete-card-back athlete-card-back-shadow" />
    </div>
    <div className="home-loop-deck-controls flex items-center justify-center">
      <div className="home-loop-deck-ctrl-btn rounded-full bg-surface-2/60 shrink-0" />
    </div>
  </div>
)

export const HomeLoopLayout: React.FC<HomeLoopLayoutProps> = ({
  activeSeason,
  hasLoadedSeason,
  carouselItems,
  tickerSpeed,
  playerCounts,
  hasLoadedCounts,
  sports,
  isMenuOpen,
  onOpenMenu,
  onCloseMenu,
  onScrollToRosters,
  LazyAthleteDeck
}) => {
  const heroRef = useRef<HTMLElement>(null)
  const heroSweep = useSyncExternalStore(subscribeHeroSweep, getHeroSweepSnapshot)

  // Scale hero proportions via --hero-scale and size the hero to HERO_TIGHTEN of the space between
  // header and ticker. The wordmark is an SVG that fits itself (see HeroWordmark).
  // Height-only resize events are ignored so mobile browser toolbars never jump the layout.
  useLayoutEffect(() => {
    if (typeof window === 'undefined') return
    const heroEl = heroRef.current
    if (!heroEl) return

    let rafId: number | null = null
    let orientationRafId: number | null = null
    let cancelled = false
    let lastHeroWidth = 0
    let lastViewportWidth = window.innerWidth
    let lastVvWidth = window.visualViewport ? Math.round(window.visualViewport.width) : 0
    let lastVvScale = window.visualViewport ? Math.round(window.visualViewport.scale * 100) : 100
    let lockedViewportHeight = measureStableViewportHeight()
    let lastHeaderHeight = measureHeaderHeight()

    const applyLayout = () => {
      if (cancelled) return
      const heroWidth = heroEl.clientWidth
      if (heroWidth <= 0) return

      const viewportHeight = lockedViewportHeight || measureStableViewportHeight() || 800
      const headerHeight = lastHeaderHeight || measureHeaderHeight()
      const isPhoneWidth = heroWidth <= HERO_PHONE_MAX_WIDTH

      const tightSvh = headerHeight + (viewportHeight - headerHeight) * HERO_TIGHTEN
      const heroScale = computeHeroScale(heroWidth, tightSvh, isPhoneWidth, headerHeight)
      heroEl.style.setProperty('--hero-scale', String(heroScale))

      // Card typography follows the real card width (which can be capped by 64vw / 52vw on narrow screens)
      const cardScale = isPhoneWidth
        ? Math.min(heroScale, (heroWidth * 0.52) / 200)
        : Math.min(heroScale, (heroWidth * 0.64) / 245)
      heroEl.style.setProperty('--hero-card-scale', String(Math.round(cardScale * 10000) / 10000))

      const tickerEl = document.querySelector<HTMLElement>('.home-loop-ticker')
      const tickerHeight = tickerEl ? Math.round(tickerEl.getBoundingClientRect().height) : 0
      const availHeroHeight = Math.max(120, viewportHeight - headerHeight - tickerHeight)
      heroEl.style.setProperty('--loop-hero-min-h', `${Math.round(availHeroHeight * HERO_TIGHTEN)}px`)

      lastHeroWidth = heroWidth
    }

    const scheduleApply = () => {
      if (rafId !== null) return
      rafId = window.requestAnimationFrame(() => {
        rafId = null
        applyLayout()
      })
    }

    const remeasure = () => {
      lockedViewportHeight = measureStableViewportHeight()
      lastHeaderHeight = measureHeaderHeight()
      scheduleApply()
    }

    applyLayout()

    const onWindowResize = () => {
      const nextWidth = window.innerWidth
      if (nextWidth === lastViewportWidth) return
      lastViewportWidth = nextWidth
      remeasure()
    }

    const onHeroResize = () => {
      if (heroEl.clientWidth === lastHeroWidth) return
      remeasure()
    }

    const onVisualViewportResize = () => {
      const vv = window.visualViewport
      if (!vv) return
      const nextVvWidth = Math.round(vv.width)
      const nextVvScale = Math.round(vv.scale * 100)
      const nextWinWidth = window.innerWidth
      if (
        nextVvWidth === lastVvWidth &&
        nextVvScale === lastVvScale &&
        nextWinWidth === lastViewportWidth
      ) {
        return
      }
      lastVvWidth = nextVvWidth
      lastVvScale = nextVvScale
      lastViewportWidth = nextWinWidth
      remeasure()
    }

    const onOrientationChange = () => {
      if (orientationRafId !== null) window.cancelAnimationFrame(orientationRafId)
      orientationRafId = window.requestAnimationFrame(() => {
        orientationRafId = null
        if (cancelled) return
        lastViewportWidth = window.innerWidth
        if (window.visualViewport) {
          lastVvWidth = Math.round(window.visualViewport.width)
          lastVvScale = Math.round(window.visualViewport.scale * 100)
        }
        remeasure()
      })
    }

    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(onHeroResize) : null
    ro?.observe(heroEl)
    window.addEventListener('resize', onWindowResize, { passive: true })
    window.addEventListener('orientationchange', onOrientationChange, { passive: true })
    window.visualViewport?.addEventListener('resize', onVisualViewportResize, { passive: true })

    return () => {
      cancelled = true
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      if (orientationRafId !== null) window.cancelAnimationFrame(orientationRafId)
      ro?.disconnect()
      window.removeEventListener('resize', onWindowResize)
      window.removeEventListener('orientationchange', onOrientationChange)
      window.visualViewport?.removeEventListener('resize', onVisualViewportResize)
    }
  }, [])

  return (
    <div className="flex-1 bg-bg text-text flex flex-col selection:bg-accent-bright selection:text-white relative overflow-x-clip">
      <HomeBackdrop />

      <HeaderBar onOpenMenu={onOpenMenu} />

      <LazyNavigationMenu isOpen={isMenuOpen} onClose={onCloseMenu} />

      <main className="flex-1 flex flex-col relative z-10">
        {/* Hero section: single stacking context, static gradient below wordmark below content */}
        <ErrorBoundary name="HeroSection" fallback={null}>
          <section
            ref={heroRef}
            aria-label="Fieldr hero"
            className="home-loop-hero relative isolate flex flex-col items-center justify-center overflow-hidden"
          >
            {/* Static sage + cool teal-blue radial gradient layer (shared .site-ambient-glow) */}
            <div
              aria-hidden="true"
              className="site-ambient-glow pointer-events-none select-none absolute inset-0 z-0"
            />

            {/* Plain linear-gradient top soften and bottom fade into page background (no mask) */}
            <div
              aria-hidden="true"
              className="home-loop-hero-fade pointer-events-none select-none absolute inset-0 z-[1]"
            />

            {/* Edge-to-edge Fieldr wordmark: barely cropped, sits behind the deck and buttons */}
            <HeroWordmark heroRef={heroRef} sweep={heroSweep} />

            {/* Foreground centered hero stack */}
            <div
              className="home-loop-hero-stack relative z-10 flex flex-col items-center justify-center w-full max-w-5xl mx-auto"
            >
              <h1 className="sr-only">Fieldr Auctions</h1>

              <p className="home-loop-tagline whitespace-nowrap font-syne font-medium tracking-[0.01em] text-center">
                Draft. Bid. Win.
              </p>

              <div
                className="home-loop-balls flex items-center justify-center select-none"
              >
                {renderBallSvg('cricket', LOOP_BALL_CLASS)}
                {renderBallSvg('futsal', LOOP_BALL_CLASS)}
                {renderBallSvg('volleyball', LOOP_BALL_CLASS)}
              </div>

              <ErrorBoundary name="AthleteDeckHero" fallback={null}>
                <div className="home-loop-deck w-full mx-auto">
                  <Suspense fallback={<LoopDeckPlaceholder />}>
                    <LazyAthleteDeck
                      activeSeasonId={activeSeason?.id ?? null}
                      seasonLoaded={hasLoadedSeason}
                      variant="hero"
                      centered
                    />
                  </Suspense>
                </div>
              </ErrorBoundary>

              <div className="home-loop-actions grid grid-cols-2 w-full">
                <button
                  type="button"
                  onClick={onScrollToRosters}
                  className={LOOP_HERO_ACTION_CLASS}
                >
                  <span>Rosters</span>
                  <ArrowDown size={15} weight="bold" aria-hidden="true" className="home-loop-action-icon shrink-0" />
                </button>
                <Link
                  to="/teams"
                  onMouseEnter={() => prefetchRoute('/teams')}
                  onFocus={() => prefetchRoute('/teams')}
                  onTouchStart={() => prefetchRoute('/teams')}
                  className={LOOP_HERO_ACTION_CLASS}
                >
                  <span>Teams</span>
                  <ArrowUpRight size={15} weight="bold" aria-hidden="true" className="home-loop-action-icon shrink-0" />
                </Link>
              </div>
            </div>
          </section>
        </ErrorBoundary>

        {/* Edge-to-edge ticker strip flush against the hero bottom edge (-mt-px prevents sub-pixel seam) */}
        <ErrorBoundary name="TickerSection" fallback={null}>
          <div className="home-loop-ticker relative z-20 w-full bg-bg -mt-px">
            <TickerStrip
              items={carouselItems ?? undefined}
              speed={tickerSpeed}
              disableSelfFetch
              flushTop
            />
          </div>
        </ErrorBoundary>

        {/* Rosters Section (unchanged component, preserving athlete counts and sessionStorage) */}
        <ErrorBoundary name="RostersSection" fallback={null}>
          <div className="relative z-10">
            <SportCardsGrid
              playerCounts={playerCounts}
              sports={sports}
              countsLoaded={hasLoadedCounts}
            />
          </div>
        </ErrorBoundary>

        {/* Quick Links (unchanged component and heading) */}
        <ErrorBoundary name="QuickLinksSection" fallback={null}>
          <div className="relative z-10">
            <QuickLinks />
          </div>
        </ErrorBoundary>
      </main>
    </div>
  )
}
