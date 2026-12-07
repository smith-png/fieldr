import { describe, expect, it } from 'vitest'
import {
  MAX_PDF_BYTES,
  escapePostgresLikeLiteral,
  formatDocumentDate,
  formatPlayingRoles,
  formatPoints,
  getInitials,
  getValidTeamColor,
  isRecord,
  matchesSport,
  normalizeSecondaryRole,
  parseNonNegativeNumber,
  quotePostgrestFilterValue,
  toFiniteNumber,
  toNullableFiniteNumber,
  validatePdfFile
} from './utils'

describe('matchesSport', () => {
  it('matches strings ignoring case and spaces', () => {
    expect(matchesSport('Cricket', 'cricket')).toBe(true)
    expect(matchesSport('  futsal ', 'FUTSAL')).toBe(true)
  })
  it('matches a Sport object by name or id', () => {
    expect(matchesSport({ id: 'vb', name: 'Volleyball' }, 'volleyball')).toBe(true)
    expect(matchesSport({ id: 'vb', name: 'Volleyball' }, 'VB')).toBe(true)
  })
  it('returns false for different sports', () => {
    expect(matchesSport('Cricket', 'Futsal')).toBe(false)
  })
  it('returns false for null, undefined and empty input', () => {
    expect(matchesSport(null, 'Cricket')).toBe(false)
    expect(matchesSport(undefined, 'Cricket')).toBe(false)
    expect(matchesSport('Cricket', null)).toBe(false)
    expect(matchesSport('Cricket', undefined)).toBe(false)
    expect(matchesSport('', 'Cricket')).toBe(false)
    expect(matchesSport('Cricket', '')).toBe(false)
  })
})

describe('getInitials', () => {
  it('returns up to two uppercase initials', () => {
    expect(getInitials('smit bhute')).toBe('SB')
    expect(getInitials('Anna Maria Lopez')).toBe('AM')
    expect(getInitials('Madonna')).toBe('M')
  })
  it('returns an empty string for null, undefined and empty input', () => {
    expect(getInitials(null)).toBe('')
    expect(getInitials(undefined)).toBe('')
    expect(getInitials('')).toBe('')
  })
})

describe('formatPoints', () => {
  it('formats numbers with the locale formatter', () => {
    expect(formatPoints(1234)).toBe((1234).toLocaleString())
    expect(formatPoints(0)).toBe('0')
  })
  it('treats null and undefined as 0', () => {
    expect(formatPoints(null)).toBe('0')
    expect(formatPoints(undefined)).toBe('0')
  })
  it('does not throw for NaN', () => {
    expect(typeof formatPoints(NaN)).toBe('string')
  })
})

describe('getValidTeamColor', () => {
  it('accepts hex colours of valid lengths', () => {
    expect(getValidTeamColor('#fff')).toBe('#fff')
    expect(getValidTeamColor('#1A2B3C')).toBe('#1A2B3C')
    expect(getValidTeamColor('  #1a2b3c80  ')).toBe('#1a2b3c80')
  })
  it('rejects bad hex values', () => {
    expect(getValidTeamColor('#ff')).toBeNull()
    expect(getValidTeamColor('#ggg')).toBeNull()
    expect(getValidTeamColor('#12345')).toBeNull()
  })
  it('rejects css keywords', () => {
    for (const word of ['transparent', 'currentColor', 'INHERIT', 'initial', 'unset', 'revert', 'revert-layer']) {
      expect(getValidTeamColor(word)).toBeNull()
    }
  })
  it('rejects injection characters', () => {
    expect(getValidTeamColor('#fff;}')).toBeNull()
    expect(getValidTeamColor('red;background:url(x)')).toBeNull()
    expect(getValidTeamColor('<#fff>')).toBeNull()
  })
  it('returns null for empty, whitespace, null and undefined', () => {
    expect(getValidTeamColor('')).toBeNull()
    expect(getValidTeamColor('   ')).toBeNull()
    expect(getValidTeamColor(null)).toBeNull()
    expect(getValidTeamColor(undefined)).toBeNull()
  })
})

describe('isRecord', () => {
  it('accepts plain objects only', () => {
    expect(isRecord({})).toBe(true)
    expect(isRecord({ a: 1 })).toBe(true)
    expect(isRecord([])).toBe(false)
    expect(isRecord(null)).toBe(false)
    expect(isRecord(undefined)).toBe(false)
    expect(isRecord('x')).toBe(false)
    expect(isRecord(5)).toBe(false)
  })
})

describe('toFiniteNumber', () => {
  it('passes finite numbers through', () => {
    expect(toFiniteNumber(5)).toBe(5)
    expect(toFiniteNumber(0)).toBe(0)
    expect(toFiniteNumber(-2.5)).toBe(-2.5)
  })
  it('parses numeric strings', () => {
    expect(toFiniteNumber('12')).toBe(12)
    expect(toFiniteNumber(' 7.5 ')).toBe(7.5)
  })
  it('falls back for NaN, Infinity, blanks, null and other types', () => {
    expect(toFiniteNumber(NaN)).toBe(0)
    expect(toFiniteNumber(Infinity)).toBe(0)
    expect(toFiniteNumber(-Infinity, 9)).toBe(9)
    expect(toFiniteNumber('')).toBe(0)
    expect(toFiniteNumber('   ', 4)).toBe(4)
    expect(toFiniteNumber('abc', 3)).toBe(3)
    expect(toFiniteNumber(null, 2)).toBe(2)
    expect(toFiniteNumber(undefined, 2)).toBe(2)
    expect(toFiniteNumber(true, 2)).toBe(2)
    expect(toFiniteNumber({}, 2)).toBe(2)
  })
})

describe('toNullableFiniteNumber', () => {
  it('converts valid input', () => {
    expect(toNullableFiniteNumber(5)).toBe(5)
    expect(toNullableFiniteNumber('12.5')).toBe(12.5)
    expect(toNullableFiniteNumber(0)).toBe(0)
  })
  it('returns null for empty, NaN and infinite input', () => {
    expect(toNullableFiniteNumber(null)).toBeNull()
    expect(toNullableFiniteNumber(undefined)).toBeNull()
    expect(toNullableFiniteNumber('')).toBeNull()
    expect(toNullableFiniteNumber(NaN)).toBeNull()
    expect(toNullableFiniteNumber('abc')).toBeNull()
    expect(toNullableFiniteNumber(Infinity)).toBeNull()
  })
})

describe('validatePdfFile', () => {
  const file = (name: string, type: string, size: number) => ({ name, type, size }) as File

  it('accepts a PDF by mime type or by extension', () => {
    expect(validatePdfFile(file('a.pdf', 'application/pdf', 1000))).toBeNull()
    expect(validatePdfFile(file('B.PDF', '', 1000))).toBeNull()
  })
  it('rejects other file types', () => {
    expect(validatePdfFile(file('a.png', 'image/png', 1000))).toBe('Only PDF files are allowed.')
    expect(validatePdfFile(file('', '', 0))).toBe('Only PDF files are allowed.')
  })
  it('enforces the size limit at the boundary', () => {
    expect(validatePdfFile(file('a.pdf', 'application/pdf', MAX_PDF_BYTES))).toBeNull()
    expect(validatePdfFile(file('a.pdf', 'application/pdf', MAX_PDF_BYTES + 1))).toBe(
      'PDF file must be 20 MB or smaller.'
    )
  })
  it('accepts an empty PDF (size 0)', () => {
    expect(validatePdfFile(file('a.pdf', 'application/pdf', 0))).toBeNull()
  })
})

describe('formatDocumentDate', () => {
  it('returns an empty string for null, undefined, empty and invalid dates', () => {
    expect(formatDocumentDate(null)).toBe('')
    expect(formatDocumentDate(undefined)).toBe('')
    expect(formatDocumentDate('')).toBe('')
    expect(formatDocumentDate('not a date')).toBe('')
  })
  it('formats a valid date with the year', () => {
    expect(formatDocumentDate('2026-12-25T12:00:00Z')).toContain('2026')
  })
})

describe('parseNonNegativeNumber', () => {
  it('keeps 0 as a real value', () => {
    expect(parseNonNegativeNumber('0', 100)).toBe(0)
    expect(parseNonNegativeNumber(0, 100)).toBe(0)
  })
  it('uses the fallback for blank, invalid or negative input', () => {
    expect(parseNonNegativeNumber('', 100)).toBe(100)
    expect(parseNonNegativeNumber('   ', 100)).toBe(100)
    expect(parseNonNegativeNumber('abc', 100)).toBe(100)
    expect(parseNonNegativeNumber('-5', 100)).toBe(100)
    expect(parseNonNegativeNumber(null, 100)).toBe(100)
    expect(parseNonNegativeNumber(undefined, 100)).toBe(100)
  })
  it('parses ordinary whole numbers', () => {
    expect(parseNonNegativeNumber('250', 100)).toBe(250)
    expect(parseNonNegativeNumber('2.5', 100)).toBe(2.5)
  })
})

describe('normalizeSecondaryRole', () => {
  it('returns trimmed secondary role when distinct from primary', () => {
    expect(normalizeSecondaryRole('Batter', ' Wicketkeeper ')).toBe('Wicketkeeper')
    expect(normalizeSecondaryRole(undefined, 'Keeper')).toBe('Keeper')
  })
  it('returns null when empty, whitespace, null, undefined, or same as primary (case-insensitive)', () => {
    expect(normalizeSecondaryRole('Batter', '')).toBeNull()
    expect(normalizeSecondaryRole('Batter', '   ')).toBeNull()
    expect(normalizeSecondaryRole('Batter', null)).toBeNull()
    expect(normalizeSecondaryRole('Batter', undefined)).toBeNull()
    expect(normalizeSecondaryRole('Batter', 'batter')).toBeNull()
    expect(normalizeSecondaryRole('  All-Rounder ', 'ALL-ROUNDER')).toBeNull()
  })
})

describe('formatPlayingRoles', () => {
  it('returns primary role when secondary is empty, null, undefined, or duplicate', () => {
    expect(formatPlayingRoles('Batter')).toBe('Batter')
    expect(formatPlayingRoles('Batter', null)).toBe('Batter')
    expect(formatPlayingRoles('Batter', '')).toBe('Batter')
    expect(formatPlayingRoles('Batter', 'batter')).toBe('Batter')
  })
  it('joins distinct primary and secondary roles with a middle dot', () => {
    expect(formatPlayingRoles('Batter', 'Wicketkeeper')).toBe('Batter · Wicketkeeper')
    expect(formatPlayingRoles(' Midfielder ', ' Forward ')).toBe('Midfielder · Forward')
  })
  it('handles missing primary gracefully', () => {
    expect(formatPlayingRoles('', 'Bowler')).toBe('Bowler')
    expect(formatPlayingRoles(null, null)).toBe('')
  })
})

describe('escapePostgresLikeLiteral & quotePostgrestFilterValue', () => {
  it('escapes SQL LIKE wildcards and backslashes', () => {
    expect(escapePostgresLikeLiteral('100%_a\\b')).toBe('100\\%\\_a\\\\b')
  })
  it('wraps PostgREST filter values in double quotes and escapes quotes/backslashes', () => {
    expect(quotePostgrestFilterValue('All-Rounder, Sub')).toBe('"All-Rounder, Sub"')
    expect(quotePostgrestFilterValue('A"B\\C')).toBe('"A\\"B\\\\C"')
  })
})

