import { formatAthleteCode, parseAthleteCode } from './data/client'
import {
  compareCodeAsc,
  compareText,
  compareWithDirection,
  sortWithTieBreaker,
  type SortDirection
} from './exportSort'
import { formatPoints, toNullableFiniteNumber } from './utils'

export interface PlayerListRow {
  id: string
  player_id: string
  athlete_code: number | null
  player_code: string
  roll_no: string
  name: string
  status: string
  bid_price: number | null
  sport: string
  season_name: string
}

export type PlayerListSortField =
  | 'player_code'
  | 'name'
  | 'roll_no'
  | 'status'
  | 'bid_price'

export const PLAYER_LIST_PDF_COLUMNS = [
  'PLAYER ID',
  'ROLL NO',
  'PLAYER NAME',
  'STATUS',
  'BID PRICE'
] as const

export interface PlayerListStats {
  total: number
  available: number
  sold: number
  totalSpent: number
  showTotalSpent: boolean
}

export function getPlayerListRawCode(
  row: Pick<PlayerListRow, 'athlete_code' | 'player_code'>
): number | string | null {
  if (typeof row.athlete_code === 'number' && Number.isFinite(row.athlete_code) && row.athlete_code > 0) {
    return row.athlete_code
  }
  const trimmed = typeof row.player_code === 'string' ? row.player_code.trim() : ''
  return trimmed !== '' ? trimmed : null
}

export function formatPlayerListId(
  row: Pick<PlayerListRow, 'athlete_code' | 'player_code'>
): string {
  const raw = getPlayerListRawCode(row)
  if (raw === null) return '-'
  return `#${formatAthleteCode(raw)}`
}

export function formatPlayerListStatus(status: string | null | undefined): string {
  const clean = typeof status === 'string' ? status.trim() : ''
  if (!clean) return '-'
  return clean.charAt(0).toUpperCase() + clean.slice(1)
}

export function formatPlayerListBidPrice(price: number | null | undefined): string {
  if (price === null || price === undefined || !Number.isFinite(price)) {
    return '-'
  }
  return formatPoints(price)
}

export function computePlayerListStats(rows: readonly PlayerListRow[]): PlayerListStats {
  let available = 0
  let sold = 0
  let totalSpent = 0

  for (const row of rows) {
    const status = row.status.trim().toLowerCase()
    if (status === 'available') {
      available += 1
    } else if (status === 'sold') {
      sold += 1
      if (row.bid_price !== null && Number.isFinite(row.bid_price)) {
        totalSpent += row.bid_price
      }
    }
  }

  return {
    total: rows.length,
    available,
    sold,
    totalSpent,
    showTotalSpent: sold > 0
  }
}

export function normalizePlayerListRows(
  rawRows: readonly Record<string, unknown>[],
  fallbackSport: string
): PlayerListRow[] {
  const seenKeys = new Map<string, number>()

  return rawRows.map((raw, index) => {
    const playerId =
      raw.player_id === null || raw.player_id === undefined
        ? ''
        : String(raw.player_id).trim()
    const athleteCode = parseAthleteCode(
      raw.athlete_code as number | string | null | undefined
    )
    const playerCode =
      raw.player_code === null || raw.player_code === undefined
        ? ''
        : String(raw.player_code).trim()
    const rollNo =
      raw.roll_no === null || raw.roll_no === undefined ? '' : String(raw.roll_no).trim()
    const name = raw.name === null || raw.name === undefined ? '' : String(raw.name).trim()
    const status =
      raw.status === null || raw.status === undefined ? '' : String(raw.status).trim()
    const bidPrice = toNullableFiniteNumber(raw.bid_price)
    const sport =
      typeof raw.sport === 'string' && raw.sport.trim() ? raw.sport.trim() : fallbackSport
    const seasonName =
      typeof raw.season_name === 'string' ? raw.season_name.trim() : ''

    const codePart =
      playerId || (athleteCode !== null ? String(athleteCode) : playerCode || `row-${index}`)
    const baseKey = `${sport}::${codePart}`
    const dupCount = seenKeys.get(baseKey) ?? 0
    seenKeys.set(baseKey, dupCount + 1)
    const id = dupCount === 0 ? baseKey : `${baseKey}::${dupCount}`

    return {
      id,
      player_id: playerId,
      athlete_code: athleteCode,
      player_code: playerCode,
      roll_no: rollNo,
      name,
      status,
      bid_price: bidPrice,
      sport,
      season_name: seasonName
    }
  })
}

export function extractPlayerIdsInOrder(
  rows: readonly Pick<PlayerListRow, 'player_id'>[]
): string[] {
  return rows.map((row) => row.player_id.trim()).filter(Boolean)
}

export function sortPlayerListRows(
  rows: readonly PlayerListRow[],
  field: PlayerListSortField,
  direction: SortDirection
): PlayerListRow[] {
  return sortWithTieBreaker(
    rows,
    (a, b) => {
      switch (field) {
        case 'player_code':
          return compareWithDirection(
            getPlayerListRawCode(a),
            getPlayerListRawCode(b),
            direction,
            compareCodeAsc
          )
        case 'name':
          return compareWithDirection(a.name, b.name, direction, compareText)
        case 'roll_no':
          return compareWithDirection(a.roll_no, b.roll_no, direction, compareText)
        case 'status':
          return compareWithDirection(a.status, b.status, direction, compareText)
        case 'bid_price':
          return compareWithDirection(a.bid_price, b.bid_price, direction, (x, y) => x - y)
      }
    },
    (row) => getPlayerListRawCode(row)
  )
}

export function buildPlayerListPdfRows(rows: readonly PlayerListRow[]): string[][] {
  return rows.map((row) => [
    formatPlayerListId(row),
    row.roll_no.trim() || '-',
    row.name || '-',
    formatPlayerListStatus(row.status).toUpperCase(),
    formatPlayerListBidPrice(row.bid_price)
  ])
}

export function slugifySportName(sport: string): string {
  const cleaned = sport
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return cleaned || 'sport'
}

export function formatLocalIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function buildPlayerListPdfFilename(sport: string, date: Date = new Date()): string {
  return `fieldr-player-list-${slugifySportName(sport)}-${formatLocalIsoDate(date)}.pdf`
}
