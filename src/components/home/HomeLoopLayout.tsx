import React, { Suspense, useCallback, useLayoutEffect, useRef, useState } from 'react'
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

const SAGE_BLOB_OFFSETS: ReadonlyArray<{ x: number; y: number }> = [
  { x: -34, y: -22 },
  { x: -22, y: -32 },
  { x: -16, y: -12 },
  { x: -42, y: -14 },
  { x: -28, y: -26 }
]

const TEAL_BLOB_OFFSETS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 36, y: 20 },
  { x: 46, y: 10 },
  { x: 26, y: 30 },
  { x: 22, y: 14 },
  { x: 40, y: 24 }
]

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
    <div className="home-loop-deck-controls mt-3.5 h-11 flex items-center justify-center gap-4">
      <div className="h-11 w-[168px] rounded-full bg-surface-2/60" />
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
  const [deckActiveIndex, setDeckActiveIndex] = useState(0)

  const handleActiveIndexChange = useCallback((index: number) => {
    setDeckActiveIndex(index)
  }, [])

  // Fit the tone-on-tone Fieldr background wordmark to ~92% of hero width,
  // stepping down only if needed (never below 80%) so its top stays >= 24px below the sport balls
  useLayoutEffect(() => {
    if (typeof window === 'undefined') return
    const heroEl = heroRef.current
    const wordEl = wordmarkRef.current
    if (!heroEl || !wordEl) return

    let rafId: number | null = null
    let cancelled = false

    const fitWordmark = () => {
      if (cancelled) return
      const heroWidth = heroEl.clientWidth
      if (heroWidth <= 0) return

      const targetWidth = heroWidth * 0.92
      const currentFs = parseFloat(window.getComputedStyle(wordEl).fontSize)
      const currentWidth = wordEl.scrollWidth
      if (!Number.isFinite(currentFs) || currentFs <= 0 || currentWidth <= 0) return

      let fsAt92 = Math.max(24, Math.floor(currentFs * (targetWidth / currentWidth) * 2) / 2)
      heroEl.style.setProperty('--loop-wordmark-fs', `${fsAt92}px`)

      // Guard against kerning/rounding overshoot so the wordmark is never clipped horizontally
      const afterWidth = wordEl.scrollWidth
      if (afterWidth > heroWidth * 0.94 && afterWidth > 0) {
        fsAt92 = Math.max(24, Math.floor(fsAt92 * ((heroWidth * 0.92) / afterWidth) * 2) / 2)
      }

      const isPhoneWidth = heroWidth <= 640
      const minFsFor80Pct = Math.max(24, Math.floor(fsAt92 * (0.8 / 0.92) * 2) / 2)
      let nextFs = fsAt92

      const controlsEl = heroEl.querySelector<HTMLElement>('.home-loop-deck-controls')
      const actionsEl = heroEl.querySelector<HTMLElement>('.home-loop-actions')
      const basePb = isPhoneWidth ? 20 : 32
      let extraPb = 0

      if (controlsEl && actionsEl) {
        const controlsRect = controlsEl.getBoundingClientRect()
        const actionsRect = actionsEl.getBoundingClientRect()
        // Distance from controls bottom to hero bottom before any extra wordmark padding
        const baseD = Math.max(0, actionsRect.bottom - controlsRect.bottom) + basePb
        // Tallest Syne ExtraBold glyphs ("i" dot, "l"/"d" ascenders) rise ~0.74em above the clipped bottom edge
        const visibleHeightRatio = 0.74

        // On phones, allow a gentle size step-down (never below 80% width) before adding bottom padding
        // so everything still fits cleanly above the fold on compact screens
        if (isPhoneWidth) {
          const maxFsFittingBase = (baseD - 20) / visibleHeightRatio
          if (maxFsFittingBase < nextFs) {
            nextFs = Math.max(minFsFor80Pct, Math.floor(maxFsFittingBase * 2) / 2)
          }
        }

        const neededD = Math.ceil(nextFs * visibleHeightRatio + 20)
        extraPb = Math.max(0, Math.ceil(neededD - baseD))
      }

      // Also guarantee >= 24px below the sport balls even on unusually short viewports
      const ballsEl = ballsRef.current
      if (ballsEl) {
        const heroRect = heroEl.getBoundingClientRect()
        const ballsRect = ballsEl.getBoundingClientRect()
        const availBelowBalls = heroRect.bottom - (ballsRect.bottom + 24)
        if (availBelowBalls > 0) {
          const maxFsByBalls = availBelowBalls / 0.74
          if (maxFsByBalls < nextFs) {
            nextFs = Math.max(minFsFor80Pct, Math.floor(maxFsByBalls * 2) / 2)
          }
        }
      }

      heroEl.style.setProperty('--loop-wordmark-fs', `${nextFs}px`)
      const nextExtraPbValue = `${extraPb}px`
      if (heroEl.style.getPropertyValue('--loop-wordmark-extra-pb') !== nextExtraPbValue) {
        heroEl.style.setProperty('--loop-wordmark-extra-pb', nextExtraPbValue)
      }
    }

    const scheduleFit = () => {
      if (rafId !== null) return
      rafId = window.requestAnimationFrame(() => {
        rafId = null
        fitWordmark()
      })
    }

    fitWordmark()

    const fontsApi = typeof document !== 'undefined' ? document.fonts : undefined
    const handleFontsDone = () => {
      if (!cancelled) scheduleFit()
    }
    if (fontsApi) {
      void Promise.allSettled([
        fontsApi.load('800 64px "Syne"'),
        fontsApi.ready
      ]).then(handleFontsDone)
      fontsApi.addEventListener?.('loadingdone', handleFontsDone)
    }

    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(scheduleFit) : null
    ro?.observe(heroEl)
    window.addEventListener('resize', scheduleFit)

    return () => {
      cancelled = true
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      fontsApi?.removeEventListener?.('loadingdone', handleFontsDone)
      ro?.disconnect()
      window.removeEventListener('resize', scheduleFit)
    }
  }, [])

  const sageOffset =
    SAGE_BLOB_OFFSETS[deckActiveIndex % SAGE_BLOB_OFFSETS.length] ?? SAGE_BLOB_OFFSETS[0]
  const tealOffset =
    TEAL_BLOB_OFFSETS[deckActiveIndex % TEAL_BLOB_OFFSETS.length] ?? TEAL_BLOB_OFFSETS[0]

  return (
    <div className="min-h-dvh bg-bg text-text flex flex-col justify-between selection:bg-accent-bright selection:text-white relative overflow-x-clip">
      <HomeBackdrop />

      <HeaderBar onOpenMenu={onOpenMenu} />

      <LazyNavigationMenu isOpen={isMenuOpen} onClose={onCloseMenu} />

      <main className="flex-1 flex flex-col relative z-10">
        {/* Hero section; background stops cleanly above the full-width ticker row */}
        <ErrorBoundary name="HeroSection" fallback={null}>
          <section
            ref={heroRef}
            aria-label="Fieldr hero"
            className="home-loop-hero relative flex flex-col items-center justify-center overflow-hidden"
          >
            {/* Hero sage + cool teal-blue radial gradient layer below wordmark (no blur filter, no clipped edges) */}
            <div
              aria-hidden="true"
              className="home-loop-hero-glow pointer-events-none select-none absolute inset-0 overflow-hidden z-0"
            >
              <div className="home-loop-wash-top absolute inset-0" />
              <div
                className="home-loop-blob-wrap home-loop-blob-wrap-sage absolute"
                style={{
                  transform: `translate3d(calc(-50% + ${sageOffset.x}px), calc(-50% + ${sageOffset.y}px), 0)`
                }}
              >
                <div className="home-loop-blob-sage" />
              </div>
              <div
                className="home-loop-blob-wrap home-loop-blob-wrap-teal absolute"
                style={{
                  transform: `translate3d(calc(-50% + ${tealOffset.x}px), calc(-50% + ${tealOffset.y}px), 0)`
                }}
              >
                <div className="home-loop-blob-teal" />
              </div>
            </div>

            {/* Bottom fade into page background (68-76px) so the hero gradient ends seamlessly above the ticker */}
            <div
              aria-hidden="true"
              className="home-loop-hero-fade pointer-events-none absolute inset-x-0 bottom-0 h-[68px] sm:h-[76px] z-[1]"
            />

            {/* Giant tone-on-tone Fieldr wordmark anchored to the hero bottom edge and clipped by hero overflow-hidden */}
            <div
              aria-hidden="true"
              className="pointer-events-none select-none absolute inset-x-0 bottom-0 flex items-end justify-center z-[2]"
            >
              <span
                ref={wordmarkRef}
                className="home-loop-wordmark font-syne font-extrabold syne-display whitespace-nowrap block text-center"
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
                      onActiveIndexChange={handleActiveIndexChange}
                    />
                  </Suspense>
                </div>
              </ErrorBoundary>

              <div className="home-loop-actions mt-4 sm:mt-5 px-4 grid grid-cols-2 gap-3 w-full max-w-[328px] sm:max-w-[340px]">
                <button
                  type="button"
                  onClick={onScrollToRosters}
                  className="min-h-[44px] px-5 py-2.5 rounded-full bg-btn-bg text-btn-fg font-sans font-medium text-sm hover:opacity-90 active:scale-[0.985] transition-[opacity,transform] motion-reduce:transition-none inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright focus-visible:ring-offset-2 focus-visible:ring-offset-bg whitespace-nowrap cursor-pointer touch-manipulation"
                >
                  <span>Rosters</span>
                  <ArrowDown size={15} weight="bold" aria-hidden="true" />
                </button>
                <Link
                  to="/teams"
                  onMouseEnter={() => prefetchRoute('/teams')}
                  onFocus={() => prefetchRoute('/teams')}
                  onTouchStart={() => prefetchRoute('/teams')}
                  className="min-h-[44px] px-5 py-2.5 rounded-full bg-surface/80 dark:bg-surface/75 backdrop-blur-sm hover:bg-surface-2 text-text border border-border font-sans font-medium text-sm active:scale-[0.985] transition-[background-color,color,transform] motion-reduce:transition-none inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright whitespace-nowrap cursor-pointer touch-manipulation"
                >
                  <span>Teams</span>
                  <ArrowUpRight size={15} weight="bold" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </section>
        </ErrorBoundary>

        {/* Edge-to-edge ticker strip as a normal-flow sibling above a solid page-bg row with 16px top clearance */}
        <ErrorBoundary name="TickerSection" fallback={null}>
          <div className="home-loop-ticker relative z-20 w-full bg-bg pt-4">
            <TickerStrip
              items={carouselItems ?? undefined}
              speed={tickerSpeed}
              disableSelfFetch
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
