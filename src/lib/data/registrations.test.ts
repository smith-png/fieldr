import { describe, expect, it } from 'vitest'
import {
  REGISTRATION_ROLL_NUMBER_ERROR,
  chunkIds,
  isDailyEmailLimitReason,
  isValidOptionalEmail,
  isValidRegistrationRollNo,
  normalisePlayerLookupCode,
  normaliseReelRefCode
} from './registrations'

describe('registration roll number validation', () => {
  it('accepts exactly 5 digits and rejects shorter, longer, or non-digit values', () => {
    expect(isValidRegistrationRollNo('23131')).toBe(true)
    expect(isValidRegistrationRollNo('7')).toBe(false)
    expect(isValidRegistrationRollNo('1234')).toBe(false)
    expect(isValidRegistrationRollNo('123456')).toBe(false)
    expect(isValidRegistrationRollNo('12a45')).toBe(false)
    expect(REGISTRATION_ROLL_NUMBER_ERROR).toBe('Roll number must be exactly 5 digits.')
  })
})

describe('normaliseReelRefCode', () => {
  it('normalises R-0005, r5, and 5 to R-0005', () => {
    expect(normaliseReelRefCode('R-0005')).toBe('R-0005')
    expect(normaliseReelRefCode('r5')).toBe('R-0005')
    expect(normaliseReelRefCode('5')).toBe('R-0005')
    expect(normaliseReelRefCode(' r-42 ')).toBe('R-0042')
    expect(normaliseReelRefCode('R00012')).toBe('R-0012')
    expect(normaliseReelRefCode('')).toBe('')
    expect(normaliseReelRefCode('abc')).toBe('abc')
  })
})

describe('normalisePlayerLookupCode', () => {
  it('normalises P-prefixed registration codes while preserving player IDs', () => {
    expect(normalisePlayerLookupCode('P-0042')).toBe('P-0042')
    expect(normalisePlayerLookupCode('p42')).toBe('P-0042')
    expect(normalisePlayerLookupCode('p-7')).toBe('P-0007')
    expect(normalisePlayerLookupCode('#0001')).toBe('#0001')
    expect(normalisePlayerLookupCode('1')).toBe('1')
    expect(normalisePlayerLookupCode('')).toBe('')
  })
})

describe('email validation and notification batching helpers', () => {
  it('validates optional email addresses', () => {
    expect(isValidOptionalEmail('')).toBe(true)
    expect(isValidOptionalEmail('   ')).toBe(true)
    expect(isValidOptionalEmail('player@example.com')).toBe(true)
    expect(isValidOptionalEmail('not-an-email')).toBe(false)
    expect(isValidOptionalEmail('missing@domain')).toBe(false)
  })

  it('chunks unique IDs into batches of 25', () => {
    const ids = Array.from({ length: 53 }, (_, idx) => `id-${idx + 1}`)
    ids.push('id-1')
    const chunks = chunkIds(ids, 25)
    expect(chunks).toHaveLength(3)
    expect(chunks[0]).toHaveLength(25)
    expect(chunks[1]).toHaveLength(25)
    expect(chunks[2]).toHaveLength(3)
  })

  it('detects daily email limit messages', () => {
    expect(isDailyEmailLimitReason('Daily limit reached')).toBe(true)
    expect(isDailyEmailLimitReason('daily_limit_exceeded')).toBe(true)
    expect(isDailyEmailLimitReason('Invalid recipient')).toBe(false)
    expect(isDailyEmailLimitReason(null)).toBe(false)
  })
})
