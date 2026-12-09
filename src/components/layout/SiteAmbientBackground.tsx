import React from 'react'
import { useLocation } from 'react-router-dom'

/**
 * Route-level static ambient glow for inner public routes.
 * Excluded on / (home renders its own hero glow), /admin*, /projector*, and /system-map.
 */
export const SiteAmbientBackground: React.FC = () => {
  const { pathname } = useLocation()
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname

  if (
    normalizedPath === '/' ||
    normalizedPath === '/admin' ||
    normalizedPath.startsWith('/admin/') ||
    normalizedPath === '/projector' ||
    normalizedPath.startsWith('/projector/') ||
    normalizedPath === '/system-map' ||
    normalizedPath.startsWith('/system-map/')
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
