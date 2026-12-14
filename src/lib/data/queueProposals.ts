import { AppError, getErrorMessage } from '../errors'
import { parseAthleteCode, supabase } from './client'
import { isRecord, toFiniteNumber } from '../utils'

export type QueueProposalStatus = 'pending' | 'accepted' | 'rejected' | 'superseded'

export interface QueueProposal {
  id: string
  season_id: string
  sport: string
  player_ids: string[]
  player_count: number
  status: QueueProposalStatus
  created_at: string
  decided_at: string | null
  decided_by: string | null
  result: Record<string, unknown> | null
}

export interface QueueProposalSubmitResult {
  id: string
  count: number
  ignored: number
}

export type QueueProposalAcceptResult =
  | {
      ok: true
      added: number
      duplicates: number
      not_available: number
      missing: number
    }
  | {
      ok: false
      reason: string
    }

export interface QueueProposalRejectResult {
  ok: boolean
}

export interface QueueProposalPlayerRef {
  id: string
  name: string
  athlete_code: number | null
  player_code: string | null
}

const QUEUE_PROPOSAL_COLUMNS =
  'id, season_id, sport, player_ids, player_count, status, created_at, decided_at, decided_by, result'

function unwrapRpcRecord(data: unknown): Record<string, unknown> {
  if (Array.isArray(data) && data.length > 0 && isRecord(data[0])) {
    return data[0]
  }
  if (isRecord(data)) {
    return data
  }
  return {}
}

function normalizeQueueProposal(raw: Record<string, unknown>): QueueProposal {
  const playerIds = Array.isArray(raw.player_ids)
    ? raw.player_ids
        .map((id) => (typeof id === 'string' ? id.trim() : ''))
        .filter(Boolean)
    : []

  const rawStatus = typeof raw.status === 'string' ? raw.status.trim().toLowerCase() : 'pending'
  const status: QueueProposalStatus =
    rawStatus === 'accepted' || rawStatus === 'rejected' || rawStatus === 'superseded'
      ? rawStatus
      : 'pending'

  return {
    id: typeof raw.id === 'string' ? raw.id : '',
    season_id: typeof raw.season_id === 'string' ? raw.season_id : '',
    sport: typeof raw.sport === 'string' ? raw.sport : '',
    player_ids: playerIds,
    player_count: toFiniteNumber(raw.player_count, playerIds.length),
    status,
    created_at: typeof raw.created_at === 'string' ? raw.created_at : new Date().toISOString(),
    decided_at: typeof raw.decided_at === 'string' ? raw.decided_at : null,
    decided_by: typeof raw.decided_by === 'string' ? raw.decided_by : null,
    result: isRecord(raw.result) ? raw.result : null
  }
}

export async function submitQueueProposal(
  code: string,
  sport: string,
  playerIds: string[]
): Promise<QueueProposalSubmitResult> {
  if (!supabase) {
    throw new AppError('Supabase not configured')
  }

  const { data, error } = await supabase.rpc('queue_proposal_submit', {
    p_code: code.trim(),
    p_sport: sport.trim(),
    p_player_ids: playerIds
  })

  if (error) {
    throw new AppError(getErrorMessage(error, 'Failed to send list to admin.'), {
      code: error.code,
      original: error
    })
  }

  const rec = unwrapRpcRecord(data)
  return {
    id: typeof rec.id === 'string' ? rec.id : '',
    count: toFiniteNumber(rec.count, playerIds.length),
    ignored: toFiniteNumber(rec.ignored, 0)
  }
}

export async function getPendingQueueProposals(seasonId: string): Promise<QueueProposal[]> {
  if (!supabase || !seasonId) return []

  const { data, error } = await supabase
    .from('queue_proposals')
    .select(QUEUE_PROPOSAL_COLUMNS)
    .eq('season_id', seasonId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })

  if (error) {
    throw new AppError(getErrorMessage(error, 'Failed to load queue proposals.'), {
      code: error.code,
      original: error
    })
  }

  const rows: unknown[] = Array.isArray(data) ? data : []
  return rows.filter(isRecord).map(normalizeQueueProposal)
}

export async function acceptQueueProposal(id: string): Promise<QueueProposalAcceptResult> {
  if (!supabase) {
    throw new AppError('Supabase not configured')
  }

  const { data, error } = await supabase.rpc('queue_proposal_accept', {
    p_id: id
  })

  if (error) {
    throw new AppError(getErrorMessage(error, 'Failed to accept queue proposal.'), {
      code: error.code,
      original: error
    })
  }

  const rec = unwrapRpcRecord(data)
  if (rec.ok === false) {
    return {
      ok: false,
      reason: typeof rec.reason === 'string' && rec.reason.trim() ? rec.reason.trim() : 'Already handled'
    }
  }

  return {
    ok: true,
    added: toFiniteNumber(rec.added, 0),
    duplicates: toFiniteNumber(rec.duplicates, 0),
    not_available: toFiniteNumber(rec.not_available, 0),
    missing: toFiniteNumber(rec.missing, 0)
  }
}

export async function rejectQueueProposal(id: string): Promise<QueueProposalRejectResult> {
  if (!supabase) {
    throw new AppError('Supabase not configured')
  }

  const { data, error } = await supabase.rpc('queue_proposal_reject', {
    p_id: id
  })

  if (error) {
    throw new AppError(getErrorMessage(error, 'Failed to reject queue proposal.'), {
      code: error.code,
      original: error
    })
  }

  const rec = unwrapRpcRecord(data)
  return {
    ok: rec.ok !== false
  }
}

export async function getPlayersByIdsForProposal(
  playerIds: string[]
): Promise<QueueProposalPlayerRef[]> {
  if (!supabase) return []
  const uniqueIds = Array.from(new Set(playerIds.map((id) => id.trim()).filter(Boolean)))
  if (uniqueIds.length === 0) return []

  const { data, error } = await supabase
    .from('players')
    .select('id, name, athlete_code, player_code')
    .in('id', uniqueIds)

  if (error) {
    throw new AppError(getErrorMessage(error, 'Failed to resolve proposal players.'), {
      code: error.code,
      original: error
    })
  }

  const rows: unknown[] = Array.isArray(data) ? data : []
  return rows
    .filter(isRecord)
    .map((row) => ({
      id: typeof row.id === 'string' ? row.id : '',
      name: typeof row.name === 'string' ? row.name : '',
      athlete_code: parseAthleteCode(row.athlete_code as number | string | null | undefined),
      player_code: typeof row.player_code === 'string' ? row.player_code : null
    }))
    .filter((row) => row.id !== '')
}
