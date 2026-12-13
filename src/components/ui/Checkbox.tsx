import React from 'react'
import { m } from 'motion/react'
import { useMotionOk } from '../../hooks/useMotionOk'
import { MOTION_EASE } from '../../lib/motionTokens'

export interface CheckboxProps {
  id?: string
  name?: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
  ariaLabel?: string
  ariaDescribedBy?: string
  className?: string
  boxClassName?: string
  children?: React.ReactNode
  alignTop?: boolean
}

export const Checkbox: React.FC<CheckboxProps> = ({
  id,
  name,
  checked,
  onChange,
  disabled = false,
  ariaLabel,
  ariaDescribedBy,
  className = '',
  boxClassName = '',
  children,
  alignTop = false
}) => {
  const motionOk = useMotionOk()

  return (
    <label
      htmlFor={id}
      className={`relative inline-flex ${
        alignTop ? 'items-start' : 'items-center'
      } gap-3 select-none ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      } ${className}`}
    >
      <span
        className={`relative inline-flex items-center justify-center w-5 h-5 shrink-0 ${
          alignTop ? 'mt-0.5' : ''
        }`}
      >
        {/* 44px minimum touch target without altering visual layout */}
        <span aria-hidden="true" className="absolute -inset-3" />
        <input
          id={id}
          name={name}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          aria-label={ariaLabel}
          aria-describedby={ariaDescribedBy}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors duration-150 motion-reduce:transition-none peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-accent-bright peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-surface ${
            checked
              ? 'bg-accent border-accent text-btn-fg'
              : 'bg-bg border-border-strong text-transparent hover:border-accent-bright/70'
          } ${boxClassName}`}
        >
          <svg
            viewBox="0 0 16 16"
            className="w-3.5 h-3.5"
            fill="none"
            aria-hidden="true"
          >
            <m.path
              d="M3.25 8.25L6.5 11.5L12.75 4.75"
              stroke="currentColor"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={false}
              animate={{
                pathLength: checked ? 1 : 0,
                opacity: checked ? 1 : 0
              }}
              transition={
                motionOk
                  ? { duration: 0.2, ease: MOTION_EASE }
                  : { duration: 0 }
              }
            />
          </svg>
        </span>
      </span>
      {children}
    </label>
  )
}
