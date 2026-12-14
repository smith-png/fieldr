import { describe, expect, it } from 'vitest'
import {
  PLAYER_LIST_PDF_COLUMNS,
  buildPlayerListPdfFilename,
  buildPlayerListPdfRows,
  formatPlayerListBidPrice,
  formatPlayerListStatus,
  normalizePlayerListRows,
  sortPlayerListRows,
  type PlayerListRow
} from './playerList'

const SAMPLE_ROWS: PlayerListRow[] = [
  {
    id: 'Cricket::FLD-0010',
    player_code: 'FLD-0010',
    roll_no: 'R-10',
    name: 'Aarav Kulkarni',
    status: 'sold',
    bid_price: 2500,
    sport: 'Cricket',
    season_name: 'Season 2'
  },
  {
    id: 'Cricket::FLD-0002',
    player_code: 'FLD-0002',
    roll_no: 'R-2',
    name: 'Zoya Khan',
    status: 'unsold',
    bid_price: null,
    sport: 'Cricket',
    season_name: 'Season 2'
  },
  {
    id: 'Cricket::FLD-0005',
    player_code: 'FLD-0005',
    roll_no: '',
    name: 'Aarav Kulkarni',
    status: 'available',
    bid_price: 1200,
    sport: 'Cricket',
    season_name: 'Season 2'
  },
  {
    id: 'Cricket::FLD-0001',
    player_code: 'FLD-0001',
    roll_no: 'R-1',
    name: 'Bhavesh Patil',
    status: 'sold',
    bid_price: 4000,
    sport: 'Cricket',
    season_name: 'Season 2'
  }
]

describe('sortPlayerListRows', () => {
  it('sorts empty bid prices last in both ascending and descending directions', () => {
    const asc = sortPlayerListRows(SAMPLE_ROWS, 'bid_price', 'asc')
    const desc = sortPlayerListRows(SAMPLE_ROWS, 'bid_price', 'desc')

    expect(asc.map((r) => r.bid_price)).toEqual([1200, 2500, 4000, null])
    expect(desc.map((r) => r.bid_price)).toEqual([4000, 2500, 1200, null])
  })

  it('sorts empty roll numbers last in both directions and compares roll numbers numerically', () => {
    const asc = sortPlayerListRows(SAMPLE_ROWS, 'roll_no', 'asc')
    const desc = sortPlayerListRows(SAMPLE_ROWS, 'roll_no', 'desc')

    expect(asc.map((r) => r.roll_no)).toEqual(['R-1', 'R-2', 'R-10', ''])
    expect(desc.map((r) => r.roll_no)).toEqual(['R-10', 'R-2', 'R-1', ''])
  })

  it('uses numeric-aware comparison for player_code and breaks ties stably by player_code ascending', () => {
    const byCode = sortPlayerListRows(SAMPLE_ROWS, 'player_code', 'asc')
    expect(byCode.map((r) => r.player_code)).toEqual([
      'FLD-0001',
      'FLD-0002',
      'FLD-0005',
      'FLD-0010'
    ])

    // Two players share the exact name 'Aarav Kulkarni'; FLD-0005 must come before FLD-0010
    const byName = sortPlayerListRows(SAMPLE_ROWS, 'name', 'asc')
    expect(byName.map((r) => r.player_code)).toEqual([
      'FLD-0005',
      'FLD-0010',
      'FLD-0001',
      'FLD-0002'
    ])
  })

  it('does not mutate the input array', () => {
    const snapshot = SAMPLE_ROWS.map((r) => r.id)
    sortPlayerListRows(SAMPLE_ROWS, 'name', 'desc')
    expect(SAMPLE_ROWS.map((r) => r.id)).toEqual(snapshot)
  })
})

describe('buildPlayerListPdfRows and formatting', () => {
  it('outputs exact column order with dash for null bid price and preserves arranged order', () => {
    expect(PLAYER_LIST_PDF_COLUMNS).toEqual([
      'Player ID',
      'Roll No',
      'Player Name',
      'Status',
      'Bid Price'
    ])

    // Custom arranged order (intentionally unsorted)
    const arranged = [SAMPLE_ROWS[1], SAMPLE_ROWS[2], SAMPLE_ROWS[0]]
    const pdfRows = buildPlayerListPdfRows(arranged)

    expect(pdfRows).toEqual([
      ['FLD-0002', 'R-2', 'Zoya Khan', 'Unsold', '-'],
      ['FLD-0005', '-', 'Aarav Kulkarni', 'Available', formatPlayerListBidPrice(1200)],
      ['FLD-0010', 'R-10', 'Aarav Kulkarni', 'Sold', formatPlayerListBidPrice(2500)]
    ])
  })

  it('capitalizes stored status values cleanly', () => {
    expect(formatPlayerListStatus('sold')).toBe('Sold')
    expect(formatPlayerListStatus('unsold')).toBe('Unsold')
    expect(formatPlayerListStatus('available')).toBe('Available')
    expect(formatPlayerListStatus('')).toBe('-')
  })

  it('formats null or non-finite bid prices as a dash', () => {
    expect(formatPlayerListBidPrice(null)).toBe('-')
    expect(formatPlayerListBidPrice(undefined)).toBe('-')
    expect(formatPlayerListBidPrice(Number.NaN)).toBe('-')
    expect(formatPlayerListBidPrice(0)).toBe('0')
  })

  it('normalizes raw RPC rows and guarantees unique ids', () => {
    const rows = normalizePlayerListRows(
      [
        {
          player_code: 'FLD-0001',
          roll_no: '101',
          name: 'Test One',
          status: 'sold',
          bid_price: '1500',
          sport: 'Futsal',
          season_name: 'Season 3'
        },
        {
          player_code: 'FLD-0001',
          roll_no: null,
          name: 'Test Dup',
          status: 'unsold',
          bid_price: null,
          sport: 'Futsal',
          season_name: 'Season 3'
        }
      ],
      'Futsal'
    )

    expect(rows[0].bid_price).toBe(1500)
    expect(rows[1].bid_price).toBeNull()
    expect(rows[1].roll_no).toBe('')
    expect(rows[0].id).not.toBe(rows[1].id)
  })

  it('builds the expected dated PDF filename', () => {
    const fixedDate = new Date(2026, 2, 7) // 2026-03-07 local
    expect(buildPlayerListPdfFilename('Cricket', fixedDate)).toBe(
      'fieldr-player-list-cricket-2026-03-07.pdf'
    )
    expect(buildPlayerListPdfFilename('Volleyball Men', fixedDate)).toBe(
      'fieldr-player-list-volleyball-men-2026-03-07.pdf'
    )
  })
})
