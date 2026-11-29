import React, { useMemo } from 'react'
import DotMatrixBoard, { type DotMatrixMessageInput } from '../public/DotMatrixBoard'

const BROADCAST_PAGE_HOLD_MS = 7000

export interface IdleBoardProps {
  broadcastMessage: string
}

export const IdleBoard: React.FC<IdleBoardProps> = ({ broadcastMessage }) => {
  const trimmedBroadcast = (broadcastMessage || '').trim()

  const messages = useMemo<DotMatrixMessageInput[]>(() => {
    if (!trimmedBroadcast) return []
    return [
      {
        headline: trimmedBroadcast.toUpperCase(),
        tone: 'green',
      },
    ]
  }, [trimmedBroadcast])

  return (
    <div className="w-[min(92vw,1800px,calc(60vh*21/9))] max-w-full aspect-[21/9] mx-auto">
      <DotMatrixBoard
        messages={messages}
        holdMs={BROADCAST_PAGE_HOLD_MS}
        variant="projector"
        palette="projector"
        shape="wide"
        longTextMode="roll"
        loop={true}
        ariaLabel={
          trimmedBroadcast
            ? `Projector announcement: ${trimmedBroadcast}`
            : 'Projector display board'
        }
      />
    </div>
  )
}

export default IdleBoard
