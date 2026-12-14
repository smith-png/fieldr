import { supabase } from './client'
import {
  normalizePlayerListRows,
  sortPlayerListRows,
  type PlayerListRow
} from '../playerList'

export interface PlayerListAccessVerification {
  valid: boolean
  prefetchedSport?: string
  prefetchedRows?: PlayerListRow[]
}

export async function fetchPlayerListExport(
  code: string,
  sport: string
): Promise<PlayerListRow[]> {
  const trimmedCode = code.trim()
  const trimmedSport = sport.trim()
  if (!trimmedCode || !trimmedSport || !supabase) {
    return []
  }

  const { data, error } = await supabase.rpc('player_list_export', {
    p_code: trimmedCode,
    p_sport: trimmedSport
  })

  if (error) {
    throw error
  }

  if (!Array.isArray(data) || data.length === 0) {
    return []
  }

  const normalized = normalizePlayerListRows(
    data as Record<string, unknown>[],
    trimmedSport
  )
  return sortPlayerListRows(normalized, 'player_code', 'asc')
}

/**
 * Verifies the shared access code without adding any new RPC.
 * Checks handbook_list first; if empty (for example when no handbook PDF is uploaded),
 * falls back to checking player_list_export across available sports.
 */
export async function verifyPlayerListAccessCode(
  code: string,
  sportNames: readonly string[]
): Promise<PlayerListAccessVerification> {
  const trimmedCode = code.trim()
  if (!trimmedCode || !supabase) {
    return { valid: false }
  }

  const handbookRes = await supabase.rpc('handbook_list', {
    p_code: trimmedCode
  })

  if (!handbookRes.error && Array.isArray(handbookRes.data) && handbookRes.data.length > 0) {
    return { valid: true }
  }

  const candidates = sportNames.map((s) => s.trim()).filter(Boolean)
  if (candidates.length === 0) {
    return { valid: false }
  }

  const results = await Promise.all(
    candidates.map(async (sportName) => {
      try {
        const rows = await fetchPlayerListExport(trimmedCode, sportName)
        return { sportName, rows }
      } catch {
        return { sportName, rows: [] as PlayerListRow[] }
      }
    })
  )

  const match = results.find((entry) => entry.rows.length > 0)
  if (match) {
    return {
      valid: true,
      prefetchedSport: match.sportName,
      prefetchedRows: match.rows
    }
  }

  return { valid: false }
}
