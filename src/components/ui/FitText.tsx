import React, { useLayoutEffect, useRef } from 'react'

type FitTextElement = 'h1' | 'h2' | 'h3' | 'h4' | 'div' | 'span' | 'p'

export interface FitTextProps {
  as?: FitTextElement
  children: React.ReactNode
  className?: string
  style?: React.CSSProperties
  /** Maximum number of visual lines before stepping font size down. Defaults to 2. */
  maxLines?: number
  /** Minimum font size in pixels that stepping will not go below. Defaults to 14. */
  minFontPx?: number
  /** Step decrement in pixels while shrinking to fit. Defaults to 2. */
  stepPx?: number
  title?: string
}

export interface ComputeFittedSizeParams {
  baseFontPx: number
  minFontPx: number
  stepPx: number
  fitsAtSize: (sizePx: number) => boolean
}

/**
 * Steps down from `baseFontPx` in increments of `stepPx` until `fitsAtSize` returns true
 * or `minFontPx` is reached. Pure helper for deterministic layout and testing.
 */
export function computeFittedFontSize({
  baseFontPx,
  minFontPx,
  stepPx,
  fitsAtSize
}: ComputeFittedSizeParams): number {
  const safeBase = Number.isFinite(baseFontPx) && baseFontPx > 0 ? baseFontPx : minFontPx
  const safeMin = Math.min(safeBase, Math.max(1, minFontPx))
  const safeStep = Math.max(0.5, stepPx)

  let size = safeBase
  while (size > safeMin) {
    if (fitsAtSize(size)) return size
    size = Math.max(safeMin, Number((size - safeStep).toFixed(2)))
  }
  return safeMin
}

function getLineHeightRatio(el: HTMLElement, fontPx: number): number {
  const computed = window.getComputedStyle(el)
  const rawLineHeight = parseFloat(computed.lineHeight)
  if (Number.isFinite(rawLineHeight) && fontPx > 0) {
    return Math.max(1, rawLineHeight / fontPx)
  }
  return 1.18
}

/**
 * Renders text that wraps cleanly up to `maxLines` (balanced, break-words, never truncated
 * with ellipsis) and steps its font size down until it fits within its container width and
 * line budget. Re-measures after web fonts finish loading and whenever its container resizes.
 */
export const FitText: React.FC<FitTextProps> = ({
  as = 'div',
  children,
  className = '',
  style,
  maxLines = 2,
  minFontPx = 14,
  stepPx = 2,
  title
}) => {
  const ref = useRef<HTMLElement | null>(null)
  const lastMeasureWidthRef = useRef<number>(-1)
  const lastViewportWidthRef = useRef<number>(-1)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof window === 'undefined') return

    const measure = () => {
      const containerWidth = el.clientWidth
      if (containerWidth <= 0) return

      lastMeasureWidthRef.current = containerWidth
      lastViewportWidthRef.current = window.innerWidth

      // Reset inline font-size so responsive CSS classes determine the starting size.
      el.style.fontSize = ''
      const computed = window.getComputedStyle(el)
      const baseFontPx = parseFloat(computed.fontSize)
      if (!Number.isFinite(baseFontPx) || baseFontPx <= 0) return

      const lineHeightRatio = getLineHeightRatio(el, baseFontPx)
      const safeMaxLines = Math.max(1, Math.floor(maxLines))

      const fitted = computeFittedFontSize({
        baseFontPx,
        minFontPx,
        stepPx,
        fitsAtSize: (sizePx) => {
          el.style.fontSize = sizePx === baseFontPx ? '' : `${sizePx}px`
          const maxAllowedHeight = Math.ceil(sizePx * lineHeightRatio * safeMaxLines) + 3
          const fitsWidth = el.scrollWidth <= el.clientWidth + 1
          const fitsHeight = el.scrollHeight <= maxAllowedHeight
          return fitsWidth && fitsHeight
        }
      })

      el.style.fontSize = fitted === baseFontPx ? '' : `${fitted}px`
    }

    measure()

    let cancelled = false
    const fontsApi = typeof document !== 'undefined' ? document.fonts : undefined
    const handleFontsDone = () => {
      if (!cancelled) measure()
    }

    if (fontsApi) {
      // Ensure Syne 500/600 are requested if not yet loaded, then re-measure once ready.
      void Promise.allSettled([
        fontsApi.load('500 32px "Syne"'),
        fontsApi.load('600 48px "Syne"'),
        fontsApi.ready
      ]).then(handleFontsDone)
      fontsApi.addEventListener?.('loadingdone', handleFontsDone)
    }

    let resizeObserver: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      const target = el.parentElement ?? el
      resizeObserver = new ResizeObserver(() => {
        const nextWidth = el.clientWidth
        const nextViewport = window.innerWidth
        if (
          Math.abs(nextWidth - lastMeasureWidthRef.current) >= 1 ||
          nextViewport !== lastViewportWidthRef.current
        ) {
          measure()
        }
      })
      resizeObserver.observe(target)
    }

    const handleWindowResize = () => {
      measure()
    }
    window.addEventListener('resize', handleWindowResize)

    return () => {
      cancelled = true
      fontsApi?.removeEventListener?.('loadingdone', handleFontsDone)
      resizeObserver?.disconnect()
      window.removeEventListener('resize', handleWindowResize)
    }
  }, [children, className, maxLines, minFontPx, stepPx])

  const Tag = as
  return (
    <Tag
      ref={ref as React.Ref<never>}
      title={title}
      className={`break-words [overflow-wrap:anywhere] ${className}`}
      style={{ textWrap: 'balance', ...style }}
    >
      {children}
    </Tag>
  )
}
