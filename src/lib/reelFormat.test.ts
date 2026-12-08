import { describe, expect, it } from 'vitest'
import {
  formatReelCountdown,
  formatReelDateTime,
  formatReelDayHeader,
  formatReelRelative,
  normaliseReelName
} from './reelFormat'

describe('formatReelDateTime', () => {
  it('returns null for null, undefined, empty and invalid input', () => {
    expect(formatReelDateTime(null)).toBeNull()
    expect(formatReelDateTime(undefined)).toBeNull()
    expect(formatReelDateTime('')).toBeNull()
    expect(formatReelDateTime('not a date')).toBeNull()
  })
  it('formats a valid date', () => {
    const out = formatReelDateTime('2026-12-25T12:00:00Z')
    expect(out).not.toBeNull()
    expect(out).toContain('2026')
  })
})

describe('formatReelCountdown', () => {
  const now = Date.UTC(2026, 11, 1, 12, 0, 0)
  const MIN = 60_000
  const HOUR = 60 * MIN
  const DAY = 24 * HOUR
  const at = (ms: number) => new Date(now + ms).toISOString()

  it('formats days and hours', () => {
    expect(formatReelCountdown(at(3 * DAY + 4 * HOUR), now)).toBe('3 days 4 hours')
    expect(formatReelCountdown(at(1 * DAY + 1 * HOUR), now)).toBe('1 day 1 hour')
  })
  it('drops the hours when there are none', () => {
    expect(formatReelCountdown(at(2 * DAY), now)).toBe('2 days')
    expect(formatReelCountdown(at(1 * DAY), now)).toBe('1 day')
  })
  it('formats hours and minutes', () => {
    expect(formatReelCountdown(at(2 * HOUR + 10 * MIN), now)).toBe('2 hours 10 min')
    expect(formatReelCountdown(at(1 * HOUR), now)).toBe('1 hour')
  })
  it('formats minutes, with a minimum of 1', () => {
    expect(formatReelCountdown(at(12 * MIN), now)).toBe('12 min')
    expect(formatReelCountdown(at(30_000), now)).toBe('1 min')
    expect(formatReelCountdown(at(1), now)).toBe('1 min')
  })
  it('returns null when the time has passed or is exactly now', () => {
    expect(formatReelCountdown(at(0), now)).toBeNull()
    expect(formatReelCountdown(at(-1), now)).toBeNull()
    expect(formatReelCountdown(at(-DAY), now)).toBeNull()
  })
  it('returns null for null, undefined, empty and invalid input', () => {
    expect(formatReelCountdown(null, now)).toBeNull()
    expect(formatReelCountdown(undefined, now)).toBeNull()
    expect(formatReelCountdown('', now)).toBeNull()
    expect(formatReelCountdown('garbage', now)).toBeNull()
  })
})

describe('formatReelRelative', () => {
  // Local midday so same-day / yesterday boundaries are deterministic in any timezone
  const nowDate = new Date(2026, 11, 8, 14, 0, 0)
  const now = nowDate.getTime()
  const MIN = 60_000
  const HOUR = 60 * MIN

  it('returns empty string for missing or invalid dates', () => {
    expect(formatReelRelative(null, now)).toBe('')
    expect(formatReelRelative(undefined, now)).toBe('')
    expect(formatReelRelative('', now)).toBe('')
    expect(formatReelRelative('invalid', now)).toBe('')
  })

  it('formats under a minute as Just now', () => {
    expect(formatReelRelative(new Date(now - 20_000).toISOString(), now)).toBe('Just now')
    expect(formatReelRelative(new Date(now + 5_000).toISOString(), now)).toBe('Just now')
  })

  it('formats minutes ago within an hour', () => {
    expect(formatReelRelative(new Date(now - 12 * MIN).toISOString(), now)).toBe('12 min ago')
    expect(formatReelRelative(new Date(now - 59 * MIN).toISOString(), now)).toBe('59 min ago')
  })

  it('formats hours ago on the same local day', () => {
    expect(formatReelRelative(new Date(now - 3 * HOUR).toISOString(), now)).toBe('3 hr ago')
  })

  it('formats the previous local day as Yesterday', () => {
    const yesterday = new Date(2026, 11, 7, 18, 30, 0).toISOString()
    expect(formatReelRelative(yesterday, now)).toBe('Yesterday')
  })

  it('formats older dates in the same year as day + short month', () => {
    const earlier = new Date(2026, 11, 4, 10, 0, 0).toISOString()
    expect(formatReelRelative(earlier, now)).toBe('4 Dec')
  })

  it('includes the year for dates in a different year', () => {
    const lastYear = new Date(2025, 11, 8, 10, 0, 0).toISOString()
    expect(formatReelRelative(lastYear, now)).toBe('8 Dec 2025')
  })
})

describe('formatReelDayHeader', () => {
  const now = new Date(2026, 11, 8, 12, 0, 0).getTime()

  it('formats same-year dates without year and other years with year', () => {
    expect(formatReelDayHeader(new Date(2026, 11, 8, 9, 0, 0).toISOString(), now)).toBe('8 Dec')
    expect(formatReelDayHeader(new Date(2025, 0, 15, 9, 0, 0).toISOString(), now)).toBe(
      '15 Jan 2025'
    )
    expect(formatReelDayHeader('', now)).toBe('')
  })
})

describe('normaliseReelName', () => {
  it('converts all-uppercase and all-lowercase names to Title Case and collapses spaces', () => {
    expect(normaliseReelName('  SMIT   BHUTE  ')).toBe('Smit Bhute')
    expect(normaliseReelName('asha   nair')).toBe('Asha Nair')
    expect(normaliseReelName("O'CONNOR-SMITH")).toBe("O'Connor-Smith")
  })

  it('preserves intentionally mixed-case names while collapsing repeated spaces', () => {
    expect(normaliseReelName('  McDonald   de Silva  ')).toBe('McDonald de Silva')
    expect(normaliseReelName('Smit Bhute')).toBe('Smit Bhute')
  })

  it('handles blank strings', () => {
    expect(normaliseReelName('   ')).toBe('')
  })
})

