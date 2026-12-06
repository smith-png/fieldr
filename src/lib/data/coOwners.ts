import type { TeamCoOwner } from '../../types'
import { AppError, getErrorMessage } from '../errors'
import { logError } from '../logger'
import { supabase } from './client'

export const MAX_TEAM_CO_OWNERS = 4

const CO_OWNER_SELECT_COLUMNS =
  'id, team_id, season_id, name, photo_url, sort_order, created_at'

export interface TeamCoOwnerInput {
  id?: string
  name: string
  photo_url?: string | null
}

/**
 * Fetches co-owners for a single team, ordered by sort_order then created_at.
 * Returns an empty array on failure so public team views degrade silently.
 */
export async function getCoOwnersByTeam(teamId: string): Promise<TeamCoOwner[]> {
  if (!supabase || !teamId) {
    return []
  }

  try {
    const { data, error } = await supabase
      .from('team_co_owners')
      .select(CO_OWNER_SELECT_COLUMNS)
      .eq('team_id', teamId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true })

    if (error) {
      logError('Failed to fetch team co-owners:', error)
      return []
    }

    return Array.isArray(data) ? (data as TeamCoOwner[]) : []
  } catch (err) {
    logError('Failed to fetch team co-owners:', err)
    return []
  }
}

/**
 * Saves a team's co-owners via diff: deletes removed rows, updates changed rows,
 * inserts new rows, and writes sort_order from list position.
 */
export async function saveTeamCoOwners(
  teamId: string,
  seasonId: string,
  rows: TeamCoOwnerInput[]
): Promise<TeamCoOwner[]> {
  if (!supabase) {
    throw new AppError('Supabase not configured')
  }

  const normalized = rows.map((row, index) => {
    const trimmedName = row.name.trim()
    if (!trimmedName) {
      throw new AppError('Co-owner name is required.')
    }
    if (trimmedName.length > 80) {
      throw new AppError('Co-owner name must be at most 80 characters.')
    }
    const cleanPhoto = row.photo_url?.trim() || null
    return {
      id: row.id,
      name: trimmedName,
      photo_url: cleanPhoto,
      sort_order: index
    }
  })

  if (normalized.length > MAX_TEAM_CO_OWNERS) {
    throw new AppError(`A team can have at most ${MAX_TEAM_CO_OWNERS} co-owners.`)
  }

  const { data: existingData, error: fetchError } = await supabase
    .from('team_co_owners')
    .select(CO_OWNER_SELECT_COLUMNS)
    .eq('team_id', teamId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })

  if (fetchError) {
    throw new AppError(getErrorMessage(fetchError, 'Failed to load existing co-owners.'), {
      code: fetchError.code,
      original: fetchError
    })
  }

  const existing = Array.isArray(existingData) ? (existingData as TeamCoOwner[]) : []
  const existingById = new Map(existing.map((item) => [item.id, item]))

  const keptIds = new Set(
    normalized
      .map((row) => row.id)
      .filter((id): id is string => Boolean(id && existingById.has(id)))
  )

  const idsToDelete = existing
    .filter((item) => !keptIds.has(item.id))
    .map((item) => item.id)

  let didMutate = false

  // Delete removed rows first so replacing entries at the 4-row cap does not trigger the DB limit
  if (idsToDelete.length > 0) {
    const { error: deleteError } = await supabase
      .from('team_co_owners')
      .delete()
      .eq('team_id', teamId)
      .in('id', idsToDelete)

    if (deleteError) {
      throw new AppError(getErrorMessage(deleteError, 'Failed to remove co-owners.'), {
        code: deleteError.code,
        original: deleteError
      })
    }
    didMutate = true
  }

  for (const row of normalized) {
    if (!row.id) continue
    const prev = existingById.get(row.id)
    if (!prev) continue

    const prevPhoto = prev.photo_url?.trim() || null
    const changed =
      prev.name !== row.name ||
      prevPhoto !== row.photo_url ||
      prev.sort_order !== row.sort_order

    if (!changed) continue

    const { error: updateError } = await supabase
      .from('team_co_owners')
      .update({
        name: row.name,
        photo_url: row.photo_url,
        sort_order: row.sort_order
      })
      .eq('id', row.id)
      .eq('team_id', teamId)

    if (updateError) {
      throw new AppError(getErrorMessage(updateError, 'Failed to update co-owner.'), {
        code: updateError.code,
        original: updateError
      })
    }
    didMutate = true
  }

  const rowsToInsert = normalized
    .filter((row) => !row.id || !existingById.has(row.id))
    .map((row) => ({
      team_id: teamId,
      season_id: seasonId,
      name: row.name,
      photo_url: row.photo_url,
      sort_order: row.sort_order
    }))

  if (rowsToInsert.length > 0) {
    const { error: insertError } = await supabase
      .from('team_co_owners')
      .insert(rowsToInsert)

    if (insertError) {
      throw new AppError(getErrorMessage(insertError, 'Failed to save co-owners.'), {
        code: insertError.code,
        original: insertError
      })
    }
    didMutate = true
  }

  if (!didMutate) {
    return existing
  }

  const { data: refreshedData, error: refreshError } = await supabase
    .from('team_co_owners')
    .select(CO_OWNER_SELECT_COLUMNS)
    .eq('team_id', teamId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })

  if (refreshError) {
    logError('Failed to refresh team co-owners after save:', refreshError)
    return []
  }

  return Array.isArray(refreshedData) ? (refreshedData as TeamCoOwner[]) : []
}
