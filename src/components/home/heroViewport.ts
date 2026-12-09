/**
 * Measures 100svh (with a 100vh fallback) once on demand so hero layout and
 * scroll-linked calculations never depend on live window.innerHeight while
 * mobile/tablet browser toolbars collapse or expand.
 */
export function measureStableViewportHeight(): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 0
  const body = document.body
  if (body) {
    const probe = document.createElement('div')
    probe.setAttribute('aria-hidden', 'true')
    probe.style.cssText =
      'position:fixed;top:0;left:0;width:0;height:100vh;height:100svh;pointer-events:none;visibility:hidden;contain:strict;'
    body.appendChild(probe)
    const measured = probe.getBoundingClientRect().height
    body.removeChild(probe)
    if (Number.isFinite(measured) && measured > 0) {
      return Math.round(measured)
    }
  }
  return window.innerHeight || document.documentElement.clientHeight || 0
}
