import React, { Suspense, useLayoutEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowDown, ArrowUpRight } from '@phosphor-icons/react'
import { HeaderBar } from '../layout/HeaderBar'
import { LazyNavigationMenu } from '../layout/LazyNavigationMenu'
import FooterMark from '../layout/FooterMark'
import { ErrorBoundary } from '../layout/ErrorBoundary'
import { HomeBackdrop } from './HomeBackdrop'
import { renderBallSvg } from './HeroBalls'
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

const LOOP_FOOTER_PILL_CLASS =
  'inline-flex items-center justify-center min-h-[36px] px-3.5 py-1.5 rounded-full bg-surface/85 dark:bg-[#171817]/75 backdrop-blur-md backdrop-saturate-150 border border-border/90 text-[13px] font-medium text-text whitespace-nowrap touch-manipulation select-none transition-[background-color,border-color,color,transform,box-shadow] duration-150 motion-reduce:transition-none hover:bg-surface dark:hover:bg-[#1F221F] hover:border-accent-bright/60 hover:text-accent-bright dark:hover:text-white hover:shadow-sm active:scale-[0.97] active:bg-surface-2 dark:active:bg-[#252925] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright focus-visible:ring-offset-2 focus-visible:ring-offset-[#F1F1F2] dark:focus-visible:ring-offset-[#171817] cursor-pointer'

const LOOP_FOOTER_PILL_ACTIVE_CLASS =
  'border-accent-bright text-accent-bright dark:text-white bg-surface dark:bg-[#222622]'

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

const HomeLoopFooter: React.FC = () => {
  const { pathname } = useLocation()
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  const isSupportActive = normalizedPath === '/support'
  const isCreditsActive = normalizedPath === '/credits'

  return (
    <footer className="home-loop-footer relative overflow-hidden isolate border-t border-border pt-12 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] px-6 md:px-16 lg:px-24 bg-[#F1F1F2] dark:bg-[#171817] text-muted">
      <div
        aria-hidden="true"
        className="home-loop-footer-glow pointer-events-none select-none absolute inset-0 z-0"
      />
      <div className="relative z-10 max-w-3xl mx-auto flex flex-col items-center text-center gap-5">
        <div className="flex flex-col items-center gap-2">
          <div className="flex items-center justify-center gap-3">
            <FooterMark size={36} />
            <span className="font-syne font-extrabold syne-display text-[clamp(22px,4vw,28px)] text-text tracking-tight leading-none">
              Fieldr
            </span>
          </div>
          <p className="text-xs text-[#3E453D] dark:text-[#B4BAB1]">
            Real-time athletic player auctions and squad management.
          </p>
        </div>

        <nav aria-label="Footer links">
          <ul className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
            <li>
              <Link
                to="/help"
                onMouseEnter={() => prefetchRoute('/help')}
                onFocus={() => prefetchRoute('/help')}
                onTouchStart={() => prefetchRoute('/help')}
                className={LOOP_FOOTER_PILL_CLASS}
              >
                Help
              </Link>
            </li>
            <li>
              <Link
                to="/about"
                onMouseEnter={() => prefetchRoute('/about')}
                onFocus={() => prefetchRoute('/about')}
                onTouchStart={() => prefetchRoute('/about')}
                className={LOOP_FOOTER_PILL_CLASS}
              >
                About
              </Link>
            </li>
            <li>
              <Link
                to="/login"
                onMouseEnter={() => prefetchRoute('/login')}
                onFocus={() => prefetchRoute('/login')}
                onTouchStart={() => prefetchRoute('/login')}
                className={LOOP_FOOTER_PILL_CLASS}
              >
                Admin login
              </Link>
            </li>
            <li>
              <Link
                to="/support"
                aria-current={isSupportActive ? 'page' : undefined}
                onMouseEnter={() => prefetchRoute('/support')}
                onFocus={() => prefetchRoute('/support')}
                onTouchStart={() => prefetchRoute('/support')}
                className={`${LOOP_FOOTER_PILL_CLASS} ${isSupportActive ? LOOP_FOOTER_PILL_ACTIVE_CLASS : ''}`}
              >
                Support
              </Link>
            </li>
            <li>
              <Link
                to="/credits"
                aria-current={isCreditsActive ? 'page' : undefined}
                onMouseEnter={() => prefetchRoute('/credits')}
                onFocus={() => prefetchRoute('/credits')}
                onTouchStart={() => prefetchRoute('/credits')}
                className={`${LOOP_FOOTER_PILL_CLASS} ${isCreditsActive ? LOOP_FOOTER_PILL_ACTIVE_CLASS : ''}`}
              >
                Credits
              </Link>
            </li>
          </ul>
        </nav>

        <p className="font-dot text-[11px] uppercase tracking-[0.14em] text-[#1F5B3C] dark:text-[#4AD1A3]">
          <Link
            to="/privacy"
            title="Privacy policy"
            onMouseEnter={() => prefetchRoute('/privacy')}
            onFocus={() => prefetchRoute('/privacy')}
            onTouchStart={() => prefetchRoute('/privacy')}
            className="inline-block py-1.5 -my-1.5 underline-offset-4 decoration-current/40 hover:underline focus-visible:underline focus-visible:outline-none cursor-pointer touch-manipulation"
          >
            &copy; Smit Bhute 2026
            <span className="sr-only"> (Privacy policy)</span>
          </Link>
        </p>
      </div>
    </footer>
  )
}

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

  // Fit the tone-on-tone Fieldr wordmark:
  // - On phones (<= 640px): size by height to fill from ~20px below the Shuffle button to the hero bottom edge,
  //   capped at 118% of hero width so "ield" stays fully visible with a slight artistic side crop on "F" and "r".
  // - On tablet/desktop (> 640px): keep the uncropped ~92% width foundation with >= 20px below controls.
  useLayoutEffect(() => {
    if (typeof window === 'undefined') return
    const heroEl = heroRef.current
    const wordEl = wordmarkRef.current
    if (!heroEl || !wordEl) return

    let rafId: number | null = null
    let pendingForce = false
    let cancelled = false
    let lastHeroWidth = 0
    let lastBandMetric = -1
    let lastAppliedFs = ''

    const fitWordmark = (force = false) => {
      if (cancelled) return
      const heroWidth = heroEl.clientWidth
      if (heroWidth <= 0) return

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

      const bandMetric = isPhoneWidth ? bandBelowControls : controlsGap
      if (!force && lastAppliedFs && heroWidth === lastHeroWidth && bandMetric === lastBandMetric) {
        return
      }

      const wordStyle = window.getComputedStyle(wordEl)
      const currentFs = parseFloat(wordStyle.fontSize)
      const currentWidth = wordEl.scrollWidth
      if (!Number.isFinite(currentFs) || currentFs <= 0 || currentWidth <= 0) return

      let nextFs: number
      let extraPb = 0

      if (isPhoneWidth) {
        // Syne ExtraBold (line-height: 0.78, margin-bottom: -0.16em, transform-origin: bottom center):
        // tallest glyph ("i" dot at 0.747em above baseline, 0.812em above span bottom) scales with --loop-wordmark-scaley
        const rawScaleY = parseFloat(wordStyle.getPropertyValue('--loop-wordmark-scaley'))
        const scaleY = Number.isFinite(rawScaleY) && rawScaleY > 0 ? Math.min(1.4, rawScaleY) : 1.3
        const phoneVisibleHeightRatio = (0.747 + 0.065) * scaleY - 0.16
        const clearanceBelowControls = 20
        const maxWidthRatio = 1.18
        const maxFsByCap = Math.max(
          24,
          Math.floor(currentFs * ((heroWidth * maxWidthRatio) / currentWidth) * 2) / 2
        )

        if (bandBelowControls > clearanceBelowControls) {
          const fsByHeight = Math.max(
            24,
            Math.floor(((bandBelowControls - clearanceBelowControls) / phoneVisibleHeightRatio) * 2) / 2
          )
          nextFs = Math.min(fsByHeight, maxFsByCap)
        } else {
          nextFs = maxFsByCap
        }

        // Also guard against unusually short viewports so wordmark never crowds sport balls
        const ballsEl = ballsRef.current
        if (ballsEl) {
          const ballsRect = ballsEl.getBoundingClientRect()
          const availBelowBalls = heroRect.bottom - (ballsRect.bottom + 24)
          if (availBelowBalls > 0) {
            const maxFsByBalls = Math.max(
              24,
              Math.floor((availBelowBalls / phoneVisibleHeightRatio) * 2) / 2
            )
            if (maxFsByBalls < nextFs) nextFs = maxFsByBalls
          }
        }

        const candidateFsValue = `${nextFs}px`
        if (heroEl.style.getPropertyValue('--loop-wordmark-fs') !== candidateFsValue) {
          heroEl.style.setProperty('--loop-wordmark-fs', candidateFsValue)
          // Guard against kerning/rounding overshoot past the ~118% side-crop cap
          const afterWidth = wordEl.scrollWidth
          if (afterWidth > heroWidth * 1.185 && afterWidth > 0) {
            nextFs = Math.max(
              24,
              Math.floor(nextFs * ((heroWidth * maxWidthRatio) / afterWidth) * 2) / 2
            )
          }
        }
      } else {
        const targetWidth = heroWidth * 0.92
        let fsAt92 = Math.max(24, Math.floor(currentFs * (targetWidth / currentWidth) * 2) / 2)
        if (Math.abs(fsAt92 - currentFs) >= 0.5) {
          heroEl.style.setProperty('--loop-wordmark-fs', `${fsAt92}px`)
          // Guard against kerning/rounding overshoot so desktop wordmark stays uncropped
          const afterWidth = wordEl.scrollWidth
          if (afterWidth > heroWidth * 0.94 && afterWidth > 0) {
            fsAt92 = Math.max(24, Math.floor(fsAt92 * (targetWidth / afterWidth) * 2) / 2)
          }
        }

        const minFsFor80Pct = Math.max(24, Math.floor(fsAt92 * (0.8 / 0.92) * 2) / 2)
        nextFs = fsAt92

        if (controlsGap >= 0) {
          const basePb = 32
          const baseD = controlsGap + basePb
          const visibleHeightRatio = 0.74
          const neededD = Math.ceil(nextFs * visibleHeightRatio + 20)
          extraPb = Math.max(0, Math.ceil(neededD - baseD))
        }

        // Also guarantee >= 24px below the sport balls even on unusually short viewports
        const ballsEl = ballsRef.current
        if (ballsEl) {
          const ballsRect = ballsEl.getBoundingClientRect()
          const availBelowBalls = heroRect.bottom - (ballsRect.bottom + 24)
          if (availBelowBalls > 0) {
            const maxFsByBalls = availBelowBalls / 0.74
            if (maxFsByBalls < nextFs) {
              nextFs = Math.max(minFsFor80Pct, Math.floor(maxFsByBalls * 2) / 2)
            }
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

    const fontsApi = typeof document !== 'undefined' ? document.fonts : undefined
    const handleFontsDone = () => {
      if (!cancelled) scheduleFit(true)
    }
    if (fontsApi) {
      void Promise.allSettled([
        fontsApi.load('800 64px "Syne"'),
        fontsApi.ready
      ]).then(handleFontsDone)
      fontsApi.addEventListener?.('loadingdone', handleFontsDone)
    }

    const onResize = () => scheduleFit(false)
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : null
    ro?.observe(heroEl)
    window.addEventListener('resize', onResize)

    return () => {
      cancelled = true
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      fontsApi?.removeEventListener?.('loadingdone', handleFontsDone)
      ro?.disconnect()
      window.removeEventListener('resize', onResize)
    }
  }, [])

  return (
    <div className="min-h-dvh bg-bg text-text flex flex-col justify-between selection:bg-accent-bright selection:text-white relative overflow-x-clip">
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

              <p className="home-loop-tagline px-4 whitespace-nowrap font-syne font-medium tracking-[0.01em] text-[clamp(16px,4.2vw,20px)] leading-snug text-center">
                Draft. Bid. Win.
              </p>

              <div
                ref={ballsRef}
                className="home-loop-balls mt-4 px-4 flex items-center justify-center gap-4 select-none"
              >
                {renderBallSvg('cricket', LOOP_BALL_CLASS)}
                {renderBallSvg('futsal', LOOP_BALL_CLASS)}
                {renderBallSvg('volleyball', LOOP_BALL_CLASS)}
              </div>

              <ErrorBoundary name="AthleteDeckHero" fallback={null}>
                <div className="home-loop-deck mt-[clamp(32px,6vh,52px)] w-full mx-auto">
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

              <div className="home-loop-actions mt-4 sm:mt-5 px-4 grid grid-cols-2 gap-3 w-full max-w-[328px] sm:max-w-[340px]">
                <button
                  type="button"
                  onClick={onScrollToRosters}
                  className="frost-deep home-loop-action-primary min-h-[44px] px-5 py-2.5 rounded-full text-btn-fg font-sans font-medium text-sm hover:opacity-90 active:scale-[0.985] transition-[opacity,transform] motion-reduce:transition-none inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright focus-visible:ring-offset-2 focus-visible:ring-offset-bg whitespace-nowrap cursor-pointer touch-manipulation"
                >
                  <span>Rosters</span>
                  <ArrowDown size={15} weight="bold" aria-hidden="true" />
                </button>
                <Link
                  to="/teams"
                  onMouseEnter={() => prefetchRoute('/teams')}
                  onFocus={() => prefetchRoute('/teams')}
                  onTouchStart={() => prefetchRoute('/teams')}
                  className="frost-deep home-loop-action-secondary min-h-[44px] px-5 py-2.5 rounded-full text-text font-sans font-medium text-sm active:scale-[0.985] transition-[background-color,color,transform] motion-reduce:transition-none inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright whitespace-nowrap cursor-pointer touch-manipulation"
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

      {/* Compact centered Loop footer */}
      <ErrorBoundary name="FooterSection" fallback={null}>
        <div className="relative z-10">
          <HomeLoopFooter />
        </div>
      </ErrorBoundary>
    </div>
  )
}
