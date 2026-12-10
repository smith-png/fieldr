import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { WarningCircle } from '@phosphor-icons/react'
import { CreditAvatar } from '../credits/CreditsSection'
import FooterMark from '../layout/FooterMark'
import { getCreditsPeople } from '../../lib/data/credits'
import { logError } from '../../lib/logger'
import { hasDataChanged, publicCache } from '../../lib/publicCache'
import { groupCredits } from '../../lib/creditsGroups'
import type { CreditPerson } from '../../types'

export interface CreditsSceneProps {
  seasonName?: string | null
  /** When true the roll is skipped and the final list shows straight away. */
  skipRoll?: boolean
}

const HOLD_START_MS = 3000
const HOLD_END_MS = 4000
const CROSSFADE_DURATION_S = 0.6
const FINAL_ROW_STAGGER_S = 0.06
const FINAL_ROW_STAGGER_CAP_S = 1.5
const BASE_SPEED_PX_PER_SEC_AT_1080 = 56
const PHOTO_DECODE_TIMEOUT_MS = 6000
const ERROR_RETRY_DELAY_MS = 5000
const MEASURE_DELTA_THRESHOLD_PX = 1.5

type LoadStatus = 'loading' | 'ready' | 'error'
type ScenePhase = 'measuring' | 'roll' | 'final'

interface MeasuredRollGeometry {
  viewportH: number
  openTop: number
  openH: number
  peopleH: number
  closeTop: number
  closeH: number
  fitsOneScreen: boolean
}

interface FinalListDensity {
  stackRole: boolean
  outerGapClass: string
  groupsGapClass: string
  groupInnerGapClass: string
  gridGapClass: string
  kickerClass: string
  titleClass: string
  seasonClass: string
  groupHeadingClass: string
  nameClass: string
  roleClass: string
  rowGapClass: string
  truncateText: boolean
  avatarClass: string
}

function getFinalListDensity(totalGridRows: number): FinalListDensity {
  if (totalGridRows <= 4) {
    return {
      stackRole: true,
      outerGapClass: 'gap-[clamp(1.25rem,4vh,3.75rem)]',
      groupsGapClass: 'gap-[clamp(1.25rem,4vh,3.5rem)]',
      groupInnerGapClass: 'gap-[clamp(0.85rem,2.4vh,2.25rem)]',
      gridGapClass: 'gap-x-[clamp(1.5rem,4vw,4.5rem)] gap-y-[clamp(0.9rem,2.8vh,2.5rem)]',
      kickerClass: 'text-[clamp(0.75rem,1.4vh,1.75rem)]',
      titleClass: 'text-[clamp(1.75rem,5.2vh,5.5rem)]',
      seasonClass: 'text-[clamp(0.75rem,1.5vh,1.75rem)]',
      groupHeadingClass: 'text-[clamp(0.75rem,1.45vh,1.75rem)]',
      nameClass: 'text-[clamp(1.15rem,4vh,4.25rem)]',
      roleClass: 'text-[clamp(0.8rem,1.9vh,2rem)]',
      rowGapClass: 'gap-[0.4vh]',
      truncateText: false,
      avatarClass: 'w-[8vh] h-[8vh]'
    }
  }

  if (totalGridRows <= 6) {
    return {
      stackRole: true,
      outerGapClass: 'gap-[clamp(1rem,3.2vh,3rem)]',
      groupsGapClass: 'gap-[clamp(1rem,3vh,2.75rem)]',
      groupInnerGapClass: 'gap-[clamp(0.7rem,1.9vh,1.75rem)]',
      gridGapClass: 'gap-x-[clamp(1.25rem,3.5vw,4rem)] gap-y-[clamp(0.7rem,2.1vh,2rem)]',
      kickerClass: 'text-[clamp(0.7rem,1.3vh,1.5rem)]',
      titleClass: 'text-[clamp(1.5rem,4.4vh,4.75rem)]',
      seasonClass: 'text-[clamp(0.7rem,1.35vh,1.5rem)]',
      groupHeadingClass: 'text-[clamp(0.7rem,1.35vh,1.5rem)]',
      nameClass: 'text-[clamp(1rem,3.2vh,3.5rem)]',
      roleClass: 'text-[clamp(0.75rem,1.65vh,1.7rem)]',
      rowGapClass: 'gap-[0.3vh]',
      truncateText: false,
      avatarClass: 'w-[6.5vh] h-[6.5vh]'
    }
  }

  if (totalGridRows <= 9) {
    return {
      stackRole: true,
      outerGapClass: 'gap-[clamp(0.85rem,2.5vh,2.25rem)]',
      groupsGapClass: 'gap-[clamp(0.85rem,2.4vh,2.25rem)]',
      groupInnerGapClass: 'gap-[clamp(0.55rem,1.5vh,1.4rem)]',
      gridGapClass: 'gap-x-[clamp(1rem,3vw,3.5rem)] gap-y-[clamp(0.5rem,1.5vh,1.4rem)]',
      kickerClass: 'text-[clamp(0.65rem,1.2vh,1.35rem)]',
      titleClass: 'text-[clamp(1.35rem,3.8vh,4rem)]',
      seasonClass: 'text-[clamp(0.65rem,1.25vh,1.35rem)]',
      groupHeadingClass: 'text-[clamp(0.65rem,1.25vh,1.35rem)]',
      nameClass: 'text-[clamp(0.9rem,2.5vh,2.75rem)]',
      roleClass: 'text-[clamp(0.7rem,1.4vh,1.45rem)]',
      rowGapClass: 'gap-[0.25vh]',
      truncateText: true,
      avatarClass: 'w-[5.5vh] h-[5.5vh]'
    }
  }

  if (totalGridRows <= 13) {
    return {
      stackRole: true,
      outerGapClass: 'gap-[clamp(0.65rem,2vh,1.75rem)]',
      groupsGapClass: 'gap-[clamp(0.65rem,1.9vh,1.75rem)]',
      groupInnerGapClass: 'gap-[clamp(0.45rem,1.2vh,1.1rem)]',
      gridGapClass: 'gap-x-[clamp(0.85rem,2.6vw,3rem)] gap-y-[clamp(0.35rem,1.1vh,1rem)]',
      kickerClass: 'text-[clamp(0.6rem,1.1vh,1.2rem)]',
      titleClass: 'text-[clamp(1.2rem,3.2vh,3.4rem)]',
      seasonClass: 'text-[clamp(0.6rem,1.15vh,1.2rem)]',
      groupHeadingClass: 'text-[clamp(0.6rem,1.15vh,1.2rem)]',
      nameClass: 'text-[clamp(0.8rem,1.95vh,2.15rem)]',
      roleClass: 'text-[clamp(0.65rem,1.2vh,1.25rem)]',
      rowGapClass: 'gap-[0.15vh]',
      truncateText: true,
      avatarClass: 'w-[4.6vh] h-[4.6vh]'
    }
  }

  return {
    stackRole: false,
    outerGapClass: 'gap-[clamp(0.5rem,1.6vh,1.4rem)]',
    groupsGapClass: 'gap-[clamp(0.5rem,1.5vh,1.35rem)]',
    groupInnerGapClass: 'gap-[clamp(0.35rem,1vh,0.9rem)]',
    gridGapClass: 'gap-x-[clamp(0.75rem,2.4vw,2.75rem)] gap-y-[clamp(0.25rem,0.75vh,0.75rem)]',
    kickerClass: 'text-[clamp(0.6rem,1.05vh,1.1rem)]',
    titleClass: 'text-[clamp(1.1rem,2.8vh,3rem)]',
    seasonClass: 'text-[clamp(0.6rem,1.05vh,1.1rem)]',
    groupHeadingClass: 'text-[clamp(0.6rem,1.05vh,1.1rem)]',
    nameClass: 'text-[clamp(0.72rem,1.65vh,1.8rem)]',
    roleClass: 'text-[clamp(0.62rem,1.15vh,1.2rem)]',
    rowGapClass: 'gap-x-2',
    truncateText: true,
    avatarClass: 'w-[3.8vh] h-[3.8vh]'
  }
}

function sortCreditGroup(items: CreditPerson[]): CreditPerson[] {
  return [...items].sort((a, b) => {
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order
    return (a.created_at || '').localeCompare(b.created_at || '')
  })
}

function preloadAndDecodePhoto(url: string): Promise<{ url: string; ok: boolean; img?: HTMLImageElement }> {
  return new Promise((resolve) => {
    let settled = false
    const finish = (ok: boolean, img?: HTMLImageElement) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({ url, ok, img })
    }

    const timer = setTimeout(() => finish(false), PHOTO_DECODE_TIMEOUT_MS)

    const img = new Image()
    img.referrerPolicy = 'no-referrer'
    img.decoding = 'async'

    img.onload = () => {
      if (typeof img.decode === 'function') {
        img
          .decode()
          .then(() => finish(true, img))
          .catch(() => finish(true, img))
      } else {
        finish(true, img)
      }
    }

    img.onerror = () => finish(false)
    img.src = url
  })
}


export const CreditsScene: React.FC<CreditsSceneProps> = ({ seasonName, skipRoll = false }) => {
  const shouldReduceMotion = Boolean(useReducedMotion())
  const trimmedSeasonName = (seasonName ?? '').trim()

  const [people, setPeople] = useState<CreditPerson[]>(() =>
    publicCache.creditsPeople.loaded ? publicCache.creditsPeople.value : []
  )
  const [status, setStatus] = useState<LoadStatus>(() =>
    publicCache.creditsPeople.loaded ? 'ready' : 'loading'
  )
  const [photosReady, setPhotosReady] = useState(false)
  const [failedPhotoUrls, setFailedPhotoUrls] = useState<Set<string>>(() => new Set())
  const [fontsReady, setFontsReady] = useState<boolean>(
    () => typeof document === 'undefined' || !document.fonts
  )

  const preloadedImagesRef = useRef<HTMLImageElement[]>([])

  // 1. Fetch credits on mount with publicCache hydration and single 5s retry on error
  useEffect(() => {
    let cancelled = false
    let retryTimer: ReturnType<typeof setTimeout> | null = null

    const applyRows = (rows: CreditPerson[]) => {
      const prev = publicCache.creditsPeople.value
      const wasLoaded = publicCache.creditsPeople.loaded
      const changed = !wasLoaded || hasDataChanged(prev, rows)
      publicCache.creditsPeople = { loaded: true, value: rows }
      if (!cancelled) {
        if (changed) {
          setPeople(rows)
        }
        setStatus('ready')
      }
    }

    const load = (isRetry: boolean) => {
      getCreditsPeople()
        .then((rows) => {
          applyRows(rows)
        })
        .catch((err) => {
          logError(
            isRetry ? 'Projector credits retry failed:' : 'Failed to load projector credits:',
            err
          )
          if (cancelled) return
          if (!publicCache.creditsPeople.loaded) {
            setStatus('error')
            if (!isRetry) {
              retryTimer = setTimeout(() => {
                retryTimer = null
                if (!cancelled) {
                  load(true)
                }
              }, ERROR_RETRY_DELAY_MS)
            }
          }
        })
    }

    load(false)

    return () => {
      cancelled = true
      if (retryTimer !== null) {
        clearTimeout(retryTimer)
      }
    }
  }, [])

  // 2. Wait for document.fonts.ready before measuring
  useEffect(() => {
    if (typeof document === 'undefined' || !document.fonts) {
      setFontsReady(true)
      return
    }
    let cancelled = false
    document.fonts.ready
      .then(() => {
        if (!cancelled) setFontsReady(true)
      })
      .catch(() => {
        if (!cancelled) setFontsReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const groups = useMemo(() => groupCredits(people), [people])
  const corePeople = useMemo(() => sortCreditGroup(groups.core), [groups])
  const organizers = useMemo(() => sortCreditGroup(groups.organizers), [groups])
  const contributors = useMemo(() => sortCreditGroup(groups.contributors), [groups])
  const totalPeople = corePeople.length + organizers.length + contributors.length

  const photoUrlsKey = useMemo(() => {
    const urls = new Set<string>()
    for (const p of people) {
      const trimmed = p.photo_url?.trim()
      if (trimmed) urls.add(trimmed)
    }
    return Array.from(urls).sort().join('\n')
  }, [people])

  // 3. Preload and decode all photos before starting the roll
  useEffect(() => {
    if (status !== 'ready') return

    const urls = photoUrlsKey ? photoUrlsKey.split('\n').filter(Boolean) : []
    if (urls.length === 0) {
      preloadedImagesRef.current = []
      setFailedPhotoUrls(new Set())
      setPhotosReady(true)
      return
    }

    let cancelled = false
    setPhotosReady(false)

    Promise.all(urls.map((url) => preloadAndDecodePhoto(url))).then((results) => {
      if (cancelled) return
      const kept: HTMLImageElement[] = []
      const failed = new Set<string>()
      for (const r of results) {
        if (r.ok && r.img) {
          kept.push(r.img)
        } else if (!r.ok) {
          failed.add(r.url)
        }
      }
      preloadedImagesRef.current = kept
      setFailedPhotoUrls(failed)
      setPhotosReady(true)
    })

    return () => {
      cancelled = true
    }
  }, [status, photoUrlsKey])

  // Viewport height tracking for scaling the Fieldr F tile cleanly across 768p..4K
  const [viewportHeight, setViewportHeight] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 1080
  )

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const trackRef = useRef<HTMLDivElement | null>(null)
  const openingRef = useRef<HTMLDivElement | null>(null)
  const peopleRef = useRef<HTMLDivElement | null>(null)
  const closingRef = useRef<HTMLDivElement | null>(null)
  const animationRef = useRef<Animation | null>(null)
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastGeometryRef = useRef<MeasuredRollGeometry | null>(null)
  const hasEnteredFinalRef = useRef(shouldReduceMotion || skipRoll)

  const [phase, setPhase] = useState<ScenePhase>(() =>
    shouldReduceMotion || skipRoll ? 'final' : 'measuring'
  )
  const [rollReady, setRollReady] = useState(false)

  const isContentReady =
    status === 'ready' && totalPeople > 0 && fontsReady && (shouldReduceMotion || photosReady)

  const cancelRollAnimation = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      clearTimeout(fallbackTimerRef.current)
      fallbackTimerRef.current = null
    }
    const anim = animationRef.current
    animationRef.current = null
    if (anim) {
      anim.onfinish = null
      try {
        anim.cancel()
      } catch {
        // Ignore already cancelled animation
      }
    }
  }, [])

  const enterFinalList = useCallback(() => {
    hasEnteredFinalRef.current = true
    setPhase('final')
  }, [])

  // Admin pressed "Skip rolling": stop the animation and show the list at once
  useEffect(() => {
    if (!skipRoll || hasEnteredFinalRef.current) return
    cancelRollAnimation()
    setRollReady(false)
    enterFinalList()
  }, [skipRoll, cancelRollAnimation, enterFinalList])

  const startRollAnimation = useCallback(
    (startY: number, endY: number, viewportH: number) => {
      const trackEl = trackRef.current
      if (!trackEl || hasEnteredFinalRef.current) return

      cancelRollAnimation()

      const travelPx = Math.max(0, startY - endY)
      const speedPxPerSec = Math.max(24, BASE_SPEED_PX_PER_SEC_AT_1080 * (viewportH / 1080))
      const rollDurationMs = Math.max(1000, (travelPx / speedPxPerSec) * 1000)

      if (typeof trackEl.animate !== 'function') {
        trackEl.style.transform = `translate3d(0, ${startY}px, 0)`
        trackEl.style.opacity = '1'
        setRollReady(true)
        fallbackTimerRef.current = setTimeout(() => {
          fallbackTimerRef.current = null
          enterFinalList()
        }, HOLD_START_MS)
        return
      }

      const totalDurationMs = HOLD_START_MS + rollDurationMs + HOLD_END_MS
      const tHoldStartEnd = HOLD_START_MS / totalDurationMs
      const tRollEnd = (HOLD_START_MS + rollDurationMs) / totalDurationMs

      const anim = trackEl.animate(
        [
          {
            transform: `translate3d(0, ${startY}px, 0)`,
            offset: 0,
            easing: 'linear'
          },
          {
            transform: `translate3d(0, ${startY}px, 0)`,
            offset: tHoldStartEnd,
            easing: 'linear'
          },
          {
            transform: `translate3d(0, ${endY}px, 0)`,
            offset: tRollEnd,
            easing: 'linear'
          },
          {
            transform: `translate3d(0, ${endY}px, 0)`,
            offset: 1
          }
        ],
        {
          duration: totalDurationMs,
          iterations: 1,
          fill: 'forwards'
        }
      )

      animationRef.current = anim
      anim.onfinish = () => {
        if (animationRef.current !== anim) return
        animationRef.current = null
        anim.onfinish = null
        if (trackRef.current) {
          trackRef.current.style.transform = `translate3d(0, ${endY}px, 0)`
        }
        try {
          anim.cancel()
        } catch {
          // Ignore already cancelled animation
        }
        enterFinalList()
      }

      if (typeof document !== 'undefined' && document.hidden) {
        anim.pause()
      }

      setRollReady(true)
    },
    [cancelRollAnimation, enterFinalList]
  )

  const measureAndSyncRoll = useCallback(
    (forceRestart = false) => {
      if (!isContentReady || shouldReduceMotion || hasEnteredFinalRef.current || phase === 'final') {
        return
      }
      const viewportEl = viewportRef.current
      const openingEl = openingRef.current
      const peopleEl = peopleRef.current
      const closingEl = closingRef.current
      if (!viewportEl || !openingEl || !peopleEl || !closingEl) return

      const viewportH = viewportEl.clientHeight
      if (viewportH <= 0) return

      setViewportHeight((prev) => (Math.abs(prev - viewportH) > 1 ? viewportH : prev))

      const openH = openingEl.offsetHeight
      const peopleH = peopleEl.offsetHeight
      const closingH = closingEl.offsetHeight
      // Natural static height with compact gaps (4vh x 2) + top/bottom breathing room (4vh)
      const naturalStaticH = openH + peopleH + closingH + viewportH * 0.12
      const fitsOneScreen = naturalStaticH <= viewportH * 0.92

      if (fitsOneScreen) {
        cancelRollAnimation()
        lastGeometryRef.current = {
          viewportH,
          openTop: openingEl.offsetTop,
          openH,
          peopleH,
          closeTop: closingEl.offsetTop,
          closeH: closingH,
          fitsOneScreen: true
        }
        setRollReady(false)
        enterFinalList()
        return
      }

      if (phase !== 'roll') {
        setRollReady(false)
        setPhase('roll')
        return
      }

      const openTop = openingEl.offsetTop
      const closeTop = closingEl.offsetTop
      const prev = lastGeometryRef.current

      const changed =
        forceRestart ||
        !prev ||
        prev.fitsOneScreen ||
        Math.abs(prev.viewportH - viewportH) > MEASURE_DELTA_THRESHOLD_PX ||
        Math.abs(prev.openTop - openTop) > MEASURE_DELTA_THRESHOLD_PX ||
        Math.abs(prev.openH - openH) > MEASURE_DELTA_THRESHOLD_PX ||
        Math.abs(prev.peopleH - peopleH) > MEASURE_DELTA_THRESHOLD_PX ||
        Math.abs(prev.closeTop - closeTop) > MEASURE_DELTA_THRESHOLD_PX ||
        Math.abs(prev.closeH - closingH) > MEASURE_DELTA_THRESHOLD_PX

      if (!changed && animationRef.current) {
        return
      }

      lastGeometryRef.current = {
        viewportH,
        openTop,
        openH,
        peopleH,
        closeTop,
        closeH: closingH,
        fitsOneScreen: false
      }

      const openCenter = openTop + openH / 2
      const closeCenter = closeTop + closingH / 2
      const startY = viewportH / 2 - openCenter
      const endY = viewportH / 2 - closeCenter

      startRollAnimation(startY, endY, viewportH)
    },
    [cancelRollAnimation, enterFinalList, isContentReady, phase, shouldReduceMotion, startRollAnimation]
  )

  const prevContentRef = useRef<{
    corePeople: CreditPerson[]
    organizers: CreditPerson[]
    contributors: CreditPerson[]
    trimmedSeasonName: string
  } | null>(null)

  // Handle reduced motion or pre-final data updates without ever restarting after entering final list
  useEffect(() => {
    if (shouldReduceMotion) {
      cancelRollAnimation()
      lastGeometryRef.current = null
      setRollReady(false)
      enterFinalList()
      return
    }
    if (hasEnteredFinalRef.current) {
      return
    }
    if (!isContentReady) {
      prevContentRef.current = null
      cancelRollAnimation()
      lastGeometryRef.current = null
      setRollReady(false)
      setPhase('measuring')
      return
    }

    const prev = prevContentRef.current
    prevContentRef.current = { corePeople, organizers, contributors, trimmedSeasonName }

    if (
      prev &&
      (prev.corePeople !== corePeople ||
        prev.organizers !== organizers ||
        prev.contributors !== contributors ||
        prev.trimmedSeasonName !== trimmedSeasonName)
    ) {
      cancelRollAnimation()
      lastGeometryRef.current = null
      setRollReady(false)
      setPhase('measuring')
    }
  }, [
    isContentReady,
    shouldReduceMotion,
    corePeople,
    organizers,
    contributors,
    trimmedSeasonName,
    cancelRollAnimation,
    enterFinalList
  ])

  // Measure before paint whenever phase transitions or content becomes ready
  useLayoutEffect(() => {
    if (!isContentReady || shouldReduceMotion || hasEnteredFinalRef.current || phase === 'final') {
      return
    }
    measureAndSyncRoll(false)
  }, [isContentReady, shouldReduceMotion, phase, measureAndSyncRoll])

  // Observe viewport & content resizes + window resize + fullscreenchange while measuring or rolling
  useEffect(() => {
    if (!isContentReady || shouldReduceMotion || phase === 'final') return

    let rafId: number | null = null
    const scheduleMeasure = () => {
      if (rafId !== null) cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        rafId = null
        measureAndSyncRoll(false)
      })
    }

    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleMeasure)
      if (viewportRef.current) ro.observe(viewportRef.current)
      if (openingRef.current) ro.observe(openingRef.current)
      if (peopleRef.current) ro.observe(peopleRef.current)
      if (closingRef.current) ro.observe(closingRef.current)
    }

    window.addEventListener('resize', scheduleMeasure)
    document.addEventListener('fullscreenchange', scheduleMeasure)

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId)
      ro?.disconnect()
      window.removeEventListener('resize', scheduleMeasure)
      document.removeEventListener('fullscreenchange', scheduleMeasure)
    }
  }, [isContentReady, shouldReduceMotion, phase, measureAndSyncRoll])

  // Pause / resume GPU roll animation when tab visibility changes
  useEffect(() => {
    const onVisibilityChange = () => {
      const anim = animationRef.current
      if (!anim) return
      if (document.hidden) {
        anim.pause()
      } else {
        anim.play()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

  // Cleanup animation and timers on unmount
  useEffect(() => {
    return () => {
      cancelRollAnimation()
    }
  }, [cancelRollAnimation])

  // Track viewport height for F tile sizing when not actively measuring the roll
  useEffect(() => {
    if (!shouldReduceMotion && phase !== 'final') return
    const updateH = () => {
      if (typeof window !== 'undefined') {
        setViewportHeight(window.innerHeight)
      }
    }
    updateH()
    window.addEventListener('resize', updateH)
    document.addEventListener('fullscreenchange', updateH)
    return () => {
      window.removeEventListener('resize', updateH)
      document.removeEventListener('fullscreenchange', updateH)
    }
  }, [shouldReduceMotion, phase])

  const tileSize = Math.round(Math.min(108, Math.max(46, viewportHeight * 0.062)))

  const getSafePhotoUrl = (raw?: string | null): string | null => {
    const trimmed = raw?.trim() || ''
    if (!trimmed) return null
    if (failedPhotoUrls.has(trimmed)) return null
    return trimmed
  }

  // Loading state (initial fetch or photo decode)
  if (
    status === 'loading' ||
    (status === 'ready' && totalPeople > 0 && (!fontsReady || (!shouldReduceMotion && !photosReady)))
  ) {
    return (
      <section
        aria-label="Credits"
        className="w-full h-full flex flex-col items-center justify-center px-6 text-center"
      >
        <div className="flex flex-col items-center gap-5 opacity-45">
          <FooterMark size={tileSize} eggEnabled={false} staticOnly={true} />
          <p className="font-mono uppercase tracking-[0.26em] text-muted text-[clamp(0.95rem,1.1vw,2.4rem)]">
            Preparing credits
          </p>
        </div>
      </section>
    )
  }

  // Error state (after initial failure; one retry runs automatically after 5s)
  if (status === 'error') {
    return (
      <section
        aria-label="Credits"
        className="w-full h-full flex flex-col items-center justify-center px-6 text-center"
      >
        <div className="flex flex-col items-center gap-4 max-w-2xl">
          <WarningCircle size={40} weight="regular" className="text-muted" aria-hidden="true" />
          <p className="font-syne font-bold text-text text-[clamp(1.5rem,2.4vw,3.5rem)] tracking-tight">
            Unable to load credits right now
          </p>
          <p className="font-sans text-muted text-[clamp(1rem,1.2vw,2.2rem)]">
            Please check the connection or try switching scenes again.
          </p>
        </div>
      </section>
    )
  }

  // Empty state
  if (totalPeople === 0) {
    return (
      <section
        aria-label="Credits"
        className="w-full h-full flex flex-col items-center justify-center px-6 text-center"
      >
        <div className="flex flex-col items-center gap-5">
          <FooterMark size={tileSize} eggEnabled={false} staticOnly={true} />
          <p className="font-syne font-bold text-text text-[clamp(1.6rem,2.8vw,4rem)] tracking-tight">
            No credits added yet
          </p>
        </div>
      </section>
    )
  }

  const coreRollCols = Math.max(1, Math.min(3, corePeople.length))
  const coreRollMaxWidth =
    coreRollCols === 1 ? 'min(86vw, 40rem)' : coreRollCols === 2 ? 'min(90vw, 64rem)' : 'min(92vw, 96rem)'
  const showCoreDescriptions = corePeople.length <= 6

  const openingBlock = (
    <header className="flex flex-col items-center text-center gap-[clamp(0.65rem,1.6vh,2.25rem)] px-4 max-w-[min(90vw,78rem)] mx-auto">
      <FooterMark size={tileSize} eggEnabled={false} staticOnly={true} />
      <p className="font-mono font-medium uppercase tracking-[0.28em] text-accent-bright text-[clamp(0.95rem,1.15vw,2.5rem)] leading-tight">
        THE PEOPLE BEHIND
      </p>
      <h1 className="font-syne font-extrabold text-text tracking-tight leading-[0.98] text-[clamp(2.75rem,6.5vw,9.5rem)] [text-wrap:balance]">
        Credits
      </h1>
      {trimmedSeasonName && (
        <p className="font-mono uppercase tracking-[0.18em] text-muted text-[clamp(0.95rem,1.2vw,2.6rem)] leading-snug break-words [overflow-wrap:anywhere]">
          {trimmedSeasonName}
        </p>
      )}
    </header>
  )

  const closingBlock = (
    <footer className="flex flex-col items-center text-center gap-[clamp(0.75rem,1.8vh,2.25rem)] px-4">
      <div className="font-syne font-extrabold syne-display tracking-tight text-text leading-none text-[clamp(2.25rem,4.5vw,7rem)]">
        Fieldr
      </div>
      <p className="font-mono uppercase tracking-[0.3em] text-accent-bright text-[clamp(0.95rem,1.2vw,2.5rem)] leading-tight">
        Draft. Bid. Win.
      </p>
      <div aria-hidden="true" className="w-[clamp(72px,10vw,220px)] h-px bg-border mt-1" />
    </footer>
  )

  const isRollMode = phase === 'roll'
  const showFinalList = shouldReduceMotion || phase === 'final'

  // Final list columns: core team 2 per row, organizers 3 per row, contributors 4 per row (everyone has a photo)
  const coreColumns = corePeople.length > 0 ? Math.min(2, corePeople.length) : 1
  const organizerColumns = organizers.length > 0 ? Math.min(3, organizers.length) : 1
  const contribColumns = contributors.length > 0 ? Math.min(4, contributors.length) : 1
  const maxColumns = Math.max(
    corePeople.length > 0 ? coreColumns : 1,
    organizers.length > 0 ? organizerColumns : 1,
    contributors.length > 0 ? contribColumns : 1
  )
  const totalGridRows =
    (corePeople.length > 0 ? Math.ceil(corePeople.length / coreColumns) : 0) +
    (organizers.length > 0 ? Math.ceil(organizers.length / organizerColumns) : 0) +
    (contributors.length > 0 ? Math.ceil(contributors.length / contribColumns) : 0)
  const density = getFinalListDensity(totalGridRows)
  const rowStaggerStepS =
    totalPeople > 1
      ? Math.min(FINAL_ROW_STAGGER_S, FINAL_ROW_STAGGER_CAP_S / (totalPeople - 1))
      : 0

  const gridColsClass = (cols: number) => {
    if (cols === 4) return 'grid-cols-4'
    if (cols === 3) return 'grid-cols-3'
    if (cols === 2) return 'grid-cols-2'
    return 'grid-cols-1'
  }

  const finalContainerMaxW =
    maxColumns === 4
      ? 'max-w-[min(94vw,100rem)]'
      : maxColumns === 3
        ? 'max-w-[min(92vw,96rem)]'
      : maxColumns === 2
        ? 'max-w-[min(90vw,78rem)]'
        : 'max-w-[min(86vw,54rem)]'

  const renderFinalRow = (person: CreditPerson, globalIndex: number) => {
    const textTruncate = density.truncateText
      ? 'truncate max-w-full'
      : 'break-words [overflow-wrap:anywhere] max-w-full'

    const rowInner = (
      <>
        <CreditAvatar
          name={person.name}
          photoUrl={getSafePhotoUrl(person.photo_url)}
          className={`${density.avatarClass} rounded-full shrink-0`}
          initialsClassName="text-[clamp(0.6rem,1.5vh,1.6rem)]"
        />
        <div className="flex flex-col min-w-0 text-left">
          <span
            className={`font-syne font-semibold text-text tracking-tight leading-[1.12] ${density.nameClass} ${textTruncate}`}
          >
            {person.name}
          </span>
          {person.role && (
            <span
              className={`font-sans font-normal text-muted leading-[1.22] ${density.roleClass} ${textTruncate}`}
            >
              {person.role}
            </span>
          )}
        </div>
      </>
    )

    const rowClassName = 'flex items-center gap-[1.2vh] min-w-0 w-full'

    if (shouldReduceMotion) {
      return (
        <li key={person.id} className={rowClassName}>
          {rowInner}
        </li>
      )
    }

    return (
      <motion.li
        key={person.id}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: 0.45,
          delay: globalIndex * rowStaggerStepS,
          ease: [0.22, 1, 0.36, 1]
        }}
        className={rowClassName}
      >
        {rowInner}
      </motion.li>
    )
  }

  // Organizers and contributors roll as 4 per row
  const renderRollGroup = (heading: string, list: CreditPerson[]) => (
    <div
      key={heading}
      className="w-full flex flex-col items-center gap-[clamp(1.25rem,3.5vh,3.75rem)]"
    >
      <div className="flex items-center justify-center gap-4">
        <span aria-hidden="true" className="w-[clamp(24px,3vw,64px)] h-px bg-border" />
        <h2 className="font-mono font-medium uppercase tracking-[0.28em] text-accent-bright text-[clamp(0.95rem,1.15vw,2.5rem)]">
          {heading}
        </h2>
        <span aria-hidden="true" className="w-[clamp(24px,3vw,64px)] h-px bg-border" />
      </div>

      <ul className="w-full max-w-[min(94vw,2200px)] flex flex-wrap justify-center gap-x-[2.5vw] gap-y-[clamp(2rem,5.5vh,5rem)] px-4">
        {list.map((person) => (
          <li
            key={person.id}
            style={{ width: 'calc((100% - 7.5vw) / 4)' }}
            className="flex flex-col items-center text-center gap-[clamp(0.6rem,1.4vh,1.75rem)] min-w-0"
          >
            <CreditAvatar
              name={person.name}
              photoUrl={getSafePhotoUrl(person.photo_url)}
              className="w-[min(9vh,18vw)] h-[min(9vh,18vw)] min-w-[56px] min-h-[56px] rounded-full shrink-0"
              initialsClassName="text-[clamp(1.1rem,2.4vh,2.8rem)]"
            />
            <div className="w-full min-w-0 space-y-1">
              <h3 className="font-syne font-bold text-text tracking-tight leading-snug text-[clamp(1.05rem,1.55vw,3.2rem)] break-words [overflow-wrap:anywhere]">
                {person.name}
              </h3>
              {person.role && (
                <p className="font-sans font-normal text-muted leading-snug text-[clamp(0.85rem,1vw,2.2rem)] break-words [overflow-wrap:anywhere]">
                  {person.role}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )

  const peopleSections = (
    <div
      ref={peopleRef}
      className="w-full flex flex-col items-center gap-[clamp(3rem,14vh,10rem)]"
    >
      {corePeople.length > 0 && (
        <div className="w-full flex flex-col items-center gap-[clamp(1.25rem,3.5vh,3.75rem)]">
          <div className="flex items-center justify-center gap-4">
            <span aria-hidden="true" className="w-[clamp(24px,3vw,64px)] h-px bg-border" />
            <h2 className="font-mono font-medium uppercase tracking-[0.28em] text-accent-bright text-[clamp(0.95rem,1.15vw,2.5rem)]">
              Core team
            </h2>
            <span aria-hidden="true" className="w-[clamp(24px,3vw,64px)] h-px bg-border" />
          </div>

          <ul
            className="w-full flex flex-wrap justify-center items-start gap-x-[3vw] gap-y-[clamp(2rem,7vh,5rem)] px-4"
            style={{ maxWidth: coreRollMaxWidth }}
          >
            {corePeople.map((person) => (
              <li
                key={person.id}
                style={{ width: `calc((100% - ${(coreRollCols - 1) * 3}vw) / ${coreRollCols})` }}
                className="flex flex-col items-center text-center gap-[clamp(0.6rem,1.6vh,1.75rem)] min-w-0"
              >
                <CreditAvatar
                  name={person.name}
                  photoUrl={getSafePhotoUrl(person.photo_url)}
                  className="w-[min(15vh,26vw)] h-[min(15vh,26vw)] rounded-[clamp(14px,1.8vh,32px)] shrink-0"
                  initialsClassName="text-[clamp(1.5rem,4.2vh,4.5rem)]"
                />
                <div className="flex flex-col items-center gap-[clamp(0.4rem,1vh,1.25rem)] w-full min-w-0">
                  <h3
                    className={`font-syne font-extrabold text-text tracking-tight leading-[1.08] max-w-full break-words [text-wrap:balance] ${
                      coreRollCols === 3
                        ? 'text-[clamp(1.3rem,2.2vw,3.4rem)]'
                        : 'text-[clamp(1.6rem,3vw,4.5rem)]'
                    }`}
                  >
                    {person.name}
                  </h3>
                  {person.role && (
                    <span className="inline-flex max-w-full px-[1em] py-[0.35em] rounded-full border border-accent-bright/40 bg-accent-bright/10 font-sans font-semibold uppercase tracking-[0.16em] text-accent-bright text-[clamp(0.7rem,0.95vw,1.8rem)] leading-snug break-words">
                      {person.role}
                    </span>
                  )}
                  {showCoreDescriptions && person.description && (
                    <p className="font-sans font-normal text-muted leading-snug text-[clamp(0.85rem,1vw,1.9rem)] line-clamp-2 max-w-[34ch] mx-auto">
                      {person.description}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {organizers.length > 0 && renderRollGroup('Tournament Organizers', organizers)}
      {contributors.length > 0 && renderRollGroup('Contributors', contributors)}
    </div>
  )

  return (
    <section
      ref={viewportRef}
      aria-label="Credits"
      className="w-full h-full relative overflow-hidden"
    >
      <AnimatePresence>
        {!showFinalList && (
          <motion.div
            key="credits-roll"
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{
              opacity: 0,
              transition: {
                duration: isRollMode ? CROSSFADE_DURATION_S : 0,
                ease: 'easeInOut'
              }
            }}
            className={`absolute inset-0 overflow-hidden ${
              isRollMode
                ? '[mask-image:linear-gradient(to_bottom,transparent_0%,black_10%,black_90%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_bottom,transparent_0%,black_10%,black_90%,transparent_100%)]'
                : ''
            }`}
          >
            <div
              ref={trackRef}
              className={
                isRollMode
                  ? `absolute top-0 left-0 right-0 flex flex-col items-center will-change-transform ${
                      rollReady ? 'visible' : 'invisible'
                    }`
                  : 'w-full min-h-full flex flex-col items-center justify-center py-[4vh] gap-[clamp(1.25rem,4vh,3.5rem)] opacity-0 pointer-events-none'
              }
            >
              <div
                ref={openingRef}
                className={isRollMode ? 'w-full mb-[24vh]' : 'w-full'}
              >
                {openingBlock}
              </div>

              {peopleSections}

              <div
                ref={closingRef}
                className={isRollMode ? 'w-full mt-[26vh]' : 'w-full'}
              >
                {closingBlock}
              </div>
            </div>
          </motion.div>
        )}

        {showFinalList && (
          <motion.div
            key="credits-final"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: CROSSFADE_DURATION_S, ease: 'easeInOut' }}
            className="absolute inset-0 overflow-hidden flex flex-col items-center justify-center px-[5vw] py-[4vh]"
          >
            <div
              className={`w-full ${finalContainerMaxW} flex flex-col items-center justify-center ${density.outerGapClass}`}
            >
              <header className="flex flex-col items-center text-center gap-[0.6vh]">
                <p
                  className={`font-mono font-medium uppercase tracking-[0.28em] text-accent-bright leading-tight ${density.kickerClass}`}
                >
                  THE PEOPLE BEHIND
                </p>
                <h1
                  className={`font-syne font-extrabold text-text tracking-tight leading-none ${density.titleClass}`}
                >
                  Credits
                </h1>
                {trimmedSeasonName && (
                  <p
                    className={`font-mono uppercase tracking-[0.18em] text-muted leading-snug truncate max-w-[80vw] ${density.seasonClass}`}
                  >
                    {trimmedSeasonName}
                  </p>
                )}
              </header>

              <div className={`w-full flex flex-col items-center ${density.groupsGapClass}`}>
                {corePeople.length > 0 && (
                  <div className={`w-full flex flex-col items-center ${density.groupInnerGapClass}`}>
                    <div className="flex items-center justify-center gap-3.5">
                      <span aria-hidden="true" className="w-[clamp(20px,3vw,56px)] h-px bg-border" />
                      <h2
                        className={`font-mono font-medium uppercase tracking-[0.26em] text-accent-bright leading-tight ${density.groupHeadingClass}`}
                      >
                        Core team
                      </h2>
                      <span aria-hidden="true" className="w-[clamp(20px,3vw,56px)] h-px bg-border" />
                    </div>

                    <ul
                      className={`w-full grid ${gridColsClass(coreColumns)} ${density.gridGapClass} items-center justify-items-stretch`}
                    >
                      {corePeople.map((person, index) => renderFinalRow(person, index))}
                    </ul>
                  </div>
                )}

                {organizers.length > 0 && (
                  <div className={`w-full flex flex-col items-center ${density.groupInnerGapClass}`}>
                    <div className="flex items-center justify-center gap-3.5">
                      <span aria-hidden="true" className="w-[clamp(20px,3vw,56px)] h-px bg-border" />
                      <h2
                        className={`font-mono font-medium uppercase tracking-[0.26em] text-accent-bright leading-tight ${density.groupHeadingClass}`}
                      >
                        Tournament Organizers
                      </h2>
                      <span aria-hidden="true" className="w-[clamp(20px,3vw,56px)] h-px bg-border" />
                    </div>

                    <ul
                      className={`w-full grid ${gridColsClass(organizerColumns)} ${density.gridGapClass} items-center justify-items-stretch`}
                    >
                      {organizers.map((person, index) =>
                        renderFinalRow(person, corePeople.length + index)
                      )}
                    </ul>
                  </div>
                )}

                {contributors.length > 0 && (
                  <div className={`w-full flex flex-col items-center ${density.groupInnerGapClass}`}>
                    <div className="flex items-center justify-center gap-3.5">
                      <span aria-hidden="true" className="w-[clamp(20px,3vw,56px)] h-px bg-border" />
                      <h2
                        className={`font-mono font-medium uppercase tracking-[0.26em] text-accent-bright leading-tight ${density.groupHeadingClass}`}
                      >
                        Contributors
                      </h2>
                      <span aria-hidden="true" className="w-[clamp(20px,3vw,56px)] h-px bg-border" />
                    </div>

                    <ul
                      className={`w-full grid ${gridColsClass(contribColumns)} ${density.gridGapClass} items-center justify-items-stretch`}
                    >
                      {contributors.map((person, index) =>
                        renderFinalRow(person, corePeople.length + organizers.length + index)
                      )}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
