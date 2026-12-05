import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Confetti } from '@phosphor-icons/react'
import { triggerConfetti } from '../../lib/data'

const CONFETTI_COOLDOWN_MS = 4000
const CONFETTI_ERROR_MS = 3000

interface AdminConfettiButtonProps {
  activeSeasonId: string | null
}

export const AdminConfettiButton: React.FC<AdminConfettiButtonProps> = ({
  activeSeasonId
}) => {
  const [isCoolingDown, setIsCoolingDown] = useState(false)
  const [confettiError, setConfettiError] = useState<string | null>(null)
  const cooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (cooldownTimerRef.current) {
        clearTimeout(cooldownTimerRef.current)
      }
      if (errorTimerRef.current) {
        clearTimeout(errorTimerRef.current)
      }
    }
  }, [])

  const showConfettiErrorToast = useCallback((message: string) => {
    setConfettiError(message)
    if (errorTimerRef.current) {
      clearTimeout(errorTimerRef.current)
    }
    errorTimerRef.current = setTimeout(() => {
      setConfettiError(null)
      errorTimerRef.current = null
    }, CONFETTI_ERROR_MS)
  }, [])

  const handleTriggerConfetti = useCallback(async () => {
    if (isCoolingDown) return
    if (!activeSeasonId) {
      showConfettiErrorToast('No active season')
      return
    }

    setIsCoolingDown(true)
    setConfettiError(null)
    if (errorTimerRef.current) {
      clearTimeout(errorTimerRef.current)
      errorTimerRef.current = null
    }

    if (cooldownTimerRef.current) {
      clearTimeout(cooldownTimerRef.current)
    }
    cooldownTimerRef.current = setTimeout(() => {
      setIsCoolingDown(false)
      cooldownTimerRef.current = null
    }, CONFETTI_COOLDOWN_MS)

    try {
      await triggerConfetti(activeSeasonId)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to trigger confetti'
      showConfettiErrorToast(msg)
    }
  }, [activeSeasonId, isCoolingDown, showConfettiErrorToast])

  const hasActiveSeason = Boolean(activeSeasonId)

  return (
    <div className="admin-confetti-floating fixed z-[25]">
      <button
        type="button"
        title="Confetti"
        aria-label="Confetti"
        disabled={isCoolingDown || !hasActiveSeason}
        onClick={() => void handleTriggerConfetti()}
        className="frost relative overflow-hidden w-16 h-16 rounded-[20px] border border-border shadow-lg inline-flex items-center justify-center text-text cursor-pointer transition-[border-color,transform,opacity] duration-150 hover:border-accent-bright active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright disabled:opacity-40 disabled:pointer-events-none disabled:active:scale-100 motion-reduce:transition-none motion-reduce:active:scale-100"
      >
        <Confetti
          size={28}
          weight="light"
          aria-hidden="true"
          className="text-accent-bright shrink-0"
        />

        {isCoolingDown && (
          <span
            aria-hidden="true"
            className="absolute bottom-2 left-3 right-3 h-[2px] rounded-full bg-border/50 pointer-events-none overflow-hidden"
          >
            <span className="block h-full w-full rounded-full bg-accent-bright origin-left [animation:fieldrConfettiCooldownBar_4s_linear_forwards]" />
          </span>
        )}
      </button>

      {confettiError && (
        <div
          role="alert"
          className="absolute top-full right-0 mt-2 px-3 py-1.5 rounded-xl bg-menu-bg border border-error/60 text-error text-xs font-mono shadow-lg whitespace-nowrap"
        >
          {confettiError}
        </div>
      )}
    </div>
  )
}
