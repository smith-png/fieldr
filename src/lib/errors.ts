export class AppError extends Error {
  readonly code?: string
  readonly originalError?: unknown

  constructor(message: string, options?: { code?: string; original?: unknown }) {
    super(message)
    this.name = 'AppError'
    this.code = options?.code
    this.originalError = options?.original

    // Maintains proper stack trace in V8
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, AppError)
    }
  }
}

export const CONFLICT_TOAST_MESSAGE = 'Already updated by another admin'

function extractErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== 'object') return undefined
  const rec = err as Record<string, unknown>
  if (typeof rec.code === 'string' && rec.code) return rec.code
  if (rec.originalError && typeof rec.originalError === 'object') {
    const orig = rec.originalError as Record<string, unknown>
    if (typeof orig.code === 'string' && orig.code) return orig.code
  }
  return undefined
}

export function isStaleConflictError(err: unknown): boolean {
  const code = extractErrorCode(err)
  if (code === '40001' || code === '40P01' || code === 'P0002') {
    return true
  }
  const message = getRawErrorMessage(err, '').trim()
  if (!message) return false
  return message.startsWith('Stale:')
}

const PERMISSION_MESSAGE = 'You do not have permission to do that. Sign in as an admin and try again.'

// Exact database messages (lower-cased) mapped to plain wording.
const EXACT_FRIENDLY_MESSAGES: Record<string, string> = {
  'unauthorized: administrator access required': PERMISSION_MESSAGE,
  'unauthorized: admin access required.': PERMISSION_MESSAGE,
  'admin access required': PERMISSION_MESSAGE,
  'admin access required.': PERMISSION_MESSAGE,
  'admin only': PERMISSION_MESSAGE,
  'not authorised': PERMISSION_MESSAGE,
  'not authorized': PERMISSION_MESSAGE,
  'not allowed': PERMISSION_MESSAGE,
  'no player is on stage': 'No player is on stage right now.',
  'player not found': 'That player could not be found. Refresh and try again.',
  'team not found': 'That team could not be found. Refresh and try again.',
  'season not found': 'That season could not be found. Refresh and try again.',
  'athlete_code is immutable and cannot be updated':
    'An athlete ID cannot be changed once it has been assigned.'
}

// Raw browser, auth and database wording mapped to plain wording.
const PATTERN_FRIENDLY_MESSAGES: Array<[RegExp, string]> = [
  [
    /failed to fetch|networkerror|network request failed|load failed/i,
    'Could not reach the server. Check your connection and try again.'
  ],
  [
    /jwt expired|invalid jwt|auth session missing|not authenticated/i,
    'Your session has expired. Sign in again.'
  ],
  [/row-level security|permission denied/i, 'You do not have permission to do that.'],
  [/duplicate key value/i, 'That entry already exists.'],
  [/violates foreign key/i, 'This item is still in use by other records.']
]

/**
 * Maps known database and network messages to plain language.
 * Anything unknown is returned unchanged. Messages that start with "Stale:" are
 * never changed, because the auction screen relies on that prefix.
 */
export function friendlyRpcMessage(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed || trimmed.startsWith('Stale:')) return raw

  const exact = EXACT_FRIENDLY_MESSAGES[trimmed.toLowerCase()]
  if (exact) return exact

  for (const [pattern, friendly] of PATTERN_FRIENDLY_MESSAGES) {
    if (pattern.test(trimmed)) return friendly
  }
  return raw
}

function getRawErrorMessage(err: unknown, fallbackMessage: string): string {
  if (err instanceof Error && err.message) return err.message
  if (
    typeof err === 'object' &&
    err !== null &&
    'message' in err &&
    typeof (err as { message: unknown }).message === 'string'
  ) {
    return (err as { message: string }).message
  }
  if (typeof err === 'string' && err.trim().length > 0) {
    return err
  }
  return fallbackMessage
}

export function getErrorMessage(err: unknown, fallbackMessage = 'An unexpected error occurred'): string {
  return friendlyRpcMessage(getRawErrorMessage(err, fallbackMessage))
}
