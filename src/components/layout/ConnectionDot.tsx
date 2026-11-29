import React from 'react'
import { useConnectionStatus } from '../../hooks/useConnectionStatus'

/** Small status dot for the projector corner: green healthy, amber reconnecting, red offline. */
export const ConnectionDot: React.FC = () => {
  const { online, realtimeOk } = useConnectionStatus()
  const state = !online ? 'offline' : !realtimeOk ? 'reconnecting' : 'healthy'
  const color =
    state === 'healthy' ? '#16a34a' : state === 'reconnecting' ? '#f59e0b' : '#dc2626'
  const label =
    state === 'healthy' ? 'Connected' : state === 'reconnecting' ? 'Reconnecting' : 'Offline'

  return (
    <span
      role="img"
      aria-label={`Connection: ${label}`}
      title={`Connection: ${label}`}
      className="fixed bottom-2 right-2 z-50 w-1.5 h-1.5 rounded-full pointer-events-none"
      style={{ backgroundColor: color }}
    />
  )
}
