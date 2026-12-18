import React, { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { HeaderBar } from './HeaderBar'
import { LazyNavigationMenu } from './LazyNavigationMenu'
import { useAuctionCancelledActive } from '../../lib/auctionCancelled'

const AuctionCancelledScreen: React.FC = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false)

  // Match the browser UI colour to the black screen while it is showing.
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]')
    const previous = meta?.getAttribute('content') ?? null
    meta?.setAttribute('content', '#000000')
    return () => {
      if (previous !== null) meta?.setAttribute('content', previous)
    }
  }, [])

  return (
    <div
      data-theme="dark"
      className="relative flex-1 flex flex-col bg-black text-text selection:bg-white selection:text-black"
    >
      <div aria-hidden="true" className="fixed inset-0 z-[-1] bg-black" />
      <HeaderBar onOpenMenu={() => setIsMenuOpen(true)} />
      <LazyNavigationMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />

      <main className="flex-1 flex items-center justify-center px-6 py-16 text-center">
        <div role="status" className="max-w-4xl">
          <h1 className="font-syne font-bold text-[clamp(1.5rem,5.4vw,3.25rem)] leading-[1.15] tracking-[0.04em] text-white">
            AUCTION HAS BEEN CANCELLED!
          </h1>
          <p className="mt-4 sm:mt-6 font-syne font-bold text-[clamp(0.95rem,2.8vw,1.5rem)] leading-snug tracking-[0.08em] text-white/70">
            THANK YOU FOR YOUR COOPERATION!
          </p>
        </div>
      </main>
    </div>
  )
}

/**
 * Wraps the public layout's page outlet. While the admin's "Auction cancelled"
 * switch is on, public auction routes render the black cancelled screen (header
 * and navigation menu intact) instead of the page. The pages themselves are not
 * touched, so switching the setting off brings everything back as it was.
 */
export const AuctionCancelledGate: React.FC = () => {
  const active = useAuctionCancelledActive()
  return active ? <AuctionCancelledScreen /> : <Outlet />
}
