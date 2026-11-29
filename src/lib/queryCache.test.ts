import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getCachedQuery,
  isQueryFresh,
  prefetchRoute,
  scheduleLikelyAdminPrefetch,
  setCachedQuery,
  shouldRevalidateQuery
} from './queryCache'

describe('query cache', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-01T12:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('returns null, not fresh and revalidate for an unknown key', () => {
    expect(getCachedQuery('unknown-key')).toBeNull()
    expect(isQueryFresh('unknown-key')).toBe(false)
    expect(shouldRevalidateQuery('unknown-key')).toBe(true)
  })

  it('stores and returns data with a timestamp', () => {
    setCachedQuery('players', [1, 2, 3])
    const entry = getCachedQuery<number[]>('players')
    expect(entry?.data).toEqual([1, 2, 3])
    expect(entry?.updatedAt).toBe(Date.now())
  })

  it('overwrites an existing entry', () => {
    setCachedQuery('overwrite', 'a')
    vi.advanceTimersByTime(5000)
    setCachedQuery('overwrite', 'b')
    expect(getCachedQuery<string>('overwrite')?.data).toBe('b')
    expect(getCachedQuery<string>('overwrite')?.updatedAt).toBe(Date.now())
  })

  it('can store null and empty values', () => {
    setCachedQuery('null-value', null)
    setCachedQuery('empty-list', [])
    expect(getCachedQuery('null-value')?.data).toBeNull()
    expect(getCachedQuery('empty-list')?.data).toEqual([])
  })

  it('is fresh until the 60 second default ttl', () => {
    setCachedQuery('ttl', 1)
    vi.advanceTimersByTime(59_999)
    expect(isQueryFresh('ttl')).toBe(true)
    vi.advanceTimersByTime(1)
    expect(isQueryFresh('ttl')).toBe(false)
  })

  it('respects a custom ttl, including 0', () => {
    setCachedQuery('custom-ttl', 1)
    vi.advanceTimersByTime(1000)
    expect(isQueryFresh('custom-ttl', 2000)).toBe(true)
    expect(isQueryFresh('custom-ttl', 1000)).toBe(false)
    expect(isQueryFresh('custom-ttl', 0)).toBe(false)
  })

  it('asks for revalidation from the 30 second default', () => {
    setCachedQuery('reval', 1)
    vi.advanceTimersByTime(29_999)
    expect(shouldRevalidateQuery('reval')).toBe(false)
    vi.advanceTimersByTime(1)
    expect(shouldRevalidateQuery('reval')).toBe(true)
  })

  it('respects a custom revalidate window', () => {
    setCachedQuery('custom-reval', 1)
    vi.advanceTimersByTime(1000)
    expect(shouldRevalidateQuery('custom-reval', 5000)).toBe(false)
    expect(shouldRevalidateQuery('custom-reval', 1000)).toBe(true)
  })
})

describe('prefetch helpers', () => {
  it('ignores the home route and empty paths', () => {
    expect(() => prefetchRoute('/')).not.toThrow()
    expect(() => prefetchRoute('')).not.toThrow()
    expect(() => prefetchRoute('/?ref=x')).not.toThrow()
    expect(() => prefetchRoute('#top')).not.toThrow()
  })

  it('ignores unknown routes', () => {
    expect(() => prefetchRoute('/does-not-exist')).not.toThrow()
  })

  it('returns a cleanup function that cancels the scheduled prefetch', () => {
    vi.useFakeTimers()
    try {
      const cancel = scheduleLikelyAdminPrefetch()
      expect(typeof cancel).toBe('function')
      cancel()
      expect(() => vi.advanceTimersByTime(2000)).not.toThrow()
    } finally {
      vi.useRealTimers()
    }
  })
})
