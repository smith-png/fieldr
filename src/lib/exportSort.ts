import type { Athlete, Player } from '../types'

export type SortDirection = 'asc' | 'desc'

export type PlayerExportSortField =
  | 'player_code'
  | 'name'
  | 'academic_year'
  | 'playing_role'
  | 'status'
  | 'team'
  | 'base_points'
  | 'purchase_price'

export type AthleteExportSortField =
  | 'athlete_code'
  | 'name'
  | 'academic_year'
  | 'roll_no'
  | 'created_at'

const ACADEMIC_YEAR_RANK: Record<string, number> = {
  '1st': 1,
  '2nd': 2,
  '3rd': 3,
  final: 4
}

export function compareText(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
}

export function isEmptySortValue(val: unknown): boolean {
  if (val === null || val === undefined) return true
  if (typeof val === 'string') return val.trim() === ''
  if (typeof val === 'number') return !Number.isFinite(val)
  return false
}

export function getAcademicYearRank(year: string | null | undefined): number | null {
  if (typeof year !== 'string') return null
  const normalized = year.trim().toLowerCase()
  if (!normalized) return null
  return ACADEMIC_YEAR_RANK[normalized] ?? null
}

export function compareWithDirection<T>(
  a: T | null | undefined,
  b: T | null | undefined,
  direction: SortDirection,
  compareAsc: (x: T, y: T) => number
): number {
  const aEmpty = isEmptySortValue(a)
  const bEmpty = isEmptySortValue(b)
  if (aEmpty && bEmpty) return 0
  if (aEmpty) return 1
  if (bEmpty) return -1
  const cmp = compareAsc(a as T, b as T)
  if (cmp === 0) return 0
  return direction === 'asc' ? cmp : -cmp
}

function parseNumericCode(code: number | string): number | null {
  if (typeof code === 'number') {
    return Number.isFinite(code) ? code : null
  }
  const cleaned = code.trim().replace(/^FLD-?/i, '')
  if (/^\d+$/.test(cleaned)) {
    const parsed = parseInt(cleaned, 10)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

export function compareCodeAsc(
  a: number | string | null | undefined,
  b: number | string | null | undefined
): number {
  const aEmpty = isEmptySortValue(a)
  const bEmpty = isEmptySortValue(b)
  if (aEmpty && bEmpty) return 0
  if (aEmpty) return 1
  if (bEmpty) return -1

  const numA = parseNumericCode(a as number | string)
  const numB = parseNumericCode(b as number | string)
  if (numA !== null && numB !== null) {
    return numA - numB
  }
  return compareText(String(a).trim(), String(b).trim())
}

export function sortWithTieBreaker<T>(
  items: readonly T[],
  comparePrimary: (a: T, b: T) => number,
  getCode: (item: T) => number | string | null | undefined
): T[] {
  return [...items].sort((a, b) => {
    const primary = comparePrimary(a, b)
    if (primary !== 0) return primary
    return compareCodeAsc(getCode(a), getCode(b))
  })
}

function parseIsoTimestamp(iso: string | null | undefined): number | null {
  if (!iso || typeof iso !== 'string') return null
  const trimmed = iso.trim()
  if (!trimmed) return null
  const parsed = Date.parse(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

export function formatCsvDate(iso: string | null | undefined): string {
  if (!iso || typeof iso !== 'string') return ''
  const trimmed = iso.trim()
  if (!trimmed) return ''
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10)
  }
  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) return ''
  return parsed.toISOString().slice(0, 10)
}

function getPlayerCodeValue(player: Player): number | string | null | undefined {
  return player.athlete_code ?? player.player_code
}

export function sortPlayersForExport(
  players: readonly Player[],
  options: {
    field: PlayerExportSortField
    direction: SortDirection
    groupBySport: boolean
    teamNameById: ReadonlyMap<string, string>
  }
): Player[] {
  const { field, direction, groupBySport, teamNameById } = options

  return sortWithTieBreaker(
    players,
    (a, b) => {
      if (groupBySport) {
        const sportCmp = compareWithDirection(a.sport, b.sport, 'asc', compareText)
        if (sportCmp !== 0) return sportCmp
      }

      switch (field) {
        case 'player_code':
          return compareWithDirection(
            getPlayerCodeValue(a),
            getPlayerCodeValue(b),
            direction,
            compareCodeAsc
          )
        case 'name':
          return compareWithDirection(a.name, b.name, direction, compareText)
        case 'academic_year':
          return compareWithDirection(
            getAcademicYearRank(a.academic_year),
            getAcademicYearRank(b.academic_year),
            direction,
            (x, y) => x - y
          )
        case 'playing_role':
          return compareWithDirection(a.playing_role, b.playing_role, direction, compareText)
        case 'status':
          return compareWithDirection(a.status, b.status, direction, compareText)
        case 'team': {
          const teamA = a.team_id ? teamNameById.get(a.team_id) ?? null : null
          const teamB = b.team_id ? teamNameById.get(b.team_id) ?? null : null
          return compareWithDirection(teamA, teamB, direction, compareText)
        }
        case 'base_points':
          return compareWithDirection(a.base_points, b.base_points, direction, (x, y) => x - y)
        case 'purchase_price':
          return compareWithDirection(
            a.purchase_price,
            b.purchase_price,
            direction,
            (x, y) => x - y
          )
      }
    },
    getPlayerCodeValue
  )
}

export function sortAthletesForExport(
  athletes: readonly Athlete[],
  options: {
    field: AthleteExportSortField
    direction: SortDirection
  }
): Athlete[] {
  const { field, direction } = options

  return sortWithTieBreaker(
    athletes,
    (a, b) => {
      switch (field) {
        case 'athlete_code':
          return compareWithDirection(
            a.athlete_code,
            b.athlete_code,
            direction,
            (x, y) => x - y
          )
        case 'name':
          return compareWithDirection(a.name, b.name, direction, compareText)
        case 'academic_year':
          return compareWithDirection(
            getAcademicYearRank(a.academic_year),
            getAcademicYearRank(b.academic_year),
            direction,
            (x, y) => x - y
          )
        case 'roll_no':
          return compareWithDirection(a.roll_no, b.roll_no, direction, compareText)
        case 'created_at':
          return compareWithDirection(
            parseIsoTimestamp(a.created_at),
            parseIsoTimestamp(b.created_at),
            direction,
            (x, y) => x - y
          )
      }
    },
    (athlete) => athlete.athlete_code
  )
}
