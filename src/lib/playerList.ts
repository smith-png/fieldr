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
  'Player ID',
  'Roll No',
  'Player Name',
  'Status',
  'Bid Price'
] as const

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

export function normalizePlayerListRows(
  rawRows: readonly Record<string, unknown>[],
  fallbackSport: string
): PlayerListRow[] {
  const seenKeys = new Map<string, number>()

  return rawRows.map((raw, index) => {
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

    const baseKey = `${sport}::${playerCode || `row-${index}`}`
    const dupCount = seenKeys.get(baseKey) ?? 0
    seenKeys.set(baseKey, dupCount + 1)
    const id = dupCount === 0 ? baseKey : `${baseKey}::${dupCount}`

    return {
      id,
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
          return compareWithDirection(a.player_code, b.player_code, direction, compareCodeAsc)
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
    (row) => row.player_code
  )
}

export function buildPlayerListPdfRows(rows: readonly PlayerListRow[]): string[][] {
  return rows.map((row) => [
    row.player_code || '-',
    row.roll_no.trim() || '-',
    row.name || '-',
    formatPlayerListStatus(row.status),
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
