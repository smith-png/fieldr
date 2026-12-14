import { logError } from '../../lib/logger'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowClockwise, ArrowLeft, Funnel, MagnifyingGlass, X } from '@phosphor-icons/react'
import { HeaderBar } from '../../components/layout/HeaderBar'
import { LazyNavigationMenu } from '../../components/layout/LazyNavigationMenu'
import {
  PUBLIC_BACK_LINK,
  PUBLIC_BTN_SECONDARY,
  PUBLIC_INPUT,
  PUBLIC_CARD,
  PUBLIC_KICKER,
  PUBLIC_MAIN,
  PUBLIC_META_ROW,
  PUBLIC_PAGE_HEADER,
  PUBLIC_PAGE_SHELL,
  PUBLIC_PAGE_TITLE,
  PUBLIC_PILL_BAR,
  PUBLIC_PILL_BAR_OUTER
} from '../../components/public/publicStyles'
import {
  RosterPlayerCard,
  RosterPlayerCardSkeleton,
  RosterScoutModal
} from '../../components/roster'
import { EmptyState, SkeletonReveal } from '../../components/ui'
import { BackToTopButton } from '../../components/ui/BackToTopButton'
import { getActiveSeason } from '../../lib/data/seasons'
import { getPublicPlayersPaged } from '../../lib/data/players'
import {
  DEFAULT_ROSTER_DEFAULT_SORT,
  getRosterDefaultSortSetting,
  getRosterDefaultSortSnapshot
} from '../../lib/data/site'
import { getPublicTeams, getRolesForSport, getSports } from '../../lib/data/teams'
import { ACADEMIC_YEAR_VALUES } from '../../lib/academicYears'
import { hasDataChanged, publicCache } from '../../lib/publicCache'
import {
  isQueryFresh,
  prefetchRoute,
  setCachedQuery,
  shouldRevalidateQuery
} from '../../lib/queryCache'
import {
  dedupeById,
  isLoadMoreResultValid,
  mergeFirstPage,
  shouldLoadMore
} from '../../lib/rosterPaging'
import type { PublicPlayer, PublicTeam, RosterDefaultSort } from '../../types'

const ACADEMIC_YEAR_FILTER_OPTIONS = ['All', ...ACADEMIC_YEAR_VALUES] as const
const KNOWN_SPORT_SLUGS = new Set(['cricket', 'futsal', 'volleyball'])
const PAGE_SIZE = 20
const LOAD_MORE_MARGIN_PX = 600
const LOAD_MORE_TIMEOUT_MS = 12_000
const SCROLL_THROTTLE_MS = 150

function getRosterQueryKey(
  sport: string,
  year: string,
  role: string,
  sort: RosterDefaultSort
): string {
  return `${sport}::${year}::${role}::${sort.field}::${sort.direction}`
}

function getRequestQueryKey(baseKey: string, search: string): string {
  return `${baseKey}::${search}`
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timerId: number | undefined
  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = window.setTimeout(() => {
      reject(new Error(`Load more timed out after ${ms}ms`))
    }, ms)
  })
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId !== undefined) {
      window.clearTimeout(timerId)
    }
  })
}

function parseYearParam(raw: string | null): string {
  const trimmed = (raw || '').trim()
  return (ACADEMIC_YEAR_FILTER_OPTIONS as readonly string[]).includes(trimmed) ? trimmed : 'All'
}

function parseRoleParam(raw: string | null): string {
  const trimmed = (raw || '').trim()
  return trimmed || 'All'
}

export const RosterSportPage: React.FC = () => {
  const { sport = '' } = useParams<{ sport: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const normalizedSport = sport.toLowerCase().trim()

  const initialYear = parseYearParam(searchParams.get('year'))
  const initialRole = parseRoleParam(searchParams.get('role'))
  const initialSportInfo = publicCache.rosterSportInfo.get(normalizedSport)
  const initialSortSnapshot = getRosterDefaultSortSnapshot()
  const initialQueryKey = initialSortSnapshot
    ? getRosterQueryKey(normalizedSport, initialYear, initialRole, initialSortSnapshot)
    : null
  const initialCachedQuery = initialQueryKey
    ? publicCache.rosterPagedQueries.get(initialQueryKey)
    : undefined
  const initialSeason = publicCache.activeSeason.value
  const initialTeams = initialSeason
    ? publicCache.teamsBySeason.get(initialSeason.id) || []
    : []

  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [rosterSort, setRosterSort] = useState<RosterDefaultSort>(
    initialSortSnapshot ?? DEFAULT_ROSTER_DEFAULT_SORT
  )
  const [isSortReady, setIsSortReady] = useState<boolean>(initialSortSnapshot !== null)
  const [teams, setTeams] = useState<PublicTeam[]>(initialTeams)
  const [selectedYear, setSelectedYear] = useState<string>(initialYear)
  const [selectedRole, setSelectedRole] = useState<string>(initialRole)
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const searchActive = debouncedSearch !== ''

  // Dynamic sport & roles loaded from the sports table in database
  const [sportName, setSportName] = useState<string>(initialSportInfo?.name || '')
  const [roles, setRoles] = useState<string[]>(initialSportInfo?.roles || [])
  const [isSportChecked, setIsSportChecked] = useState<boolean>(Boolean(initialSportInfo))
  const [isSportValid, setIsSportValid] = useState<boolean>(
    initialSportInfo ? initialSportInfo.valid : true
  )

  const [players, setPlayers] = useState<PublicPlayer[]>(
    initialCachedQuery ? initialCachedQuery.players : []
  )
  const [totalCount, setTotalCount] = useState<number>(
    initialCachedQuery ? initialCachedQuery.totalCount : 0
  )
  const [hasMore, setHasMore] = useState<boolean>(
    initialCachedQuery ? initialCachedQuery.hasMore : false
  )
  const [isLoading, setIsLoading] = useState<boolean>(!initialCachedQuery)
  const [isFilterLoading, setIsFilterLoading] = useState<boolean>(false)
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false)
  const [loadMoreError, setLoadMoreError] = useState<boolean>(false)
  const [hasLoadedSportOnce, setHasLoadedSportOnce] = useState<boolean>(
    Boolean(initialCachedQuery)
  )

  // Expanded modal player
  const [expandedPlayer, setExpandedPlayer] = useState<PublicPlayer | null>(null)
  const sentinelElRef = useRef<HTMLDivElement | null>(null)
  const observerRef = useRef<IntersectionObserver | null>(null)
  const rafCheckIdRef = useRef<number | null>(null)
  const isMountedRef = useRef<boolean>(true)
  const requestIdRef = useRef<number>(0)
  const loadMoreRef = useRef<{ queryKey: string; offset: number } | null>(null)
  const isLoadingMoreRef = useRef<boolean>(false)
  const prevSportRef = useRef<string>(normalizedSport)
  const prevSearchRef = useRef<string>('')

  const currentBaseQueryKey = getRosterQueryKey(
    normalizedSport,
    selectedYear,
    selectedRole,
    rosterSort
  )
  const currentRequestQueryKey = getRequestQueryKey(currentBaseQueryKey, debouncedSearch)

  const currentQueryKeyRef = useRef<string>(currentRequestQueryKey)
  const displayedQueryKeyRef = useRef<string | null>(
    initialCachedQuery && initialQueryKey ? getRequestQueryKey(initialQueryKey, '') : null
  )
  const playersRef = useRef<PublicPlayer[]>(players)
  const hasMoreRef = useRef<boolean>(hasMore)
  const isLoadingRef = useRef<boolean>(isLoading)
  const isFilterLoadingRef = useRef<boolean>(isFilterLoading)
  const loadMoreErrorRef = useRef<boolean>(loadMoreError)
  const prevRequestQueryKeyRef = useRef<string>(currentRequestQueryKey)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      if (rafCheckIdRef.current !== null) {
        window.cancelAnimationFrame(rafCheckIdRef.current)
        rafCheckIdRef.current = null
      }
    }
  }, [])

  // Keep refs synchronized with latest React state for observer/scroll/async callbacks
  useEffect(() => {
    currentQueryKeyRef.current = currentRequestQueryKey
    playersRef.current = players
    hasMoreRef.current = hasMore
    isLoadingRef.current = isLoading
    isFilterLoadingRef.current = isFilterLoading
    loadMoreErrorRef.current = loadMoreError
  }, [currentRequestQueryKey, players, hasMore, isLoading, isFilterLoading, loadMoreError])

  // Clear load-more error and abandoned in-flight load-more state whenever query changes
  useEffect(() => {
    if (prevRequestQueryKeyRef.current === currentRequestQueryKey) return
    prevRequestQueryKeyRef.current = currentRequestQueryKey
    loadMoreRef.current = null
    isLoadingMoreRef.current = false
    setIsLoadingMore(false)
    loadMoreErrorRef.current = false
    setLoadMoreError(false)
  }, [currentRequestQueryKey])

  const handleCloseModal = useCallback(() => {
    setExpandedPlayer(null)
  }, [])

  // Synchronize state when navigating between different sport routes
  useEffect(() => {
    if (prevSportRef.current === normalizedSport) return
    prevSportRef.current = normalizedSport

    const nextYear = parseYearParam(searchParams.get('year'))
    const nextRole = parseRoleParam(searchParams.get('role'))
    setSelectedRole(nextRole)
    setSelectedYear(nextYear)
    setSearchInput('')
    setDebouncedSearch('')
    prevSearchRef.current = ''
    setExpandedPlayer(null)
    loadMoreErrorRef.current = false
    setLoadMoreError(false)
    loadMoreRef.current = null
    isLoadingMoreRef.current = false
    setIsLoadingMore(false)

    const cachedInfo = publicCache.rosterSportInfo.get(normalizedSport)
    if (cachedInfo) {
      setSportName(cachedInfo.name)
      setRoles(cachedInfo.roles)
      setIsSportValid(cachedInfo.valid)
      setIsSportChecked(true)
    } else {
      setIsSportChecked(false)
      setIsSportValid(true)
    }

    const defaultKey = getRosterQueryKey(normalizedSport, nextYear, nextRole, rosterSort)
    const cachedQuery = isSortReady ? publicCache.rosterPagedQueries.get(defaultKey) : undefined
    if (cachedQuery) {
      displayedQueryKeyRef.current = getRequestQueryKey(defaultKey, '')
      playersRef.current = cachedQuery.players
      hasMoreRef.current = cachedQuery.hasMore
      isLoadingRef.current = false
      isFilterLoadingRef.current = false
      setPlayers(cachedQuery.players)
      setTotalCount(cachedQuery.totalCount)
      setHasMore(cachedQuery.hasMore)
      setIsLoading(false)
      setIsFilterLoading(false)
      setHasLoadedSportOnce(true)
    } else {
      displayedQueryKeyRef.current = null
      playersRef.current = []
      hasMoreRef.current = false
      isLoadingRef.current = true
      isFilterLoadingRef.current = false
      setPlayers([])
      setTotalCount(0)
      setHasMore(false)
      setIsLoading(true)
      setIsFilterLoading(false)
      setHasLoadedSportOnce(false)
    }
  }, [normalizedSport, searchParams, rosterSort, isSortReady])

  // Keep filter state synced if query params change on the same sport route
  useEffect(() => {
    const paramYear = parseYearParam(searchParams.get('year'))
    const paramRole = parseRoleParam(searchParams.get('role'))
    setSelectedYear((prev) => (prev === paramYear ? prev : paramYear))
    setSelectedRole((prev) => (prev === paramRole ? prev : paramRole))
  }, [searchParams])

  // Load initial season and public teams data in parallel
  useEffect(() => {
    let mounted = true
    async function init() {
      try {
        const knownSeasonId = publicCache.activeSeason.value?.id
        const [season, preloadedTeams] = await Promise.all([
          publicCache.activeSeason.loaded
            ? Promise.resolve(publicCache.activeSeason.value)
            : getActiveSeason(),
          knownSeasonId ? getPublicTeams(knownSeasonId) : Promise.resolve(null)
        ])
        publicCache.activeSeason = { loaded: true, value: season }

        if (season) {
          const publicTeams =
            knownSeasonId === season.id && preloadedTeams
              ? preloadedTeams
              : await getPublicTeams(season.id)
          const prevTeams = publicCache.teamsBySeason.get(season.id)
          const teamsChanged =
            !prevTeams || hasDataChanged(prevTeams, publicTeams)
          publicCache.teamsBySeason.set(season.id, publicTeams)
          if (mounted && teamsChanged) {
            setTeams(publicTeams)
          }
        }
      } catch (err) {
        logError(
          'Failed to load active season or public teams on roster sport page:',
          err instanceof Error ? err.message : err,
          err
        )
      }
    }
    void init()
    return () => {
      mounted = false
    }
  }, [])

  // Load admin-configured default roster sort once per page load (cached in memory)
  useEffect(() => {
    let mounted = true
    getRosterDefaultSortSetting()
      .then((resolved) => {
        if (!mounted) return
        setRosterSort((prev) =>
          prev.field === resolved.field && prev.direction === resolved.direction
            ? prev
            : resolved
        )
        setIsSortReady(true)
      })
      .catch(() => {
        if (mounted) setIsSortReady(true)
      })
    return () => {
      mounted = false
    }
  }, [])

  // Load sport definition and roles dynamically from the database
  useEffect(() => {
    let mounted = true
    async function loadSportInfo() {
      try {
        const allSports = await getSports()
        publicCache.sports = { loaded: true, value: allSports }
        const found = allSports.find(
          (s) =>
            s.id.toLowerCase() === normalizedSport ||
            s.name.toLowerCase() === normalizedSport
        )
        if (!mounted) return

        if (found) {
          const sportRoles =
            found.roles && found.roles.length > 0
              ? found.roles
              : await getRolesForSport(found.id)
          if (!mounted) return
          const nextInfo = {
            valid: true,
            name: found.name,
            roles: sportRoles
          }
          const prevInfo = publicCache.rosterSportInfo.get(normalizedSport)
          publicCache.rosterSportInfo.set(normalizedSport, nextInfo)

          if (!prevInfo || hasDataChanged(prevInfo, nextInfo)) {
            setIsSportValid(true)
            setSportName(found.name)
            setRoles(sportRoles)
          }
          setIsSportChecked(true)
        } else {
          const nextInfo = { valid: false, name: '', roles: [] }
          publicCache.rosterSportInfo.set(normalizedSport, nextInfo)
          setIsSportValid(false)
          setIsSportChecked(true)
        }
      } catch (err) {
        logError(
          'Failed to load sport roles on roster sport page:',
          err instanceof Error ? err.message : err,
          err
        )
        if (mounted && !publicCache.rosterSportInfo.has(normalizedSport)) {
          setIsSportChecked(true)
          setIsSportValid(false)
        }
      }
    }
    loadSportInfo()
    return () => {
      mounted = false
    }
  }, [normalizedSport])

  const updateFilterParams = useCallback(
    (nextYear: string, nextRole: string) => {
      const next = new URLSearchParams()
      if (nextYear !== 'All') next.set('year', nextYear)
      if (nextRole !== 'All') next.set('role', nextRole)
      setSearchParams(next, { replace: true })
    },
    [setSearchParams]
  )

  const handleSelectYear = (yr: string) => {
    if (yr === selectedYear) return
    const nextKey = getRosterQueryKey(normalizedSport, yr, selectedRole, rosterSort)
    const cached =
      searchActive || !isSortReady ? undefined : publicCache.rosterPagedQueries.get(nextKey)
    setSelectedYear(yr)
    updateFilterParams(yr, selectedRole)
    loadMoreErrorRef.current = false
    setLoadMoreError(false)
    if (cached) {
      displayedQueryKeyRef.current = getRequestQueryKey(nextKey, '')
      playersRef.current = cached.players
      hasMoreRef.current = cached.hasMore
      isLoadingRef.current = false
      isFilterLoadingRef.current = false
      setPlayers(cached.players)
      setTotalCount(cached.totalCount)
      setHasMore(cached.hasMore)
      setIsLoading(false)
      setIsFilterLoading(false)
    } else if (hasLoadedSportOnce) {
      isFilterLoadingRef.current = true
      setIsFilterLoading(true)
    }
  }

  const handleSelectRole = (role: string) => {
    if (role === selectedRole) return
    const nextKey = getRosterQueryKey(normalizedSport, selectedYear, role, rosterSort)
    const cached =
      searchActive || !isSortReady ? undefined : publicCache.rosterPagedQueries.get(nextKey)
    setSelectedRole(role)
    updateFilterParams(selectedYear, role)
    loadMoreErrorRef.current = false
    setLoadMoreError(false)
    if (cached) {
      displayedQueryKeyRef.current = getRequestQueryKey(nextKey, '')
      playersRef.current = cached.players
      hasMoreRef.current = cached.hasMore
      isLoadingRef.current = false
      isFilterLoadingRef.current = false
      setPlayers(cached.players)
      setTotalCount(cached.totalCount)
      setHasMore(cached.hasMore)
      setIsLoading(false)
      setIsFilterLoading(false)
    } else if (hasLoadedSportOnce) {
      isFilterLoadingRef.current = true
      setIsFilterLoading(true)
    }
  }

  // Debounce the search box so we query the server once typing pauses
  useEffect(() => {
    const next = searchInput.trim().replace(/\s+/g, ' ')
    const timer = window.setTimeout(() => setDebouncedSearch(next), next === '' ? 0 : 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  // When the search is cleared, show the cached unfiltered list straight away
  useEffect(() => {
    if (prevSearchRef.current === debouncedSearch) return
    const hadSearch = prevSearchRef.current !== ''
    prevSearchRef.current = debouncedSearch
    if (debouncedSearch !== '' || !hadSearch || !isSortReady) return
    const baseKey = getRosterQueryKey(normalizedSport, selectedYear, selectedRole, rosterSort)
    const cached = publicCache.rosterPagedQueries.get(baseKey)
    if (cached) {
      displayedQueryKeyRef.current = getRequestQueryKey(baseKey, '')
      playersRef.current = cached.players
      hasMoreRef.current = cached.hasMore
      isFilterLoadingRef.current = false
      setPlayers(cached.players)
      setTotalCount(cached.totalCount)
      setHasMore(cached.hasMore)
      setIsFilterLoading(false)
    }
  }, [debouncedSearch, normalizedSport, selectedYear, selectedRole, rosterSort, isSortReady])

  const loadMoreIfNeededRef = useRef<() => void>(() => {})

  const scheduleLoadMoreCheck = useCallback(() => {
    if (rafCheckIdRef.current !== null) {
      window.cancelAnimationFrame(rafCheckIdRef.current)
    }
    rafCheckIdRef.current = window.requestAnimationFrame(() => {
      rafCheckIdRef.current = null
      if (isMountedRef.current) {
        loadMoreIfNeededRef.current()
      }
    })
  }, [])

  // Fetch players on filter change or pagination
  const fetchPlayers = useCallback(
    async (offset: number, append = false) => {
      if (!isSortReady) return
      const canFetchImmediately =
        KNOWN_SPORT_SLUGS.has(normalizedSport) || (isSportChecked && isSportValid)
      if (!canFetchImmediately || (isSportChecked && !isSportValid)) return

      const baseQueryKey = getRosterQueryKey(
        normalizedSport,
        selectedYear,
        selectedRole,
        rosterSort
      )
      const cacheKey = `public:rosterSport:${baseQueryKey}`
      const searchTerm = debouncedSearch
      const isSearching = searchTerm !== ''
      const requestQueryKey = getRequestQueryKey(baseQueryKey, searchTerm)

      if (append) {
        if (isLoadingMoreRef.current) return
        if (offset <= 0 || offset < playersRef.current.length) return

        const token = { queryKey: requestQueryKey, offset }
        loadMoreRef.current = token
        isLoadingMoreRef.current = true
        setIsLoadingMore(true)
        loadMoreErrorRef.current = false
        setLoadMoreError(false)

        let succeeded = false
        try {
          const result = await withTimeout(
            getPublicPlayersPaged({
              sport: normalizedSport,
              academicYear: selectedYear === 'All' ? undefined : selectedYear,
              playingRole: selectedRole === 'All' ? undefined : selectedRole,
              search: isSearching ? searchTerm : undefined,
              offset,
              limit: PAGE_SIZE,
              sort: rosterSort
            }),
            LOAD_MORE_TIMEOUT_MS
          )

          if (!isMountedRef.current) return
          if (
            !isLoadMoreResultValid({
              requestKey: token.queryKey,
              currentKey: currentQueryKeyRef.current,
              requestOffset: token.offset,
              currentLength: playersRef.current.length
            })
          ) {
            return
          }

          const nextPlayers = dedupeById(playersRef.current, result.players)
          playersRef.current = nextPlayers
          hasMoreRef.current = result.hasMore
          setPlayers((prev) => dedupeById(prev, result.players))
          setTotalCount(result.totalCount)
          setHasMore(result.hasMore)
          succeeded = true
        } catch (err) {
          logError(
            'Failed to load public players on roster sport page:',
            err instanceof Error ? err.message : err,
            err
          )
          if (isMountedRef.current && currentQueryKeyRef.current === token.queryKey) {
            loadMoreErrorRef.current = true
            setLoadMoreError(true)
          }
        } finally {
          if (loadMoreRef.current === token) {
            loadMoreRef.current = null
            isLoadingMoreRef.current = false
            if (isMountedRef.current) {
              setIsLoadingMore(false)
            }
          }
          if (isMountedRef.current && !loadMoreErrorRef.current && (succeeded || currentQueryKeyRef.current === token.queryKey)) {
            scheduleLoadMoreCheck()
          }
        }
        return
      }

      const cached =
        offset === 0 && !isSearching ? publicCache.rosterPagedQueries.get(baseQueryKey) : undefined

      if (cached) {
        isLoadingRef.current = false
        isFilterLoadingRef.current = false
        setIsLoading(false)
        setIsFilterLoading(false)
        if (isQueryFresh(cacheKey) && !shouldRevalidateQuery(cacheKey)) {
          scheduleLoadMoreCheck()
          return
        }
      }

      const currentRequestId = ++requestIdRef.current
      let succeeded = false

      try {
        if (cached) {
          // Cached query exists: ensure it is displayed immediately without placeholders
          isLoadingRef.current = false
          isFilterLoadingRef.current = false
          setIsLoading(false)
          setIsFilterLoading(false)
        } else if (hasLoadedSportOnce) {
          // Filter change with no cache for this filter: keep current cards on screen
          isFilterLoadingRef.current = true
          setIsFilterLoading(true)
        } else {
          // Very first load of this sport when nothing is cached
          isLoadingRef.current = true
          setIsLoading(true)
        }

        const result = await getPublicPlayersPaged({
          sport: normalizedSport,
          academicYear: selectedYear === 'All' ? undefined : selectedYear,
          playingRole: selectedRole === 'All' ? undefined : selectedRole,
          search: isSearching ? searchTerm : undefined,
          offset,
          limit: PAGE_SIZE,
          sort: rosterSort
        })

        if (
          !isMountedRef.current ||
          currentRequestId !== requestIdRef.current ||
          requestQueryKey !== currentQueryKeyRef.current
        ) {
          return
        }

        const isSameQueryRefresh = displayedQueryKeyRef.current === requestQueryKey

        if (isSearching) {
          // Search results are never cached: always show exactly what the server returned
          displayedQueryKeyRef.current = requestQueryKey
          playersRef.current = result.players
          hasMoreRef.current = result.hasMore
          setPlayers(result.players)
          setTotalCount(result.totalCount)
          setHasMore(result.hasMore)
          setHasLoadedSportOnce(true)
        } else {
          const nextEntry = {
            players: result.players,
            totalCount: result.totalCount,
            hasMore: result.hasMore
          }
          const prevEntry = publicCache.rosterPagedQueries.get(baseQueryKey)
          const changed = !prevEntry || hasDataChanged(prevEntry, nextEntry)
          publicCache.rosterPagedQueries.set(baseQueryKey, nextEntry)
          setCachedQuery(cacheKey, nextEntry)

          if (isSameQueryRefresh && playersRef.current.length > PAGE_SIZE) {
            if (changed) {
              const merged = mergeFirstPage(playersRef.current, result.players, PAGE_SIZE)
              playersRef.current = merged
              setPlayers((prev) => mergeFirstPage(prev, result.players, PAGE_SIZE))
              setTotalCount(result.totalCount)
            }
          } else if (changed || !isSameQueryRefresh) {
            displayedQueryKeyRef.current = requestQueryKey
            playersRef.current = result.players
            hasMoreRef.current = result.hasMore
            setPlayers(result.players)
            setTotalCount(result.totalCount)
            setHasMore(result.hasMore)
          }
          setHasLoadedSportOnce(true)
        }
        succeeded = true
      } catch (err) {
        logError(
          'Failed to load public players on roster sport page:',
          err instanceof Error ? err.message : err,
          err
        )
      } finally {
        if (currentRequestId === requestIdRef.current && isMountedRef.current) {
          isLoadingRef.current = false
          isFilterLoadingRef.current = false
          setIsLoading(false)
          setIsFilterLoading(false)
          if (succeeded) {
            scheduleLoadMoreCheck()
          }
        }
      }
    },
    [
      isSortReady,
      isSportValid,
      isSportChecked,
      normalizedSport,
      selectedYear,
      selectedRole,
      debouncedSearch,
      rosterSort,
      hasLoadedSportOnce,
      scheduleLoadMoreCheck
    ]
  )

  const fetchPlayersRef = useRef(fetchPlayers)
  useEffect(() => {
    fetchPlayersRef.current = fetchPlayers
  }, [fetchPlayers])

  const loadMoreIfNeeded = useCallback(() => {
    const sentinel = sentinelElRef.current
    if (!sentinel) return
    const ok = shouldLoadMore({
      hasMore: hasMoreRef.current,
      isLoading: isLoadingRef.current,
      isFilterLoading: isFilterLoadingRef.current,
      isLoadingMore: isLoadingMoreRef.current,
      hasError: loadMoreErrorRef.current,
      sentinelTop: sentinel.getBoundingClientRect().top,
      viewportHeight: window.innerHeight,
      margin: LOAD_MORE_MARGIN_PX
    })
    if (ok) {
      void fetchPlayersRef.current(playersRef.current.length, true)
    }
  }, [])

  useEffect(() => {
    loadMoreIfNeededRef.current = loadMoreIfNeeded
  }, [loadMoreIfNeeded])

  const setSentinelRef = useCallback(
    (node: HTMLDivElement | null) => {
      const prevNode = sentinelElRef.current
      if (prevNode === node) return
      if (prevNode && observerRef.current) {
        observerRef.current.unobserve(prevNode)
      }
      sentinelElRef.current = node
      if (node && observerRef.current) {
        observerRef.current.observe(node)
        scheduleLoadMoreCheck()
      }
    },
    [scheduleLoadMoreCheck]
  )

  // Reset & refetch when filters change (or immediately on mount for known sports)
  useEffect(() => {
    if (isSortReady && (KNOWN_SPORT_SLUGS.has(normalizedSport) || (isSportChecked && isSportValid))) {
      void fetchPlayers(0, false)
    }
  }, [fetchPlayers, isSortReady, isSportChecked, isSportValid, normalizedSport])

  // Single persistent IntersectionObserver + passive throttled scroll + visibility/pageshow triggers
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMoreIfNeededRef.current()
        }
      },
      { rootMargin: `${LOAD_MORE_MARGIN_PX}px` }
    )
    observerRef.current = observer

    if (sentinelElRef.current) {
      observer.observe(sentinelElRef.current)
    }

    let lastScrollCheck = 0
    let trailingTimer: number | null = null
    const handleScroll = () => {
      const now = Date.now()
      const elapsed = now - lastScrollCheck
      if (elapsed >= SCROLL_THROTTLE_MS) {
        lastScrollCheck = now
        if (trailingTimer !== null) {
          window.clearTimeout(trailingTimer)
          trailingTimer = null
        }
        loadMoreIfNeededRef.current()
      } else if (trailingTimer === null) {
        trailingTimer = window.setTimeout(() => {
          trailingTimer = null
          lastScrollCheck = Date.now()
          loadMoreIfNeededRef.current()
        }, SCROLL_THROTTLE_MS - elapsed)
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadMoreIfNeededRef.current()
      }
    }

    const handlePageShow = () => {
      loadMoreIfNeededRef.current()
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('pageshow', handlePageShow)

    return () => {
      observer.disconnect()
      if (observerRef.current === observer) {
        observerRef.current = null
      }
      if (trailingTimer !== null) {
        window.clearTimeout(trailingTimer)
      }
      window.removeEventListener('scroll', handleScroll)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('pageshow', handlePageShow)
    }
  }, [])

  const handleRetryLoadMore = useCallback(() => {
    if (isLoadingRef.current || isFilterLoadingRef.current || isLoadingMoreRef.current) return
    loadMoreErrorRef.current = false
    setLoadMoreError(false)
    void fetchPlayersRef.current(playersRef.current.length, true)
  }, [])

  const handleManualLoadMore = useCallback(() => {
    if (isLoadingRef.current || isFilterLoadingRef.current || isLoadingMoreRef.current) return
    void fetchPlayersRef.current(playersRef.current.length, true)
  }, [])

  const teamsById = useMemo(
    () => new Map(teams.map((t) => [t.id, t])),
    [teams]
  )

  const handleSelectPlayer = useCallback((player: PublicPlayer) => {
    setExpandedPlayer(player)
  }, [])

  if (isSportChecked && !isSportValid) {
    return (
      <div className={PUBLIC_PAGE_SHELL}>
        <HeaderBar onOpenMenu={() => setIsMenuOpen(true)} />
        <LazyNavigationMenu
          isOpen={isMenuOpen}
          onClose={() => setIsMenuOpen(false)}
        />

        <main className={`${PUBLIC_MAIN} flex items-center justify-center`}>
          <EmptyState
            icon={Funnel}
            statusLabel="NO RECORDS"
            title="Sport Not Found"
            description={`No roster was found for "${sport}".`}
            action={
              <Link
                to="/rosters"
                className={`${PUBLIC_BACK_LINK} glass-pill-surface px-5 py-2.5`}
              >
                <ArrowLeft size={15} weight="regular" />
                <span>Return to Rosters</span>
              </Link>
            }
            className="max-w-md w-full"
          />
        </main>
      </div>
    )
  }

  const roleOptions = ['All', ...roles]
  const showPlaceholderBoxes = isLoading && !hasLoadedSportOnce && players.length === 0

  return (
    <div className={PUBLIC_PAGE_SHELL}>
      <HeaderBar onOpenMenu={() => setIsMenuOpen(true)} />
      <LazyNavigationMenu
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
      />

      <main className={PUBLIC_MAIN}>
        {/* Back Link */}
        <div className="mb-6">
          <Link
            to="/rosters"
            onMouseEnter={() => prefetchRoute('/rosters')}
            onFocus={() => prefetchRoute('/rosters')}
            onTouchStart={() => prefetchRoute('/rosters')}
            className={PUBLIC_BACK_LINK}
          >
            <ArrowLeft size={14} weight="regular" />
            <span>All sports rosters</span>
          </Link>
        </div>

        {/* Page Heading */}
        <header className={PUBLIC_PAGE_HEADER}>
          <div className="min-w-0">
            <span className={PUBLIC_KICKER}>TOURNAMENT SQUADS</span>
            <h1 className={`${PUBLIC_PAGE_TITLE} capitalize`}>
              {sportName || normalizedSport} Squad
            </h1>
          </div>
          <div className={PUBLIC_META_ROW}>
            <span>
              {players.length} / {totalCount} {totalCount === 1 ? 'athlete' : 'athletes'}
            </span>
          </div>
        </header>

        {/* Filters Section: single horizontally scrollable rows on mobile, never wrapping */}
        <div className={`${PUBLIC_CARD} mb-8 p-4 sm:p-5 space-y-3.5`}>
          {/* Search by name or athlete code */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 min-w-0">
            <label
              htmlFor="roster-search"
              className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted shrink-0 sm:w-14"
            >
              Search
            </label>
            <div className="relative flex-1 min-w-0">
              <MagnifyingGlass
                size={16}
                weight="regular"
                aria-hidden="true"
                className="absolute left-4 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
              />
              <input
                id="roster-search"
                type="text"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                maxLength={60}
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setDebouncedSearch(searchInput.trim().replace(/\s+/g, ' '))
                    e.currentTarget.blur()
                  } else if (e.key === 'Escape') {
                    setSearchInput('')
                  }
                }}
                placeholder="Name or athlete code"
                className={`${PUBLIC_INPUT} pl-10 pr-11`}
              />
              {searchInput !== '' && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="Clear search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-muted hover:text-text cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
                >
                  <X size={16} weight="bold" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Academic Year Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 pt-3.5 border-t border-border min-w-0">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted shrink-0 sm:w-14">
              Year
            </span>
            <div className={`${PUBLIC_PILL_BAR_OUTER} flex-1 min-w-0`}>
              <div className={PUBLIC_PILL_BAR}>
                {ACADEMIC_YEAR_FILTER_OPTIONS.map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => handleSelectYear(yr)}
                    className={`relative hit-44 min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 active:scale-[0.985] transition-[background-color,color,transform] duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright ${
                      selectedYear === yr
                        ? 'bg-btn-bg text-btn-fg'
                        : 'text-muted hover:text-text'
                    }`}
                  >
                    {yr}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Playing Role Filter - Loaded from sports table */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 pt-3.5 border-t border-border min-w-0">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted shrink-0 sm:w-14">
              Role
            </span>
            <div className={`${PUBLIC_PILL_BAR_OUTER} flex-1 min-w-0`}>
              <div className={PUBLIC_PILL_BAR}>
                {roleOptions.map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => handleSelectRole(role)}
                    className={`relative hit-44 min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 active:scale-[0.985] transition-[background-color,color,transform] duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright ${
                      selectedRole === role
                        ? 'bg-btn-bg text-btn-fg'
                        : 'text-muted hover:text-text'
                    }`}
                  >
                    {role}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Players Grid */}
        <SkeletonReveal
          isLoading={showPlaceholderBoxes}
          skeleton={
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {Array.from({ length: 8 }).map((_, i) => (
                <RosterPlayerCardSkeleton key={i} />
              ))}
            </div>
          }
        >
          {players.length === 0 ? (
            <EmptyState
              icon={Funnel}
              statusLabel="NO RECORDS"
              title="No Athletes Found"
              description={
                searchActive
                  ? `No athletes match "${debouncedSearch}".`
                  : 'No athletes match the selected filters.'
              }
              actionLabel={
                selectedYear !== 'All' || selectedRole !== 'All' || searchInput !== ''
                  ? searchInput !== '' && selectedYear === 'All' && selectedRole === 'All'
                    ? 'Clear search'
                    : 'Reset filters'
                  : undefined
              }
              onAction={
                selectedYear !== 'All' || selectedRole !== 'All' || searchInput !== ''
                  ? () => {
                      setSearchInput('')
                      setSelectedYear('All')
                      setSelectedRole('All')
                      updateFilterParams('All', 'All')
                    }
                  : undefined
              }
              className={`max-w-lg mx-auto transition-opacity duration-150 ${
                isFilterLoading ? 'opacity-60' : 'opacity-100'
              }`}
            />
          ) : (
            <>
              <div
                className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 transition-opacity duration-150 ${
                  isFilterLoading ? 'opacity-60' : 'opacity-100'
                }`}
              >
                {players.map((player) => (
                  <RosterPlayerCard
                    key={player.id}
                    player={player}
                    team={player.team_id ? teamsById.get(player.team_id) : undefined}
                    onSelect={handleSelectPlayer}
                  />
                ))}
              </div>

              {/* Endless scroll sentinel */}
              <div ref={setSentinelRef} className="py-10">
                {isLoadingMore ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <RosterPlayerCardSkeleton key={i} />
                    ))}
                  </div>
                ) : loadMoreError && hasMore ? (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={handleRetryLoadMore}
                      className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-full bg-error/10 border border-error/40 text-xs font-medium text-text hover:border-error/60 active:scale-[0.985] transition-[background-color,border-color,transform] duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
                    >
                      <ArrowClockwise size={14} weight="regular" aria-hidden="true" />
                      <span>Couldn&apos;t load more players. Tap to retry</span>
                    </button>
                  </div>
                ) : hasMore && !isLoading && !isFilterLoading ? (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={handleManualLoadMore}
                      className={`${PUBLIC_BTN_SECONDARY} px-5 py-2 text-xs`}
                    >
                      Load more ({players.length} of {totalCount})
                    </button>
                  </div>
                ) : null}
              </div>
            </>
          )}
        </SkeletonReveal>
      </main>

      <BackToTopButton />

      {/* Expanded Player Floating Modal */}
      <RosterScoutModal
        player={expandedPlayer}
        team={expandedPlayer?.team_id ? teamsById.get(expandedPlayer.team_id) ?? null : null}
        originSport={normalizedSport}
        originSportLabel={sportName || normalizedSport}
        originYear={selectedYear}
        originRole={selectedRole}
        onClose={handleCloseModal}
      />
    </div>
  )
}
