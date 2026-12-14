import { describe, expect, it } from 'vitest'
import {
  buildProposalAcceptSummary,
  buildProposalPreviewText,
  formatRelativeSentTime
} from './queueProposalFormat'

describe('buildProposalPreviewText', () => {
  it('formats first 3 names followed by remaining count', () => {
    const names = [
      'A',
      'B',
      'C',
      'D',
      'E',
      'F',
      'G',
      'H',
      'I',
      'J',
      'K',
      'L',
      'M',
      'N',
      'O'
    ]
    expect(buildProposalPreviewText(names)).toBe('A, B, C and 12 more')
  })

  it('lists all names without suffix when count is 3 or fewer', () => {
    expect(buildProposalPreviewText(['Aarav'])).toBe('Aarav')
    expect(buildProposalPreviewText(['Aarav', 'Bhavesh', 'Zoya'])).toBe('Aarav, Bhavesh, Zoya')
  })

  it('falls back to Unknown player for blank names and returns empty string for empty list', () => {
    expect(buildProposalPreviewText([])).toBe('')
    expect(buildProposalPreviewText(['Aarav', '  ', 'Zoya', 'Extra'])).toBe(
      'Aarav, Unknown player, Zoya and 1 more'
    )
  })
})

describe('buildProposalAcceptSummary', () => {
  it('formats added and skipped counts with combined reason', () => {
    expect(
      buildProposalAcceptSummary({
        ok: true,
        added: 18,
        duplicates: 1,
        not_available: 1,
        missing: 0
      })
    ).toBe('Added 18, skipped 2 (already queued or unavailable)')
  })

  it('formats single skip categories and zero-skip outcomes cleanly', () => {
    expect(
      buildProposalAcceptSummary({
        ok: true,
        added: 15,
        duplicates: 0,
        not_available: 0,
        missing: 0
      })
    ).toBe('Added 15')

    expect(
      buildProposalAcceptSummary({
        ok: true,
        added: 10,
        duplicates: 3,
        not_available: 0,
        missing: 0
      })
    ).toBe('Added 10, skipped 3 (already queued)')

    expect(
      buildProposalAcceptSummary({
        ok: true,
        added: 8,
        duplicates: 0,
        not_available: 2,
        missing: 0
      })
    ).toBe('Added 8, skipped 2 (unavailable)')

    expect(
      buildProposalAcceptSummary({
        ok: true,
        added: 8,
        duplicates: 0,
        not_available: 0,
        missing: 1
      })
    ).toBe('Added 8, skipped 1 (missing)')
  })

  it('returns Already handled when ok is false', () => {
    expect(buildProposalAcceptSummary({ ok: false, reason: 'already_decided' })).toBe(
      'Already handled'
    )
  })
})

describe('formatRelativeSentTime', () => {
  it('formats seconds, minutes, hours, and days cleanly', () => {
    const now = Date.parse('2026-12-14T10:00:00.000Z')
    expect(formatRelativeSentTime('2026-12-14T09:59:40.000Z', now)).toBe('Just now')
    expect(formatRelativeSentTime('2026-12-14T09:57:00.000Z', now)).toBe('3 min ago')
    expect(formatRelativeSentTime('2026-12-14T08:00:00.000Z', now)).toBe('2 hr ago')
    expect(formatRelativeSentTime('2026-12-13T10:00:00.000Z', now)).toBe('1 day ago')
    expect(formatRelativeSentTime('2026-12-11T10:00:00.000Z', now)).toBe('3 days ago')
  })
})
