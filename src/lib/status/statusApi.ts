import type { StatusPayload } from './statusTypes'

export const STATUS_ENDPOINT = '/api/status'

export function isStatusPayload(value: unknown): value is StatusPayload {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return (
    v.ok === true &&
    typeof v.fetchedAt === 'number' &&
    Array.isArray(v.monitors) &&
    Array.isArray(v.incidents)
  )
}

/** Loads the status snapshot from Fieldr's own /api/status route. Throws a readable Error on failure. */
export async function fetchStatus(signal?: AbortSignal): Promise<StatusPayload> {
  const response = await fetch(STATUS_ENDPOINT, {
    signal,
    headers: { Accept: 'application/json' }
  })
  const body: unknown = await response.json().catch(() => null)

  if (!isStatusPayload(body)) {
    throw new Error('Status data is not available right now.')
  }
  return body
}
