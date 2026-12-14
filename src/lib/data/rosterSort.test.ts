import { describe, expect, it } from 'vitest'
import { DEFAULT_ROSTER_DEFAULT_SORT, normalizeRosterDefaultSort } from './site'

describe('normalizeRosterDefaultSort', () => {
  it('accepts valid field and direction objects', () => {
    expect(normalizeRosterDefaultSort({ field: 'player_code', direction: 'desc' })).toEqual({
      field: 'player_code',
      direction: 'desc'
    })
    expect(normalizeRosterDefaultSort({ field: 'academic_year', direction: 'asc' })).toEqual({
      field: 'academic_year',
      direction: 'asc'
    })
    expect(normalizeRosterDefaultSort({ field: 'playing_role', direction: 'desc' })).toEqual({
      field: 'playing_role',
      direction: 'desc'
    })
  })

  it('parses valid JSON strings', () => {
    expect(
      normalizeRosterDefaultSort(JSON.stringify({ field: 'player_code', direction: 'asc' }))
    ).toEqual({
      field: 'player_code',
      direction: 'asc'
    })
  })

  it('falls back to name asc for missing, malformed, or invalid values', () => {
    expect(normalizeRosterDefaultSort(undefined)).toEqual(DEFAULT_ROSTER_DEFAULT_SORT)
    expect(normalizeRosterDefaultSort(null)).toEqual(DEFAULT_ROSTER_DEFAULT_SORT)
    expect(normalizeRosterDefaultSort('')).toEqual(DEFAULT_ROSTER_DEFAULT_SORT)
    expect(normalizeRosterDefaultSort('not json')).toEqual(DEFAULT_ROSTER_DEFAULT_SORT)
    expect(normalizeRosterDefaultSort({ field: 'unknown', direction: 'desc' })).toEqual(
      DEFAULT_ROSTER_DEFAULT_SORT
    )
    expect(normalizeRosterDefaultSort({ field: 'name', direction: 'up' })).toEqual(
      DEFAULT_ROSTER_DEFAULT_SORT
    )
    expect(normalizeRosterDefaultSort(['name', 'asc'])).toEqual(DEFAULT_ROSTER_DEFAULT_SORT)
  })
})
