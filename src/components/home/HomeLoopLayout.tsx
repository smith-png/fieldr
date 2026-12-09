import React, { Suspense, useLayoutEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUpRight } from '@phosphor-icons/react'
import { HeaderBar } from '../layout/HeaderBar'
import { LazyNavigationMenu } from '../layout/LazyNavigationMenu'
import { ErrorBoundary } from '../layout/ErrorBoundary'
import { HomeBackdrop } from './HomeBackdrop'
import { renderBallSvg } from './HeroBalls'
import { measureStableViewportHeight } from './heroViewport'
import { TickerStrip } from './TickerStrip'
import { SportCardsGrid } from './SportCardsGrid'
import { QuickLinks } from './QuickLinks'
import { prefetchRoute } from '../../lib/queryCache'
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

const LOOP_BALL_CLASS = 'w-7 h-7 sm:w-8 sm:h-8 shrink-0'

const LOOP_HERO_ACTION_CLASS =
  'glass-pill min-h-[44px] px-5 py-2.5 rounded-full font-sans font-medium text-sm active:scale-[0.985] transition-[background-color,color,transform] motion-reduce:transition-none inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright focus-visible:ring-offset-2 focus-visible:ring-offset-bg whitespace-nowrap cursor-pointer touch-manipulation'

const LoopDeckPlaceholder: React.FC = () => (
  <div aria-hidden="true" className="w-full mx-auto">
    <div className="home-loop-deck-stage relative flex items-center justify-center">
      <div className="home-loop-deck-card aspect-[5/7] rounded-[18px] athlete-card-rim athlete-card-back athlete-card-back-shadow" />
    </div>
    <div className="home-loop-deck-controls mt-3.5 h-11 min-h-[44px] flex items-center justify-center gap-4">
      <div className="w-11 h-11 rounded-full bg-surface-2/60 shrink-0" />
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
  const wordmarkRef = useRef<HTMLSpanElement>(null)
  const ballsRef = useRef<HTMLDivElement>(null)

  // Fit the tone-on-tone Fieldr wordmark across all widths:
  // - Uses the scaleY-aware visible-height ratio and ~118% width cap (about 9% crop per side).
  // - On phones (<= 640px): fills the existing bottom band (>= 20px below Shuffle) without adding extra padding.
  // - On tablet/desktop (> 640px): caps visible wordmark height at 32% of stable svh height and fits hero + header
  //   within one screen while keeping tallest glyph tops >= 16px below the controls row.
  // - Ignores height-only resize events (mobile/tablet browser toolbar show/hide); recalculates only on mount,
  //   initial font load, viewport width change, or orientation change.
  useLayoutEffect(() => {
    if (typeof window === 'undefined') return
    const heroEl = heroRef.current
    const wordEl = wordmarkRef.current
    if (!heroEl || !wordEl) return

    let rafId: number | null = null
    let orientationRafId: number | null = null
    let pendingForce = false
    let cancelled = false
    let lastHeroWidth = 0
    let lastViewportWidth = window.innerWidth
    let lockedViewportHeight = measureStableViewportHeight()
    let lastBandMetric = -1
    let lastAppliedFs = ''

    const fontsApi = typeof document !== 'undefined' ? document.fonts : undefined
    const isSyneReady = () => {
      try {
        return Boolean(!fontsApi || fontsApi.check('800 64px "Syne"'))
      } catch {
        return true
      }
    }

    if (!isSyneReady()) {
      wordEl.dataset.wordmarkReady = 'false'
    } else {
      wordEl.dataset.wordmarkReady = 'true'
    }

    const fitWordmark = (force = false) => {
      if (cancelled) return
      const heroWidth = heroEl.clientWidth
      if (heroWidth <= 0) return

      const viewportHeight = lockedViewportHeight
      const isPhoneWidth = heroWidth <= 640
      const controlsEl = heroEl.querySelector<HTMLElement>('.home-loop-deck-controls')
      const actionsEl = heroEl.querySelector<HTMLElement>('.home-loop-actions')

      // On phones the wordmark fills the existing bottom band without pushing layout
      if (isPhoneWidth && heroEl.style.getPropertyValue('--loop-wordmark-extra-pb') !== '0px') {
        heroEl.style.setProperty('--loop-wordmark-extra-pb', '0px')
      }

      const heroRect = heroEl.getBoundingClientRect()
      const controlsRect = controlsEl?.getBoundingClientRect() ?? null
      const actionsRect = actionsEl?.getBoundingClientRect() ?? null

      const bandBelowControls = controlsRect
        ? Math.round(Math.max(0, heroRect.bottom - controlsRect.bottom))
        : -1
      const controlsGap =
        controlsRect && actionsRect
          ? Math.round(Math.max(0, actionsRect.bottom - controlsRect.bottom))
          : -1
      const controlsBottomInHero = controlsRect
        ? Math.round(Math.max(0, controlsRect.bottom - heroRect.top))
        : -1

      const bandMetric = isPhoneWidth
        ? bandBelowControls
        : controlsGap * 10000 + controlsBottomInHero

      if (
        !force &&
        lastAppliedFs &&
        heroWidth === lastHeroWidth &&
        bandMetric === lastBandMetric
      ) {
        return
      }

      const wordStyle = window.getComputedStyle(wordEl)
      const currentFs = parseFloat(wordStyle.fontSize)
      const currentWidth = wordEl.scrollWidth
      if (!Number.isFinite(currentFs) || currentFs <= 0 || currentWidth <= 0) return

      // Syne ExtraBold (line-height: 0.78, margin-bottom: -0.16em, transform-origin: bottom center):
      // tallest glyph ("i" dot at 0.747em above baseline, 0.812em above span bottom) scales with --loop-wordmark-scaley
      const defaultScaleY = isPhoneWidth ? 1.3 : 1.22
      const rawScaleY = parseFloat(wordStyle.getPropertyValue('--loop-wordmark-scaley'))
      const scaleY =
        Number.isFinite(rawScaleY) && rawScaleY > 0 ? Math.min(1.4, rawScaleY) : defaultScaleY
      const visibleHeightRatio = (0.747 + 0.065) * scaleY - 0.16

      const clearanceBelowControls = isPhoneWidth ? 20 : 16
      const maxWidthRatio = 1.18
      const maxFsByWidth = Math.max(
        24,
        Math.floor(currentFs * ((heroWidth * maxWidthRatio) / currentWidth) * 2) / 2
      )

      let nextFs = maxFsByWidth
      let extraPb = 0

      if (isPhoneWidth) {
        if (bandBelowControls > clearanceBelowControls) {
          const fsByHeight = Math.max(
            24,
            Math.floor(((bandBelowControls - clearanceBelowControls) / visibleHeightRatio) * 2) / 2
          )
          nextFs = Math.min(fsByHeight, maxFsByWidth)
        }
      } else {
        const basePb = 32
        const baseD = controlsGap >= 0 ? controlsGap + basePb : 96
        const maxVisibleByViewportRatio = viewportHeight > 0 ? viewportHeight * 0.32 : Infinity

        let maxVisibleByScreenFit = Infinity
        if (viewportHeight > 0 && controlsBottomInHero >= 0) {
          const heroTopAtRest = Math.max(0, Math.round(heroRect.top + window.scrollY))
          const availBelowControlsInViewport =
            viewportHeight - (heroTopAtRest + controlsBottomInHero)
          const maxDForOneScreen = Math.max(baseD, availBelowControlsInViewport)
          maxVisibleByScreenFit = Math.max(24, Math.floor(maxDForOneScreen - clearanceBelowControls - 1))
        }

        const maxVisibleHeight = Math.min(maxVisibleByViewportRatio, maxVisibleByScreenFit)
        if (Number.isFinite(maxVisibleHeight) && maxVisibleHeight > 0) {
          const maxFsByHeight = Math.max(
            24,
            Math.floor((maxVisibleHeight / visibleHeightRatio) * 2) / 2
          )
          nextFs = Math.min(nextFs, maxFsByHeight)
        }

        if (controlsGap >= 0) {
          const neededD = Math.ceil(nextFs * visibleHeightRatio + clearanceBelowControls)
          extraPb = Math.max(0, Math.ceil(neededD - baseD))
        }
      }

      // Guard against unusually short viewports so the wordmark never crowds the sport balls
      const ballsEl = ballsRef.current
      if (ballsEl) {
        const ballsRect = ballsEl.getBoundingClientRect()
        const projectedHeroBottom = isPhoneWidth
          ? heroRect.bottom
          : heroRect.top +
            (controlsBottomInHero >= 0
              ? controlsBottomInHero + (controlsGap >= 0 ? controlsGap + 32 : 96) + extraPb
              : heroRect.height)
        const availBelowBalls = projectedHeroBottom - (ballsRect.bottom + 24)
        if (availBelowBalls > 0) {
          const maxFsByBalls = Math.max(
            24,
            Math.floor((availBelowBalls / visibleHeightRatio) * 2) / 2
          )
          if (maxFsByBalls < nextFs) nextFs = maxFsByBalls
        }
      }

      // Guard against kerning/rounding overshoot past the ~118% side-crop cap
      const candidateFsValue = `${nextFs}px`
      if (heroEl.style.getPropertyValue('--loop-wordmark-fs') !== candidateFsValue) {
        heroEl.style.setProperty('--loop-wordmark-fs', candidateFsValue)
        const afterWidth = wordEl.scrollWidth
        if (afterWidth > heroWidth * 1.185 && afterWidth > 0) {
          nextFs = Math.max(
            24,
            Math.floor(nextFs * ((heroWidth * maxWidthRatio) / afterWidth) * 2) / 2
          )
          if (!isPhoneWidth && controlsGap >= 0) {
            const baseD = controlsGap + 32
            const neededD = Math.ceil(nextFs * visibleHeightRatio + clearanceBelowControls)
            extraPb = Math.max(0, Math.ceil(neededD - baseD))
          }
        }
      }

      const nextFsValue = `${nextFs}px`
      if (heroEl.style.getPropertyValue('--loop-wordmark-fs') !== nextFsValue) {
        heroEl.style.setProperty('--loop-wordmark-fs', nextFsValue)
      }
      const nextExtraPbValue = `${extraPb}px`
      if (heroEl.style.getPropertyValue('--loop-wordmark-extra-pb') !== nextExtraPbValue) {
        heroEl.style.setProperty('--loop-wordmark-extra-pb', nextExtraPbValue)
      }

      lastHeroWidth = heroWidth
      lastBandMetric = bandMetric
      lastAppliedFs = nextFsValue
    }

    const scheduleFit = (force = false) => {
      if (force) pendingForce = true
      if (rafId !== null) return
      rafId = window.requestAnimationFrame(() => {
        rafId = null
        const runForced = pendingForce
        pendingForce = false
        fitWordmark(runForced)
      })
    }

    fitWordmark(true)

    let fontRevealDone = isSyneReady()
    const revealAfterFonts = () => {
      if (cancelled) return
      if (!fontRevealDone) {
        fontRevealDone = true
        fitWordmark(true)
        wordEl.dataset.wordmarkReady = 'true'
      }
    }
    if (fontsApi && !fontRevealDone) {
      void Promise.allSettled([
        fontsApi.load('800 64px "Syne"'),
        fontsApi.ready
      ]).then(revealAfterFonts)
      fontsApi.addEventListener?.('loadingdone', revealAfterFonts)
    }

    // Ignore height-only resize events (browser toolbar collapse/expand)
    const onWindowResize = () => {
      const nextWidth = window.innerWidth
      if (nextWidth === lastViewportWidth) return
      lastViewportWidth = nextWidth
      lockedViewportHeight = measureStableViewportHeight()
      scheduleFit(true)
    }

    // Ignore height-only ResizeObserver notifications on heroEl
    const onHeroResize = () => {
      const nextHeroWidth = heroEl.clientWidth
      if (nextHeroWidth === lastHeroWidth) return
      lockedViewportHeight = measureStableViewportHeight()
      scheduleFit(false)
    }

    const onOrientationChange = () => {
      if (orientationRafId !== null) window.cancelAnimationFrame(orientationRafId)
      orientationRafId = window.requestAnimationFrame(() => {
        orientationRafId = null
        if (cancelled) return
        lastViewportWidth = window.innerWidth
        lockedViewportHeight = measureStableViewportHeight()
        scheduleFit(true)
      })
    }

    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(onHeroResize) : null
    ro?.observe(heroEl)
    window.addEventListener('resize', onWindowResize, { passive: true })
    window.addEventListener('orientationchange', onOrientationChange, { passive: true })

    return () => {
      cancelled = true
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      if (orientationRafId !== null) window.cancelAnimationFrame(orientationRafId)
      fontsApi?.removeEventListener?.('loadingdone', revealAfterFonts)
      ro?.disconnect()
      window.removeEventListener('resize', onWindowResize)
      window.removeEventListener('orientationchange', onOrientationChange)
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

            {/* Giant tone-on-tone Fieldr wordmark anchored to the hero bottom edge and clipped by hero overflow-hidden */}
            <div
              aria-hidden="true"
              className="pointer-events-none select-none absolute inset-x-0 bottom-0 flex items-end justify-center z-[2]"
            >
              <span
                ref={wordmarkRef}
                className="home-loop-wordmark font-syne font-extrabold syne-display whitespace-nowrap shrink-0 block text-center"
              >
                Fieldr
              </span>
            </div>

            {/* Foreground centered hero stack */}
            <div className="home-loop-hero-stack relative z-10 flex flex-col items-center justify-center w-full max-w-5xl mx-auto pt-5 sm:pt-7 pb-6 sm:pb-8">
              <h1 className="sr-only">Fieldr Auctions</h1>

              <p className="home-loop-tagline min-h-[28px] leading-[28px] px-4 whitespace-nowrap font-syne font-medium tracking-[0.01em] text-[clamp(16px,4.2vw,20px)] text-center">
                Draft. Bid. Win.
              </p>

              <div
                ref={ballsRef}
                className="home-loop-balls mt-4 min-h-[28px] sm:min-h-[32px] px-4 flex items-center justify-center gap-4 select-none"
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

              <div className="home-loop-actions mt-4 sm:mt-5 min-h-[44px] px-4 grid grid-cols-2 gap-3 w-full max-w-[328px] sm:max-w-[340px]">
                <button
                  type="button"
                  onClick={onScrollToRosters}
                  className={LOOP_HERO_ACTION_CLASS}
                >
                  <span>Rosters</span>
                  <ArrowDown size={15} weight="bold" aria-hidden="true" />
                </button>
                <Link
                  to="/teams"
                  onMouseEnter={() => prefetchRoute('/teams')}
                  onFocus={() => prefetchRoute('/teams')}
                  onTouchStart={() => prefetchRoute('/teams')}
                  className={LOOP_HERO_ACTION_CLASS}
                >
                  <span>Teams</span>
                  <ArrowUpRight size={15} weight="bold" aria-hidden="true" />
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
