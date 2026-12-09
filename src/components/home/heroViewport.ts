export const HERO_PHONE_MAX_WIDTH = 640
export const HERO_DESKTOP_REF_WIDTH = 1435
export const HERO_DESKTOP_REF_SVH = 851
export const HERO_PHONE_REF_WIDTH = 390
export const HERO_PHONE_REF_SVH = 760
export const DEFAULT_HERO_HEADER_HEIGHT = 64
export const MIN_HERO_SCALE = 0.45
export const MAX_HERO_SCALE = 2.2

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

/**
 * Measures the rendered public site header height (falling back to 64px) so
 * hero scaling stays proportional under browser zoom and larger OS font sizes.
 */
export function measureHeaderHeight(): number {
  if (typeof document === 'undefined') return DEFAULT_HERO_HEADER_HEIGHT
  const headerEl = document.querySelector<HTMLElement>('.public-site-header')
  if (!headerEl) return DEFAULT_HERO_HEADER_HEIGHT
  const measured = headerEl.getBoundingClientRect().height
  return Number.isFinite(measured) && measured > 0 ? Math.round(measured) : DEFAULT_HERO_HEADER_HEIGHT
}

/**
 * Computes a unitless hero scale factor relative to the reference viewport
 * (1435 x 851 desktop/tablet, 390 x 760 phone), accounting for the header band
 * so the hero composition stays proportional across browser zoom levels (50-200%)
 * and OS font-size adjustments without reacting to toolbar height toggles.
 */
export function computeHeroScale(
  width: number,
  stableSvh: number,
  isPhone: boolean,
  headerHeight = DEFAULT_HERO_HEADER_HEIGHT
): number {
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(stableSvh) || stableSvh <= 0) {
    return 1
  }
  const safeHeader =
    Number.isFinite(headerHeight) && headerHeight >= 0 ? headerHeight : DEFAULT_HERO_HEADER_HEIGHT
  const refWidth = isPhone ? HERO_PHONE_REF_WIDTH : HERO_DESKTOP_REF_WIDTH
  const refAvailHeight =
    (isPhone ? HERO_PHONE_REF_SVH : HERO_DESKTOP_REF_SVH) - DEFAULT_HERO_HEADER_HEIGHT
  const availHeight = Math.max(120, stableSvh - safeHeader)
  const raw = Math.min(width / refWidth, availHeight / refAvailHeight)
  const clamped = Math.max(MIN_HERO_SCALE, Math.min(MAX_HERO_SCALE, raw))
  return Math.round(clamped * 10000) / 10000
}
