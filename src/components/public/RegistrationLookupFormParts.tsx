import React from 'react'
import { MagnifyingGlass, WarningCircle } from '@phosphor-icons/react'
import { HumanCheck } from './HumanCheck'
import { PUBLIC_BTN_PRIMARY, PUBLIC_ERROR_BANNER } from './publicStyles'

export interface LookupHoneypotProps {
  id: string
  value: string
  onChange: (value: string) => void
}

export const LookupHoneypot: React.FC<LookupHoneypotProps> = ({ id, value, onChange }) => (
  <div
    aria-hidden="true"
    className="absolute -left-[9999px] top-auto w-px h-px overflow-hidden opacity-0 pointer-events-none"
  >
    <label htmlFor={id}>Website</label>
    <input
      id={id}
      name="website"
      type="text"
      tabIndex={-1}
      autoComplete="off"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  </div>
)

export interface LookupHumanCheckProps {
  id?: string
  checkKey: number
  onVerified: () => void
  disabled?: boolean
}

export const LookupHumanCheck: React.FC<LookupHumanCheckProps> = ({
  id = 'status-human-check',
  checkKey,
  onVerified,
  disabled = false
}) => (
  <div id={id} tabIndex={-1}>
    <HumanCheck key={checkKey} onVerified={onVerified} disabled={disabled} />
  </div>
)

export interface LookupErrorBannerProps {
  error: string | null
}

export const LookupErrorBanner: React.FC<LookupErrorBannerProps> = ({ error }) => {
  if (!error) return null
  return (
    <div role="alert" className={PUBLIC_ERROR_BANNER}>
      <WarningCircle size={16} weight="regular" className="text-error shrink-0" />
      <span>{error}</span>
    </div>
  )
}

export interface LookupSubmitBarProps {
  disabled: boolean
  isLoading: boolean
  label?: string
  loadingLabel?: string
  leftSlot?: React.ReactNode
}

export const LookupSubmitBar: React.FC<LookupSubmitBarProps> = ({
  disabled,
  isLoading,
  label = 'Check registration',
  loadingLabel = 'Checking...',
  leftSlot
}) => (
  <div
    className={`pt-4 border-t border-border flex flex-wrap items-center gap-3 ${
      leftSlot ? 'justify-between' : 'justify-end'
    }`}
  >
    {leftSlot}
    <button
      type="submit"
      disabled={disabled}
      className={`${PUBLIC_BTN_PRIMARY} min-h-[46px] px-7 text-sm shrink-0`}
    >
      <MagnifyingGlass size={16} weight="regular" />
      <span>{isLoading ? loadingLabel : label}</span>
    </button>
  </div>
)
