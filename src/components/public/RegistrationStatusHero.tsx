import React from 'react'
import type { RegistrationStatus } from '../../types'

export const REGISTRATION_STATUS_LABEL: Record<RegistrationStatus, string> = {
  pending: 'Pending',
  approved: 'Confirmed',
  rejected: 'Rejected'
}

export const REGISTRATION_STATUS_CHIP: Record<RegistrationStatus, string> = {
  pending: 'bg-surface-2 border-border text-muted',
  approved: 'bg-surface border-accent-bright text-accent-bright',
  rejected: 'bg-surface border-error/50 text-error'
}

export const REGISTRATION_STATUS_DOT: Record<RegistrationStatus, string> = {
  pending: 'bg-muted',
  approved: 'bg-accent-bright',
  rejected: 'bg-error'
}

export interface RegistrationStatusHeroProps {
  status: RegistrationStatus
  title: string
  nextStep: string
  metaNote?: React.ReactNode
  action?: React.ReactNode
}

export const RegistrationStatusHero: React.FC<RegistrationStatusHeroProps> = ({
  status,
  title,
  nextStep,
  metaNote,
  action
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
      <div className="space-y-2 min-w-0">
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-medium ${REGISTRATION_STATUS_CHIP[status]}`}
        >
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full ${REGISTRATION_STATUS_DOT[status]}`}
          />
          <span>{REGISTRATION_STATUS_LABEL[status]}</span>
        </span>

        <h2 className="font-syne font-bold text-xl sm:text-2xl text-text tracking-tight break-words">
          {title}
        </h2>

        <p className="text-sm text-muted leading-relaxed">{nextStep}</p>

        {metaNote && <div className="pt-0.5">{metaNote}</div>}
      </div>

      {action && <div className="shrink-0 self-start">{action}</div>}
    </div>
  )
}
