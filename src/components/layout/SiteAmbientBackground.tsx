import React from 'react'
import { useLocation } from 'react-router-dom'

/**
 * Route-level static sage-to-teal ambient background for public routes (including /projector).
 * Excluded on /admin* (admin stays unchanged) and / (home renders its own single hero gradient
 * in Loop layout or stays plain in Classic layout without doubling up).
 */
export const SiteAmbientBackground: React.FC = () => {
  const { pathname } = useLocation()

  if (pathname.startsWith('/admin') || pathname === '/') {
    return null
  }

  const isProjector = pathname === '/projector' || pathname.startsWith('/projector/')

  return (
    <div
      aria-hidden="true"
      className={`site-ambient-glow${isProjector ? ' site-ambient-glow-projector' : ''} pointer-events-none select-none fixed inset-0 h-dvh w-full z-[-1]`}
    />
  )
}
