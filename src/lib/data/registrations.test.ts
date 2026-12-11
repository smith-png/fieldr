import { describe, expect, it } from 'vitest'
import {
  REGISTRATION_ROLL_NUMBER_ERROR,
  isValidRegistrationRollNo,
  normalisePlayerLookupCode
} from './registrations'
import { normaliseReelRefCode } from '../reelFormat'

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
  it('normalises R-0012, r12, and 12 to R-0012', () => {
    expect(normaliseReelRefCode('R-0005')).toBe('R-0005')
    expect(normaliseReelRefCode('r5')).toBe('R-0005')
    expect(normaliseReelRefCode('5')).toBe('R-0005')
    expect(normaliseReelRefCode('R-0012')).toBe('R-0012')
    expect(normaliseReelRefCode('r12')).toBe('R-0012')
    expect(normaliseReelRefCode('12')).toBe('R-0012')
    expect(normaliseReelRefCode(' r-42 ')).toBe('R-0042')
    expect(normaliseReelRefCode('R 00012')).toBe('R-0012')
    expect(normaliseReelRefCode('R00012')).toBe('R-0012')
  })

  it('trims invalid, zero, or empty values without fabricating a code', () => {
    expect(normaliseReelRefCode('')).toBe('')
    expect(normaliseReelRefCode('   ')).toBe('')
    expect(normaliseReelRefCode('0')).toBe('0')
    expect(normaliseReelRefCode('R-0000')).toBe('R-0000')
    expect(normaliseReelRefCode('abc')).toBe('abc')
  })
})

describe('normalisePlayerLookupCode', () => {
  it('normalises P-prefixed registration codes while preserving player IDs', () => {
    expect(normalisePlayerLookupCode('P-0042')).toBe('P-0042')
    expect(normalisePlayerLookupCode('p42')).toBe('P-0042')
    expect(normalisePlayerLookupCode('p-7')).toBe('P-0007')
    expect(normalisePlayerLookupCode(' P 00042 ')).toBe('P-0042')
    expect(normalisePlayerLookupCode('P12345')).toBe('P-12345')
    expect(normalisePlayerLookupCode('#0001')).toBe('#0001')
    expect(normalisePlayerLookupCode(' #0042 ')).toBe('#0042')
    expect(normalisePlayerLookupCode('1')).toBe('1')
  })

  it('trims invalid, zero, or empty values without fabricating a code', () => {
    expect(normalisePlayerLookupCode('')).toBe('')
    expect(normalisePlayerLookupCode('   ')).toBe('')
    expect(normalisePlayerLookupCode('P-0000')).toBe('P-0000')
    expect(normalisePlayerLookupCode('R-0012')).toBe('R-0012')
  })
})
