import { useCallback, useEffect, useRef, useState } from 'react'
import '@fontsource/syne/latin-600.css'
import '@fontsource/syne/latin-700.css'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  CircleNotch,
  Question,
  X,
} from '@phosphor-icons/react'
import { CampusScene } from '../lib/campus/scene'
import type { CampusLoadState, CampusTelemetry } from '../lib/campus/types'

const SYNE_FONT = "'Syne', 'DM Sans', system-ui, sans-serif"
const DM_SANS_FONT = "'DM Sans', system-ui, sans-serif"

const JOYSTICK_RADIUS = 56
const PUCK_MAX_OFFSET = 40

function detectTouchOrCompact(): boolean {
  if (typeof window === 'undefined') return false
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0
  return coarse || hasTouch || window.innerWidth < 1024
}

export default function CampusPage() {
  const stageRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<CampusScene | null>(null)

  const [telemetry, setTelemetry] = useState<CampusTelemetry>({
    mode: 'idle',
    speedMps: 0,
  })
  const [paused, setPaused] = useState(false)
  const [loadState, setLoadState] = useState<CampusLoadState>('loading')
  const [webglError, setWebglError] = useState<string | null>(null)
  const [showControlsHint, setShowControlsHint] = useState(false)
  const [showJoystick, setShowJoystick] = useState(detectTouchOrCompact)

  // Virtual joystick state (kept in ref + light state for puck transform)
  const joyRef = useRef<HTMLDivElement>(null)
  const joyPointerIdRef = useRef<number | null>(null)
  const joyCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 })
  const [puckOffset, setPuckOffset] = useState<{
    x: number
    y: number
    active: boolean
  }>({
    x: 0,
    y: 0,
    active: false,
  })

  // Keep page noindex, titled, and completely scroll-locked while playing
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)

    const prevTitle = document.title
    document.title = 'Campus Dash'

    const root = document.documentElement
    const body = document.body
    const prevOverscroll = root.style.overscrollBehavior
    const prevBodyOverflow = body.style.overflow
    const prevRootOverflow = root.style.overflow

    root.style.overscrollBehavior = 'none'
    root.style.overflow = 'hidden'
    body.style.overflow = 'hidden'

    return () => {
      meta.remove()
      document.title = prevTitle
      root.style.overscrollBehavior = prevOverscroll
      root.style.overflow = prevRootOverflow
      body.style.overflow = prevBodyOverflow
    }
  }, [])

  // Show touch joystick dynamically if touch input is detected or viewport resizes compact
  useEffect(() => {
    const onResize = () => {
      if (detectTouchOrCompact()) setShowJoystick(true)
    }
    const onTouchStart = () => setShowJoystick(true)
    window.addEventListener('resize', onResize)
    window.addEventListener('touchstart', onTouchStart, {
      passive: true,
      once: true,
    })
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('touchstart', onTouchStart)
    }
  }, [])

  // Prevent browser page scroll / pull-to-refresh while touching anywhere in stage
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const preventScroll = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null
      if (target && target.closest('button')) return
      e.preventDefault()
    }
    stage.addEventListener('touchmove', preventScroll, { passive: false })
    return () => stage.removeEventListener('touchmove', preventScroll)
  }, [])

  // Mount Three.js CampusScene once
  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    let scene: CampusScene | null = null
    try {
      scene = new CampusScene(host, {
        onTelemetry: (next) => setTelemetry(next),
        onPauseChange: (isPaused) => setPaused(isPaused),
        onLoadStateChange: (nextState) => setLoadState(nextState),
      })
      sceneRef.current = scene
    } catch {
      setWebglError(
        'This browser cannot run 3D graphics (WebGL). Try Chrome or Safari with hardware acceleration on.',
      )
    }

    return () => {
      scene?.dispose()
      sceneRef.current = null
    }
  }, [])

  const updateJoystickFromPoint = useCallback(
    (clientX: number, clientY: number) => {
      const cx = joyCenterRef.current.x
      const cy = joyCenterRef.current.y
      const dx = clientX - cx
      const dy = clientY - cy
      const dist = Math.hypot(dx, dy)
      const clamped = Math.min(dist, PUCK_MAX_OFFSET)
      const angle = dist > 0 ? Math.atan2(dy, dx) : 0

      const px = Math.cos(angle) * clamped
      const py = Math.sin(angle) * clamped

      // Normalize: +x right, +y up (screen up is negative dy)
      const nx = px / PUCK_MAX_OFFSET
      const ny = -py / PUCK_MAX_OFFSET

      setPuckOffset({ x: px, y: py, active: true })
      sceneRef.current?.setTouchJoystick(nx, ny, true)
    },
    [],
  )

  const handleJoystickPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()

    if (joyPointerIdRef.current !== null) return
    const el = joyRef.current
    if (!el) return

    const rect = el.getBoundingClientRect()
    joyCenterRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    }
    joyPointerIdRef.current = e.pointerId

    try {
      el.setPointerCapture(e.pointerId)
    } catch {
      /* ignore synthetic pointer capture failures */
    }

    updateJoystickFromPoint(e.clientX, e.clientY)
  }

  const handleJoystickPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return
    e.stopPropagation()
    e.preventDefault()
    updateJoystickFromPoint(e.clientX, e.clientY)
  }

  const releaseJoystick = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return
    e.stopPropagation()

    try {
      if (joyRef.current?.hasPointerCapture?.(e.pointerId)) {
        joyRef.current.releasePointerCapture(e.pointerId)
      }
    } catch {
      /* ignore */
    }

    joyPointerIdRef.current = null
    setPuckOffset({ x: 0, y: 0, active: false })
    sceneRef.current?.setTouchJoystick(0, 0, false)
  }

  const modeLabel =
    telemetry.mode === 'run'
      ? 'Running'
      : telemetry.mode === 'walk'
        ? 'Walking'
        : 'Idle'

  return (
    <div
      ref={stageRef}
      className="fixed inset-0 z-[100] h-dvh w-screen touch-none select-none overflow-hidden bg-[#DCEBF6] text-[#14201A]"
      style={{
        fontFamily: DM_SANS_FONT,
        touchAction: 'none',
        overscrollBehavior: 'none',
      }}
    >
      {/* Isolated WebGL viewport */}
      <div ref={hostRef} className="absolute inset-0 h-full w-full" />

      {/* Top HUD bar */}
      <header
        className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-4 px-4 pb-2 sm:px-6"
        style={{
          paddingTop: 'max(0.9rem, env(safe-area-inset-top))',
          paddingLeft: 'max(1rem, env(safe-area-inset-left))',
          paddingRight: 'max(1rem, env(safe-area-inset-right))',
        }}
      >
        <div className="pointer-events-auto rounded-xl bg-[#111915]/75 px-3.5 py-2 text-[#F2F5F0]">
          <h1
            className="text-base font-bold tracking-tight sm:text-lg"
            style={{ fontFamily: SYNE_FONT }}
          >
            Campus Dash
          </h1>
          <div className="flex items-center gap-2 text-xs text-[#F2F5F0]/80 tabular-nums">
            <span>{paused ? 'Paused' : modeLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{telemetry.speedMps.toFixed(1)} m/s</span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => sceneRef.current?.resetPosition()}
            aria-label="Reset position"
            title="Reset position"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#111915]/75 text-[#F2F5F0] transition-colors hover:bg-[#111915]/90 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <ArrowCounterClockwise size={20} weight="bold" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setShowControlsHint((prev) => !prev)}
            aria-label={
              showControlsHint ? 'Close controls guide' : 'Show controls guide'
            }
            aria-expanded={showControlsHint}
            title="Controls"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#111915]/75 text-[#F2F5F0] transition-colors hover:bg-[#111915]/90 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {showControlsHint ? (
              <X size={20} weight="bold" aria-hidden="true" />
            ) : (
              <Question size={20} weight="bold" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Optional compact controls popover */}
      {showControlsHint && (
        <aside
          className="pointer-events-auto absolute right-4 z-20 w-64 rounded-xl bg-[#111915]/88 p-4 text-xs leading-relaxed text-[#F2F5F0] shadow-lg sm:right-6"
          style={{
            top: 'calc(max(0.9rem, env(safe-area-inset-top)) + 3.5rem)',
            right: 'max(1rem, env(safe-area-inset-right))',
          }}
        >
          <h2
            className="mb-2 text-sm font-semibold text-white"
            style={{ fontFamily: SYNE_FONT }}
          >
            Controls
          </h2>
          <dl className="space-y-1.5 text-[#F2F5F0]/85">
            <div className="flex justify-between gap-2">
              <dt className="text-[#F2F5F0]/60">Move</dt>
              <dd className="text-right font-medium">
                WASD / Arrows / Joystick
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#F2F5F0]/60">Run</dt>
              <dd className="text-right font-medium">Shift / Full push</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#F2F5F0]/60">Camera</dt>
              <dd className="text-right font-medium">Drag screen</dd>
            </div>
          </dl>
        </aside>
      )}

      {/* Touch virtual joystick (bottom left) */}
      {showJoystick && !webglError && (
        <div
          ref={joyRef}
          role="slider"
          aria-label="Movement joystick"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(
            (Math.hypot(puckOffset.x, puckOffset.y) / PUCK_MAX_OFFSET) * 100,
          )}
          tabIndex={-1}
          onPointerDown={handleJoystickPointerDown}
          onPointerMove={handleJoystickPointerMove}
          onPointerUp={releaseJoystick}
          onPointerCancel={releaseJoystick}
          className="pointer-events-auto absolute z-20 flex touch-none items-center justify-center rounded-full border border-white/30 bg-[#111915]/30"
          style={{
            width: `${JOYSTICK_RADIUS * 2}px`,
            height: `${JOYSTICK_RADIUS * 2}px`,
            left: 'max(1.15rem, env(safe-area-inset-left))',
            bottom: 'max(1.15rem, env(safe-area-inset-bottom))',
            touchAction: 'none',
          }}
        >
          {/* Walk / run threshold ring */}
          <div
            className="pointer-events-none absolute rounded-full border border-dashed border-white/30"
            style={{
              width: `${Math.round(JOYSTICK_RADIUS * 2 * 0.72)}px`,
              height: `${Math.round(JOYSTICK_RADIUS * 2 * 0.72)}px`,
            }}
          />
          {/* Movable thumb puck */}
          <div
            className="pointer-events-none h-11 w-11 rounded-full border border-white/75 bg-white/85 shadow-md"
            style={{
              transform: `translate3d(${puckOffset.x}px, ${puckOffset.y}px, 0)`,
              transition: puckOffset.active
                ? 'none'
                : 'transform 140ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          />
        </div>
      )}

      {/* Subtle desktop controls footer hint */}
      {!showJoystick && !webglError && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center px-4"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          <p className="rounded-lg bg-[#111915]/70 px-3.5 py-1.5 text-xs text-[#F2F5F0]/85">
            WASD or Arrows to walk · Hold Shift to run · Drag to rotate camera
          </p>
        </div>
      )}

      {/* Small character loading indicator */}
      {!webglError && loadState === 'loading' && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute inset-x-0 top-20 z-20 flex justify-center px-4"
        >
          <div className="inline-flex items-center gap-2 rounded-lg bg-[#111915]/82 px-3 py-1.5 text-xs font-medium text-[#F2F5F0] shadow-md">
            <CircleNotch
              size={14}
              weight="bold"
              className="animate-spin"
              aria-hidden="true"
            />
            <span>Loading character...</span>
          </div>
        </div>
      )}

      {/* Character load error & retry prompt */}
      {!webglError && loadState === 'error' && (
        <div
          role="alert"
          className="absolute inset-0 z-30 flex items-center justify-center bg-[#111915]/25 p-6 text-center"
        >
          <div className="max-w-xs rounded-xl bg-white p-5 text-[#14201A] shadow-lg">
            <h2
              className="mb-1.5 text-base font-bold"
              style={{ fontFamily: SYNE_FONT }}
            >
              Character Failed to Load
            </h2>
            <p className="mb-4 text-xs leading-relaxed text-[#14201A]/75">
              Could not load the student model files. Check your connection and
              try again.
            </p>
            <button
              type="button"
              onClick={() => sceneRef.current?.retryLoad()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#14201A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#23352b] active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14201A]"
            >
              <ArrowClockwise size={15} weight="bold" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      )}

      {/* WebGL unavailable fallback */}
      {webglError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#DCEBF6] p-6 text-center">
          <div className="max-w-sm rounded-xl bg-white p-6 text-[#14201A] shadow-lg">
            <h2
              className="mb-2 text-lg font-bold"
              style={{ fontFamily: SYNE_FONT }}
            >
              3D Graphics Unavailable
            </h2>
            <p className="text-sm text-[#14201A]/75">{webglError}</p>
          </div>
        </div>
      )}
    </div>
  )
}
