import React from 'react'
import { AnimatePresence, m } from 'motion/react'
import { useMotionOk } from '../hooks/useMotionOk'
import { MOTION_EASE } from '../lib/motionTokens'

export interface SwapTextProps {
  text: string
  labels?: readonly string[]
  className?: string
}

export const SwapText: React.FC<SwapTextProps> = ({
  text,
  labels,
  className = ''
}) => {
  const motionOk = useMotionOk()
  const sizerLabels = labels && labels.length > 0 ? labels : [text]

  return (
    <span
      className={`relative inline-grid items-center justify-items-center overflow-hidden align-middle ${className}`}
    >
      {sizerLabels.map((label, idx) => (
        <span
          key={`${idx}-${label}`}
          aria-hidden="true"
          className="invisible col-start-1 row-start-1 select-none pointer-events-none whitespace-nowrap"
        >
          {label}
        </span>
      ))}

      {motionOk ? (
        <AnimatePresence mode="popLayout" initial={false}>
          <m.span
            key={text}
            initial={{ y: 8, opacity: 0, filter: 'blur(2px)' }}
            animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
            exit={{ y: -8, opacity: 0, filter: 'blur(2px)' }}
            transition={{ duration: 0.2, ease: MOTION_EASE }}
            className="col-start-1 row-start-1 whitespace-nowrap"
          >
            {text}
          </m.span>
        </AnimatePresence>
      ) : (
        <span className="col-start-1 row-start-1 whitespace-nowrap">
          {text}
        </span>
      )}
    </span>
  )
}
