import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Shuffle } from '@phosphor-icons/react'
import { motion, useMotionValue, useReducedMotion, useTransform, type PanInfo } from 'motion/react'
import { getPublicPlayersBySeason } from '../../lib/data/players'
import type { PublicPlayer } from '../../types'
import { AthleteCard, AthleteCardBack, AthleteDeckSkeleton } from './AthleteCard'
import {
  HERO_PHONE_MAX_WIDTH,
  computeHeroScale,
  measureHeaderHeight,
  measureStableViewportHeight
} from './heroViewport'
import {
  CLOSED_STACK_ALL_EDGES,
  DECK_CARD_SIZE_CLASS,
  DECK_CONTROLS_ROW_BASE_CLASS,
  HERO_DECK_STAGE_CLASS,
  HERO_DECK_WRAPPER_CLASS,
  SECTION_DECK_STAGE_CLASS,
  getDeckSessionState,
  getFanPose,
  getNormalizedCode,
  getPhonePose,
  getRelativeFanOffset,
  getStackStartPose,
  reshuffleHand,
  resolveHandForPageLoad,
  setDeckEmpty
} from './athleteDeckUtils'

interface AthleteDeckProps {
  activeSeasonId: string | null
  seasonLoaded: boolean
  /** 'hero' = compact swipe-stack inside the desktop hero (no section header); 'section' = the standalone section */
  variant?: 'section' | 'hero'
  /** Centers the hero deck stage and controls at min(70vw, 270px) (used by Loop home layout) */
  centered?: boolean
  /** Optional listener invoked when the active card index changes */
  onActiveIndexChange?: (index: number) => void
}

type DeckPhase = 'closed' | 'dealing' | 'open'

export const AthleteDeck: React.FC<AthleteDeckProps> = ({
  activeSeasonId,
  seasonLoaded,
  variant = 'section',
  centered = false,
  onActiveIndexChange
}) => {
  const isHeroCentered = variant === 'hero' && centered
  const reducedMotion = Boolean(useReducedMotion())
  const initialSession = getDeckSessionState()

  const [players, setPlayers] = useState<PublicPlayer[]>(() => initialSession.players ?? [])
  const [status, setStatus] = useState<'loading' | 'ready' | 'empty'>(() => {
    if (initialSession.players !== null) return initialSession.players.length > 0 ? 'ready' : 'empty'
    if (seasonLoaded && !activeSeasonId) return 'empty'
    return 'loading'
  })

  // Always starts closed on every mount (including returning from another route)
  const [deckPhase, setDeckPhase] = useState<DeckPhase>('closed')
  const [activeIndex, setActiveIndex] = useState<number>(0)
  const [openCode, setOpenCode] = useState<string | null>(null)
  const [sheenCounter, setSheenCounter] = useState<number>(0)
  const [isInView, setIsInView] = useState<boolean>(false)
  const [isDragging, setIsDragging] = useState<boolean>(false)
  const [dismissDir, setDismissDir] = useState<number>(0)
  const [isShuffling, setIsShuffling] = useState<boolean>(false)
  const [dealNonce, setDealNonce] = useState<number>(0)
  // Horizontal distance from the closed deck (left column on wide screens) to the centred fan
  const [dealOffsetX, setDealOffsetX] = useState<number>(0)
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024
  )
  const [viewportHeight, setViewportHeight] = useState<number>(() =>
    typeof window !== 'undefined' ? measureStableViewportHeight() || 800 : 800
  )
  const [headerHeight, setHeaderHeight] = useState<number>(() =>
    typeof document !== 'undefined' ? measureHeaderHeight() : 64
  )
  const [hasFinePointer, setHasFinePointer] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(hover: hover) and (pointer: fine)').matches
      : false
  )

  const sectionRef = useRef<HTMLElement>(null)
  const closedRowRef = useRef<HTMLDivElement>(null)
  const cardButtonRefs = useRef<Array<HTMLButtonElement | null>>([])
  const wasDraggedRef = useRef<boolean>(false)
  const reducedTouchStartRef = useRef<{ x: number; y: number } | null>(null)
  const dismissTimerRef = useRef<number | null>(null)
  const dealTimerRef = useRef<number | null>(null)
  const dragResetTimerRef = useRef<number | null>(null)
  const focusRafRef = useRef<number | null>(null)
  const deckPressStartRef = useRef<{ x: number; y: number } | null>(null)
  const deckMovedRef = useRef<boolean>(false)
  const isShufflingRef = useRef<boolean>(false)
  const isMountedRef = useRef<boolean>(true)

  const mobileDragX = useMotionValue(0)
  const mobileDragRotate = useTransform(mobileDragX, [-200, 0, 200], [-12, 0, 12])
  // Classic hero uses the compact swipe-stack; Loop centered hero reuses the full fan-out across viewports
  const isPhone = isHeroCentered ? false : variant === 'hero' || viewportWidth < 640
  const isCompactLoopFan = isHeroCentered && viewportWidth <= HERO_PHONE_MAX_WIDTH
  const heroScale = useMemo(
    () =>
      computeHeroScale(
        viewportWidth,
        viewportHeight,
        viewportWidth <= HERO_PHONE_MAX_WIDTH,
        headerHeight
      ),
    [viewportWidth, viewportHeight, headerHeight]
  )
  const fanSpacing = useMemo(() => {
    if (isHeroCentered) {
      const cardW = Math.min(viewportWidth * 0.64, 245 * heroScale)
      const maxSpacing = Math.max(52, Math.floor((viewportWidth - cardW - 32) / 3.4))
      return Math.min(Math.round(134 * heroScale), maxSpacing)
    }
    return viewportWidth >= 1024 ? 134 : viewportWidth >= 768 ? 98 : 78
  }, [viewportWidth, isHeroCentered, heroScale])

  // Phone-only Loop fan pose (<= 640px): front + 2 cards per side scaled with --hero-scale and edge margins
  const getLoopPhoneFanPose = useCallback(
    (rel: number) => {
      const absRel = Math.abs(rel)
      const sign = Math.sign(rel)
      const cardW = Math.min(viewportWidth * 0.52, 200 * heroScale)
      const cardH = cardW * 1.4
      const edgePad = Math.max(8, 16 * heroScale)
      const maxReach = Math.max(0, viewportWidth / 2 - edgePad)
      const baseOffset1 = Math.max(10, 26 * heroScale)
      const baseOffset2 = Math.max(18, 48 * heroScale)
      const rad1 = (5 * Math.PI) / 180
      const rad2 = (9 * Math.PI) / 180
      const halfW1 = (0.95 * (cardW * Math.cos(rad1) + cardH * Math.sin(rad1))) / 2
      const halfW2 = (0.9 * (cardW * Math.cos(rad2) + cardH * Math.sin(rad2))) / 2
      const offsetScale = Math.max(
        0,
        Math.min(1, (maxReach - halfW1) / baseOffset1, (maxReach - halfW2) / baseOffset2)
      )

      if (absRel > 2) {
        return {
          x: Math.round(sign * baseOffset2 * offsetScale * 10) / 10,
          y: Math.round(10 * heroScale * 10) / 10,
          rotate: sign * 9,
          scale: 0.85,
          opacity: 0,
          zIndex: 1
        }
      }
      if (absRel === 0) {
        return { x: 0, y: Math.round(-4 * heroScale * 10) / 10, rotate: 0, scale: 1, opacity: 1, zIndex: 30 }
      }
      if (absRel === 1) {
        return {
          x: Math.round(sign * baseOffset1 * offsetScale * 10) / 10,
          y: Math.round(2 * heroScale * 10) / 10,
          rotate: sign * 5,
          scale: 0.95,
          opacity: 0.9,
          zIndex: 22
        }
      }
      return {
        x: Math.round(sign * baseOffset2 * offsetScale * 10) / 10,
        y: Math.round(10 * heroScale * 10) / 10,
        rotate: sign * 9,
        scale: 0.9,
        opacity: 0.78,
        zIndex: 14
      }
    },
    [viewportWidth, heroScale]
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    let lastWidth = window.innerWidth
    let lastVvWidth = window.visualViewport ? Math.round(window.visualViewport.width) : 0
    let lastVvScale = window.visualViewport ? Math.round(window.visualViewport.scale * 100) : 100
    let orientationRafId: number | null = null

    const syncViewportMetrics = () => {
      const nextWidth = window.innerWidth
      lastWidth = nextWidth
      if (window.visualViewport) {
        lastVvWidth = Math.round(window.visualViewport.width)
        lastVvScale = Math.round(window.visualViewport.scale * 100)
      }
      setViewportWidth(nextWidth)
      setViewportHeight(measureStableViewportHeight() || 800)
      setHeaderHeight(measureHeaderHeight())
    }

    // Ignore height-only resize events (mobile/tablet toolbar collapse/expand)
    const onResize = () => {
      const nextWidth = window.innerWidth
      if (nextWidth === lastWidth) return
      syncViewportMetrics()
    }

    const onVisualViewportResize = () => {
      const vv = window.visualViewport
      if (!vv) return
      const nextVvWidth = Math.round(vv.width)
      const nextVvScale = Math.round(vv.scale * 100)
      if (
        nextVvWidth === lastVvWidth &&
        nextVvScale === lastVvScale &&
        window.innerWidth === lastWidth
      ) {
        return
      }
      syncViewportMetrics()
    }

    const onOrientationChange = () => {
      if (orientationRafId !== null) window.cancelAnimationFrame(orientationRafId)
      orientationRafId = window.requestAnimationFrame(() => {
        orientationRafId = null
        syncViewportMetrics()
      })
    }

    window.addEventListener('resize', onResize, { passive: true })
    window.addEventListener('orientationchange', onOrientationChange, { passive: true })
    window.visualViewport?.addEventListener('resize', onVisualViewportResize, { passive: true })

    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(hover: hover) and (pointer: fine)')
        : null
    const onPointerChange = () => mq && setHasFinePointer(mq.matches)
    if (mq) {
      setHasFinePointer(mq.matches)
      if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onPointerChange)
      else mq.addListener(onPointerChange)
    }

    return () => {
      if (orientationRafId !== null) window.cancelAnimationFrame(orientationRafId)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('orientationchange', onOrientationChange)
      window.visualViewport?.removeEventListener('resize', onVisualViewportResize)
      if (mq) {
        if (typeof mq.removeEventListener === 'function') mq.removeEventListener('change', onPointerChange)
        else mq.removeListener(onPointerChange)
      }
    }
  }, [])

  // Idle-deferred public fetch so hero and LCP are never delayed
  useEffect(() => {
    const session = getDeckSessionState()
    if (session.players !== null && session.seasonId === activeSeasonId) {
      setPlayers(session.players)
      setStatus(session.players.length > 0 ? 'ready' : 'empty')
      return
    }
    if (!seasonLoaded) return
    if (!activeSeasonId) {
      setDeckEmpty()
      setPlayers([])
      setStatus('empty')
      return
    }

    let cancelled = false
    const runFetch = () => {
      void getPublicPlayersBySeason(activeSeasonId)
        .then((allPublic) => {
          if (cancelled) return
          const picked = resolveHandForPageLoad(allPublic, activeSeasonId)
          setPlayers(picked)
          setStatus(picked.length > 0 ? 'ready' : 'empty')
        })
        .catch(() => {
          if (cancelled) return
          const current = getDeckSessionState().players
          setStatus(current && current.length > 0 ? 'ready' : 'empty')
        })
    }

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      cancelIdleCallback?: (id: number) => void
    }
    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(runFetch, { timeout: 1800 })
      return () => {
        cancelled = true
        win.cancelIdleCallback?.(idleId)
      }
    }
    const timerId = window.setTimeout(runFetch, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timerId)
    }
  }, [activeSeasonId, seasonLoaded])

  // Visibility observer solely pauses/resumes idle breathing (never triggers reveal)
  useEffect(() => {
    const el = sectionRef.current
    if (!el || status !== 'ready' || players.length === 0) return
    if (typeof IntersectionObserver === 'undefined') {
      setIsInView(true)
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry) setIsInView(entry.isIntersecting)
      },
      { threshold: 0.15 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [status, players.length])

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      if (dismissTimerRef.current !== null) window.clearTimeout(dismissTimerRef.current)
      if (dealTimerRef.current !== null) window.clearTimeout(dealTimerRef.current)
      if (dragResetTimerRef.current !== null) window.clearTimeout(dragResetTimerRef.current)
      if (focusRafRef.current !== null) window.cancelAnimationFrame(focusRafRef.current)
    }
  }, [])

  const safeActiveIndex = players.length > 0 ? activeIndex % players.length : 0

  const getClosedOffsetX = useCallback(() => {
    const row = closedRowRef.current
    return variant === 'section' && viewportWidth >= 768 && row ? -row.clientWidth / 4 : 0
  }, [viewportWidth, variant])

  const handleDrawDeck = useCallback(() => {
    if (deckPhase !== 'closed' || players.length === 0) return

    if (reducedMotion) {
      setDeckPhase('open')
      if (focusRafRef.current !== null) window.cancelAnimationFrame(focusRafRef.current)
      focusRafRef.current = window.requestAnimationFrame(() => {
        focusRafRef.current = null
        cardButtonRefs.current[0]?.focus({ preventScroll: true })
      })
      return
    }

    setDealOffsetX(getClosedOffsetX())
    setDeckPhase('dealing')
    const steps = isPhone ? Math.min(players.length, 3) : players.length
    const finishMs = 560 + Math.max(steps - 1, 0) * 130
    if (dealTimerRef.current !== null) window.clearTimeout(dealTimerRef.current)
    dealTimerRef.current = window.setTimeout(() => {
      dealTimerRef.current = null
      setDeckPhase('open')
      setSheenCounter((c) => c + 1)
    }, finishMs)
  }, [deckPhase, players.length, reducedMotion, isPhone, getClosedOffsetX])

  const handleShuffle = useCallback(async () => {
    const targetSeasonId = activeSeasonId ?? getDeckSessionState().seasonId
    if (isShufflingRef.current || deckPhase === 'dealing' || !targetSeasonId) return

    isShufflingRef.current = true
    setIsShuffling(true)

    try {
      const freshPlayers = await getPublicPlayersBySeason(targetSeasonId)
      if (!isMountedRef.current) return

      const usableCodes = new Set<string>()
      for (const player of freshPlayers) {
        const code = getNormalizedCode(player)
        if (code) usableCodes.add(code)
      }
      if (usableCodes.size < 2) return

      const excludeCodes = players.map(getNormalizedCode)
      const nextHand = reshuffleHand(freshPlayers, targetSeasonId, excludeCodes)
      if (nextHand.length < 2) return

      if (dealTimerRef.current !== null) {
        window.clearTimeout(dealTimerRef.current)
        dealTimerRef.current = null
      }
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current)
        dismissTimerRef.current = null
      }
      mobileDragX.jump(0)

      setPlayers(nextHand)
      setActiveIndex(0)
      setOpenCode(null)
      setDismissDir(0)
      setDealNonce((n) => n + 1)

      if (reducedMotion) {
        setDeckPhase('open')
        return
      }

      setDealOffsetX(deckPhase === 'closed' ? getClosedOffsetX() : 0)
      setDeckPhase('dealing')
      const steps = isPhone ? Math.min(nextHand.length, 3) : nextHand.length
      const finishMs = 560 + Math.max(steps - 1, 0) * 130
      dealTimerRef.current = window.setTimeout(() => {
        dealTimerRef.current = null
        setDeckPhase('open')
        setSheenCounter((c) => c + 1)
      }, finishMs)
    } catch {
      // Keep current hand on failure
    } finally {
      isShufflingRef.current = false
      if (isMountedRef.current) setIsShuffling(false)
    }
  }, [deckPhase, activeSeasonId, players, mobileDragX, reducedMotion, isPhone, getClosedOffsetX])

  const handleDeckPointerDown = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    deckPressStartRef.current = { x: e.clientX, y: e.clientY }
    deckMovedRef.current = false
  }, [])

  const handleDeckPointerMove = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    const start = deckPressStartRef.current
    if (!start) return
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) {
      deckMovedRef.current = true
    }
  }, [])

  const handleDeckPointerCancel = useCallback(() => {
    deckMovedRef.current = true
    deckPressStartRef.current = null
  }, [])

  const handleDeckKeyDown = useCallback((e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      deckMovedRef.current = false
    }
  }, [])

  const handleDeckClick = useCallback(() => {
    const wasScrollGesture = deckMovedRef.current
    deckPressStartRef.current = null
    deckMovedRef.current = false
    if (wasScrollGesture) return
    handleDrawDeck()
  }, [handleDrawDeck])

  const focusCard = useCallback(
    (nextIndex: number, moveDomFocus = false) => {
      if (players.length === 0 || deckPhase !== 'open') return
      const wrapped = ((nextIndex % players.length) + players.length) % players.length
      setActiveIndex(wrapped)
      setOpenCode(null)
      if (!reducedMotion) setSheenCounter((c) => c + 1)
      if (moveDomFocus) {
        if (focusRafRef.current !== null) window.cancelAnimationFrame(focusRafRef.current)
        focusRafRef.current = window.requestAnimationFrame(() => {
          focusRafRef.current = null
          cardButtonRefs.current[wrapped]?.focus({ preventScroll: true })
        })
      }
    },
    [players.length, deckPhase, reducedMotion]
  )

  const handleStep = useCallback(
    (delta: number, moveDomFocus = false) => focusCard(safeActiveIndex + delta, moveDomFocus),
    [focusCard, safeActiveIndex]
  )

  const handleCardSelect = useCallback(
    (index: number, code: string) => {
      if (deckPhase !== 'open') return
      if (wasDraggedRef.current) {
        wasDraggedRef.current = false
        return
      }
      if (index !== safeActiveIndex) {
        focusCard(index)
        return
      }
      setOpenCode((prev) => (prev === code ? null : code))
    },
    [deckPhase, safeActiveIndex, focusCard]
  )

  const handleRegionKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (deckPhase !== 'open') return
      if (players.length <= 1 && e.key !== 'Escape') return
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        handleStep(1, true)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        handleStep(-1, true)
      } else if (e.key === 'Escape' && openCode !== null) {
        e.preventDefault()
        setOpenCode(null)
        cardButtonRefs.current[safeActiveIndex]?.focus({ preventScroll: true })
      }
    },
    [deckPhase, players.length, handleStep, openCode, safeActiveIndex]
  )

  const handleDesktopDragEnd = useCallback(
    (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
      setIsDragging(false)
      if (deckPhase !== 'open' || players.length <= 1) return
      if (Math.abs(info.offset.x) > 12) {
        wasDraggedRef.current = true
        if (dragResetTimerRef.current !== null) window.clearTimeout(dragResetTimerRef.current)
        dragResetTimerRef.current = window.setTimeout(() => {
          dragResetTimerRef.current = null
          wasDraggedRef.current = false
        }, 120)
      }
      const distThreshold = isCompactLoopFan ? 34 : 48
      const velThreshold = isCompactLoopFan ? 240 : 320
      if (info.offset.x < -distThreshold || info.velocity.x < -velThreshold) handleStep(1)
      else if (info.offset.x > distThreshold || info.velocity.x > velThreshold) handleStep(-1)
    },
    [deckPhase, players.length, handleStep, isCompactLoopFan]
  )

  const handleReducedTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0]
    if (!touch) return
    reducedTouchStartRef.current = { x: touch.clientX, y: touch.clientY }
  }, [])

  const handleReducedTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      const start = reducedTouchStartRef.current
      reducedTouchStartRef.current = null
      const touch = e.changedTouches[0]
      if (!start || !touch || deckPhase !== 'open' || players.length <= 1 || openCode !== null) return
      const dx = touch.clientX - start.x
      const dy = touch.clientY - start.y
      if (Math.abs(dx) > 34 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        wasDraggedRef.current = true
        if (dragResetTimerRef.current !== null) window.clearTimeout(dragResetTimerRef.current)
        dragResetTimerRef.current = window.setTimeout(() => {
          dragResetTimerRef.current = null
          wasDraggedRef.current = false
        }, 120)
        if (dx < 0) handleStep(1)
        else handleStep(-1)
      }
    },
    [deckPhase, players.length, openCode, handleStep]
  )

  const handleMobileDragEnd = useCallback(
    (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
      setIsDragging(false)
      if (deckPhase !== 'open' || players.length <= 1) return
      if (Math.abs(info.offset.x) > 12) {
        wasDraggedRef.current = true
        if (dragResetTimerRef.current !== null) window.clearTimeout(dragResetTimerRef.current)
        dragResetTimerRef.current = window.setTimeout(() => {
          dragResetTimerRef.current = null
          wasDraggedRef.current = false
        }, 160)
      }
      const swipedLeft = info.offset.x < -68 || info.velocity.x < -360
      const swipedRight = info.offset.x > 68 || info.velocity.x > 360
      if (swipedLeft || swipedRight) {
        setOpenCode(null)
        setDismissDir(swipedRight ? 1 : -1)
        if (dismissTimerRef.current !== null) window.clearTimeout(dismissTimerRef.current)
        dismissTimerRef.current = window.setTimeout(() => {
          dismissTimerRef.current = null
          setDismissDir(0)
          mobileDragX.jump(0)
          focusCard(safeActiveIndex + 1)
        }, 180)
      }
    },
    [deckPhase, players.length, focusCard, safeActiveIndex, mobileDragX]
  )

  useEffect(() => {
    if (onActiveIndexChange) {
      onActiveIndexChange(safeActiveIndex)
    }
  }, [onActiveIndexChange, safeActiveIndex])

  if (status === 'empty') return null

  const isOpenPhase = deckPhase === 'open'
  const isDealingPhase = deckPhase === 'dealing'
  const canBrowse = isOpenPhase && players.length > 1
  const breatheActive = !reducedMotion && isInView && !isDragging && (deckPhase === 'closed' || isOpenPhase)
  const minRelOffset = players.length > 1 ? -Math.floor((players.length - 1) / 2) : 0
  const sportList = Array.from(new Set(players.map((p) => p.sport).filter(Boolean)))
  const deckCountLabel = `${players.length} ${players.length === 1 ? 'athlete' : 'athletes'}${
    sportList.length > 0 ? ` · ${sportList.length} ${sportList.length === 1 ? 'sport' : 'sports'}` : ''
  }`

  const headerNode = (
      <div className="pub-rule flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 pb-5">
        <div>
          <span className="block font-dot text-[11px] sm:text-xs uppercase tracking-[0.18em] text-accent-bright mb-1.5">
            DRAW A CARD
          </span>
          <h2
            id="athlete-deck-heading"
            className="font-syne font-extrabold text-3xl sm:text-4xl text-text tracking-tight"
          >
            Meet the athletes
          </h2>
        </div>
        {status === 'ready' && players.length > 0 && (
          <button
            type="button"
            onClick={() => void handleShuffle()}
            disabled={isShuffling || isDealingPhase}
            aria-busy={isShuffling || undefined}
            className="self-start md:self-auto min-h-[44px] px-4 py-2 rounded-full bg-surface border border-border text-text hover:border-accent-bright font-dot uppercase tracking-[0.18em] text-[11px] inline-flex items-center gap-2 transition-[border-color,color,opacity] duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0"
          >
            <Shuffle
              size={14}
              weight="bold"
              aria-hidden="true"
              className={isShuffling ? 'animate-spin motion-reduce:animate-none' : undefined}
            />
            <span>Shuffle</span>
          </button>
        )}
      </div>
  )

  const bodyNode = (
    <>
      {status === 'loading' ? (
        <AthleteDeckSkeleton variant={variant} centered={centered} />
      ) : (
        <div role="region" aria-label="Featured athletes" onKeyDown={handleRegionKeyDown}>
          {deckPhase === 'closed' ? (
            <div
              ref={closedRowRef}
              className={
                isHeroCentered
                  ? 'home-loop-deck-stage relative flex items-center justify-center touch-pan-y'
                  : variant === 'hero'
                    ? HERO_DECK_STAGE_CLASS
                    : SECTION_DECK_STAGE_CLASS
              }
            >
              <div className="flex items-center justify-center">
              <div className={breatheActive ? 'athlete-card-breathe' : 'athlete-card-breathe athlete-card-breathe-paused'}>
                <button
                  type="button"
                  onPointerDown={handleDeckPointerDown}
                  onPointerMove={handleDeckPointerMove}
                  onPointerCancel={handleDeckPointerCancel}
                  onKeyDown={handleDeckKeyDown}
                  onClick={handleDeckClick}
                  aria-label="Tap to draw featured athletes"
                  className={`group relative block ${
                    isHeroCentered ? 'home-loop-deck-card aspect-[5/7]' : DECK_CARD_SIZE_CLASS
                  } rounded-2xl touch-pan-y select-none cursor-pointer transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.985] motion-reduce:transition-none motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright focus-visible:ring-offset-4 focus-visible:ring-offset-bg`}
                >
                  {/* Always 3 decorative stacked edges behind the top card (independent of player count) */}
                  {CLOSED_STACK_ALL_EDGES.slice()
                    .reverse()
                    .map((edge, idx) => (
                      <div
                        key={idx}
                        aria-hidden="true"
                        style={{
                          transform: `translate3d(${edge.x}px, ${edge.y}px, 0) rotate(${edge.rotate ?? 0}deg)`,
                          opacity: edge.opacity
                        }}
                        className="athlete-card-back-bg athlete-card-rim athlete-card-back athlete-card-back-stack-shadow absolute inset-0 rounded-2xl"
                      />
                    ))}

                  {/* Top face-down branded card back */}
                  <AthleteCardBack
                    label="Tap to draw"
                    className="relative w-full h-full athlete-card-back-shadow"
                  />
                </button>
              </div>
              </div>

              {/* Wide screens: short intro beside the deck (hidden on smaller screens) */}
              {variant !== 'hero' && (
              <div className="hidden md:flex flex-col items-start gap-4 pl-6 lg:pl-12">
                <span className="font-dot text-xs uppercase tracking-[0.18em] text-accent-bright">
                  {deckCountLabel}
                </span>
                <h3 className="font-syne font-extrabold text-2xl lg:text-3xl text-text tracking-tight leading-tight">
                  This season’s featured players
                </h3>
                <p className="text-muted font-light leading-relaxed max-w-[34ch]">
                  Tap the deck to draw. Then swipe, use the arrows or your keyboard to browse.
                </p>
                {sportList.length > 0 && (
                  <ul className="flex flex-wrap gap-2" aria-label="Sports in this hand">
                    {sportList.map((sport) => (
                      <li
                        key={sport}
                        className="text-xs px-3 py-1 rounded-full border border-border bg-surface text-muted"
                      >
                        {sport}
                      </li>
                    ))}
                  </ul>
                )}
                <button
                  type="button"
                  onClick={handleDrawDeck}
                  className="athlete-draw-cta relative min-h-[48px] px-6 rounded-full bg-accent text-on-accent font-semibold text-sm inline-flex items-center gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                >
                  Draw a card
                  <ArrowRight size={16} weight="bold" aria-hidden="true" />
                </button>
              </div>
              )}
            </div>
          ) : reducedMotion && isHeroCentered ? (
            <div
              key={`reduced-fan-${dealNonce}`}
              onTouchStart={handleReducedTouchStart}
              onTouchEnd={handleReducedTouchEnd}
              className="home-loop-deck-stage relative flex items-center justify-center overflow-visible touch-pan-y"
            >
              {players.map((player, idx) => {
                const code = getNormalizedCode(player)
                const rel = getRelativeFanOffset(idx, safeActiveIndex, players.length)
                const isCenter = rel === 0
                const isHiddenOuter = isCompactLoopFan && Math.abs(rel) > 2
                const pose = isCompactLoopFan ? getLoopPhoneFanPose(rel) : getFanPose(rel, fanSpacing)
                return (
                  <div
                    key={`${dealNonce}-${player.id}`}
                    aria-hidden={isHiddenOuter || undefined}
                    style={{
                      transform: `translate3d(${pose.x}px, ${pose.y}px, 0) rotate(${pose.rotate}deg) scale(${pose.scale})`,
                      opacity: pose.opacity,
                      zIndex: pose.zIndex,
                      pointerEvents: isHiddenOuter ? 'none' : 'auto'
                    }}
                    className="home-loop-deck-card absolute transition-opacity duration-200"
                  >
                    <AthleteCard
                      player={player}
                      isCenter={isCenter}
                      isFaceUp
                      initialFaceUp
                      isOpen={isCenter && openCode === code}
                      sheenTrigger={0}
                      enableHoverTilt={false}
                      reducedMotion
                      tabIndex={isCenter ? 0 : -1}
                      buttonRef={(el) => { cardButtonRefs.current[idx] = el }}
                      onSelect={() => handleCardSelect(idx, code)}
                      onCloseDetails={() => setOpenCode(null)}
                    />
                  </div>
                )
              })}
            </div>
          ) : reducedMotion ? (
            <div
              key={`reduced-${dealNonce}`}
              className="flex gap-4 overflow-x-auto sm:overflow-visible sm:flex-wrap lg:flex-nowrap sm:justify-center pb-3 thin-scrollbar snap-x snap-mandatory"
            >
              {players.map((player, idx) => {
                const code = getNormalizedCode(player)
                const isCenter = idx === safeActiveIndex
                return (
                  <div
                    key={`${dealNonce}-${player.id}`}
                    className={`w-[228px] sm:w-[210px] lg:w-[216px] shrink-0 snap-center rounded-2xl ${
                      isCenter ? 'ring-2 ring-[color:var(--deck-back-rim-active)] ring-offset-2 ring-offset-bg' : ''
                    }`}
                  >
                    <AthleteCard
                      player={player}
                      isCenter={isCenter}
                      isFaceUp
                      initialFaceUp
                      isOpen={isCenter && openCode === code}
                      sheenTrigger={0}
                      enableHoverTilt={false}
                      reducedMotion
                      buttonRef={(el) => { cardButtonRefs.current[idx] = el }}
                      onSelect={() => handleCardSelect(idx, code)}
                      onCloseDetails={() => setOpenCode(null)}
                    />
                  </div>
                )
              })}
            </div>
          ) : isPhone ? (
            <div
              key={`phone-${dealNonce}`}
              className={`relative h-[388px] flex items-center overflow-hidden touch-pan-y ${
                variant === 'hero'
                  ? 'justify-end pr-[88px] -ml-[40px] -mr-[72px] deck-fade-edge-hero'
                  : 'justify-center deck-fade-edge'
              }`}
            >
              {isDealingPhase && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute w-[236px] aspect-[5/7]"
                  style={{ zIndex: 0 }}
                >
                  {CLOSED_STACK_ALL_EDGES.slice()
                    .reverse()
                    .map((edge, idx) => (
                      <motion.div
                        key={idx}
                        initial={{ x: edge.x, y: edge.y, rotate: edge.rotate ?? 0, opacity: edge.opacity }}
                        animate={{ x: edge.x, y: edge.y, rotate: edge.rotate ?? 0, opacity: 0 }}
                        transition={{ duration: 0.28, ease: 'easeOut' }}
                        className="athlete-card-back-bg athlete-card-rim athlete-card-back athlete-card-back-stack-shadow absolute inset-0 rounded-2xl"
                      />
                    ))}
                </div>
              )}
              {players.map((player, idx) => {
                const code = getNormalizedCode(player)
                const stackPos = (idx - safeActiveIndex + players.length) % players.length
                const isTop = stackPos === 0
                const pose = getPhonePose(stackPos, dismissDir)
                const startPose = getStackStartPose(stackPos)
                const dealStep = Math.min(stackPos, 2)

                return (
                  <motion.div
                    key={`${dealNonce}-${player.id}`}
                    initial={isDealingPhase ? startPose : false}
                    drag={isTop && canBrowse && openCode === null ? 'x' : false}
                    dragDirectionLock
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={0.85}
                    onDragStart={() => setIsDragging(true)}
                    onDragEnd={handleMobileDragEnd}
                    style={{
                      x: isTop ? mobileDragX : undefined,
                      rotate: isTop && dismissDir === 0 ? mobileDragRotate : undefined,
                      zIndex: pose.zIndex,
                      pointerEvents: isTop && isOpenPhase ? 'auto' : 'none'
                    }}
                    animate={{ x: pose.x, y: pose.y, rotate: pose.rotate, scale: pose.scale, opacity: pose.opacity }}
                    transition={
                      isTop && dismissDir !== 0
                        ? { duration: 0.18, ease: 'easeOut' }
                        : {
                            type: 'spring',
                            stiffness: 270,
                            damping: 25,
                            mass: 0.85,
                            delay: isDealingPhase ? dealStep * 0.1 : 0
                          }
                    }
                    className="absolute w-[236px] touch-pan-y"
                  >
                    <div
                      className={breatheActive && isTop ? 'athlete-card-breathe' : 'athlete-card-breathe athlete-card-breathe-paused'}
                      style={{ '--breathe-delay': `${idx * 0.55}s` } as React.CSSProperties}
                    >
                      <AthleteCard
                        player={player}
                        isCenter={isTop}
                        isFaceUp
                        initialFaceUp={isOpenPhase}
                        interactive={isOpenPhase}
                        isOpen={isTop && openCode === code}
                        sheenTrigger={isTop ? sheenCounter : 0}
                        enableHoverTilt={false}
                        reducedMotion={false}
                        flipDelay={0.12 + dealStep * 0.12}
                        tabIndex={isTop ? 0 : -1}
                        buttonRef={(el) => { cardButtonRefs.current[idx] = el }}
                        onSelect={() => handleCardSelect(idx, code)}
                        onCloseDetails={() => setOpenCode(null)}
                      />
                    </div>
                  </motion.div>
                )
              })}
            </div>
          ) : (
            <motion.div
              key={`fan-${dealNonce}`}
              drag={canBrowse && openCode === null ? 'x' : false}
              dragDirectionLock
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.14}
              onDragStart={() => setIsDragging(true)}
              onDragEnd={handleDesktopDragEnd}
              className={`relative ${
                isHeroCentered
                  ? 'home-loop-deck-stage'
                  : 'h-[364px] md:h-[388px] lg:h-[408px]'
              } flex items-center justify-center overflow-visible touch-pan-y`}
            >
              {isDealingPhase && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute ${
                    isHeroCentered ? 'home-loop-deck-card' : 'w-[214px] md:w-[228px] lg:w-[240px]'
                  } aspect-[5/7]`}
                  style={{ zIndex: 0, transform: `translateX(${dealOffsetX}px)` }}
                >
                  {CLOSED_STACK_ALL_EDGES.slice()
                    .reverse()
                    .map((edge, idx) => (
                      <motion.div
                        key={idx}
                        initial={{ x: edge.x, y: edge.y, rotate: edge.rotate ?? 0, opacity: edge.opacity }}
                        animate={{ x: edge.x, y: edge.y, rotate: edge.rotate ?? 0, opacity: 0 }}
                        transition={{ duration: 0.28, ease: 'easeOut' }}
                        className="athlete-card-back-bg athlete-card-rim athlete-card-back athlete-card-back-stack-shadow absolute inset-0 rounded-2xl"
                      />
                    ))}
                </div>
              )}
              {players.map((player, idx) => {
                const code = getNormalizedCode(player)
                const rel = getRelativeFanOffset(idx, safeActiveIndex, players.length)
                const isCenter = rel === 0
                const isHiddenOuter = isCompactLoopFan && Math.abs(rel) > 2
                const pose = isCompactLoopFan ? getLoopPhoneFanPose(rel) : getFanPose(rel, fanSpacing)
                const startPose = getStackStartPose(idx)
                const dealStep = Math.max(0, rel - minRelOffset)

                return (
                  <motion.div
                    key={`${dealNonce}-${player.id}`}
                    aria-hidden={isHiddenOuter || undefined}
                    initial={isDealingPhase ? { ...startPose, x: startPose.x + dealOffsetX } : false}
                    animate={{ x: pose.x, y: pose.y, rotate: pose.rotate, scale: pose.scale, opacity: pose.opacity }}
                    transition={{
                      type: 'spring',
                      stiffness: 260,
                      damping: 25,
                      mass: 0.85,
                      delay: isDealingPhase ? dealStep * 0.1 : 0
                    }}
                    style={{
                      zIndex: pose.zIndex,
                      pointerEvents: isOpenPhase && !isHiddenOuter ? 'auto' : 'none'
                    }}
                    className={`absolute ${
                      isHeroCentered ? 'home-loop-deck-card' : 'w-[214px] md:w-[228px] lg:w-[240px]'
                    }`}
                  >
                    <div
                      className={breatheActive ? 'athlete-card-breathe' : 'athlete-card-breathe athlete-card-breathe-paused'}
                      style={{ '--breathe-delay': `${idx * 0.55}s` } as React.CSSProperties}
                    >
                      <AthleteCard
                        player={player}
                        isCenter={isCenter}
                        isFaceUp
                        initialFaceUp={isOpenPhase}
                        interactive={isOpenPhase && !isHiddenOuter}
                        isOpen={isCenter && openCode === code}
                        sheenTrigger={isCenter ? sheenCounter : 0}
                        enableHoverTilt={hasFinePointer && isCenter && isOpenPhase && openCode === null && !isDragging}
                        reducedMotion={false}
                        flipDelay={0.16 + dealStep * 0.12}
                        buttonRef={(el) => { cardButtonRefs.current[idx] = el }}
                        onSelect={() => handleCardSelect(idx, code)}
                        onCloseDetails={() => setOpenCode(null)}
                      />
                    </div>
                  </motion.div>
                )
              })}
            </motion.div>
          )}

          {/* Fixed-height control bar slot to avoid layout shift between closed and open */}
          <div
            className={`${
              isHeroCentered
                ? 'home-loop-deck-controls flex items-center'
                : `${DECK_CONTROLS_ROW_BASE_CLASS} min-h-[44px]`
            } ${variant === 'hero' && !centered ? 'justify-end' : 'justify-center'}`}
          >
            {deckPhase === 'closed' && variant !== 'hero' && (
              <button
                type="button"
                onClick={handleDrawDeck}
                className="md:hidden min-h-[44px] px-5 rounded-full bg-accent text-on-accent font-semibold text-sm inline-flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
              >
                Draw a card
                <span aria-hidden="true" className="opacity-70 font-normal">· {deckCountLabel}</span>
              </button>
            )}
            {canBrowse && (
              <>
                <button
                  type="button"
                  onClick={() => handleStep(-1)}
                  aria-label="Previous athlete"
                  className={`glass-pill ${
                    isHeroCentered ? 'home-loop-deck-ctrl-btn' : 'w-11 h-11'
                  } rounded-full active:scale-[0.96] transition-[background-color,color,transform] duration-150 motion-reduce:transition-none flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright cursor-pointer shrink-0`}
                >
                  <ArrowLeft size={16} weight="bold" aria-hidden="true" className={isHeroCentered ? 'home-loop-ctrl-icon' : undefined} />
                </button>

                <div className="flex items-center gap-2" role="group" aria-label="Choose athlete card">
                  {players.map((player, idx) => {
                    const isActive = idx === safeActiveIndex
                    return (
                      <button
                        key={player.id}
                        type="button"
                        onClick={() => focusCard(idx)}
                        aria-label={`Show ${player.name}`}
                        aria-current={isActive ? 'true' : undefined}
                        className="hit-44 relative p-1 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright rounded-full cursor-pointer"
                      >
                        <span
                          aria-hidden="true"
                          className={`block w-1.5 h-1.5 rounded-full transition-[transform,opacity] duration-200 motion-reduce:transition-none ${
                            isActive
                              ? 'bg-accent-bright scale-125 opacity-100'
                              : 'bg-muted scale-90 opacity-45 hover:opacity-75'
                          }`}
                        />
                      </button>
                    )
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => handleStep(1)}
                  aria-label="Next athlete"
                  className={`glass-pill ${
                    isHeroCentered ? 'home-loop-deck-ctrl-btn' : 'w-11 h-11'
                  } rounded-full active:scale-[0.96] transition-[background-color,color,transform] duration-150 motion-reduce:transition-none flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright cursor-pointer shrink-0`}
                >
                  <ArrowRight size={16} weight="bold" aria-hidden="true" className={isHeroCentered ? 'home-loop-ctrl-icon' : undefined} />
                </button>
              </>
            )}
            {variant === 'hero' && status === 'ready' && players.length > 0 && (
              <button
                type="button"
                onClick={() => void handleShuffle()}
                disabled={isShuffling || isDealingPhase}
                aria-label="Shuffle athletes"
                aria-busy={isShuffling || undefined}
                className={`glass-pill ${
                  isHeroCentered ? 'home-loop-deck-ctrl-btn' : 'w-11 h-11'
                } rounded-full active:scale-[0.96] transition-[background-color,color,transform,opacity] duration-150 motion-reduce:transition-none flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0`}
              >
                <Shuffle
                  size={16}
                  weight="bold"
                  aria-hidden="true"
                  className={`${isHeroCentered ? 'home-loop-ctrl-icon ' : ''}${
                    isShuffling ? 'animate-spin motion-reduce:animate-none' : ''
                  }`.trim() || undefined}
                />
              </button>
            )}
          </div>
        </div>
      )}
    </>
  )

  if (variant === 'hero') {
    return (
      <div
        ref={sectionRef as React.RefObject<HTMLDivElement>}
        id="athlete-deck-hero"
        className={isHeroCentered ? 'w-full mx-auto' : HERO_DECK_WRAPPER_CLASS}
      >
        {bodyNode}
      </div>
    )
  }

  return (
    <section
      ref={sectionRef}
      id="athlete-deck-section"
      aria-labelledby="athlete-deck-heading"
      className="w-full max-w-7xl mx-auto px-6 md:px-16 lg:px-24 pb-16 md:pb-24"
    >
      {headerNode}
      {bodyNode}
    </section>
  )
}
