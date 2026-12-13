import { useCallback, useEffect, useRef, useState } from 'react'
import { animate } from 'motion/react'
import { useMotionOk } from './useMotionOk'
import { MOTION_EASE } from '../lib/motionTokens'

export interface UseShakeResult<T extends HTMLElement> {
  ref: React.RefObject<T | null>
  isFlashing: boolean
  flashClass: string
  triggerShake: () => void
}

const FLASH_DURATION_MS = 450

export function useShake<T extends HTMLElement = HTMLDivElement>(): UseShakeResult<T> {
  const ref = useRef<T | null>(null)
  const timerRef = useRef<number | null>(null)
  const animRef = useRef<{ stop: () => void } | null>(null)
  const [isFlashing, setIsFlashing] = useState(false)
  const motionOk = useMotionOk()

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
      animRef.current?.stop()
    }
  }, [])

  const triggerShake = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
    }
    setIsFlashing(true)
    timerRef.current = window.setTimeout(() => {
      setIsFlashing(false)
      timerRef.current = null
    }, FLASH_DURATION_MS)

    if (!motionOk || !ref.current) return

    animRef.current?.stop()
    animRef.current = animate(
      ref.current,
      { x: [0, -6, 6, -5, 5, -2, 0] },
      { duration: 0.35, ease: MOTION_EASE }
    )
  }, [motionOk])

  const flashClass = isFlashing
    ? '!border-error ring-2 ring-error/25'
    : ''

  return { ref, isFlashing, flashClass, triggerShake }
}
