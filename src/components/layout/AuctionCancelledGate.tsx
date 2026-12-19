import React, { Suspense, useMemo, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { HeaderBar } from './HeaderBar'
import { LazyNavigationMenu } from './LazyNavigationMenu'
import {
  useAuctionCancelledActive,
  useAuctionCancelledMessage,
  useAuctionCancelledSong
} from '../../lib/auctionCancelled'
import { AuctionCancelledSong } from './AuctionCancelledSong'
import type { DotMatrixMessageInput } from '../public/DotMatrixBoard'

const DotMatrixBoard = React.lazy(() => import('../public/DotMatrixBoard'))

const CANCELLED_HOLD_MS = 7000

const AuctionCancelledScreen: React.FC = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const message = useAuctionCancelledMessage()
  const song = useAuctionCancelledSong()
  const messages = useMemo<DotMatrixMessageInput[]>(
    () => [{ headline: message, tone: 'red', compact: true }],
    [message]
  )

  return (
    <div className="relative flex-1 flex flex-col bg-bg text-text">
      <div aria-hidden="true" className="fixed inset-0 z-[-1] bg-bg" />
      <HeaderBar onOpenMenu={() => setIsMenuOpen(true)} />
      <LazyNavigationMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />

      <main className="flex-1 flex items-center justify-center px-6 py-16 text-center">
        <div className="relative w-full max-w-5xl h-[clamp(320px,62dvh,580px)]">
          <div role="status" className="h-full">
            <Suspense
              fallback={
                <div
                  aria-hidden="true"
                  className="w-full h-full rounded-[14px] border-2 border-[rgba(255,90,79,0.55)] bg-[#0B100D]"
                />
              }
            >
              <DotMatrixBoard
                messages={messages}
                holdMs={CANCELLED_HOLD_MS}
                variant="projector"
                fineDots={true}
                borderTone="red"
                palette="page"
                longTextMode="roll"
                loop={true}
                ariaLabel={message}
              />
            </Suspense>
          </div>
          {song && <AuctionCancelledSong link={song} />}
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
