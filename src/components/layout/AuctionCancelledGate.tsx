import React, { Suspense, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { HeaderBar } from './HeaderBar'
import { LazyNavigationMenu } from './LazyNavigationMenu'
import { useAuctionCancelledActive } from '../../lib/auctionCancelled'
import type { DotMatrixMessageInput } from '../public/DotMatrixBoard'

const DotMatrixBoard = React.lazy(() => import('../public/DotMatrixBoard'))

const CANCELLED_MESSAGES: DotMatrixMessageInput[] = [
  { headline: 'AUCTION HAS BEEN CANCELLED!', tone: 'red' },
  { headline: 'THANK YOU FOR YOUR COOPERATION!', tone: 'green' }
]
const CANCELLED_HOLD_MS = 6000

const AuctionCancelledScreen: React.FC = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false)

  return (
    <div className="relative flex-1 flex flex-col bg-bg text-text">
      <div aria-hidden="true" className="fixed inset-0 z-[-1] bg-bg" />
      <HeaderBar onOpenMenu={() => setIsMenuOpen(true)} />
      <LazyNavigationMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />

      <main className="flex-1 flex items-center justify-center px-6 py-16 text-center">
        <div role="status" className="w-full max-w-5xl">
          <Suspense
            fallback={
              <div
                aria-hidden="true"
                className="w-full aspect-[4/3] sm:aspect-[16/9] min-h-[240px] sm:min-h-[320px] rounded-[14px] border-2 border-[rgba(40,205,150,0.55)] bg-[#0B100D]"
              />
            }
          >
            <DotMatrixBoard
              messages={CANCELLED_MESSAGES}
              holdMs={CANCELLED_HOLD_MS}
              loop={true}
              longTextMode="pages"
              ariaLabel="Auction has been cancelled. Thank you for your cooperation."
            />
          </Suspense>
        </div>
      </main>
    </div>
  )
}

/**
 * Wraps the public layout's page outlet. While the admin's "Auction cancelled"
 * switch is on, public auction routes render the cancelled screen (header
 * and navigation menu intact) instead of the page. The pages themselves are not
 * touched, so switching the setting off brings everything back as it was.
 */
export const AuctionCancelledGate: React.FC = () => {
  const active = useAuctionCancelledActive()
  return active ? <AuctionCancelledScreen /> : <Outlet />
}
