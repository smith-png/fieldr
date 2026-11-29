import React, { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Megaphone } from '@phosphor-icons/react'

export interface OwnerAnnouncementStripProps {
  message: string | null
  createdAt: string | null
  id: string | null
}

interface StripItem {
  key: string
  isActive: boolean
  text: string
  createdAt: string | null
}

const IDLE_TEXT = 'No current updates.'
const ENTER_SLIDE_MS = 500
const MARQUEE_HOLD_MS = 1500
const MARQUEE_GAP_PX = 64
const MARQUEE_SPEED_DESKTOP_PX_S = 70
const MARQUEE_SPEED_MOBILE_PX_S = 55
const FADE_EDGE_PX = 24
const OVERFLOW_HYSTERESIS_PX = 4
const REDUCED_CHUNK_MIN_HOLD_MS = 4000
const REDUCED_WORDS_PER_SEC = 2.2
const REDUCED_IDLE_FADE_SEC = 0.2
const REDUCED_CHUNK_FADE_SEC = 0.25

function formatShortTime(isoString?: string | null): string {
  if (!isoString) return ''
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit'
  })
}

function countWords(text: string): number {
  const clean = text.trim()
  if (!clean) return 0
  return clean.split(/\s+/).length
}

function computeChunkHoldMs(chunk: string): number {
  const words = countWords(chunk)
  return Math.max(REDUCED_CHUNK_MIN_HOLD_MS, Math.round((words / REDUCED_WORDS_PER_SEC) * 1000))
}

function splitIntoTwoLineChunks(
  text: string,
  maxLineWidthPx: number,
  measureEl: HTMLElement | null
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return []
  if (maxLineWidthPx <= 40 || typeof document === 'undefined') return [clean]

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return [clean]

  const computed = measureEl ? window.getComputedStyle(measureEl) : null
  const fontWeight = computed?.fontWeight || '400'
  const fontSize = computed?.fontSize || '15px'
  const fontFamily = computed?.fontFamily || "'DM Sans', sans-serif"
  ctx.font = `${fontWeight} ${fontSize} ${fontFamily}`

  const safeWidth = Math.max(40, maxLineWidthPx * 0.95)
  const measureWidth = (s: string) => ctx.measureText(s).width

  const words = clean.split(' ')
  const lines: string[] = []
  let currentLine = ''

  for (const word of words) {
    if (!currentLine) {
      currentLine = word
      continue
    }
    const candidate = `${currentLine} ${word}`
    if (measureWidth(candidate) <= safeWidth) {
      currentLine = candidate
    } else {
      lines.push(currentLine)
      currentLine = word
    }
  }
  if (currentLine) lines.push(currentLine)

  if (lines.length <= 2) {
    return [clean]
  }

  const chunks: string[] = []
  for (let i = 0; i < lines.length; i += 2) {
    const pair = lines.slice(i, i + 2).join(' ')
    chunks.push(pair)
  }
  return chunks
}

interface MarqueeSlideProps {
  text: string
  isOverflowing: boolean
  isPaused: boolean
  didEnterAnimate: boolean
  isDesktop: boolean
}

const MarqueeSlide: React.FC<MarqueeSlideProps> = ({
  text,
  isOverflowing,
  isPaused,
  didEnterAnimate,
  isDesktop
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const copy1Ref = useRef<HTMLSpanElement | null>(null)
  const copy2Ref = useRef<HTMLSpanElement | null>(null)
  const animationRef = useRef<Animation | null>(null)
  const lastAnimSpecRef = useRef<{ distance: number; speed: number } | null>(null)
  const isPausedRef = useRef(isPaused)
  isPausedRef.current = isPaused

  useEffect(() => {
    const cancelAnimation = () => {
      if (animationRef.current) {
        animationRef.current.cancel()
        animationRef.current = null
      }
      lastAnimSpecRef.current = null
    }

    if (!isOverflowing) {
      cancelAnimation()
      return
    }

    let cancelled = false
    const startOrUpdate = (isFirstStart: boolean) => {
      if (cancelled) return
      const track = trackRef.current
      const copy1 = copy1Ref.current
      const copy2 = copy2Ref.current
      if (!track || !copy1 || typeof track.animate !== 'function') return

      const rect1 = copy1.getBoundingClientRect()
      const rect2 = copy2 ? copy2.getBoundingClientRect() : null
      const measuredGapDistance =
        rect2 && rect2.left > rect1.left
          ? rect2.left - rect1.left
          : rect1.width + MARQUEE_GAP_PX

      const loopDistance = Math.round(measuredGapDistance * 100) / 100
      if (loopDistance <= MARQUEE_GAP_PX) return

      const speed = isDesktop ? MARQUEE_SPEED_DESKTOP_PX_S : MARQUEE_SPEED_MOBILE_PX_S
      const prev = lastAnimSpecRef.current
      if (
        animationRef.current &&
        prev &&
        Math.abs(prev.distance - loopDistance) < 1 &&
        prev.speed === speed
      ) {
        return
      }

      const prevProgress =
        animationRef.current && prev
          ? (() => {
              const ct = Number(animationRef.current.currentTime ?? 0)
              const prevDuration = Math.max(1000, Math.round((prev.distance / prev.speed) * 1000))
              if (ct <= 0) return 0
              return (ct % prevDuration) / prevDuration
            })()
          : 0

      if (animationRef.current) {
        animationRef.current.cancel()
        animationRef.current = null
      }

      const durationMs = Math.max(1000, Math.round((loopDistance / speed) * 1000))
      const delayMs = isFirstStart ? (didEnterAnimate ? ENTER_SLIDE_MS : 0) + MARQUEE_HOLD_MS : 0

      const anim = track.animate(
        [
          { transform: 'translate3d(0, 0, 0)' },
          { transform: `translate3d(-${loopDistance}px, 0, 0)` }
        ],
        {
          duration: durationMs,
          delay: delayMs,
          iterations: Infinity,
          easing: 'linear'
        }
      )

      if (!isFirstStart && prevProgress > 0) {
        anim.currentTime = prevProgress * durationMs
      }

      if (isPausedRef.current) {
        anim.pause()
      }

      animationRef.current = anim
      lastAnimSpecRef.current = { distance: loopDistance, speed }
    }

    const rafId = window.requestAnimationFrame(() => startOrUpdate(true))

    const ro =
      typeof ResizeObserver !== 'undefined' && copy1Ref.current
        ? new ResizeObserver(() => {
            startOrUpdate(animationRef.current === null)
          })
        : null
    if (ro && copy1Ref.current) {
      ro.observe(copy1Ref.current)
    }

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        startOrUpdate(animationRef.current === null)
      })
    }

    return () => {
      cancelled = true
      window.cancelAnimationFrame(rafId)
      ro?.disconnect()
      cancelAnimation()
    }
  }, [text, isOverflowing, isDesktop, didEnterAnimate])

  useEffect(() => {
    const anim = animationRef.current
    if (!anim) return
    if (isPaused) {
      anim.pause()
    } else {
      anim.play()
    }
  }, [isPaused])

  if (!isOverflowing) {
    return (
      <div className="w-full px-6 overflow-hidden">
        <span className="block font-sans text-[15px] sm:text-base font-normal text-text whitespace-nowrap">
          {text}
        </span>
      </div>
    )
  }

  return (
    <div
      ref={trackRef}
      className="inline-flex items-center gap-16 pl-6 will-change-transform whitespace-nowrap font-sans text-[15px] sm:text-base font-normal text-text"
    >
      <span ref={copy1Ref} className="shrink-0">
        {text}
      </span>
      <span ref={copy2Ref} className="shrink-0">
        {text}
      </span>
    </div>
  )
}

interface ReducedMotionChunkedTextProps {
  chunks: string[]
  isPaused: boolean
}

const ReducedMotionChunkedText: React.FC<ReducedMotionChunkedTextProps> = ({
  chunks,
  isPaused
}) => {
  const [chunkIndex, setChunkIndex] = useState(0)
  const remainingRef = useRef<number>(0)
  const startedAtRef = useRef<number>(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const safeIndex = chunks.length > 0 ? chunkIndex % chunks.length : 0
  const currentChunk = chunks[safeIndex] ?? ''

  useEffect(() => {
    setChunkIndex(0)
    remainingRef.current = chunks[0] ? computeChunkHoldMs(chunks[0]) : REDUCED_CHUNK_MIN_HOLD_MS
    startedAtRef.current = 0
  }, [chunks])

  useEffect(() => {
    if (chunks.length <= 1) return

    const clearTimer = () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }

    if (isPaused) {
      clearTimer()
      if (startedAtRef.current > 0) {
        const elapsed = Math.max(0, performance.now() - startedAtRef.current)
        remainingRef.current = Math.max(250, remainingRef.current - elapsed)
        startedAtRef.current = 0
      }
      return
    }

    const waitMs =
      remainingRef.current > 0 ? remainingRef.current : computeChunkHoldMs(currentChunk)
    remainingRef.current = waitMs
    startedAtRef.current = performance.now()

    timerRef.current = setTimeout(() => {
      timerRef.current = null
      startedAtRef.current = 0
      const nextIdx = (safeIndex + 1) % chunks.length
      remainingRef.current = computeChunkHoldMs(chunks[nextIdx] ?? '')
      setChunkIndex(nextIdx)
    }, waitMs)

    return clearTimer
  }, [chunks, safeIndex, currentChunk, isPaused])

  if (chunks.length <= 1) {
    return (
      <p className="font-sans text-[15px] sm:text-base font-normal text-text leading-snug line-clamp-2 break-words">
        {currentChunk}
      </p>
    )
  }

  return (
    <div className="relative w-full h-full flex items-center">
      <AnimatePresence mode="wait" initial={false}>
        <motion.p
          key={`${safeIndex}:${currentChunk}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: REDUCED_CHUNK_FADE_SEC, ease: 'easeOut' }}
          className="font-sans text-[15px] sm:text-base font-normal text-text leading-snug line-clamp-2 break-words"
        >
          {currentChunk}
        </motion.p>
      </AnimatePresence>
    </div>
  )
}

export const OwnerAnnouncementStrip: React.FC<OwnerAnnouncementStripProps> = ({
  message,
  createdAt,
  id
}) => {
  const prefersReducedMotion = Boolean(useReducedMotion())
  const windowRef = useRef<HTMLDivElement | null>(null)
  const measureRef = useRef<HTMLSpanElement | null>(null)

  const cleanMessage = (message ?? '').replace(/\s+/g, ' ').trim()
  const isActive = cleanMessage.length > 0
  const formattedTime = useMemo(
    () => (isActive ? formatShortTime(createdAt) : ''),
    [isActive, createdAt]
  )

  const item: StripItem = useMemo(
    () => ({
      key: isActive ? `active:${id || cleanMessage}` : 'idle',
      isActive,
      text: isActive ? cleanMessage : IDLE_TEXT,
      createdAt: isActive ? createdAt : null
    }),
    [isActive, id, cleanMessage, createdAt]
  )

  // Track whether this item changed after initial mount so first render has zero animation
  const initialKeyRef = useRef<string>(item.key)
  const hasChangedRef = useRef<boolean>(false)
  if (item.key !== initialKeyRef.current) {
    hasChangedRef.current = true
  }
  const didEnterAnimate = hasChangedRef.current

  const [windowWidth, setWindowWidth] = useState<number>(0)
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true
  )
  const [isOverflowing, setIsOverflowing] = useState<boolean>(false)
  const overflowingRef = useRef<boolean>(false)

  const [isHovering, setIsHovering] = useState<boolean>(false)
  const [isTouching, setIsTouching] = useState<boolean>(false)
  const [isFocused, setIsFocused] = useState<boolean>(false)
  const [isTabHidden, setIsTabHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false
  )

  useEffect(() => {
    const handleVisibility = () => {
      setIsTabHidden(document.visibilityState === 'hidden')
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])

  useEffect(() => {
    const updateDesktop = () => {
      setIsDesktop(window.innerWidth >= 640)
    }
    updateDesktop()
    window.addEventListener('resize', updateDesktop)
    return () => {
      window.removeEventListener('resize', updateDesktop)
    }
  }, [])

  useEffect(() => {
    const winEl = windowRef.current
    if (!winEl) return

    const remeasure = () => {
      const nextWindowW = winEl.clientWidth
      setWindowWidth(nextWindowW)

      if (!isActive) {
        overflowingRef.current = false
        setIsOverflowing(false)
        return
      }

      const measureEl = measureRef.current
      if (!measureEl || nextWindowW <= 0) return

      const usableW = Math.max(0, nextWindowW - FADE_EDGE_PX * 2)
      const textW = measureEl.getBoundingClientRect().width
      const wasOverflowing = overflowingRef.current
      const nextOverflowing = wasOverflowing
        ? textW > usableW - OVERFLOW_HYSTERESIS_PX
        : textW > usableW + OVERFLOW_HYSTERESIS_PX

      if (nextOverflowing !== wasOverflowing) {
        overflowingRef.current = nextOverflowing
        setIsOverflowing(nextOverflowing)
      }
    }

    remeasure()

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            remeasure()
          })
        : null
    ro?.observe(winEl)
    if (measureRef.current) {
      ro?.observe(measureRef.current)
    }

    let cancelled = false
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) remeasure()
      })
    }

    return () => {
      cancelled = true
      ro?.disconnect()
    }
  }, [isActive, cleanMessage, isDesktop])

  const reducedChunks = useMemo(() => {
    if (!prefersReducedMotion || !isActive || !isOverflowing) return []
    const usableW = Math.max(0, windowWidth - FADE_EDGE_PX * 2)
    return splitIntoTwoLineChunks(cleanMessage, usableW, measureRef.current)
  }, [prefersReducedMotion, isActive, isOverflowing, windowWidth, cleanMessage])

  const isPaused = isHovering || isTouching || isFocused || isTabHidden
  const isInteractiveScroll = isActive && isOverflowing && (!prefersReducedMotion || reducedChunks.length > 1)
  const useReducedTwoLineHeight = prefersReducedMotion && isActive && isOverflowing

  const srText = isActive
    ? `Announcement: ${cleanMessage}${formattedTime ? ` (${formattedTime})` : ''}`
    : `Announcement: ${IDLE_TEXT}`

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      tabIndex={isInteractiveScroll ? 0 : undefined}
      aria-label={isInteractiveScroll ? 'Announcement ticker, focus to pause' : undefined}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') setIsHovering(true)
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setIsHovering(false)
      }}
      onTouchStart={() => setIsTouching(true)}
      onTouchEnd={() => setIsTouching(false)}
      onTouchCancel={() => setIsTouching(false)}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
      className={`mb-6 flex items-center rounded-2xl bg-surface-2 border transition-colors ${
        isActive ? 'border-accent-bright/35' : 'border-accent-bright/20'
      } ${
        useReducedTwoLineHeight ? 'h-16' : 'h-12 sm:h-14'
      } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright focus-visible:ring-offset-2 focus-visible:ring-offset-surface`}
    >
      {/* Authoritative plain text for screen readers (single copy, never duplicated) */}
      <span className="sr-only">{srText}</span>

      {/* Left fixed label block */}
      <div
        aria-hidden="true"
        className="flex items-center gap-2 pl-3.5 pr-3 sm:pl-4 sm:pr-3.5 shrink-0 select-none"
      >
        {isActive && (
          <span
            className={`w-1.5 h-1.5 rounded-full bg-accent-bright shrink-0 ${
              prefersReducedMotion ? '' : 'animate-pulse'
            }`}
          />
        )}
        <Megaphone
          size={16}
          weight="regular"
          className={`shrink-0 transition-colors ${
            isActive ? 'text-accent-bright' : 'text-muted/60'
          }`}
        />
        <span
          className={`hidden min-[420px]:inline font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors ${
            isActive ? 'text-accent-bright' : 'text-muted/60'
          }`}
        >
          ANNOUNCEMENT
        </span>
      </div>

      {/* Thin vertical divider */}
      <span aria-hidden="true" className="h-5 w-px bg-border shrink-0" />

      {/* Ticker viewport */}
      <div
        ref={windowRef}
        aria-hidden="true"
        className={`relative flex-1 min-w-0 h-full overflow-hidden flex items-center ${
          useReducedTwoLineHeight
            ? ''
            : '[mask-image:linear-gradient(to_right,transparent,black_24px,black_calc(100%-24px),transparent)] [-webkit-mask-image:linear-gradient(to_right,transparent,black_24px,black_calc(100%-24px),transparent)]'
        }`}
      >
        {/* Hidden ruler matching active text typography for ResizeObserver measurement */}
        <span
          ref={measureRef}
          className="pointer-events-none invisible fixed -top-[9999px] left-0 font-sans text-[15px] sm:text-base font-normal whitespace-nowrap"
        >
          {cleanMessage}
        </span>

        <AnimatePresence initial={false} mode="sync">
          {prefersReducedMotion ? (
            <motion.div
              key={item.key}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: REDUCED_IDLE_FADE_SEC, ease: 'easeOut' }}
              className="absolute inset-0 flex items-center"
            >
              {item.isActive ? (
                isOverflowing ? (
                  <div className="w-full h-full px-4 sm:px-5 flex items-center">
                    <ReducedMotionChunkedText
                      chunks={reducedChunks.length > 0 ? reducedChunks : [item.text]}
                      isPaused={isPaused}
                    />
                  </div>
                ) : (
                  <div className="w-full px-6 overflow-hidden">
                    <span className="block font-sans text-[15px] sm:text-base font-normal text-text whitespace-nowrap">
                      {item.text}
                    </span>
                  </div>
                )
              ) : (
                <div className="w-full px-6 overflow-hidden">
                  <span className="block font-sans text-sm sm:text-[15px] font-normal text-muted whitespace-nowrap truncate">
                    {item.text}
                  </span>
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key={item.key}
              initial={{ x: '100%' }}
              animate={{ x: '0%' }}
              exit={{ x: '-100%' }}
              transition={{ duration: ENTER_SLIDE_MS / 1000, ease: 'easeOut' }}
              className="absolute inset-0 flex items-center will-change-transform"
            >
              {item.isActive ? (
                <MarqueeSlide
                  text={item.text}
                  isOverflowing={isOverflowing}
                  isPaused={isPaused}
                  didEnterAnimate={didEnterAnimate}
                  isDesktop={isDesktop}
                />
              ) : (
                <div className="w-full px-6 overflow-hidden">
                  <span className="block font-sans text-sm sm:text-[15px] font-normal text-muted whitespace-nowrap truncate">
                    {item.text}
                  </span>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Optional right timestamp when active (hidden below 480px) */}
      {isActive && formattedTime && (
        <span
          aria-hidden="true"
          className="hidden min-[480px]:inline-flex items-center pl-2 pr-3.5 sm:pr-4 font-mono text-[11px] text-muted tabular-nums shrink-0 whitespace-nowrap select-none"
        >
          {formattedTime}
        </span>
      )}
    </div>
  )
}

export default OwnerAnnouncementStrip
