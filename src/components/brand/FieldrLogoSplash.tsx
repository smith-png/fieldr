import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { FastForward } from '@phosphor-icons/react'
import { getSiteSettings } from '../../lib/data/site'
import { useAuth } from '../../lib/AuthContext'
import {
  SPLASH_SCREEN_SETTING_KEY,
  SPLASH_SESSION_STORAGE_KEY,
  parseSplashScreenEnabled
} from './splashSettings'

const LiquidGlassLogo = React.lazy(() =>
  import('../liquid-glass-logo').then((m) => ({ default: m.LiquidGlassLogo }))
)

// Matches LiquidGlassLogo ending="logo" run time (~1.8s) plus a brief hold before fade-out
const LOGO_ANIMATION_HOLD_MS = 2100
const FADE_OUT_MS = 260
const SAFETY_TIMEOUT_MS = 4500

const EXCLUDED_ROUTE_PATTERNS: readonly RegExp[] = [
  /^\/admin(\/|$)/i,
  /^\/projector(\/|$)/i,
  /^\/owner-login(\/|$)/i,
  /^\/owner(\/|$)/i,
  /^\/season\/[^/]+\/teams(\/|$)/i
]

function isExcludedPath(pathname: string): boolean {
  return EXCLUDED_ROUTE_PATTERNS.some((pattern) => pattern.test(pathname))
}

function hasSeenSplashThisSession(): boolean {
  try {
    return window.sessionStorage.getItem(SPLASH_SESSION_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function markSplashSeenThisSession(): void {
  try {
    window.sessionStorage.setItem(SPLASH_SESSION_STORAGE_KEY, '1')
  } catch {
    // Ignore storage errors in restricted browsing contexts
  }
}

function prefersReducedMotion(): boolean {
  try {
    return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  } catch {
    return false
  }
}

function hasSaveDataEnabled(): boolean {
  try {
    const nav = navigator as Navigator & {
      connection?: { saveData?: boolean }
    }
    return nav.connection?.saveData === true
  } catch {
    return false
  }
}

function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas')
    const gl =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('experimental-webgl')
    if (!gl) return false
    const loseExt =
      'getExtension' in gl && typeof gl.getExtension === 'function'
        ? (gl.getExtension('WEBGL_lose_context') as { loseContext?: () => void } | null)
        : null
    loseExt?.loseContext?.()
    return true
  } catch {
    return false
  }
}

function shouldSkipByEnvironment(pathname: string): boolean {
  if (typeof window === 'undefined') return true
  if (isExcludedPath(pathname)) return true
  if (hasSeenSplashThisSession()) return true
  if (prefersReducedMotion()) return true
  if (hasSaveDataEnabled()) return true
  if (!isWebGLAvailable()) return true
  return false
}

export const FieldrLogoSplash: React.FC = () => {
  const { pathname } = useLocation()
  const { user } = useAuth()

  const [eligible] = useState<boolean>(() => !shouldSkipByEnvironment(pathname))
  const [phase, setPhase] = useState<'checking' | 'visible' | 'fading' | 'done'>(() =>
    eligible ? 'checking' : 'done'
  )

  const containerRef = useRef<HTMLDivElement | null>(null)
  const dismissedRef = useRef(false)
  const fadeTimerRef = useRef<number | null>(null)
  const holdTimerRef = useRef<number | null>(null)
  const safetyTimerRef = useRef<number | null>(null)

  const clearAllTimers = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current)
      fadeTimerRef.current = null
    }
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current)
      safetyTimerRef.current = null
    }
  }, [])

  const finishImmediately = useCallback(() => {
    if (dismissedRef.current) return
    dismissedRef.current = true
    clearAllTimers()
    markSplashSeenThisSession()
    setPhase('done')
  }, [clearAllTimers])

  const startFadeOut = useCallback(() => {
    if (dismissedRef.current) return
    dismissedRef.current = true
    clearAllTimers()
    markSplashSeenThisSession()
    setPhase('fading')
    fadeTimerRef.current = window.setTimeout(() => {
      setPhase('done')
    }, FADE_OUT_MS)
  }, [clearAllTimers])

  // Immediately hide if navigated to an excluded route or if an owner/admin session resolves
  useEffect(() => {
    if (phase === 'done') return
    if (isExcludedPath(pathname) || user?.role === 'owner') {
      finishImmediately()
    }
  }, [pathname, user?.role, phase, finishImmediately])

  // Check admin splash screen setting without blocking the page behind it
  useEffect(() => {
    if (!eligible || phase !== 'checking') return
    let cancelled = false

    void getSiteSettings()
      .then((settings) => {
        if (cancelled || dismissedRef.current) return
        const enabled = parseSplashScreenEnabled(settings?.[SPLASH_SCREEN_SETTING_KEY])
        if (!enabled) {
          finishImmediately()
          return
        }
        markSplashSeenThisSession()
        setPhase('visible')
      })
      .catch(() => {
        if (cancelled || dismissedRef.current) return
        markSplashSeenThisSession()
        setPhase('visible')
      })

    return () => {
      cancelled = true
    }
  }, [eligible, phase, finishImmediately])

  // Start the completion timer once the WebGL renderer reports ready, with a safety cap
  useEffect(() => {
    if (phase !== 'visible') return

    const scheduleCompletion = () => {
      if (holdTimerRef.current !== null || dismissedRef.current) return
      holdTimerRef.current = window.setTimeout(() => {
        startFadeOut()
      }, LOGO_ANIMATION_HOLD_MS)
    }

    safetyTimerRef.current = window.setTimeout(() => {
      startFadeOut()
    }, SAFETY_TIMEOUT_MS)

    const root = containerRef.current
    if (!root) return () => clearAllTimers()

    const checkReady = () => {
      if (root.querySelector('[data-liquid-glass-ready="true"]')) {
        scheduleCompletion()
        return true
      }
      return false
    }

    let observer: MutationObserver | null = null
    if (!checkReady() && typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(() => {
        if (checkReady()) {
          observer?.disconnect()
          observer = null
        }
      })
      observer.observe(root, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['data-liquid-glass-ready']
      })
    }

    return () => {
      observer?.disconnect()
      clearAllTimers()
    }
  }, [phase, startFadeOut, clearAllTimers])

  // Allow Escape key to skip while visible
  useEffect(() => {
    if (phase !== 'visible') return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        finishImmediately()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [phase, finishImmediately])

  if (phase === 'checking' || phase === 'done') {
    return null
  }

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label="Fieldr intro animation"
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-black transition-opacity duration-200 ${
        phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="w-full max-w-[92vw] flex items-center justify-center">
        <Suspense fallback={<div className="h-[480px] w-full bg-black" aria-hidden="true" />}>
          <LiquidGlassLogo
            logo="/images/fieldr-logo-glass-input.png"
            ending="logo"
            theme="dark"
            depth={2.9}
            loop={false}
            style={{ height: 480 }}
          />
        </Suspense>
      </div>

      <button
        type="button"
        onClick={finishImmediately}
        aria-label="Skip intro animation"
        className="fixed top-5 right-5 z-10 inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-white/85 hover:text-white hover:bg-white/15 hover:border-white/35 text-xs font-sans font-medium tracking-wide transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
      >
        <span>Skip</span>
        <FastForward size={14} weight="bold" aria-hidden="true" />
      </button>
    </div>
  )
}
