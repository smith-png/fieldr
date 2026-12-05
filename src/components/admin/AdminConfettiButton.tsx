import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { Confetti } from '@phosphor-icons/react'
import { Button } from '../ui'
import { triggerConfetti } from '../../lib/data'

const CONFETTI_COOLDOWN_MS = 4000
const CONFETTI_ERROR_MS = 3000

interface AdminConfettiContextValue {
  isCoolingDown: boolean
  cooldownStartedAt: number | null
  confettiError: string | null
  hasActiveSeason: boolean
  onTriggerConfetti: () => Promise<void>
}

const AdminConfettiContext = createContext<AdminConfettiContextValue | null>(null)

interface AdminConfettiProviderProps {
  activeSeasonId: string | null
  children: React.ReactNode
}

export const AdminConfettiProvider: React.FC<AdminConfettiProviderProps> = ({
  activeSeasonId,
  children
}) => {
  const [isCoolingDown, setIsCoolingDown] = useState(false)
  const [cooldownStartedAt, setCooldownStartedAt] = useState<number | null>(null)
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

  const onTriggerConfetti = useCallback(async () => {
    if (isCoolingDown) return
    if (!activeSeasonId) {
      showConfettiErrorToast('No active season')
      return
    }

    setIsCoolingDown(true)
    setCooldownStartedAt(Date.now())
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
      setCooldownStartedAt(null)
      cooldownTimerRef.current = null
    }, CONFETTI_COOLDOWN_MS)

    try {
      await triggerConfetti(activeSeasonId)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to trigger confetti'
      showConfettiErrorToast(msg)
    }
  }, [activeSeasonId, isCoolingDown, showConfettiErrorToast])

  const value = useMemo<AdminConfettiContextValue>(
    () => ({
      isCoolingDown,
      cooldownStartedAt,
      confettiError,
      hasActiveSeason: Boolean(activeSeasonId),
      onTriggerConfetti
    }),
    [activeSeasonId, confettiError, cooldownStartedAt, isCoolingDown, onTriggerConfetti]
  )

  return (
    <AdminConfettiContext.Provider value={value}>
      {children}
    </AdminConfettiContext.Provider>
  )
}

export const AdminConfettiButton: React.FC = () => {
  const ctx = useContext(AdminConfettiContext)

  const isCoolingDown = ctx?.isCoolingDown ?? false
  const cooldownStartedAt = ctx?.cooldownStartedAt ?? null
  const confettiError = ctx?.confettiError ?? null
  const hasActiveSeason = ctx?.hasActiveSeason ?? false

  const cooldownBarDelayMs = useMemo(() => {
    if (!isCoolingDown || cooldownStartedAt === null) return 0
    return Math.min(CONFETTI_COOLDOWN_MS, Math.max(0, Date.now() - cooldownStartedAt))
  }, [isCoolingDown, cooldownStartedAt])

  if (!ctx) return null

  return (
    <div className="relative inline-flex shrink-0">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        title="Confetti"
        aria-label="Confetti"
        disabled={isCoolingDown || !hasActiveSeason}
        onClick={() => void ctx.onTriggerConfetti()}
        className="frost relative overflow-hidden min-h-[44px]! px-4! py-2! gap-2! rounded-xl! text-xs font-medium hover:border-accent-bright motion-reduce:transition-none motion-reduce:active:scale-100 whitespace-nowrap"
      >
        <Confetti
          size={18}
          weight="light"
          aria-hidden="true"
          className="text-accent-bright shrink-0"
        />
        <span>Confetti</span>

        {isCoolingDown && (
          <span
            aria-hidden="true"
            className="absolute bottom-0 left-0 right-0 h-[2px] bg-border/50 pointer-events-none overflow-hidden"
          >
            <span
              style={
                cooldownBarDelayMs > 0
                  ? { animationDelay: `-${cooldownBarDelayMs}ms` }
                  : undefined
              }
              className="block h-full w-full bg-accent-bright origin-left [animation:fieldrConfettiCooldownBar_4s_linear_forwards]"
            />
          </span>
        )}
      </Button>

      {confettiError && (
        <div
          role="alert"
          className="absolute top-full right-0 mt-2 z-40 px-3 py-1.5 rounded-xl bg-menu-bg border border-error/60 text-error text-xs font-mono shadow-lg whitespace-nowrap"
        >
          {confettiError}
        </div>
      )}
    </div>
  )
}
