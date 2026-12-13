import React, { useEffect, useRef, useState } from 'react'
import { animate } from 'motion/react'
import { useMotionOk } from '../hooks/useMotionOk'
import { MOTION_EASE } from '../lib/motionTokens'

export interface AnimatedNumberProps {
  value: number
  format?: (value: number) => string
  duration?: number
  className?: string
}

const defaultFormat = (value: number) => Math.round(value).toLocaleString()

export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  format = defaultFormat,
  duration = 0.6,
  className = ''
}) => {
  const safeValue = Number.isFinite(value) ? value : 0
  const motionOk = useMotionOk()
  const [displayValue, setDisplayValue] = useState<number>(safeValue)
  const prevValueRef = useRef<number>(safeValue)
  const [sizerText, setSizerText] = useState<string>(() => format(safeValue))

  useEffect(() => {
    const from = prevValueRef.current
    if (from === safeValue) return
    prevValueRef.current = safeValue

    const fromFormatted = format(from)
    const toFormatted = format(safeValue)

    if (!motionOk) {
      setDisplayValue(safeValue)
      setSizerText(toFormatted)
      return
    }

    setSizerText(fromFormatted.length >= toFormatted.length ? fromFormatted : toFormatted)

    const useIntegerRounding = Number.isInteger(from) && Number.isInteger(safeValue)
    const controls = animate(from, safeValue, {
      duration,
      ease: MOTION_EASE,
      onUpdate: (latest) => {
        setDisplayValue(useIntegerRounding ? Math.round(latest) : latest)
      },
      onComplete: () => {
        setDisplayValue(safeValue)
        setSizerText(toFormatted)
      }
    })

    return () => {
      controls.stop()
    }
  }, [safeValue, duration, motionOk, format])

  const formattedDisplay = format(displayValue)
  const formattedTarget = format(safeValue)
  const reserved = sizerText.length >= formattedTarget.length ? sizerText : formattedTarget

  return (
    <span className={`inline-grid tabular-nums ${className}`}>
      <span
        aria-hidden="true"
        className="invisible col-start-1 row-start-1 select-none pointer-events-none whitespace-nowrap"
      >
        {reserved}
      </span>
      <span className="col-start-1 row-start-1 whitespace-nowrap">
        {formattedDisplay}
      </span>
    </span>
  )
}
