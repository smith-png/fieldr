import React, { useEffect, useRef } from 'react'
import { X } from '@phosphor-icons/react'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'

export interface DialogProps {
  isOpen: boolean
  onClose: () => void
  eyebrow?: string
  title?: string
  description?: string
  children: React.ReactNode
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl'
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl'
  className?: string
  showCloseButton?: boolean
  frosted?: boolean
}

const maxWidthMap = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl'
}

export const Dialog: React.FC<DialogProps> = ({
  isOpen,
  onClose,
  eyebrow,
  title,
  description,
  children,
  maxWidth,
  size = 'md',
  className = '',
  showCloseButton = true,
  frosted = true
}) => {
  const effectiveWidth = maxWidth || size
  const dialogRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useBodyScrollLock(isOpen)

  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  if (!isOpen) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? 'dialog-title' : undefined}
      aria-describedby={description ? 'dialog-description' : undefined}
      className="fixed inset-0 z-50 bg-scrim flex items-center justify-center p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose()
        }
      }}
    >
      <div
        ref={dialogRef}
        className={`${frosted ? 'frost-strong' : 'bg-surface'} border border-border rounded-2xl p-6 shadow-2xl w-full ${maxWidthMap[effectiveWidth]} max-h-[90dvh] overflow-y-auto my-auto ${className}`}
      >
        {(eyebrow || title || showCloseButton) && (
          <div className="flex items-start justify-between gap-4 mb-5">
            <div className="min-w-0">
              {eyebrow && (
                <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-muted mb-1 truncate">
                  {eyebrow}
                </span>
              )}
              {title && (
                <h3
                  id="dialog-title"
                  className="text-lg font-syne font-bold text-text tracking-tight leading-snug"
                >
                  {title}
                </h3>
              )}
              {description && (
                <p
                  id="dialog-description"
                  className="text-xs font-light text-muted mt-1 leading-relaxed"
                >
                  {description}
                </p>
              )}
            </div>
            {showCloseButton && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="relative hit-44 p-1.5 rounded-lg text-muted hover:text-text hover:bg-surface-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
              >
                <X size={18} weight="bold" />
              </button>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  )
}
