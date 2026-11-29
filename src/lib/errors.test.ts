import { describe, expect, it } from 'vitest'
import {
  AppError,
  CONFLICT_TOAST_MESSAGE,
  friendlyRpcMessage,
  getErrorMessage,
  isStaleConflictError
} from './errors'

const PERMISSION = 'You do not have permission to do that. Sign in as an admin and try again.'
const CONNECTION = 'Could not reach the server. Check your connection and try again.'

describe('friendlyRpcMessage', () => {
  it('maps the admin-required message to the permission message', () => {
    expect(friendlyRpcMessage('Unauthorized: administrator access required')).toBe(PERMISSION)
  })
  it('matches exact messages regardless of case and surrounding spaces', () => {
    expect(friendlyRpcMessage('  NOT ALLOWED ')).toBe(PERMISSION)
    expect(friendlyRpcMessage('Admin only')).toBe(PERMISSION)
  })
  it('never changes messages that start with Stale:', () => {
    const stale = 'Stale: the bid has changed. Refresh and check before retrying.'
    expect(friendlyRpcMessage(stale)).toBe(stale)
    const stalePlayer = 'Stale: the player on stage has changed. Refresh and check before retrying.'
    expect(friendlyRpcMessage(stalePlayer)).toBe(stalePlayer)
  })
  it('maps network failures to the connection message', () => {
    expect(friendlyRpcMessage('TypeError: Failed to fetch')).toBe(CONNECTION)
    expect(friendlyRpcMessage('NetworkError when attempting to fetch resource.')).toBe(CONNECTION)
    expect(friendlyRpcMessage('Load failed')).toBe(CONNECTION)
  })
  it('maps session, permission, duplicate and foreign key errors', () => {
    expect(friendlyRpcMessage('JWT expired')).toBe('Your session has expired. Sign in again.')
    expect(friendlyRpcMessage('new row violates row-level security policy')).toBe(
      'You do not have permission to do that.'
    )
    expect(friendlyRpcMessage('duplicate key value violates unique constraint')).toBe(
      'That entry already exists.'
    )
    expect(friendlyRpcMessage('violates foreign key constraint')).toBe(
      'This item is still in use by other records.'
    )
  })
  it('returns unknown messages unchanged', () => {
    expect(friendlyRpcMessage('Something odd happened')).toBe('Something odd happened')
    expect(friendlyRpcMessage('Team purse is too low (50 available)')).toBe(
      'Team purse is too low (50 available)'
    )
  })
  it('returns an empty or blank string unchanged', () => {
    expect(friendlyRpcMessage('')).toBe('')
    expect(friendlyRpcMessage('   ')).toBe('   ')
  })
})

describe('isStaleConflictError', () => {
  it('is true for an Error whose message starts with Stale:', () => {
    expect(isStaleConflictError(new Error('Stale: the bid has changed.'))).toBe(true)
  })
  it('is true for the conflict database codes', () => {
    expect(isStaleConflictError({ code: '40001' })).toBe(true)
    expect(isStaleConflictError({ code: '40P01' })).toBe(true)
    expect(isStaleConflictError({ code: 'P0002' })).toBe(true)
  })
  it('reads the code from originalError', () => {
    expect(isStaleConflictError(new AppError('x', { original: { code: '40001' } }))).toBe(true)
  })
  it('is true for a plain string or message object starting with Stale:', () => {
    expect(isStaleConflictError('Stale: changed')).toBe(true)
    expect(isStaleConflictError({ message: 'Stale: changed' })).toBe(true)
  })
  it('is false for other messages and codes', () => {
    expect(isStaleConflictError('not allowed')).toBe(false)
    expect(isStaleConflictError(new Error('Team not found'))).toBe(false)
    expect(isStaleConflictError({ code: '23505' })).toBe(false)
  })
  it('is false for null, undefined, empty and non-error values', () => {
    expect(isStaleConflictError(null)).toBe(false)
    expect(isStaleConflictError(undefined)).toBe(false)
    expect(isStaleConflictError('')).toBe(false)
    expect(isStaleConflictError(NaN)).toBe(false)
    expect(isStaleConflictError({})).toBe(false)
  })
})

describe('getErrorMessage', () => {
  it('uses the message of an Error and makes it friendly', () => {
    expect(getErrorMessage(new Error('Failed to fetch'))).toBe(CONNECTION)
  })
  it('accepts strings and message objects', () => {
    expect(getErrorMessage('Player not found')).toBe('That player could not be found. Refresh and try again.')
    expect(getErrorMessage({ message: 'Something odd' })).toBe('Something odd')
  })
  it('falls back for null, undefined, empty and unusable values', () => {
    expect(getErrorMessage(null)).toBe('An unexpected error occurred')
    expect(getErrorMessage(undefined)).toBe('An unexpected error occurred')
    expect(getErrorMessage('')).toBe('An unexpected error occurred')
    expect(getErrorMessage('   ', 'Custom')).toBe('Custom')
    expect(getErrorMessage(NaN, 'Custom')).toBe('Custom')
  })
  it('keeps Stale: messages untouched', () => {
    expect(getErrorMessage(new Error('Stale: the bid has changed.'))).toBe('Stale: the bid has changed.')
  })
})

describe('AppError', () => {
  it('keeps the message, name, code and original error', () => {
    const original = new Error('boom')
    const err = new AppError('Failed', { code: 'X1', original })
    expect(err).toBeInstanceOf(Error)
    expect(err.name).toBe('AppError')
    expect(err.message).toBe('Failed')
    expect(err.code).toBe('X1')
    expect(err.originalError).toBe(original)
  })
  it('works without options', () => {
    const err = new AppError('Plain')
    expect(err.code).toBeUndefined()
    expect(err.originalError).toBeUndefined()
  })
  it('exports the conflict toast text', () => {
    expect(CONFLICT_TOAST_MESSAGE).toBe('Already updated by another admin')
  })
})
