import React, { useEffect, useState } from 'react'
import { WifiSlash } from '@phosphor-icons/react'
import { useConnectionStatus } from '../../hooks/useConnectionStatus'

function formatAgo(from: number | null, now: number): string {
  if (!from) return 'Last synced: unknown'
  const seconds = Math.max(0, Math.round((now - from) / 1000))
  if (seconds < 60) return `Last synced ${seconds} s ago`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `Last synced ${minutes} min ago`
  return `Last synced ${Math.floor(minutes / 60)} h ago`
}

/** Slim banner shown only when the connection is down. Hidden when healthy. */
export const ConnectionBanner: React.FC = () => {
  const { online, realtimeOk, lastSyncedAt } = useConnectionStatus()
  const unhealthy = !online || !realtimeOk
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!unhealthy) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [unhealthy])

  if (!unhealthy) return null

  const message = !online
    ? 'Offline. Changes will not sync.'
    : 'Live updates are reconnecting.'

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-0 inset-x-0 z-[60] flex items-center justify-center gap-2 px-4 py-1.5 bg-error text-white text-xs font-medium shadow-md"
    >
      <WifiSlash size={14} weight="bold" aria-hidden="true" />
      <span>
        {message} {formatAgo(lastSyncedAt, now)}
      </span>
    </div>
  )
}
