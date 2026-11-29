import { describe, expect, it } from 'vitest'
import { formatReelCountdown, formatReelDateTime } from './reelFormat'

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
