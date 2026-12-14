import { describe, expect, it } from 'vitest'
import {
  PLAYER_LIST_PDF_COLUMNS,
  buildPlayerListPdfFilename,
  buildPlayerListPdfRows,
  computePlayerListStats,
  extractPlayerIdsInOrder,
  formatPlayerListBidPrice,
  formatPlayerListId,
  formatPlayerListStatus,
  normalizePlayerListRows,
  sortPlayerListRows,
  type PlayerListRow
} from './playerList'

const SAMPLE_ROWS: PlayerListRow[] = [
  {
    id: 'Cricket::uuid-40',
    player_id: 'uuid-40',
    athlete_code: 40,
    player_code: '',
    roll_no: 'R-10',
    name: 'Aarav Kulkarni',
    status: 'sold',
    bid_price: 2500,
    sport: 'Cricket',
    season_name: 'Season 2'
  },
  {
    id: 'Cricket::uuid-2',
    player_id: 'uuid-2',
    athlete_code: 2,
    player_code: '',
    roll_no: 'R-2',
    name: 'Zoya Khan',
    status: 'unsold',
    bid_price: null,
    sport: 'Cricket',
    season_name: 'Season 2'
  },
  {
    id: 'Cricket::uuid-5',
    player_id: 'uuid-5',
    athlete_code: 5,
    player_code: '',
    roll_no: '',
    name: 'Aarav Kulkarni',
    status: 'available',
    bid_price: 1200,
    sport: 'Cricket',
    season_name: 'Season 2'
  },
  {
    id: 'Cricket::uuid-missing',
    player_id: 'uuid-missing',
    athlete_code: null,
    player_code: '',
    roll_no: 'R-1',
    name: 'Bhavesh Patil',
    status: 'sold',
    bid_price: 4000,
    sport: 'Cricket',
    season_name: 'Season 2'
  }
]

describe('formatPlayerListId', () => {
  it('formats athlete_code with leading # and 4-digit padding', () => {
    expect(formatPlayerListId({ athlete_code: 40, player_code: '' })).toBe('#0040')
    expect(formatPlayerListId({ athlete_code: 1024, player_code: '' })).toBe('#1024')
  })

  it('falls back to player_code when athlete_code is null and returns dash if both are missing', () => {
    expect(formatPlayerListId({ athlete_code: null, player_code: 'FLD-0012' })).toBe('#0012')
    expect(formatPlayerListId({ athlete_code: null, player_code: '' })).toBe('-')
    expect(formatPlayerListId({ athlete_code: null, player_code: '   ' })).toBe('-')
  })
})

describe('sortPlayerListRows', () => {
  it('sorts Player ID numerically by athlete_code with empty codes last in both directions', () => {
    const asc = sortPlayerListRows(SAMPLE_ROWS, 'player_code', 'asc')
    const desc = sortPlayerListRows(SAMPLE_ROWS, 'player_code', 'desc')

    expect(asc.map((r) => formatPlayerListId(r))).toEqual(['#0002', '#0005', '#0040', '-'])
    expect(desc.map((r) => formatPlayerListId(r))).toEqual(['#0040', '#0005', '#0002', '-'])
  })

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

  it('breaks ties stably by athlete_code ascending', () => {
    // Two players share 'Aarav Kulkarni'; #0005 must come before #0040
    const byName = sortPlayerListRows(SAMPLE_ROWS, 'name', 'asc')
    expect(byName.map((r) => formatPlayerListId(r))).toEqual([
      '#0005',
      '#0040',
      '-',
      '#0002'
    ])
  })

  it('does not mutate the input array', () => {
    const snapshot = SAMPLE_ROWS.map((r) => r.id)
    sortPlayerListRows(SAMPLE_ROWS, 'name', 'desc')
    expect(SAMPLE_ROWS.map((r) => r.id)).toEqual(snapshot)
  })
})

describe('buildPlayerListPdfRows, stats, and formatting', () => {
  it('outputs exact uppercase columns, #0040 IDs, uppercase statuses, dash for null price, and preserves arranged order', () => {
    expect(PLAYER_LIST_PDF_COLUMNS).toEqual([
      'PLAYER ID',
      'ROLL NO',
      'PLAYER NAME',
      'STATUS',
      'BID PRICE'
    ])

    // Custom arranged order (intentionally unsorted)
    const arranged = [SAMPLE_ROWS[1], SAMPLE_ROWS[3], SAMPLE_ROWS[0]]
    const pdfRows = buildPlayerListPdfRows(arranged)

    expect(pdfRows).toEqual([
      ['#0002', 'R-2', 'Zoya Khan', 'UNSOLD', '-'],
      ['-', 'R-1', 'Bhavesh Patil', 'SOLD', formatPlayerListBidPrice(4000)],
      ['#0040', 'R-10', 'Aarav Kulkarni', 'SOLD', formatPlayerListBidPrice(2500)]
    ])
  })

  it('computes stat card counts and shows totalSpent only when sold > 0', () => {
    const stats = computePlayerListStats(SAMPLE_ROWS)
    expect(stats).toEqual({
      total: 4,
      available: 1,
      sold: 2,
      totalSpent: 6500,
      showTotalSpent: true
    })

    const noSoldStats = computePlayerListStats([SAMPLE_ROWS[1], SAMPLE_ROWS[2]])
    expect(noSoldStats).toEqual({
      total: 2,
      available: 1,
      sold: 0,
      totalSpent: 0,
      showTotalSpent: false
    })
  })

  it('capitalizes stored status values cleanly for UI', () => {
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

  it('normalizes raw RPC rows including player_id and integer athlete_code and guarantees unique ids', () => {
    const rows = normalizePlayerListRows(
      [
        {
          player_id: '11111111-1111-1111-1111-111111111111',
          athlete_code: 40,
          player_code: '',
          roll_no: '101',
          name: 'Test One',
          status: 'sold',
          bid_price: '1500',
          sport: 'Futsal',
          season_name: 'Season 3'
        },
        {
          player_id: '11111111-1111-1111-1111-111111111111',
          athlete_code: 40,
          player_code: '',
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

    expect(rows[0].player_id).toBe('11111111-1111-1111-1111-111111111111')
    expect(rows[0].athlete_code).toBe(40)
    expect(formatPlayerListId(rows[0])).toBe('#0040')
    expect(rows[0].bid_price).toBe(1500)
    expect(rows[1].bid_price).toBeNull()
    expect(rows[1].roll_no).toBe('')
    expect(rows[0].id).not.toBe(rows[1].id)
  })

  it('extracts player_ids in the exact current arranged order and omits blanks', () => {
    const arranged = [
      SAMPLE_ROWS[2],
      { ...SAMPLE_ROWS[0], player_id: '  ' },
      SAMPLE_ROWS[1],
      SAMPLE_ROWS[0]
    ]
    expect(extractPlayerIdsInOrder(arranged)).toEqual(['uuid-5', 'uuid-2', 'uuid-40'])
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

describe('exportPlayerListPdf', () => {
  it('falls back to Helvetica cleanly when /fonts fetch fails and renders all sport vectors', async () => {
    const { vi } = await import('vitest')
    const { exportPlayerListPdf, resetPdfFontCache } = await import('./playerListPdf')

    resetPdfFontCache()
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('not found', { status: 404 }))

    try {
      const fixedDate = new Date(2026, 2, 7)
      for (const sport of ['Futsal', 'Cricket', 'Volleyball', 'Badminton']) {
        const res = await exportPlayerListPdf({
          rows: SAMPLE_ROWS,
          sport,
          seasonName: 'Season 2',
          exportDate: fixedDate,
          skipSave: true
        })
        expect(res.usedFallbackFont).toBe(true)
        expect(res.filename).toBe(buildPlayerListPdfFilename(sport, fixedDate))
      }
    } finally {
      fetchSpy.mockRestore()
      resetPdfFontCache()
    }
  })
})
