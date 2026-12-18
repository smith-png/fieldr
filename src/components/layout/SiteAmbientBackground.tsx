import React from 'react'
import { useLocation } from 'react-router-dom'
import { useAuctionCancelledActive } from '../../lib/auctionCancelled'

/**
 * Route-level static ambient glow for inner public routes.
 * Excluded on / (home renders its own hero glow), /admin*, and /projector*.
 */
export const SiteAmbientBackground: React.FC = () => {
  const { pathname } = useLocation()
  const isAuctionCancelled = useAuctionCancelledActive()
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname

  if (
    isAuctionCancelled ||
    normalizedPath === '/' ||
    normalizedPath === '/admin' ||
    normalizedPath.startsWith('/admin/') ||
    normalizedPath === '/projector' ||
    normalizedPath.startsWith('/projector/')
  ) {
    return null
  }

  return (
    <div
      aria-hidden="true"
      className="site-ambient-glow pointer-events-none select-none fixed inset-0 h-dvh w-full z-[-1]"
    />
  )
}
