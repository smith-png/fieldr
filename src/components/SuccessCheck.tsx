import React from 'react'
import { m } from 'motion/react'
import { useMotionOk } from '../hooks/useMotionOk'
import { MOTION_EASE } from '../lib/motionTokens'

export interface SuccessCheckProps {
  size?: number
  strokeWidth?: number
  className?: string
  ariaHidden?: boolean
}

export const SuccessCheck: React.FC<SuccessCheckProps> = ({
  size = 24,
  strokeWidth = 2,
  className = '',
  ariaHidden = true
}) => {
  const motionOk = useMotionOk()

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden={ariaHidden}
      className={`shrink-0 ${className}`}
    >
      {motionOk ? (
        <>
          <m.circle
            cx="12"
            cy="12"
            r="9.5"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0.4 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.3, ease: MOTION_EASE }}
          />
          <m.path
            d="M8 12.4l2.7 2.7 5.5-5.7"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.28, delay: 0.17, ease: MOTION_EASE }}
          />
        </>
      ) : (
        <>
          <circle
            cx="12"
            cy="12"
            r="9.5"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <path
            d="M8 12.4l2.7 2.7 5.5-5.7"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  )
}
