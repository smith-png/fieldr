export interface ShouldLoadMoreParams {
  hasMore: boolean
  isLoading: boolean
  isFilterLoading: boolean
  isLoadingMore: boolean
  hasError: boolean
  sentinelTop: number
  viewportHeight: number
  margin: number
}

export interface LoadMoreResultValidityParams {
  requestKey: string
  currentKey: string
  requestOffset: number
  currentLength: number
}

export function shouldLoadMore({
  hasMore,
  isLoading,
  isFilterLoading,
  isLoadingMore,
  hasError,
  sentinelTop,
  viewportHeight,
  margin
}: ShouldLoadMoreParams): boolean {
  if (!hasMore || isLoading || isFilterLoading || isLoadingMore || hasError) {
    return false
  }
  if (
    !Number.isFinite(sentinelTop) ||
    !Number.isFinite(viewportHeight) ||
    !Number.isFinite(margin)
  ) {
    return false
  }
  return sentinelTop < viewportHeight + margin
}

export function isLoadMoreResultValid({
  requestKey,
  currentKey,
  requestOffset,
  currentLength
}: LoadMoreResultValidityParams): boolean {
  return requestKey === currentKey && requestOffset === currentLength
}

export function dedupeById<T extends { id: string }>(
  existing: readonly T[],
  incoming: readonly T[]
): T[] {
  if (incoming.length === 0) return [...existing]
  const seen = new Set(existing.map((item) => item.id))
  const uniqueIncoming: T[] = []
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id)
      uniqueIncoming.push(item)
    }
  }
  if (uniqueIncoming.length === 0) return [...existing]
  return [...existing, ...uniqueIncoming]
}

export function mergeFirstPage<T extends { id: string }>(
  existing: readonly T[],
  refreshedFirstPage: readonly T[],
  pageSize: number
): T[] {
  if (existing.length <= pageSize) {
    return [...refreshedFirstPage]
  }
  const refreshedById = new Map<string, T>()
  for (const item of refreshedFirstPage) {
    refreshedById.set(item.id, item)
  }
  const updatedFirstPage = existing
    .slice(0, pageSize)
    .map((item) => refreshedById.get(item.id) ?? item)
  return [...updatedFirstPage, ...existing.slice(pageSize)]
}
