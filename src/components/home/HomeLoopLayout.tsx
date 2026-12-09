import React, { Suspense, useLayoutEffect, useRef } from 'react'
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

const LOOP_BALL_CLASS = 'home-loop-ball shrink-0'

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
  const stackRef = useRef<HTMLDivElement>(null)
  const wordmarkRef = useRef<HTMLSpanElement>(null)
  const ballsRef = useRef<HTMLDivElement>(null)

  // Scale hero proportions via --hero-scale and fit the tone-on-tone Fieldr wordmark:
  // - Recomputes on mount, font load, width change, orientation change, and visualViewport width/scale change.
  // - Ignores height-only resize events so mobile browser toolbar show/hide never jumps layout.
  // - On tablet/desktop (> 640px): wordmark is purely width-driven (~118% of hero width), keeping
  //   tallest glyph tops >= 16px (scaled) below the controls row and never crowding the sport balls.
  // - On phones (<= 640px): wordmark fills the scaled bottom band below the controls without pushing layout.
  useLayoutEffect(() => {
    if (typeof window === 'undefined') return
    const heroEl = heroRef.current
    const stackEl = stackRef.current
    const wordEl = wordmarkRef.current
    if (!heroEl || !stackEl || !wordEl) return

    let rafId: number | null = null
    let orientationRafId: number | null = null
    let pendingForce = false
    let cancelled = false
    let lastHeroWidth = 0
    let lastViewportWidth = window.innerWidth
    let lastVvWidth = window.visualViewport ? Math.round(window.visualViewport.width) : 0
    let lastVvScale = window.visualViewport ? Math.round(window.visualViewport.scale * 100) : 100
    let lockedViewportHeight = measureStableViewportHeight()
    let lastHeaderHeight = measureHeaderHeight()
    let lastBandMetric = -1
    let lastAppliedFs = ''
    let lastAppliedScale = ''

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

      const viewportHeight = lockedViewportHeight || measureStableViewportHeight() || 800
      const headerHeight = lastHeaderHeight || measureHeaderHeight()
      const isPhoneWidth = heroWidth <= HERO_PHONE_MAX_WIDTH

      // Apply --hero-scale before measuring controls/actions so layout reflects the current scale
      const heroScale = computeHeroScale(heroWidth, viewportHeight, isPhoneWidth, headerHeight)
      const nextScaleValue = String(heroScale)
      const scaleChanged = nextScaleValue !== lastAppliedScale
      if (scaleChanged) {
        heroEl.style.setProperty('--hero-scale', nextScaleValue)
        lastAppliedScale = nextScaleValue
      }

      // Card typography follows the real card width (which can be capped by 64vw / 52vw on narrow screens)
      const cardScale = isPhoneWidth
        ? Math.min(heroScale, (heroWidth * 0.52) / 200)
        : Math.min(heroScale, (heroWidth * 0.64) / 245)
      const nextCardScaleValue = String(Math.round(cardScale * 10000) / 10000)
      if (heroEl.style.getPropertyValue('--hero-card-scale') !== nextCardScaleValue) {
        heroEl.style.setProperty('--hero-card-scale', nextCardScaleValue)
      }

      // Hero + ticker must fit exactly one screen below the header
      const tickerEl = document.querySelector<HTMLElement>('.home-loop-ticker')
      const tickerHeight = tickerEl ? Math.round(tickerEl.getBoundingClientRect().height) : 0
      const availHeroHeight = Math.max(120, viewportHeight - headerHeight - tickerHeight)
      const nextMinHeroValue = `${availHeroHeight}px`
      if (heroEl.style.getPropertyValue('--loop-hero-min-h') !== nextMinHeroValue) {
        heroEl.style.setProperty('--loop-hero-min-h', nextMinHeroValue)
      }

      // On phones the wordmark fills the existing bottom band without pushing layout
      if (isPhoneWidth && heroEl.style.getPropertyValue('--loop-wordmark-extra-pb') !== '0px') {
        heroEl.style.setProperty('--loop-wordmark-extra-pb', '0px')
      }

      const controlsEl = heroEl.querySelector<HTMLElement>('.home-loop-deck-controls')
      const actionsEl = heroEl.querySelector<HTMLElement>('.home-loop-actions')

      const heroRect = heroEl.getBoundingClientRect()
      const stackRect = stackEl.getBoundingClientRect()
      const controlsRect = controlsEl?.getBoundingClientRect() ?? null
      const actionsRect = actionsEl?.getBoundingClientRect() ?? null

      const bandBelowControls = controlsRect
        ? Math.round(Math.max(0, heroRect.bottom - controlsRect.bottom))
        : -1
      const controlsGap =
        controlsRect && actionsRect
          ? Math.round(Math.max(0, actionsRect.bottom - controlsRect.bottom))
          : -1
      const controlsBottomInStack = controlsRect
        ? Math.round(Math.max(0, controlsRect.bottom - stackRect.top))
        : -1

      const bandMetric = isPhoneWidth
        ? bandBelowControls
        : controlsGap * 10000 + controlsBottomInStack

      if (
        !force &&
        !scaleChanged &&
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

      // Syne ExtraBold (line-height: 0.78, transform-origin: bottom center):
      // tallest glyph ("i" dot at 0.747em above baseline, 0.812em above span bottom) scales with --loop-wordmark-scaley
      const defaultScaleY = isPhoneWidth ? 1.3 : 1.22
      const rawScaleY = parseFloat(wordStyle.getPropertyValue('--loop-wordmark-scaley'))
      const scaleY =
        Number.isFinite(rawScaleY) && rawScaleY > 0 ? Math.min(1.4, rawScaleY) : defaultScaleY
      const defaultCropEm = 0.16
      const rawCropEm = parseFloat(wordStyle.getPropertyValue('--loop-wordmark-crop-em'))
      const cropEm =
        Number.isFinite(rawCropEm) && rawCropEm >= 0 ? Math.min(0.4, rawCropEm) : defaultCropEm
      const visibleHeightRatio = Math.max(0.35, (0.747 + 0.065) * scaleY - cropEm)

      const clearanceBelowControls = isPhoneWidth
        ? Math.max(12, Math.round(20 * Math.min(1, heroScale)))
        : Math.max(12, Math.round(16 * Math.min(1, heroScale)))
      const basePb = Math.round(10 * heroScale)
      // Tablet/desktop reference (67% zoom look): about 100% of hero width; phones keep ~118%
      const maxWidthRatio = isPhoneWidth ? 1.18 : 1.0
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
        } else if (bandBelowControls >= 0) {
          nextFs = 24
        }
      } else if (controlsGap >= 0) {
        // Tablet/desktop: purely width-driven (~118% of hero width) with extraPb keeping 16px clearance below controls
        const baseD = controlsGap + basePb
        const neededD = Math.ceil(nextFs * visibleHeightRatio + clearanceBelowControls)
        extraPb = Math.max(0, Math.ceil(neededD - baseD))
      }

      // Keep hero + ticker inside one screen: shrink the wordmark first (never below 70% of its width fit)
      if (!isPhoneWidth && controlsGap >= 0) {
        const prevExtraPb = parseFloat(heroEl.style.getPropertyValue('--loop-wordmark-extra-pb')) || 0
        const stackBaseHeight = Math.max(0, stackRect.height - prevExtraPb)
        const allowedExtraPb = Math.max(0, availHeroHeight - stackBaseHeight)
        if (extraPb > allowedExtraPb) {
          const baseD = controlsGap + basePb
          const fsByRoom = Math.floor(
            (((baseD + allowedExtraPb - clearanceBelowControls) / visibleHeightRatio)) * 2
          ) / 2
          const floorFs = Math.floor(nextFs * 0.7 * 2) / 2
          nextFs = Math.max(24, Math.min(nextFs, Math.max(floorFs, fsByRoom)))
          const neededD = Math.ceil(nextFs * visibleHeightRatio + clearanceBelowControls)
          extraPb = Math.max(0, Math.ceil(neededD - baseD))
        }
      }

      // Guard against unusually short viewports so the wordmark never crowds the sport balls
      const ballsEl = ballsRef.current
      if (ballsEl) {
        const ballsRect = ballsEl.getBoundingClientRect()
        const ballsClearance = Math.max(12, Math.round(24 * Math.min(1, heroScale)))
        let availBelowBalls = heroRect.bottom - (ballsRect.bottom + ballsClearance)
        if (!isPhoneWidth && controlsBottomInStack >= 0) {
          const baseD = controlsGap >= 0 ? controlsGap + basePb : Math.round(80 * heroScale)
          const projectedStackH = controlsBottomInStack + baseD + extraPb
          const minHeroH = Math.max(120, viewportHeight - headerHeight)
          const projectedHeroH = Math.max(minHeroH, projectedStackH)
          const topCenterOffset = Math.max(0, (projectedHeroH - projectedStackH) / 2)
          const ballsBottomInStack = Math.max(0, ballsRect.bottom - stackRect.top)
          availBelowBalls = projectedHeroH - (topCenterOffset + ballsBottomInStack) - ballsClearance
        }
        if (availBelowBalls > 0) {
          const maxFsByBalls = Math.max(
            24,
            Math.floor((availBelowBalls / visibleHeightRatio) * 2) / 2
          )
          if (maxFsByBalls < nextFs) {
            nextFs = maxFsByBalls
            if (!isPhoneWidth && controlsGap >= 0) {
              const baseD = controlsGap + basePb
              const neededD = Math.ceil(nextFs * visibleHeightRatio + clearanceBelowControls)
              extraPb = Math.max(0, Math.ceil(neededD - baseD))
            }
          }
        }
      }

      // Guard against kerning/rounding overshoot past the ~118% side-crop cap
      const candidateFsValue = `${nextFs}px`
      if (heroEl.style.getPropertyValue('--loop-wordmark-fs') !== candidateFsValue) {
        heroEl.style.setProperty('--loop-wordmark-fs', candidateFsValue)
        const afterWidth = wordEl.scrollWidth
        if (afterWidth > heroWidth * (maxWidthRatio + 0.005) && afterWidth > 0) {
          nextFs = Math.max(
            24,
            Math.floor(nextFs * ((heroWidth * maxWidthRatio) / afterWidth) * 2) / 2
          )
          if (!isPhoneWidth && controlsGap >= 0) {
            const baseD = controlsGap + basePb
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
      lastHeaderHeight = measureHeaderHeight()
      scheduleFit(true)
    }

    // Ignore height-only ResizeObserver notifications on heroEl
    const onHeroResize = () => {
      const nextHeroWidth = heroEl.clientWidth
      if (nextHeroWidth === lastHeroWidth) return
      lockedViewportHeight = measureStableViewportHeight()
      lastHeaderHeight = measureHeaderHeight()
      scheduleFit(false)
    }

    // Recompute on visualViewport width/scale change (browser zoom), ignoring height-only toolbar toggles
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
      lockedViewportHeight = measureStableViewportHeight()
      lastHeaderHeight = measureHeaderHeight()
      scheduleFit(true)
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
        lockedViewportHeight = measureStableViewportHeight()
        lastHeaderHeight = measureHeaderHeight()
        scheduleFit(true)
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
      fontsApi?.removeEventListener?.('loadingdone', revealAfterFonts)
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
            <div
              ref={stackRef}
              className="home-loop-hero-stack relative z-10 flex flex-col items-center justify-center w-full max-w-5xl mx-auto"
            >
              <h1 className="sr-only">Fieldr Auctions</h1>

              <p className="home-loop-tagline whitespace-nowrap font-syne font-medium tracking-[0.01em] text-center">
                Draft. Bid. Win.
              </p>

              <div
                ref={ballsRef}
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
