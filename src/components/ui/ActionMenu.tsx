import React, { useEffect } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { useMotionOk } from '../../hooks/useMotionOk'
import { MOTION_EASE } from '../../lib/motionTokens'

export interface ActionMenuItem {
  key: string
  label: string
  icon?: React.ReactNode
  meta?: React.ReactNode
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
  dividerBefore?: boolean
}

export interface ActionMenuProps {
  isOpen: boolean
  onClose: () => void
  containerRef: React.RefObject<HTMLElement | null>
  ariaLabel: string
  items: readonly ActionMenuItem[]
  align?: 'right' | 'left'
  className?: string
}

export const ActionMenu: React.FC<ActionMenuProps> = ({
  isOpen,
  onClose,
  containerRef,
  ariaLabel,
  items,
  align = 'right',
  className = ''
}) => {
  const motionOk = useMotionOk()

  useEffect(() => {
    if (!isOpen) return
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onClose, containerRef])

  return (
    <AnimatePresence>
      {isOpen && (
        <m.div
          role="menu"
          aria-label={ariaLabel}
          initial={motionOk ? { opacity: 0, scale: 0.95 } : { opacity: 1, scale: 1 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={motionOk ? { opacity: 0, scale: 0.95 } : { opacity: 0 }}
          transition={
            motionOk
              ? { duration: 0.18, ease: MOTION_EASE }
              : { duration: 0 }
          }
          className={`absolute ${
            align === 'right' ? 'right-0 origin-top-right' : 'left-0 origin-top-left'
          } mt-1.5 rounded-2xl border border-border bg-surface shadow-xl p-1.5 z-30 ${className}`}
        >
          {items.map((item, idx) => (
            <React.Fragment key={item.key}>
              {item.dividerBefore && <div className="my-1 border-t border-border" />}
              <m.button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={item.onSelect}
                initial={motionOk ? { opacity: 0, y: -4 } : false}
                animate={{ opacity: 1, y: 0 }}
                exit={
                  motionOk
                    ? {
                        opacity: 0,
                        y: -3,
                        transition: {
                          duration: 0.12,
                          delay: (items.length - 1 - idx) * 0.015,
                          ease: MOTION_EASE
                        }
                      }
                    : undefined
                }
                transition={
                  motionOk
                    ? { duration: 0.15, delay: idx * 0.025, ease: MOTION_EASE }
                    : { duration: 0 }
                }
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between gap-3 transition-colors disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright ${
                  item.danger
                    ? 'text-error hover:bg-error/10'
                    : 'text-text hover:bg-surface-2'
                }`}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.meta}
              </m.button>
            </React.Fragment>
          ))}
        </m.div>
      )}
    </AnimatePresence>
  )
}
