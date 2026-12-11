import React from 'react'
import { Check, Clock, X } from '@phosphor-icons/react'
import { formatReelDateTime } from '../../lib/reelFormat'
import type { RegistrationStatus } from '../../types'
import { PUBLIC_WELL } from './publicStyles'

export interface RegistrationStatusTrackerProps {
  status: RegistrationStatus
  createdAt?: string | null
  reviewedAt?: string | null
  editedAt?: string | null
}

type StepVisualState = 'done' | 'current' | 'upcoming' | 'rejected'

interface TrackerStep {
  key: string
  label: string
  state: StepVisualState
  timestamp?: string | null
  timestampPrefix?: string
}

const STEP_CIRCLE_CLASS: Record<StepVisualState, string> = {
  done: 'bg-accent-bright/15 border-accent-bright text-accent-bright',
  current: 'bg-surface border-accent-bright text-accent-bright ring-4 ring-accent-bright/15',
  upcoming: 'bg-surface-2 border-border text-muted',
  rejected: 'bg-error/15 border-error text-error'
}

const STEP_LABEL_CLASS: Record<StepVisualState, string> = {
  done: 'text-text',
  current: 'text-text',
  upcoming: 'text-muted',
  rejected: 'text-error'
}

export const RegistrationStatusTracker: React.FC<RegistrationStatusTrackerProps> = ({
  status,
  createdAt,
  reviewedAt,
  editedAt
}) => {
  const createdText = formatReelDateTime(createdAt)
  const reviewedText = formatReelDateTime(reviewedAt)
  const editedText = formatReelDateTime(editedAt)

  const steps: TrackerStep[] = [
    {
      key: 'registered',
      label: 'Registered',
      state: 'done',
      timestamp: createdText
    },
    {
      key: 'review',
      label: 'Under review',
      state: status === 'pending' ? 'current' : 'done',
      timestamp: editedText,
      timestampPrefix: editedText ? 'Edited ' : undefined
    },
    {
      key: 'outcome',
      label: status === 'rejected' ? 'Rejected' : 'Confirmed',
      state: status === 'approved' ? 'done' : status === 'rejected' ? 'rejected' : 'upcoming',
      timestamp: status === 'pending' ? null : reviewedText
    }
  ]

  const firstConnectorDone = true
  const secondConnectorDone = status === 'approved' || status === 'rejected'
  const secondConnectorRejected = status === 'rejected'

  return (
    <div className={`${PUBLIC_WELL} p-4 sm:p-5`}>
      <ol
        aria-label="Registration progress"
        className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-3"
      >
        {steps.map((step, idx) => {
          const isLast = idx === steps.length - 1
          const connectorClass =
            idx === 0
              ? firstConnectorDone
                ? 'bg-accent-bright/50'
                : 'bg-border'
              : secondConnectorRejected
              ? 'bg-error/50'
              : secondConnectorDone
              ? 'bg-accent-bright/50'
              : 'bg-border'

          return (
            <li
              key={step.key}
              aria-current={step.state === 'current' ? 'step' : undefined}
              className="relative flex sm:flex-col items-start gap-3 sm:gap-2 min-w-0"
            >
              <div className="flex items-center gap-2 sm:w-full">
                <span
                  aria-hidden="true"
                  className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 transition-colors ${STEP_CIRCLE_CLASS[step.state]}`}
                >
                  {step.state === 'done' && <Check size={14} weight="bold" />}
                  {step.state === 'current' && <Clock size={14} weight="bold" />}
                  {step.state === 'rejected' && <X size={14} weight="bold" />}
                  {step.state === 'upcoming' && (
                    <span className="font-mono text-[11px] tabular-nums">{idx + 1}</span>
                  )}
                </span>

                {!isLast && (
                  <span
                    aria-hidden="true"
                    className={`hidden sm:block h-px flex-1 ${connectorClass}`}
                  />
                )}
              </div>

              <div className="min-w-0 pt-0.5 sm:pt-0">
                <p className={`text-xs font-medium leading-snug ${STEP_LABEL_CLASS[step.state]}`}>
                  {step.label}
                </p>
                {step.timestamp && (
                  <p className="mt-0.5 text-[11px] font-mono tabular-nums text-muted leading-snug break-words">
                    {step.timestampPrefix ? `${step.timestampPrefix}${step.timestamp}` : step.timestamp}
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
