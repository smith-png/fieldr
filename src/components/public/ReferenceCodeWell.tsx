import React, { useEffect, useRef, useState } from 'react'
import { Check, Copy, LinkSimple } from '@phosphor-icons/react'
import { PUBLIC_BTN_SECONDARY, PUBLIC_WELL } from './publicStyles'

export interface ReferenceCodeWellProps {
  label?: string
  code: string
  statusPath: string
  helperText?: string
  action?: React.ReactNode
}

export const ReferenceCodeWell: React.FC<ReferenceCodeWellProps> = ({
  label = 'Reference code',
  code,
  statusPath,
  helperText,
  action
}) => {
  const [copiedMode, setCopiedMode] = useState<'code' | 'link' | null>(null)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
    }
  }, [])

  const triggerCopied = (mode: 'code' | 'link') => {
    setCopiedMode(mode)
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      setCopiedMode(null)
    }, 2000)
  }

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code)
      triggerCopied('code')
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }

  const handleCopyLink = async () => {
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : ''
      await navigator.clipboard.writeText(`${origin}${statusPath}`)
      triggerCopied('link')
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }

  return (
    <div className={`${PUBLIC_WELL} p-4 sm:p-5 space-y-3`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-mono uppercase tracking-widest text-muted">{label}</p>
          <p className="font-mono text-lg sm:text-xl font-medium text-text tabular-nums mt-0.5 break-all">
            {code}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyCode()}
            className={`${PUBLIC_BTN_SECONDARY} min-h-[40px] px-4 text-xs shrink-0`}
          >
            {copiedMode === 'code' ? (
              <Check size={15} weight="bold" />
            ) : (
              <Copy size={15} weight="regular" />
            )}
            <span>{copiedMode === 'code' ? 'Copied' : 'Copy'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className={`${PUBLIC_BTN_SECONDARY} min-h-[40px] px-4 text-xs shrink-0`}
          >
            {copiedMode === 'link' ? (
              <Check size={15} weight="bold" />
            ) : (
              <LinkSimple size={15} weight="regular" />
            )}
            <span>{copiedMode === 'link' ? 'Link copied' : 'Copy status link'}</span>
          </button>

          {action}
        </div>
      </div>

      {helperText && <p className="text-xs text-muted leading-relaxed">{helperText}</p>}
    </div>
  )
}
