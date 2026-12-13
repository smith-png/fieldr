import React, { useCallback, useEffect, useRef, useState } from 'react'
import { WarningCircle } from '@phosphor-icons/react'
import { renderBallSvg } from '../home/HeroBalls'
import { SuccessCheck } from '../SuccessCheck'
import { useShake } from '../../hooks/useShake'
import { SPORTS } from '../../lib/sports'
import type { SportSlug } from '../../lib/sports'

/**
 * Light "are you human" check for public forms: hold a button, then tap the named
 * sport among three illustrations.
 *
 * This is friction for casual bots only. It runs entirely in the browser, so it is
 * NOT a security control; the honeypot, the minimum-time check and server rules do
 * the real work. Do not describe it as security anywhere in the UI or docs.
 */

const HOLD_MS = 800
const RELEASE_MS = 220

type Stage = 'hold' | 'pick' | 'done'

interface HumanCheckProps {
  /** Called once when both steps are complete. */
  onVerified: () => void
  /** Disable the check (for example while the form is submitting). */
  disabled?: boolean
}

const SLUGS = SPORTS.map((s) => s.slug as SportSlug)
const LABELS = Object.fromEntries(SPORTS.map((s) => [s.slug, s.label])) as Record<SportSlug, string>

function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function newRound(previous?: SportSlug): { target: SportSlug; order: SportSlug[] } {
  const pool = SLUGS.filter((s) => s !== previous)
  const target = pool[Math.floor(Math.random() * pool.length)] ?? SLUGS[0]
  return { target, order: shuffled(SLUGS) }
}

export const HumanCheck: React.FC<HumanCheckProps> = ({ onVerified, disabled = false }) => {
  const [stage, setStage] = useState<Stage>('hold')
  const [holding, setHolding] = useState(false)
  const [round, setRound] = useState(() => newRound())
  const [message, setMessage] = useState<string | null>(null)
  const timerRef = useRef<number | null>(null)
  const { ref: boxRef, flashClass, triggerShake } = useShake<HTMLDivElement>()

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  useEffect(() => clearTimer, [clearTimer])

  const startHold = useCallback(() => {
    if (disabled || stage !== 'hold' || timerRef.current !== null) return
    setMessage(null)
    setHolding(true)
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      setHolding(false)
      setStage('pick')
    }, HOLD_MS)
  }, [disabled, stage])

  const endHold = useCallback(() => {
    if (timerRef.current === null) return
    clearTimer()
    setHolding(false)
    setMessage('Keep holding the button until it fills.')
    triggerShake()
  }, [clearTimer, triggerShake])

  const handlePick = (slug: SportSlug) => {
    if (disabled || stage !== 'pick') return
    if (slug === round.target) {
      setMessage(null)
      setStage('done')
      onVerified()
      return
    }
    setMessage('That was not the right one. Try this one instead.')
    triggerShake()
    setRound((prev) => newRound(prev.target))
  }

  const isDone = stage === 'done'

  return (
    <div
      ref={boxRef}
      className={`bg-bg border border-border rounded-2xl p-4 sm:p-5 space-y-3 transition-colors duration-150 motion-reduce:transition-none ${flashClass}`}
      data-human-check
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-syne font-bold text-base text-text tracking-tight">Quick check</h3>
        {isDone && (
          <span
            role="status"
            className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-accent-bright/15 border border-accent-bright/40 text-xs font-medium text-accent-bright"
          >
            <SuccessCheck size={14} strokeWidth={2.2} />
            Verified
          </span>
        )}
      </div>

      {stage === 'hold' && (
        <>
          <p className="text-xs text-muted">Press and hold the button to continue.</p>
          <button
            type="button"
            disabled={disabled}
            aria-label="Hold to verify. Press and hold for about one second."
            onPointerDown={(e) => {
              try {
                e.currentTarget.setPointerCapture(e.pointerId)
              } catch {
                // Capture is optional; pointerleave still ends the hold
              }
              startHold()
            }}
            onPointerUp={endHold}
            onPointerCancel={endHold}
            onPointerLeave={endHold}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                e.preventDefault()
                startHold()
              }
            }}
            onKeyUp={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault()
                endHold()
              }
            }}
            onBlur={endHold}
            className="relative w-full min-h-[48px] overflow-hidden rounded-full border border-border bg-surface-2 text-text text-sm font-medium select-none cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright [-webkit-touch-callout:none] [-webkit-tap-highlight-color:transparent] touch-none"
          >
            <span
              aria-hidden="true"
              className="absolute inset-0 origin-left bg-accent-bright/35 motion-reduce:transition-none"
              style={{
                transform: holding ? 'scaleX(1)' : 'scaleX(0)',
                transition: `transform ${holding ? HOLD_MS : RELEASE_MS}ms ${holding ? 'linear' : 'ease-out'}`
              }}
            />
            <span className="relative z-10 font-syne font-bold tracking-tight">
              {holding ? 'Keep holding' : 'Hold to verify'}
            </span>
          </button>
        </>
      )}

      {stage === 'pick' && (
        <>
          <p className="text-xs text-muted">
            Tap the scene for <span className="font-medium text-text">{LABELS[round.target]}</span>.
          </p>
          <div className="grid grid-cols-3 gap-2">
            {round.order.map((slug) => (
              <button
                key={`${slug}-${round.order.join('')}`}
                type="button"
                disabled={disabled}
                aria-label={LABELS[slug]}
                onClick={() => handlePick(slug)}
                className="relative flex items-center justify-center aspect-[8/5] min-h-[52px] overflow-hidden rounded-xl border border-border bg-surface-2 cursor-pointer active:scale-[0.97] transition-[transform,border-color] duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 hover:border-accent-bright/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright disabled:opacity-50"
              >
                {renderBallSvg(slug, 'w-9 h-9 sm:w-10 sm:h-10 pointer-events-none')}
              </button>
            ))}
          </div>
        </>
      )}

      {isDone && <p className="text-xs text-muted">Thanks. You can submit now.</p>}

      <div aria-live="polite" className="min-h-0">
        {message && (
          <p className="flex items-start gap-2 text-xs text-error">
            <WarningCircle size={14} weight="regular" className="shrink-0 mt-px" aria-hidden="true" />
            <span>{message}</span>
          </p>
        )}
      </div>
    </div>
  )
}
