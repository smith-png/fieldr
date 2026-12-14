import { describe, expect, it } from 'vitest'
import type { Athlete, Player } from '../types'
import {
  compareCodeAsc,
  compareText,
  compareWithDirection,
  formatCsvDate,
  getAcademicYearRank,
  sortAthletesForExport,
  sortPlayersForExport,
  sortWithTieBreaker
} from './exportSort'

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: overrides.id ?? 'p-1',
    season_id: 's-1',
    athlete_code: overrides.athlete_code ?? 1,
    player_code: overrides.player_code ?? '0001',
    name: overrides.name ?? 'Aarav',
    sport: overrides.sport ?? 'Cricket',
    playing_role: overrides.playing_role ?? 'Batter',
    academic_year: overrides.academic_year ?? '1st',
    base_points: overrides.base_points ?? 100,
    status: overrides.status ?? 'available',
    team_id: overrides.team_id ?? null,
    purchase_price: overrides.purchase_price ?? null
  }
}

function makeAthlete(overrides: Partial<Athlete> = {}): Athlete {
  return {
    id: overrides.id ?? 'a-1',
    athlete_code: overrides.athlete_code ?? 1,
    name: overrides.name ?? 'Aarav',
    academic_year: overrides.academic_year ?? '1st',
    roll_no: overrides.roll_no,
    created_at: overrides.created_at
  }
}

describe('exportSort primitives', () => {
  it('ranks academic years 1st..Final and returns null for unknown or empty', () => {
    expect(getAcademicYearRank('1st')).toBe(1)
    expect(getAcademicYearRank('2nd')).toBe(2)
    expect(getAcademicYearRank('3rd')).toBe(3)
    expect(getAcademicYearRank('Final')).toBe(4)
    expect(getAcademicYearRank('final')).toBe(4)
    expect(getAcademicYearRank('')).toBeNull()
    expect(getAcademicYearRank(null)).toBeNull()
    expect(getAcademicYearRank('Alumni')).toBeNull()
  })

  it('compares text using numeric and case-insensitive base sensitivity', () => {
    expect(compareText('Roll 2', 'Roll 10')).toBeLessThan(0)
    expect(compareText('aarav', 'AARAV')).toBe(0)
  })

  it('always places empty or null values last in both asc and desc', () => {
    expect(compareWithDirection(null, 100, 'asc', (a, b) => a - b)).toBeGreaterThan(0)
    expect(compareWithDirection(null, 100, 'desc', (a, b) => a - b)).toBeGreaterThan(0)
    expect(compareWithDirection(100, undefined, 'desc', (a, b) => a - b)).toBeLessThan(0)
    expect(compareWithDirection('', 'Batter', 'desc', compareText)).toBeGreaterThan(0)
    expect(compareWithDirection<number>(null, undefined, 'asc', (a, b) => a - b)).toBe(0)
  })

  it('uses item code ascending as a stable tie-breaker', () => {
    const items = [
      { code: 12, label: 'Same' },
      { code: 3, label: 'Same' },
      { code: 7, label: 'Same' }
    ]
    const sorted = sortWithTieBreaker(
      items,
      (a, b) => compareWithDirection(a.label, b.label, 'desc', compareText),
      (item) => item.code
    )
    expect(sorted.map((i) => i.code)).toEqual([3, 7, 12])
  })

  it('compares numeric and string codes ascending', () => {
    expect(compareCodeAsc(2, 10)).toBeLessThan(0)
    expect(compareCodeAsc('0002', '0010')).toBeLessThan(0)
    expect(compareCodeAsc(null, 1)).toBeGreaterThan(0)
  })

  it('formats ISO dates as YYYY-MM-DD', () => {
    expect(formatCsvDate('2026-03-15T12:30:00.000Z')).toBe('2026-03-15')
    expect(formatCsvDate('2026-03-15')).toBe('2026-03-15')
    expect(formatCsvDate(undefined)).toBe('')
    expect(formatCsvDate('not-a-date')).toBe('')
  })
})

describe('sortPlayersForExport', () => {
  const teamNames = new Map([
    ['t-1', 'Falcons'],
    ['t-2', 'Blazers']
  ])

  it('groups by sport A to Z first when groupBySport is true', () => {
    const list = [
      makePlayer({ id: '1', athlete_code: 3, player_code: '0003', sport: 'Volleyball', name: 'Zoya' }),
      makePlayer({ id: '2', athlete_code: 2, player_code: '0002', sport: 'Cricket', name: 'Rohan' }),
      makePlayer({ id: '3', athlete_code: 1, player_code: '0001', sport: 'Cricket', name: 'Aarav' }),
      makePlayer({ id: '4', athlete_code: 4, player_code: '0004', sport: 'Futsal', name: 'Kabir' })
    ]

    const sorted = sortPlayersForExport(list, {
      field: 'name',
      direction: 'desc',
      groupBySport: true,
      teamNameById: teamNames
    })

    expect(sorted.map((p) => `${p.sport}:${p.name}`)).toEqual([
      'Cricket:Rohan',
      'Cricket:Aarav',
      'Futsal:Kabir',
      'Volleyball:Zoya'
    ])
  })

  it('sorts purchase_price with nulls always last in both asc and desc and breaks ties by code asc', () => {
    const list = [
      makePlayer({ id: '1', athlete_code: 5, player_code: '0005', purchase_price: null }),
      makePlayer({ id: '2', athlete_code: 4, player_code: '0004', purchase_price: 500 }),
      makePlayer({ id: '3', athlete_code: 2, player_code: '0002', purchase_price: 500 }),
      makePlayer({ id: '4', athlete_code: 3, player_code: '0003', purchase_price: 200 }),
      makePlayer({ id: '5', athlete_code: 1, player_code: '0001', purchase_price: null })
    ]

    const asc = sortPlayersForExport(list, {
      field: 'purchase_price',
      direction: 'asc',
      groupBySport: false,
      teamNameById: teamNames
    })
    expect(asc.map((p) => p.athlete_code)).toEqual([3, 2, 4, 1, 5])

    const desc = sortPlayersForExport(list, {
      field: 'purchase_price',
      direction: 'desc',
      groupBySport: false,
      teamNameById: teamNames
    })
    expect(desc.map((p) => p.athlete_code)).toEqual([2, 4, 3, 1, 5])
  })

  it('sorts by team name and keeps unassigned or unknown teams last in both directions', () => {
    const list = [
      makePlayer({ id: '1', athlete_code: 4, player_code: '0004', team_id: null }),
      makePlayer({ id: '2', athlete_code: 2, player_code: '0002', team_id: 't-1' }),
      makePlayer({ id: '3', athlete_code: 1, player_code: '0001', team_id: 'missing-team' }),
      makePlayer({ id: '4', athlete_code: 3, player_code: '0003', team_id: 't-2' })
    ]

    const asc = sortPlayersForExport(list, {
      field: 'team',
      direction: 'asc',
      groupBySport: false,
      teamNameById: teamNames
    })
    expect(asc.map((p) => p.athlete_code)).toEqual([3, 2, 1, 4])

    const desc = sortPlayersForExport(list, {
      field: 'team',
      direction: 'desc',
      groupBySport: false,
      teamNameById: teamNames
    })
    expect(desc.map((p) => p.athlete_code)).toEqual([2, 3, 1, 4])
  })

  it('sorts academic years in 1st..Final order and descending Final..1st', () => {
    const list = [
      makePlayer({ id: '1', athlete_code: 1, player_code: '0001', academic_year: 'Final' }),
      makePlayer({ id: '2', athlete_code: 2, player_code: '0002', academic_year: '2nd' }),
      makePlayer({ id: '3', athlete_code: 3, player_code: '0003', academic_year: '1st' }),
      makePlayer({ id: '4', athlete_code: 4, player_code: '0004', academic_year: '3rd' })
    ]

    expect(
      sortPlayersForExport(list, {
        field: 'academic_year',
        direction: 'asc',
        groupBySport: false,
        teamNameById: teamNames
      }).map((p) => p.academic_year)
    ).toEqual(['1st', '2nd', '3rd', 'Final'])

    expect(
      sortPlayersForExport(list, {
        field: 'academic_year',
        direction: 'desc',
        groupBySport: false,
        teamNameById: teamNames
      }).map((p) => p.academic_year)
    ).toEqual(['Final', '3rd', '2nd', '1st'])
  })
})

describe('sortAthletesForExport', () => {
  it('sorts roll numbers naturally with missing values last in both directions', () => {
    const list = [
      makeAthlete({ id: '1', athlete_code: 3, roll_no: 'MB10' }),
      makeAthlete({ id: '2', athlete_code: 1, roll_no: undefined }),
      makeAthlete({ id: '3', athlete_code: 2, roll_no: 'MB2' })
    ]

    expect(
      sortAthletesForExport(list, { field: 'roll_no', direction: 'asc' }).map((a) => a.athlete_code)
    ).toEqual([2, 3, 1])

    expect(
      sortAthletesForExport(list, { field: 'roll_no', direction: 'desc' }).map((a) => a.athlete_code)
    ).toEqual([3, 2, 1])
  })

  it('sorts by created_at date and keeps missing dates last', () => {
    const list = [
      makeAthlete({ id: '1', athlete_code: 1, created_at: '2026-03-01T10:00:00Z' }),
      makeAthlete({ id: '2', athlete_code: 2, created_at: undefined }),
      makeAthlete({ id: '3', athlete_code: 3, created_at: '2026-03-10T10:00:00Z' })
    ]

    expect(
      sortAthletesForExport(list, { field: 'created_at', direction: 'desc' }).map(
        (a) => a.athlete_code
      )
    ).toEqual([3, 1, 2])
  })
})
