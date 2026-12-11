import { useSyncExternalStore } from 'react'

// Shared 1-second clock that pauses while the document tab is hidden.
const listeners = new Set<() => void>()
let tickTimer: ReturnType<typeof setInterval> | null = null
let currentTickMs = Date.now()

function notifyTick(): void {
  currentTickMs = Date.now()
  listeners.forEach((listener) => listener())
}

function stopTimer(): void {
  if (tickTimer !== null) {
    clearInterval(tickTimer)
    tickTimer = null
  }
}

function startTimer(): void {
  if (tickTimer !== null) return
  tickTimer = setInterval(notifyTick, 1000)
}

function handleVisibilityChange(): void {
  if (document.visibilityState === 'hidden') {
    stopTimer()
  } else if (listeners.size > 0) {
    startTimer()
    notifyTick()
  }
}

function subscribeVisibleSecondTick(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1) {
    currentTickMs = Date.now()
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange)
    }
    if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
      startTimer()
    }
  }

  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      stopTimer()
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange)
      }
    }
  }
}

export function useVisibleSecondTick(): number
export function useVisibleSecondTick<T>(selector: (nowMs: number) => T, serverValue: T): T
export function useVisibleSecondTick<T>(
  selector?: (nowMs: number) => T,
  serverValue?: T
): number | T {
  return useSyncExternalStore(
    subscribeVisibleSecondTick,
    () => (selector ? selector(currentTickMs) : currentTickMs),
    () => (selector ? (serverValue as T) : 0)
  )
}
