import React, { useEffect, useRef, useState } from 'react'
import { HeroArc } from './HeroArc'
import { measureStableViewportHeight } from './heroViewport'

// Latch across the page lifecycle so the wordmark intro runs at most once per page load
// and never restarts on resize, orientation, or browser toolbar changes.
let hasPlayedHeroWordIntro = false

interface HeroWordProps {
  word: string
  playIntro: boolean
  /** Desktop renders the arc as a fixed page backdrop instead (see HeroArc) */
  hideArc?: boolean
}

export const HeroWord: React.FC<HeroWordProps> = ({ word, playIntro, hideArc = false }) => {
  const stageRef = useRef<HTMLDivElement>(null)
  const wordRef = useRef<HTMLHeadingElement>(null)
  const [isIntroAnimating, setIsIntroAnimating] = useState<boolean>(
    () => playIntro && !hasPlayedHeroWordIntro
  )

  useEffect(() => {
    if (playIntro) {
      hasPlayedHeroWordIntro = true
    }
  }, [playIntro])

  // Measure the word and each letter so every letter shows its slice of one shared sheen band.
  // On mobile (<640px), fit the wordmark + 4px echo cleanly inside 20px side margins.
  // Ignores height-only resize events (browser toolbar collapse/expand).
  useEffect(() => {
    const el = wordRef.current
    if (!el) return
    let lastViewportWidth = window.innerWidth
    let lastElWidth = 0
    let rafId: number | null = null
    let orientationRafId: number | null = null

    const measure = () => {
      const stage = stageRef.current
      const viewportWidth = window.innerWidth
      if (stage && viewportWidth < 640) {
        const targetW = Math.max(200, viewportWidth - 46)
        const currentW = el.scrollWidth
        const currentFs = parseFloat(window.getComputedStyle(el).fontSize)
        if (currentW > 0 && currentFs > 0 && Math.abs(currentW - targetW) > 2) {
          const nextFs = Math.max(
            28,
            Math.min(92, Math.floor((currentFs * (targetW / currentW)) * 2) / 2)
          )
          const prevProp = parseFloat(stage.style.getPropertyValue('--hero-mobile-fs'))
          if (Number.isNaN(prevProp) || Math.abs(nextFs - prevProp) >= 0.5) {
            stage.style.setProperty('--hero-mobile-fs', `${nextFs}px`)
          }
        }
      } else if (stage) {
        stage.style.removeProperty('--hero-mobile-fs')
      }

      const measuredW = el.offsetWidth
      lastElWidth = measuredW
      el.style.setProperty('--hw', `${measuredW}px`)
      el.querySelectorAll<HTMLElement>('[data-hero-char]').forEach((c) => {
        c.style.setProperty('--cx', `${c.offsetLeft}px`)
      })
    }

    const scheduleMeasure = () => {
      if (rafId !== null) return
      rafId = window.requestAnimationFrame(() => {
        rafId = null
        measure()
      })
    }

    const onWindowResize = () => {
      const nextWidth = window.innerWidth
      if (nextWidth === lastViewportWidth) return
      lastViewportWidth = nextWidth
      scheduleMeasure()
    }

    const onElementResize = () => {
      if (el.offsetWidth === lastElWidth) return
      scheduleMeasure()
    }

    const onOrientationChange = () => {
      if (orientationRafId !== null) window.cancelAnimationFrame(orientationRafId)
      orientationRafId = window.requestAnimationFrame(() => {
        orientationRafId = null
        lastViewportWidth = window.innerWidth
        scheduleMeasure()
      })
    }

    measure()
    void document.fonts?.ready.then(scheduleMeasure)
    window.addEventListener('resize', onWindowResize, { passive: true })
    window.addEventListener('orientationchange', onOrientationChange, { passive: true })
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(onElementResize) : null
    ro?.observe(el)
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      if (orientationRafId !== null) window.cancelAnimationFrame(orientationRafId)
      window.removeEventListener('resize', onWindowResize)
      window.removeEventListener('orientationchange', onOrientationChange)
      ro?.disconnect()
    }
  }, [word])

  // Two-phase scroll-linked intro:
  // - 0 to 50%: pinned at the hero top, driven by wheel / swipe / keys.
  // - 50 to 100%: pin releases seamlessly and scrollY relative to the hero's own top drives the second half.
  // - Pin distance is computed once in svh units on mount and updated only on width or orientation change.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const el = wordRef.current
    if (!el) return

    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null
    if (mq?.matches) return

    const PIN_PROGRESS = 0.5
    const SHEEN_START = 18
    const SHEEN_END = 125 // band fully past the last letter
    const TOP_REST_MS = 400

    let lastViewportWidth = window.innerWidth
    let lockedSvh = measureStableViewportHeight() || 800
    let scrollDistance = Math.round(Math.min(320, Math.max(220, lockedSvh * 0.35)))
    let totalDistance = scrollDistance * 2
    let heroRestTop = 0

    const measureHeroMetrics = () => {
      lockedSvh = measureStableViewportHeight() || 800
      scrollDistance = Math.round(Math.min(320, Math.max(220, lockedSvh * 0.35)))
      totalDistance = scrollDistance * 2

      const heroContainer =
        el.closest<HTMLElement>('.hero-mobile-fold') ?? el.closest<HTMLElement>('main')
      const headerEl = document.querySelector<HTMLElement>('.public-site-header')
      const headerHeight = headerEl ? Math.round(headerEl.getBoundingClientRect().height) : 0
      if (heroContainer) {
        const docTop = Math.round(heroContainer.getBoundingClientRect().top + window.scrollY)
        heroRestTop = Math.max(0, docTop - headerHeight)
      } else {
        heroRestTop = 0
      }
    }

    measureHeroMetrics()

    const getRelScrollY = () => Math.max(0, window.scrollY - heroRestTop)

    const startsScrolled = getRelScrollY() > 0
    let progress = startsScrolled ? 1 : 0
    let forceFinished = startsScrolled
    let rafId: number | null = null
    let momentumRafId: number | null = null
    let orientationRafId: number | null = null
    let idleTimerId: number | null = null
    let lastOffTop = startsScrolled ? Date.now() : 0
    let touchX: number | null = null
    let touchY: number | null = null
    let touchTime = 0
    let touchVelocity = 0 // px/ms, positive = scrolling down
    let touchLocked = false // true when preventDefault took over scrolling during this touch
    let inputListenersAttached = false

    const progressFromRelScrollY = (relY: number) =>
      PIN_PROGRESS + Math.min(1, Math.max(0, relY) / scrollDistance) * (1 - PIN_PROGRESS)

    const markAnimating = () => {
      el.classList.add('hero-word-animating')
      if (idleTimerId !== null) window.clearTimeout(idleTimerId)
      idleTimerId = window.setTimeout(() => {
        idleTimerId = null
        el.classList.remove('hero-word-animating')
      }, 180)
    }

    const render = () => {
      rafId = null
      el.style.setProperty(
        '--sheen-pos',
        `${(SHEEN_START + progress * (SHEEN_END - SHEEN_START)).toFixed(1)}%`
      )
      el.querySelectorAll<HTMLElement>('[data-hero-char]').forEach((c, i) => {
        const raw = Math.min(1, Math.max(0, (progress - i * 0.08) / 0.6))
        const eased = 1 - Math.pow(1 - raw, 2)
        c.style.setProperty('--float', eased.toFixed(3))
      })
    }
    const schedule = () => {
      markAnimating()
      if (rafId === null) rafId = window.requestAnimationFrame(render)
    }
    const setProgress = (next: number) => {
      const clamped = Math.min(1, Math.max(0, next))
      if (clamped === progress) return
      progress = clamped
      schedule()
    }
    const syncFromScroll = () => {
      const relY = getRelScrollY()
      if (relY > 0) {
        lastOffTop = Date.now()
        setProgress(progressFromRelScrollY(relY))
      } else {
        setProgress(PIN_PROGRESS)
      }
      syncInputListeners()
    }
    const stopMomentum = () => {
      if (momentumRafId !== null) {
        window.cancelAnimationFrame(momentumRafId)
        momentumRafId = null
      }
    }

    const modalOpen = (target: EventTarget | null) =>
      Boolean(document.querySelector('[aria-modal="true"]')) ||
      (target instanceof Element && Boolean(target.closest('[role="dialog"]')))

    // Returns true when this input was handled (and caller should preventDefault).
    // When crossing 50%, leftover movement is carried directly into window.scrollBy for a seamless handover.
    const consume = (delta: number, carryLockedTouch = false): boolean => {
      const relY = getRelScrollY()
      if (relY > 0) {
        if (carryLockedTouch && touchLocked) {
          if (delta < 0 && relY + delta <= 0) {
            window.scrollTo(0, heroRestTop)
            lastOffTop = Date.now()
            setProgress(PIN_PROGRESS)
          } else {
            window.scrollBy(0, delta)
            syncFromScroll()
          }
          return true
        }
        return false
      }

      if (delta > 0) {
        if (progress < PIN_PROGRESS) {
          const remaining = (PIN_PROGRESS - progress) * totalDistance
          if (delta <= remaining) {
            setProgress(progress + delta / totalDistance)
          } else {
            const leftover = delta - remaining
            forceFinished = false
            setProgress(PIN_PROGRESS)
            window.scrollBy(0, leftover)
            syncFromScroll()
          }
          return true
        }
        if (carryLockedTouch && touchLocked) {
          forceFinished = false
          window.scrollBy(0, delta)
          syncFromScroll()
          return true
        }
        return false
      }

      // Only reverse the pinned half after resting at the top for 400ms
      if (delta < 0 && progress > 0 && Date.now() - lastOffTop > TOP_REST_MS) {
        forceFinished = false
        setProgress(Math.min(progress, PIN_PROGRESS) + delta / totalDistance)
        return true
      }
      return false
    }

    const startTouchMomentum = (initialVelocity: number) => {
      stopMomentum()
      let v = Math.max(-4.5, Math.min(4.5, initialVelocity))
      let prevNow = performance.now()

      const step = (now: number) => {
        const dt = Math.min(32, Math.max(1, now - prevNow))
        prevNow = now
        const dist = v * dt
        const relY = getRelScrollY()

        if (v > 0) {
          if (relY <= 0 && progress < PIN_PROGRESS) {
            const remaining = (PIN_PROGRESS - progress) * totalDistance
            if (dist <= remaining) {
              setProgress(progress + dist / totalDistance)
            } else {
              const leftover = dist - remaining
              forceFinished = false
              setProgress(PIN_PROGRESS)
              window.scrollBy(0, leftover)
              syncFromScroll()
            }
          } else {
            const before = window.scrollY
            window.scrollBy(0, dist)
            syncFromScroll()
            if (window.scrollY === before && before > 0) {
              momentumRafId = null
              return
            }
          }
        } else if (relY > 0) {
          if (relY + dist <= 0) {
            window.scrollTo(0, heroRestTop)
            lastOffTop = Date.now()
            setProgress(PIN_PROGRESS)
            syncInputListeners()
            momentumRafId = null
            return
          }
          window.scrollBy(0, dist)
          syncFromScroll()
        } else if (progress > 0 && Date.now() - lastOffTop > TOP_REST_MS) {
          forceFinished = false
          setProgress(Math.min(progress, PIN_PROGRESS) + dist / totalDistance)
          if (progress <= 0) {
            momentumRafId = null
            return
          }
        } else {
          momentumRafId = null
          return
        }

        v *= Math.exp(-0.0032 * dt)
        if (Math.abs(v) < 0.04) {
          momentumRafId = null
          return
        }
        momentumRafId = window.requestAnimationFrame(step)
      }

      momentumRafId = window.requestAnimationFrame(step)
    }

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || modalOpen(e.target)) return
      stopMomentum()
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? lockedSvh : 1
      if (consume(e.deltaY * unit)) e.preventDefault()
    }

    const onTouchStart = (e: TouchEvent) => {
      stopMomentum()
      if (e.touches.length === 1) {
        touchX = e.touches[0].clientX
        touchY = e.touches[0].clientY
        touchTime = performance.now()
        touchVelocity = 0
        touchLocked = false
      } else {
        touchX = null
        touchY = null
        touchVelocity = 0
        touchLocked = false
      }
    }
    const onTouchMove = (e: TouchEvent) => {
      if (touchY === null || e.touches.length !== 1 || modalOpen(e.target)) return
      const x = e.touches[0].clientX
      const y = e.touches[0].clientY
      const dx = touchX !== null ? touchX - x : 0
      const delta = touchY - y
      touchX = x
      touchY = y

      // Do not hijack predominantly horizontal gestures before locking
      if (!touchLocked && Math.abs(dx) > Math.abs(delta)) return

      const now = performance.now()
      const dt = now - touchTime
      if (dt > 0) {
        const instantV = delta / dt
        touchVelocity = touchVelocity === 0 ? instantV : touchVelocity * 0.4 + instantV * 0.6
      }
      touchTime = now

      if (consume(delta, true)) {
        touchLocked = true
        if (e.cancelable) e.preventDefault()
      }
    }
    const onTouchEnd = () => {
      const shouldCoast =
        touchLocked && performance.now() - touchTime < 80 && Math.abs(touchVelocity) > 0.15
      const releaseV = touchVelocity
      touchX = null
      touchY = null
      touchVelocity = 0
      touchLocked = false
      syncInputListeners()
      if (shouldCoast) startTouchMomentum(releaseV)
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || modalOpen(e.target)) return
      const t = e.target
      if (
        t instanceof HTMLElement &&
        (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
      ) {
        return
      }
      stopMomentum()

      if (e.key === 'End' && getRelScrollY() <= 0 && progress < PIN_PROGRESS) {
        forceFinished = true
        setProgress(1)
        return
      }

      let delta = 0
      if (e.key === 'ArrowDown') delta = 80
      else if (e.key === 'ArrowUp') delta = -80
      else if (e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)) delta = totalDistance * 0.6
      else if (e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)) delta = -totalDistance * 0.6
      else if (e.key === 'Home') delta = -totalDistance
      if (delta !== 0 && consume(delta)) e.preventDefault()
    }

    const attachInputListeners = () => {
      if (inputListenersAttached) return
      inputListenersAttached = true
      window.addEventListener('wheel', onWheel, { passive: false })
      window.addEventListener('touchmove', onTouchMove, { passive: false })
      window.addEventListener('keydown', onKeyDown)
    }

    const detachInputListeners = () => {
      if (!inputListenersAttached) return
      inputListenersAttached = false
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('keydown', onKeyDown)
    }

    const syncInputListeners = () => {
      const shouldAttach = getRelScrollY() <= 0 || progress < PIN_PROGRESS || touchLocked
      if (shouldAttach) {
        attachInputListeners()
      } else {
        detachInputListeners()
      }
    }

    // Drives 50..100% from scrollY relative to the hero's own top, reverses 100..50% when scrolling back up,
    // and finishes immediately on anchor jumps, Rosters button, or scrollbar drags from top.
    const onScroll = () => {
      const relY = getRelScrollY()
      if (relY > 0) {
        lastOffTop = Date.now()
        if (progress < PIN_PROGRESS) {
          forceFinished = true
          setProgress(1)
          syncInputListeners()
          return
        }
        if (forceFinished) {
          if (relY >= scrollDistance) forceFinished = false
          if (progress < 1) setProgress(1)
          syncInputListeners()
          return
        }
        setProgress(progressFromRelScrollY(relY))
      } else {
        forceFinished = false
        if (progress > PIN_PROGRESS) {
          setProgress(PIN_PROGRESS)
        }
      }
      syncInputListeners()
    }

    // Re-measure svh pin distance and hero top ONLY on width change or orientation change
    const onWindowResize = () => {
      const nextWidth = window.innerWidth
      if (nextWidth === lastViewportWidth) return
      lastViewportWidth = nextWidth
      measureHeroMetrics()
    }

    const onOrientationChange = () => {
      if (orientationRafId !== null) window.cancelAnimationFrame(orientationRafId)
      orientationRafId = window.requestAnimationFrame(() => {
        orientationRafId = null
        lastViewportWidth = window.innerWidth
        measureHeroMetrics()
      })
    }

    render()
    syncInputListeners()
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchend', onTouchEnd, { passive: true })
    window.addEventListener('touchcancel', onTouchEnd, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onWindowResize, { passive: true })
    window.addEventListener('orientationchange', onOrientationChange, { passive: true })

    return () => {
      stopMomentum()
      detachInputListeners()
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchend', onTouchEnd)
      window.removeEventListener('touchcancel', onTouchEnd)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onWindowResize)
      window.removeEventListener('orientationchange', onOrientationChange)
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      if (orientationRafId !== null) window.cancelAnimationFrame(orientationRafId)
      if (idleTimerId !== null) window.clearTimeout(idleTimerId)
      el.classList.remove('hero-word-animating')
      el.style.removeProperty('--sheen-pos')
      el.querySelectorAll<HTMLElement>('[data-hero-char]').forEach((c) => {
        c.style.removeProperty('--float')
      })
    }
  }, [])

  return (
    <div ref={stageRef} className="hero-word-stage">
      {!hideArc && <HeroArc />}

      {/* Static 1px sage outline echo offset 4px right and 4px down */}
      <span aria-hidden="true" className="hero-word hero-word-echo">
        {word}
      </span>

      {/* Solid Syne 800 wordmark with scroll-driven green sheen */}
      <div
        className={`hero-word-main-wrap${isIntroAnimating ? ' hero-word-enter' : ''}`}
        onAnimationEnd={() => setIsIntroAnimating(false)}
      >
        <h1 ref={wordRef} className="hero-word hero-word-main">
          <span className="sr-only">{word}</span>
          {word.split('').map((ch, i) => (
            <span key={i} aria-hidden="true" data-hero-char className="hero-char">
              {ch}
            </span>
          ))}
        </h1>
      </div>
    </div>
  )
}
