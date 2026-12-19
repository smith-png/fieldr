import { describe, expect, it } from 'vitest'
import type { PublicResultRow } from '../../lib/resultsPoller'
import { formatPoints } from '../../lib/utils'
import { buildSummaryMessages } from './SummaryScene'

function makeRow(overrides: Partial<PublicResultRow>): PublicResultRow {
  return {
    season_id: 'season-1',
    season_name: 'Spring Cup 2026',
    player_id: 'p-default',
    athlete_code: 100,
    name: 'Test Player',
    photo_thumb_url: null,
    sport: 'Cricket',
    playing_role: 'All-Rounder',
    playing_role_2: null,
    base_points: 1000,
    status: 'available',
    team_name: null,
    team_color: null,
    sale_price: null,
    sold_at: null,
    ...overrides
  }
}

const FIXTURE_ROWS: PublicResultRow[] = [
  makeRow({
    player_id: 'c1',
    athlete_code: 1,
    name: 'Aarav Patel',
    sport: 'Cricket',
    status: 'sold',
    team_name: 'Falcons',
    sale_price: 5000,
    sold_at: '2026-04-01T10:00:00Z'
  }),
  makeRow({
    player_id: 'c2',
    athlete_code: 2,
    name: 'Rohan Mehta',
    sport: 'Cricket',
    status: 'sold',
    team_name: 'Tigers',
    sale_price: 3000,
    sold_at: '2026-04-01T10:10:00Z'
  }),
  makeRow({
    player_id: 'c3',
    athlete_code: 3,
    name: 'Kabir Shah',
    sport: 'Cricket',
    status: 'unsold'
  }),
  makeRow({
    player_id: 'c4',
    athlete_code: 4,
    name: 'Dev Joshi',
    sport: 'Cricket',
    status: 'available'
  }),
  makeRow({
    player_id: 'f1',
    athlete_code: 5,
    name: 'Leo Silva',
    sport: 'Futsal',
    status: 'sold',
    team_name: 'Tigers',
    sale_price: 9000,
    sold_at: '2026-04-01T10:20:00Z'
  }),
  makeRow({
    player_id: 'f2',
    athlete_code: 6,
    name: 'Mateo Cruz',
    sport: 'Futsal',
    status: 'unsold'
  })
]

describe('buildSummaryMessages', () => {
  it('keeps all-sports output identical when sport is null or empty', () => {
    const expected = [
      { headline: 'Spring Cup 2026', tone: 'green' },
      { label: 'SOLD', value: '3', tone: 'green' },
      { label: 'UNSOLD', value: '2', tone: 'red' },
      { label: 'REMAINING', value: '1', tone: 'green' },
      { label: 'TOTAL SPENT', value: formatPoints(17000), tone: 'green' },
      {
        label: 'TOP BUY',
        headline: 'Leo Silva',
        secondary: 'Tigers',
        tertiary: formatPoints(9000),
        tone: 'green'
      },
      {
        label: 'LAST SOLD',
        headline: 'Leo Silva',
        secondary: 'Tigers',
        tertiary: formatPoints(9000),
        tone: 'green'
      },
      { label: 'CRICKET', value: 'SOLD 2 / TOTAL 4', tone: 'green' },
      { label: 'FUTSAL', value: 'SOLD 1 / TOTAL 2', tone: 'green' },
      { label: 'Tigers', value: formatPoints(12000), tone: 'green' },
      { label: 'Falcons', value: formatPoints(5000), tone: 'green' }
    ]

    expect(buildSummaryMessages('Spring Cup 2026', FIXTURE_ROWS)).toEqual(expected)
    expect(buildSummaryMessages('Spring Cup 2026', FIXTURE_ROWS, null)).toEqual(expected)
    expect(buildSummaryMessages('Spring Cup 2026', FIXTURE_ROWS, '   ')).toEqual(expected)
  })

  it('filters counts, top buy, last sold, and team spend to the selected sport', () => {
    const messages = buildSummaryMessages('Spring Cup 2026', FIXTURE_ROWS, 'Cricket')

    expect(messages).toEqual([
      { headline: 'Spring Cup 2026', tone: 'green' },
      { headline: 'CRICKET SUMMARY', secondary: 'Spring Cup 2026', tone: 'green' },
      { label: 'SOLD', value: '2', tone: 'green' },
      { label: 'UNSOLD', value: '1', tone: 'red' },
      { label: 'REMAINING', value: '1', tone: 'green' },
      { label: 'TOTAL SPENT', value: formatPoints(8000), tone: 'green' },
      {
        label: 'TOP BUY',
        headline: 'Aarav Patel',
        secondary: 'Falcons',
        tertiary: formatPoints(5000),
        tone: 'green'
      },
      {
        label: 'LAST SOLD',
        headline: 'Rohan Mehta',
        secondary: 'Tigers',
        tertiary: formatPoints(3000),
        tone: 'green'
      },
      { label: 'CRICKET', value: 'SOLD 2 / TOTAL 4', tone: 'green' },
      { label: 'Falcons', value: formatPoints(5000), tone: 'green' },
      { label: 'Tigers', value: formatPoints(3000), tone: 'green' }
    ])
  })

  it('matches sport names case-insensitively and ignores surrounding whitespace', () => {
    const rowsWithSpaces = [
      makeRow({
        player_id: 'b1',
        athlete_code: 10,
        name: 'Maya Lin',
        sport: '  Badminton  ',
        status: 'sold',
        team_name: 'Comets',
        sale_price: 2500,
        sold_at: '2026-04-02T09:00:00Z'
      })
    ]

    const messages = buildSummaryMessages('Spring Cup 2026', rowsWithSpaces, '  bAdMiNtOn ')

    expect(messages).toEqual([
      { headline: 'Spring Cup 2026', tone: 'green' },
      { headline: 'BADMINTON SUMMARY', secondary: 'Spring Cup 2026', tone: 'green' },
      { label: 'SOLD', value: '1', tone: 'green' },
      { label: 'TOTAL SPENT', value: formatPoints(2500), tone: 'green' },
      {
        label: 'TOP BUY',
        headline: 'Maya Lin',
        secondary: 'Comets',
        tertiary: formatPoints(2500),
        tone: 'green'
      },
      {
        label: 'LAST SOLD',
        headline: 'Maya Lin',
        secondary: 'Comets',
        tertiary: formatPoints(2500),
        tone: 'green'
      },
      { label: 'BADMINTON', value: 'SOLD 1 / TOTAL 1', tone: 'green' },
      { label: 'Comets', value: formatPoints(2500), tone: 'green' }
    ])
  })

  it('returns only headline and NO PLAYERS YET when the chosen sport has zero rows', () => {
    expect(buildSummaryMessages('Spring Cup 2026', FIXTURE_ROWS, 'Chess')).toEqual([
      { headline: 'Spring Cup 2026', tone: 'green' },
      { label: 'CHESS', value: 'NO PLAYERS YET', tone: 'green' }
    ])
    expect(buildSummaryMessages('Spring Cup 2026', [], 'Cricket')).toEqual([
      { headline: 'Spring Cup 2026', tone: 'green' },
      { label: 'CRICKET', value: 'NO PLAYERS YET', tone: 'green' }
    ])
  })
})
