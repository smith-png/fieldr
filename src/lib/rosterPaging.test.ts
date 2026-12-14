import { describe, expect, it } from 'vitest'
import {
  dedupeById,
  isLoadMoreResultValid,
  mergeFirstPage,
  shouldLoadMore
} from './rosterPaging'

interface TestPlayer {
  id: string
  name: string
  points?: number
}

function makePlayers(start: number, count: number, prefix = 'p'): TestPlayer[] {
  return Array.from({ length: count }, (_, idx) => {
    const n = start + idx
    return { id: `${prefix}-${n}`, name: `Player ${n}`, points: n * 10 }
  })
}

describe('shouldLoadMore', () => {
  const baseParams = {
    hasMore: true,
    isLoading: false,
    isFilterLoading: false,
    isLoadingMore: false,
    hasError: false,
    sentinelTop: 900,
    viewportHeight: 800,
    margin: 600
  }

  it('returns true when sentinel is within viewport + margin and no blockers are active', () => {
    expect(shouldLoadMore(baseParams)).toBe(true)
    expect(shouldLoadMore({ ...baseParams, sentinelTop: 1399 })).toBe(true)
  })

  it('returns false when sentinel is below viewport + margin threshold', () => {
    expect(shouldLoadMore({ ...baseParams, sentinelTop: 1400 })).toBe(false)
    expect(shouldLoadMore({ ...baseParams, sentinelTop: 1800 })).toBe(false)
  })

  it('returns false under any stalled/loading/error/no-more condition', () => {
    expect(shouldLoadMore({ ...baseParams, hasMore: false })).toBe(false)
    expect(shouldLoadMore({ ...baseParams, isLoading: true })).toBe(false)
    expect(shouldLoadMore({ ...baseParams, isFilterLoading: true })).toBe(false)
    expect(shouldLoadMore({ ...baseParams, isLoadingMore: true })).toBe(false)
    expect(shouldLoadMore({ ...baseParams, hasError: true })).toBe(false)
    expect(shouldLoadMore({ ...baseParams, sentinelTop: Number.NaN })).toBe(false)
  })
})

describe('isLoadMoreResultValid', () => {
  it('applies result when queryKey and offset match current state', () => {
    expect(
      isLoadMoreResultValid({
        requestKey: 'cricket::All::All::name::asc::',
        currentKey: 'cricket::All::All::name::asc::',
        requestOffset: 20,
        currentLength: 20
      })
    ).toBe(true)
  })

  it('discards result when queryKey changed (filters, search, or sort changed)', () => {
    expect(
      isLoadMoreResultValid({
        requestKey: 'cricket::All::All::name::asc::',
        currentKey: 'cricket::1st::All::name::asc::',
        requestOffset: 20,
        currentLength: 20
      })
    ).toBe(false)
  })

  it('discards result when offset no longer matches current loaded length', () => {
    expect(
      isLoadMoreResultValid({
        requestKey: 'cricket::All::All::name::asc::',
        currentKey: 'cricket::All::All::name::asc::',
        requestOffset: 20,
        currentLength: 40
      })
    ).toBe(false)
  })
})

describe('dedupeById', () => {
  it('appends new items while removing duplicates already in existing or repeated in incoming', () => {
    const existing: TestPlayer[] = [
      { id: '1', name: 'One' },
      { id: '2', name: 'Two' }
    ]
    const incoming: TestPlayer[] = [
      { id: '2', name: 'Two duplicate' },
      { id: '3', name: 'Three' },
      { id: '3', name: 'Three duplicate' },
      { id: '4', name: 'Four' }
    ]

    const result = dedupeById(existing, incoming)
    expect(result).toEqual([
      { id: '1', name: 'One' },
      { id: '2', name: 'Two' },
      { id: '3', name: 'Three' },
      { id: '4', name: 'Four' }
    ])
  })

  it('does not mutate existing when incoming is empty or all duplicates', () => {
    const existing = makePlayers(1, 3)
    expect(dedupeById(existing, [])).toEqual(existing)
    expect(dedupeById(existing, existing)).toEqual(existing)
  })
})

describe('mergeFirstPage', () => {
  it('updates matching first-page items in place without shrinking a multi-page list', () => {
    const existing = makePlayers(1, 40)
    const refreshedFirstPage = makePlayers(1, 20).map((p) =>
      p.id === 'p-3' ? { ...p, name: 'Player 3 Updated', points: 999 } : p
    )

    const merged = mergeFirstPage(existing, refreshedFirstPage, 20)

    expect(merged).toHaveLength(40)
    expect(merged[2]).toEqual({ id: 'p-3', name: 'Player 3 Updated', points: 999 })
    expect(merged[0]).toEqual(existing[0])
    expect(merged.slice(20)).toEqual(existing.slice(20))
  })

  it('keeps items beyond pageSize untouched even when refreshedFirstPage has fewer or different ids', () => {
    const existing = makePlayers(1, 35)
    const refreshedFirstPage: TestPlayer[] = [
      { id: 'p-1', name: 'Updated 1', points: 500 },
      { id: 'p-99', name: 'Brand New', points: 100 }
    ]

    const merged = mergeFirstPage(existing, refreshedFirstPage, 20)

    expect(merged).toHaveLength(35)
    expect(merged[0]).toEqual({ id: 'p-1', name: 'Updated 1', points: 500 })
    expect(merged[1]).toEqual(existing[1])
    expect(merged.slice(20)).toEqual(existing.slice(20))
  })

  it('replaces page 1 normally when user has only loaded the first page', () => {
    const existing = makePlayers(1, 20)
    const refreshedFirstPage = makePlayers(101, 15)

    const merged = mergeFirstPage(existing, refreshedFirstPage, 20)

    expect(merged).toEqual(refreshedFirstPage)
  })
})
