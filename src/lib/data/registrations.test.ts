import { describe, expect, it } from 'vitest'
import {
  REGISTRATION_ROLL_NUMBER_ERROR,
  isValidRegistrationRollNo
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
