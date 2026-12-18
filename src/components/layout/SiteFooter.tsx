import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CaretRight, Pulse } from '@phosphor-icons/react'
import { prefetchRoute } from '../../lib/queryCache'
import FooterMark from './FooterMark'
import { useAuctionCancelledActive } from '../../lib/auctionCancelled'

const FOOTER_PILL_CLASS =
  'glass-pill inline-flex items-center justify-center min-h-[36px] px-3.5 py-1.5 rounded-full text-[13px] font-medium whitespace-nowrap touch-manipulation select-none transition-[background-color,color,transform] duration-150 motion-reduce:transition-none hover:text-accent-bright dark:hover:text-white active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--footer-surface)] cursor-pointer'

// Footer is shown only on these pages. Every other route (including admin and projector) hides it.
const FOOTER_VISIBLE_PATHS = new Set(['/', '/results'])

const FOOTER_PILL_ACTIVE_CLASS = 'text-accent-bright dark:text-white'

export const SiteFooter: React.FC = () => {
  const { pathname } = useLocation()
  const isAuctionCancelled = useAuctionCancelledActive()
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname

  if (isAuctionCancelled || !FOOTER_VISIBLE_PATHS.has(normalizedPath)) {
    return null
  }

  const isPrivacyActive = normalizedPath === '/privacy'
  const isSupportActive = normalizedPath === '/support'
  const isCreditsActive = normalizedPath === '/credits'

  return (
    <footer className="home-loop-footer relative z-[1] mt-auto isolate pt-7 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] px-6 md:px-16 lg:px-24 text-muted">
      <div
        aria-hidden="true"
        className="home-loop-footer-seam pointer-events-none select-none absolute inset-x-0 bottom-[calc(100%-1px)] h-16 md:h-20 z-0"
      />
      <div
        aria-hidden="true"
        className="home-loop-footer-glow pointer-events-none select-none absolute inset-0 z-0 overflow-hidden"
      />
      <div className="relative z-10 max-w-3xl mx-auto flex flex-col items-center text-center gap-4">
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
                className={FOOTER_PILL_CLASS}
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
                className={FOOTER_PILL_CLASS}
              >
                About
              </Link>
            </li>
            <li>
              <Link
                to="/privacy"
                aria-current={isPrivacyActive ? 'page' : undefined}
                onMouseEnter={() => prefetchRoute('/privacy')}
                onFocus={() => prefetchRoute('/privacy')}
                onTouchStart={() => prefetchRoute('/privacy')}
                className={`${FOOTER_PILL_CLASS} ${isPrivacyActive ? FOOTER_PILL_ACTIVE_CLASS : ''}`}
              >
                Privacy policy
              </Link>
            </li>
            <li>
              <Link
                to="/support"
                aria-current={isSupportActive ? 'page' : undefined}
                onMouseEnter={() => prefetchRoute('/support')}
                onFocus={() => prefetchRoute('/support')}
                onTouchStart={() => prefetchRoute('/support')}
                className={`${FOOTER_PILL_CLASS} ${isSupportActive ? FOOTER_PILL_ACTIVE_CLASS : ''}`}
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
                className={`${FOOTER_PILL_CLASS} ${isCreditsActive ? FOOTER_PILL_ACTIVE_CLASS : ''}`}
              >
                Credits
              </Link>
            </li>
          </ul>
        </nav>
      </div>

      <div className="relative z-10 mt-5 mx-auto w-full max-w-7xl flex items-center justify-between gap-3">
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

        <Link
          to="/status"
          onMouseEnter={() => prefetchRoute('/status')}
          onFocus={() => prefetchRoute('/status')}
          onTouchStart={() => prefetchRoute('/status')}
          className={`${FOOTER_PILL_CLASS} shrink-0 gap-1.5 !min-h-[44px]`}
        >
          <Pulse size={16} weight="bold" aria-hidden="true" className="text-accent-bright" />
          System status
          <CaretRight size={12} weight="bold" aria-hidden="true" />
        </Link>
      </div>
    </footer>
  )
}
