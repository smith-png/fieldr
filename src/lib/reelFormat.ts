export function formatReelDateTime(iso?: string | null): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

/** "3 days 4 hours", "2 hours 10 min", "12 min". Returns null when the time has passed. */
export function formatReelCountdown(targetIso: string | null | undefined, now: number): string | null {
  if (!targetIso) return null
  const target = Date.parse(targetIso)
  if (Number.isNaN(target) || target <= now) return null
  const totalMin = Math.max(1, Math.floor((target - now) / 60000))
  const days = Math.floor(totalMin / 1440)
  const hours = Math.floor((totalMin % 1440) / 60)
  const mins = totalMin % 60
  const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`
  if (days > 0) return hours > 0 ? `${plural(days, 'day')} ${plural(hours, 'hour')}` : plural(days, 'day')
  if (hours > 0) return mins > 0 ? `${plural(hours, 'hour')} ${mins} min` : plural(hours, 'hour')
  return `${mins} min`
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
] as const

function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

/** "8 Dec" (or "8 Dec 2025" when not in the reference year). */
export function formatReelDayHeader(iso?: string | null, now = Date.now()): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const ref = new Date(now)
  const dayLabel = `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}`
  return d.getFullYear() === ref.getFullYear() ? dayLabel : `${dayLabel} ${d.getFullYear()}`
}

/** "Just now", "12 min ago", "3 hr ago", "Yesterday", "8 Dec". */
export function formatReelRelative(iso?: string | null, now = Date.now()): string {
  if (!iso) return ''
  const d = new Date(iso)
  const ts = d.getTime()
  if (Number.isNaN(ts)) return ''
  const diffMs = now - ts
  if (diffMs < 60_000) return 'Just now'
  if (diffMs < 60 * 60_000) {
    return `${Math.floor(diffMs / 60_000)} min ago`
  }
  const ref = new Date(now)
  if (isSameLocalDay(d, ref)) {
    const hrs = Math.max(1, Math.floor(diffMs / 3_600_000))
    return `${hrs} hr ago`
  }
  const yesterday = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 1)
  if (isSameLocalDay(d, yesterday)) {
    return 'Yesterday'
  }
  return formatReelDayHeader(iso, now)
}

/** Collapses repeated spaces and converts all-caps or all-lowercase names to Title Case. */
export function normaliseReelName(value: string): string {
  const collapsed = value.trim().replace(/\s+/g, ' ')
  if (!collapsed) return ''
  const hasLetters = /[A-Za-z]/.test(collapsed)
  if (!hasLetters) return collapsed
  if (collapsed === collapsed.toUpperCase() || collapsed === collapsed.toLowerCase()) {
    return collapsed
      .toLowerCase()
      .replace(/(^|[\s'-])([a-z])/g, (_match, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`)
  }
  return collapsed
}

/** Normalises reel reference input on blur (R-0012, r12, 12 -> R-0012). */
export function normaliseReelRefCode(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  const match = /^(?:r[\s-]*)?0*(\d{1,6})$/i.exec(trimmed)
  if (!match) return trimmed
  const num = parseInt(match[1], 10)
  if (!Number.isFinite(num) || num <= 0) return trimmed
  return `R-${String(num).padStart(4, '0')}`
}
