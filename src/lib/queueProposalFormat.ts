import type { QueueProposalAcceptResult } from './data/queueProposals'

export function buildProposalPreviewText(names: readonly string[], maxShown = 3): string {
  if (names.length === 0) return ''
  const limit = Math.max(1, maxShown)
  const cleanNames = names.map((name) => {
    const trimmed = name.trim()
    return trimmed || 'Unknown player'
  })

  if (cleanNames.length <= limit) {
    return cleanNames.join(', ')
  }

  const head = cleanNames.slice(0, limit).join(', ')
  const remaining = cleanNames.length - limit
  return `${head} and ${remaining} more`
}

export function buildProposalAcceptSummary(result: QueueProposalAcceptResult): string {
  if (!result.ok) {
    return 'Already handled'
  }

  const added = Math.max(0, Math.floor(result.added))
  const duplicates = Math.max(0, Math.floor(result.duplicates))
  const notAvailable = Math.max(0, Math.floor(result.not_available))
  const missing = Math.max(0, Math.floor(result.missing))
  const skipped = duplicates + notAvailable + missing

  if (skipped === 0) {
    return `Added ${added}`
  }

  const unavailableCount = notAvailable + missing
  let reason: string
  if (duplicates > 0 && unavailableCount > 0) {
    reason = 'already queued or unavailable'
  } else if (duplicates > 0) {
    reason = 'already queued'
  } else if (notAvailable > 0 && missing > 0) {
    reason = 'unavailable or missing'
  } else if (notAvailable > 0) {
    reason = 'unavailable'
  } else {
    reason = 'missing'
  }

  return `Added ${added}, skipped ${skipped} (${reason})`
}

export function formatRelativeSentTime(iso: string, nowMs: number = Date.now()): string {
  const parsed = Date.parse(iso)
  if (!Number.isFinite(parsed)) return ''
  const diffSec = Math.max(0, Math.floor((nowMs - parsed) / 1000))
  if (diffSec < 45) return 'Just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin} min ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr} hr ago`
  const diffDay = Math.floor(diffHr / 24)
  return diffDay === 1 ? '1 day ago' : `${diffDay} days ago`
}
