import { describe, expect, it } from 'vitest'
import {
  formatSupportTelHref,
  formatSupportWhatsAppHref,
  isValidSupportNumber
} from './support'

describe('support contact formatting and validation', () => {
  it('validates phone and WhatsApp numbers allowing digits, spaces, plus, and dashes only', () => {
    expect(isValidSupportNumber('')).toBe(true)
    expect(isValidSupportNumber('   ')).toBe(true)
    expect(isValidSupportNumber('+91 98765-43210')).toBe(true)
    expect(isValidSupportNumber('9876543210')).toBe(true)
    expect(isValidSupportNumber('98765abc')).toBe(false)
    expect(isValidSupportNumber('98765(43210)')).toBe(false)
    expect(isValidSupportNumber('+ - ')).toBe(false)
  })

  it('formats tel: links preserving leading plus and stripping separators', () => {
    expect(formatSupportTelHref('+91 98765-43210')).toBe('tel:+919876543210')
    expect(formatSupportTelHref('98765 43210')).toBe('tel:9876543210')
    expect(formatSupportTelHref('   ')).toBeNull()
    expect(formatSupportTelHref(null)).toBeNull()
  })

  it('formats wa.me links with digits only and prepends 91 for 10-digit numbers', () => {
    expect(formatSupportWhatsAppHref('98765-43210')).toBe('https://wa.me/919876543210')
    expect(formatSupportWhatsAppHref('98765 43210')).toBe('https://wa.me/919876543210')
    expect(formatSupportWhatsAppHref('+91 98765 43210')).toBe('https://wa.me/919876543210')
    expect(formatSupportWhatsAppHref('+1 555-123-4567')).toBe('https://wa.me/15551234567')
    expect(formatSupportWhatsAppHref('')).toBeNull()
    expect(formatSupportWhatsAppHref(null)).toBeNull()
  })
})
