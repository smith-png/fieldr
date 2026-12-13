import { useEffect, useState } from 'react'

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

function readMotionOk(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true
  }
  return !window.matchMedia(REDUCED_MOTION_QUERY).matches
}

export function useMotionOk(): boolean {
  const [motionOk, setMotionOk] = useState<boolean>(readMotionOk)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return
    }
    const mq = window.matchMedia(REDUCED_MOTION_QUERY)
    const update = () => setMotionOk(!mq.matches)
    update()

    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update)
      return () => mq.removeEventListener('change', update)
    }
    mq.addListener(update)
    return () => mq.removeListener(update)
  }, [])

  return motionOk
}
