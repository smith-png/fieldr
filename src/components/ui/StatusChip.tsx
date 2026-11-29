import React from 'react'
import { CheckCircle, Clock, Gavel, HourglassMedium, XCircle } from '@phosphor-icons/react'

export type StatusChipKind = 'sold' | 'unsold' | 'bidding' | 'available' | 'pending'

const DEFAULT_LABELS: Record<StatusChipKind, string> = {
  sold: 'Sold',
  unsold: 'Unsold',
  bidding: 'In bidding',
  available: 'Available',
  pending: 'Pending'
}

const ICONS: Record<StatusChipKind, React.ElementType> = {
  sold: CheckCircle,
  unsold: XCircle,
  bidding: Gavel,
  available: Clock,
  pending: HourglassMedium
}

const ICON_COLOR_CLASS: Record<StatusChipKind, string> = {
  sold: 'text-accent-bright',
  unsold: 'text-muted',
  bidding: 'text-accent-bright',
  available: 'text-accent-bright',
  pending: 'text-muted'
}

export interface StatusChipProps {
  status: StatusChipKind
  /** Text shown in the chip. Defaults to the standard label for the status. */
  label?: string
  /** Optional colour for the icon (for example a team colour on a sold chip). */
  iconColor?: string
  /** Use the mono label style (used for non-sold states in the results ledger). */
  mono?: boolean
  className?: string
}

/**
 * Status marker that carries meaning through an icon and text, not colour alone.
 */
export const StatusChip: React.FC<StatusChipProps> = ({
  status,
  label,
  iconColor,
  mono = false,
  className = ''
}) => {
  const Icon = ICONS[status]
  const text = label ?? DEFAULT_LABELS[status]
  const textClass = mono ? 'font-mono text-muted shrink-0' : 'font-medium text-text min-w-0 max-w-full'

  return (
    <span
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-2 border border-border text-xs ${textClass} ${className}`}
    >
      <Icon
        aria-hidden="true"
        weight="fill"
        size={14}
        className={`shrink-0 ${iconColor ? '' : ICON_COLOR_CLASS[status]}`}
        style={iconColor ? { color: iconColor } : undefined}
      />
      <span className="truncate">{text}</span>
    </span>
  )
}
