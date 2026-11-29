import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/data/client'

export interface ConnectionStatus {
  /** Browser reports a network connection. */
  online: boolean
  /** Realtime socket has been connected recently (false only after a short grace period). */
  realtimeOk: boolean
  /** Last time both the network and the realtime socket were seen healthy. */
  lastSyncedAt: number | null
}

const POLL_MS = 3000
// Do not flag realtime as down until it has been down this long (covers page load and quick reconnects).
const REALTIME_GRACE_MS = 8000

/**
 * Read-only view of connection health. It does not create, change or close any
 * realtime channel: it only asks the shared client whether its socket is connected.
 */
export function useConnectionStatus(): ConnectionStatus {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  )
  const [realtimeOk, setRealtimeOk] = useState(true)
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(() => Date.now())
  const downSinceRef = useRef<number | null>(null)

  useEffect(() => {
    const handleOnline = () => setOnline(true)
    const handleOffline = () => setOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  useEffect(() => {
    const check = () => {
      const now = Date.now()
      const browserOnline = typeof navigator === 'undefined' ? true : navigator.onLine
      setOnline(browserOnline)

      let socketConnected: boolean
      try {
        socketConnected = supabase ? supabase.realtime.isConnected() : true
      } catch {
        socketConnected = true
      }

      if (socketConnected) {
        downSinceRef.current = null
        setRealtimeOk(true)
        if (browserOnline) setLastSyncedAt(now)
        return
      }

      if (downSinceRef.current === null) downSinceRef.current = now
      if (now - downSinceRef.current >= REALTIME_GRACE_MS) {
        setRealtimeOk(false)
      }
    }

    check()
    const timer = setInterval(check, POLL_MS)
    return () => clearInterval(timer)
  }, [])

  return { online, realtimeOk, lastSyncedAt }
}
