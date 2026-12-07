import { logError } from '../../lib/logger'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowsClockwise,
  CircleNotch,
  ShareNetwork,
  ShieldCheck,
  SignOut,
  User,
  Users
} from '@phosphor-icons/react'
import { HeaderBar } from '../../components/layout/HeaderBar'
import { LazyNavigationMenu } from '../../components/layout/LazyNavigationMenu'
import { SiteFooter } from '../../components/layout/SiteFooter'
import {
  PUBLIC_BACK_LINK,
  PUBLIC_BTN_PRIMARY,
  PUBLIC_BTN_SECONDARY,
  PUBLIC_CARD,
  PUBLIC_FOLIO,
  PUBLIC_KICKER,
  PUBLIC_MAIN_MEDIUM,
  PUBLIC_META_ROW,
  PUBLIC_PAGE_SHELL,
  PUBLIC_PAGE_TITLE,
  PUBLIC_SECTION_HEADER,
  PUBLIC_SECTION_TITLE
} from '../../components/public/publicStyles'
import {
  Dialog,
  EmptyState,
  ErrorState,
  SkeletonBlock,
  SkeletonText
} from '../../components/ui'
import {
  RosterPlayerCard,
  RosterPlayerCardSkeleton
} from '../../components/roster/RosterPlayerCard'
import { formatAthleteCode, supabase } from '../../lib/data/client'
import { getActiveSeason, getSeason } from '../../lib/data/seasons'
import {
  getPublicPlayersBySeason,
  getPublicPlayersBySeasonStrict
} from '../../lib/data/players'
import {
  getPublicTeams,
  getPublicTeamsStrict,
  getRolesForSport,
  getSports
} from '../../lib/data/teams'
import { getCoOwnersByTeam } from '../../lib/data/coOwners'
import { formatPoints, getInitials, getValidTeamColor } from '../../lib/utils'
import {
  hasDataChanged,
  publicCache,
  type SeasonTeamDetailCacheEntry
} from '../../lib/publicCache'
import {
  isQueryFresh,
  prefetchRoute,
  setCachedQuery,
  shouldRevalidateQuery
} from '../../lib/queryCache'
import { useAuth } from '../../lib/AuthContext'
import { useToast } from '../../lib/ToastContext'
import type { PublicPlayer, PublicTeam, Season, TeamCoOwner } from '../../types'
import { ACADEMIC_YEARS } from '../../lib/academicYears'

function getTeamCacheKey(seasonId?: string, teamId?: string): string {
  return `${seasonId || ''}::${teamId || ''}`
}

// Shape returned by the owner_team_overview RPC varies by field name, so it is read defensively.
type OwnerOverviewRow = Record<string, unknown>

interface OwnerOverviewFetchResult {
  ok: boolean
  signature: string | null
  matched: OwnerOverviewRow | null
  reqId: number
  saleTimesOk: boolean
}

function buildOwnerOverviewSignature(row: OwnerOverviewRow): string {
  const serialize = (value: unknown): string => {
    if (value === null || value === undefined) return String(value)
    if (typeof value !== 'object') return JSON.stringify(value)
    if (Array.isArray(value)) {
      return `[${value.map((item) => serialize(item)).join(',')}]`
    }
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${serialize(v)}`).join(',')}}`
  }
  return serialize(row)
}

const OWNER_PANEL_REFRESH_MS = 20_000

function getCachedTeamDetail(
  seasonId?: string,
  teamId?: string
): SeasonTeamDetailCacheEntry | undefined {
  if (!seasonId || !teamId) return undefined
  const key = getTeamCacheKey(seasonId, teamId)
  const direct = publicCache.seasonTeamDetails.get(key)
  if (direct) return direct

  const cachedTeams = publicCache.teamsBySeason.get(seasonId)
  const cachedPlayers = publicCache.playersBySeason.get(seasonId)
  const foundTeam = cachedTeams?.find((t) => t.id === teamId)
  if (foundTeam && cachedPlayers) {
    const knownSeason =
      publicCache.activeSeason.value?.id === seasonId
        ? publicCache.activeSeason.value
        : null
    const cachedSportRoles =
      publicCache.rosterSportInfo.get((foundTeam.sport || '').toLowerCase())?.roles || []
    return {
      season: knownSeason,
      team: foundTeam,
      teamPlayers: cachedPlayers.filter((p) => p.team_id === teamId),
      allPlayers: cachedPlayers,
      sportRoles: cachedSportRoles
    }
  }
  return undefined
}

export const SeasonTeamDetailPage: React.FC = () => {
  const { id, teamId } = useParams<{ id: string; teamId: string }>()
  const navigate = useNavigate()
  const { user, isLoading: isAuthLoading, logout } = useAuth()
  const toast = useToast()
  const initialCached = getCachedTeamDetail(id, teamId)

  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [ownerOverviewError, setOwnerOverviewError] = useState<string | null>(null)
  const [activeSeason, setActiveSeason] = useState<Season | null>(
    publicCache.activeSeason.value
  )
  const [season, setSeason] = useState<Season | null>(initialCached?.season ?? null)
  const [team, setTeam] = useState<PublicTeam | null>(initialCached?.team ?? null)
  const [teamPlayers, setTeamPlayers] = useState<PublicPlayer[]>(
    initialCached?.teamPlayers ?? []
  )
  const [allPlayers, setAllPlayers] = useState<PublicPlayer[]>(
    initialCached?.allPlayers ?? []
  )
  const [sportRoles, setSportRoles] = useState<string[]>(
    initialCached?.sportRoles ?? []
  )
  const [failedOwnerPhotoUrl, setFailedOwnerPhotoUrl] = useState<string | null>(null)
  const [isOwnerPhotoOpen, setIsOwnerPhotoOpen] = useState<boolean>(false)
  const [coOwners, setCoOwners] = useState<TeamCoOwner[]>([])
  const [isCoOwnersOpen, setIsCoOwnersOpen] = useState<boolean>(false)
  const [failedCoOwnerPhotoUrls, setFailedCoOwnerPhotoUrls] = useState<Set<string>>(
    () => new Set()
  )

  const [isLoading, setIsLoading] = useState<boolean>(!initialCached)
  const [hasError, setHasError] = useState<boolean>(false)

  // Owner Panel State
  const [ownerOverview, setOwnerOverview] = useState<OwnerOverviewRow | null>(null)
  const [isLoadingOverview, setIsLoadingOverview] = useState<boolean>(() =>
    Boolean(user?.role === 'owner' && teamId && supabase)
  )
  const [overviewUpdatedAt, setOverviewUpdatedAt] = useState<Date | null>(null)
  const [ownerSoldAtByCode, setOwnerSoldAtByCode] = useState<Record<string, string>>({})
  const [isSharingPublic, setIsSharingPublic] = useState<boolean>(false)
  const [isSharingOwner, setIsSharingOwner] = useState<boolean>(false)

  const isMountedRef = useRef(true)
  const overviewReqIdRef = useRef(0)
  const detailReqIdRef = useRef(0)
  const coOwnersReqIdRef = useRef(0)
  const lastSyncedOverviewSigRef = useRef<string | null>(null)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const fetchOwnerSaleTimes = async (
    matched: OwnerOverviewRow,
    reqId: number
  ): Promise<boolean> => {
    // The overview has no sale times, so read them from the public results view
    const soldTeamName = typeof matched.name === 'string' ? matched.name : null
    if (!id || !soldTeamName || !supabase) return true
    try {
      const { data: saleRows, error: saleErr } = await supabase
        .from('public_results')
        .select('athlete_code, sold_at')
        .eq('season_id', id)
        .eq('team_name', soldTeamName)
        .eq('status', 'sold')
      if (!isMountedRef.current || reqId !== overviewReqIdRef.current) return false
      if (saleErr || !Array.isArray(saleRows)) {
        if (saleErr) {
          logError('Failed to load owner sale times:', saleErr)
        }
        return false
      }
      const map: Record<string, string> = {}
      for (const row of saleRows as Array<{
        athlete_code: number | null
        sold_at: string | null
      }>) {
        if (row.athlete_code !== null && row.athlete_code !== undefined && row.sold_at) {
          map[formatAthleteCode(row.athlete_code)] = row.sold_at
        }
      }
      setOwnerSoldAtByCode(map)
      return true
    } catch (saleCatch) {
      if (!isMountedRef.current || reqId !== overviewReqIdRef.current) return false
      logError('Failed to load owner sale times:', saleCatch)
      return false
    }
  }

  const fetchOwnerOverview = async (options?: {
    silent?: boolean
    skipSaleTimes?: boolean
  }): Promise<OwnerOverviewFetchResult> => {
    const silent = options?.silent === true
    const skipSaleTimes = options?.skipSaleTimes === true
    const reqId = ++overviewReqIdRef.current
    if (!user || user.role !== 'owner' || !teamId || !supabase) {
      setOwnerOverview(null)
      setOwnerOverviewError(null)
      setOverviewUpdatedAt(null)
      return { ok: false, signature: null, matched: null, reqId, saleTimesOk: false }
    }
    try {
      if (!silent) {
        setIsLoadingOverview(true)
        setOwnerOverviewError(null)
      }
      const overviewRes = await supabase.rpc('owner_team_overview')
      if (!isMountedRef.current || reqId !== overviewReqIdRef.current) {
        return { ok: false, signature: null, matched: null, reqId, saleTimesOk: false }
      }

      const { data, error } = overviewRes
      if (error) {
        logError('owner_team_overview error:', error)
        // Background refresh: keep showing the last good data instead of an error
        if (silent) {
          return { ok: false, signature: null, matched: null, reqId, saleTimesOk: false }
        }
        setOwnerOverview(null)
        setOverviewUpdatedAt(null)
        setOwnerOverviewError(error.message || 'Could not load owner overview.')
        return { ok: false, signature: null, matched: null, reqId, saleTimesOk: false }
      }
      const items = Array.isArray(data) ? data : data ? [data] : []
      const matched =
        items.find(
          (item) => item && String(item.team_id || item.id) === String(teamId)
        ) || null
      if (!silent || matched) {
        setOwnerOverview(matched)
        setOwnerOverviewError(null)
        setOverviewUpdatedAt(matched ? new Date() : null)
      }
      if (!matched) {
        return { ok: false, signature: null, matched: null, reqId, saleTimesOk: false }
      }

      const signature = buildOwnerOverviewSignature(matched)
      if (skipSaleTimes) {
        return { ok: true, signature, matched, reqId, saleTimesOk: false }
      }

      const saleTimesOk = await fetchOwnerSaleTimes(matched, reqId)
      return { ok: true, signature, matched, reqId, saleTimesOk }
    } catch (err) {
      if (!isMountedRef.current || reqId !== overviewReqIdRef.current) {
        return { ok: false, signature: null, matched: null, reqId, saleTimesOk: false }
      }
      logError('Failed to load owner overview:', err)
      // Background refresh: keep showing the last good data instead of an error
      if (silent) {
        return { ok: false, signature: null, matched: null, reqId, saleTimesOk: false }
      }
      setOwnerOverview(null)
      setOverviewUpdatedAt(null)
      setOwnerOverviewError(
        err instanceof Error ? err.message : 'Could not load owner overview.'
      )
      return { ok: false, signature: null, matched: null, reqId, saleTimesOk: false }
    } finally {
      if (isMountedRef.current && reqId === overviewReqIdRef.current) {
        setIsLoadingOverview(false)
      }
    }
  }

  useEffect(() => {
    overviewReqIdRef.current += 1
    lastSyncedOverviewSigRef.current = null
    if (isAuthLoading) return
    if (user?.role === 'owner' && teamId) {
      setOwnerOverview(null)
      setOwnerOverviewError(null)
      setOverviewUpdatedAt(null)
      void fetchOwnerOverview()
    } else {
      setOwnerOverview(null)
      setOwnerOverviewError(null)
      setOverviewUpdatedAt(null)
      setIsLoadingOverview(false)
    }
  }, [isAuthLoading, user?.role, user?.id, id, teamId])

  const loadData = async (options?: { force?: boolean }): Promise<boolean> => {
    if (!id || !teamId) return false
    const isForced = options?.force === true
    const reqId = ++detailReqIdRef.current
    const key = getTeamCacheKey(id, teamId)
    const queryKey = `public:teamDetail:${key}`
    const cached = getCachedTeamDetail(id, teamId)
    const hadLoadedSeason = Boolean((season && season.id === id) || cached?.season)

    if (cached && !isForced) {
      setSeason(cached.season)
      setTeam(cached.team)
      setTeamPlayers(cached.teamPlayers)
      setAllPlayers(cached.allPlayers)
      setSportRoles(cached.sportRoles)
      setIsLoading(false)
      if (isQueryFresh(queryKey) && !shouldRevalidateQuery(queryKey)) {
        return true
      }
    } else if (!cached && !team) {
      setIsLoading(true)
    }
    if (!isForced || (!cached && !team)) {
      setHasError(false)
    }

    try {
      const [active, s, publicTeams, seasonPlayers, allSports] = await Promise.all([
        publicCache.activeSeason.loaded && !isForced
          ? Promise.resolve(publicCache.activeSeason.value)
          : getActiveSeason(),
        getSeason(id),
        isForced ? getPublicTeamsStrict(id) : getPublicTeams(id),
        isForced ? getPublicPlayersBySeasonStrict(id) : getPublicPlayersBySeason(id),
        getSports()
      ])
      if (!isMountedRef.current || reqId !== detailReqIdRef.current) return false

      if (isForced && !s && hadLoadedSeason) {
        throw new Error('Failed to load season during forced refresh')
      }

      const foundTeam = publicTeams.find((t) => t.id === teamId) || null
      if (!foundTeam) {
        const prevActive = publicCache.activeSeason.value
        const activeChanged =
          !publicCache.activeSeason.loaded || hasDataChanged(prevActive, active)
        publicCache.activeSeason = { loaded: true, value: active }
        if (activeChanged) {
          setActiveSeason(active)
        }
        publicCache.teamsBySeason.set(id, publicTeams)
        publicCache.playersBySeason.set(id, seasonPlayers)
        if (Array.isArray(allSports)) {
          publicCache.sports = { loaded: true, value: allSports }
        }
        const notFoundEntry: SeasonTeamDetailCacheEntry = {
          season: s,
          team: null,
          teamPlayers: [],
          allPlayers: [],
          sportRoles: []
        }
        publicCache.seasonTeamDetails.set(key, notFoundEntry)
        setCachedQuery(queryKey, notFoundEntry)
        setTeam(null)
        return true
      }

      const teamSportLower = (foundTeam.sport || '').toLowerCase()
      const matchedSport = Array.isArray(allSports)
        ? allSports.find(
            (sp) =>
              (sp?.id || '').toLowerCase() === teamSportLower ||
              (sp?.name || '').toLowerCase() === teamSportLower
          )
        : undefined
      const roles =
        matchedSport && Array.isArray(matchedSport.roles) && matchedSport.roles.length > 0
          ? matchedSport.roles
          : foundTeam.sport
            ? await getRolesForSport(foundTeam.sport)
            : []
      if (!isMountedRef.current || reqId !== detailReqIdRef.current) return false

      const prevActive = publicCache.activeSeason.value
      const activeChanged =
        !publicCache.activeSeason.loaded || hasDataChanged(prevActive, active)
      publicCache.activeSeason = { loaded: true, value: active }
      if (activeChanged) {
        setActiveSeason(active)
      }

      publicCache.teamsBySeason.set(id, publicTeams)
      publicCache.playersBySeason.set(id, seasonPlayers)
      if (Array.isArray(allSports)) {
        publicCache.sports = { loaded: true, value: allSports }
      }

      const nextEntry: SeasonTeamDetailCacheEntry = {
        season: s,
        team: foundTeam,
        teamPlayers: seasonPlayers.filter((p) => p.team_id === teamId),
        allPlayers: seasonPlayers,
        sportRoles: roles
      }
      const prevEntry = publicCache.seasonTeamDetails.get(key) ?? cached
      const changed = !prevEntry || hasDataChanged(prevEntry, nextEntry)
      publicCache.seasonTeamDetails.set(key, nextEntry)
      setCachedQuery(queryKey, nextEntry)

      if (changed) {
        setSeason(s)
        setTeam(foundTeam)
        setAllPlayers(seasonPlayers)
        setTeamPlayers(nextEntry.teamPlayers)
        setSportRoles(roles)
      }
      return true
    } catch (err) {
      if (!isMountedRef.current || reqId !== detailReqIdRef.current) return false
      logError(
        'Failed to load season team detail data:',
        err instanceof Error ? err.message : err,
        err
      )
      if (!cached && !team) {
        setHasError(true)
      }
      return false
    } finally {
      if (isMountedRef.current && reqId === detailReqIdRef.current) {
        setIsLoading(false)
      }
    }
  }

  const sportsByAthleteId = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const player of allPlayers) {
      if (!player.athlete_id) continue
      const existing = map.get(player.athlete_id)
      if (existing) {
        existing.push(player.sport)
      } else {
        map.set(player.athlete_id, [player.sport])
      }
    }
    return map
  }, [allPlayers])

  useEffect(() => {
    void loadData()
  }, [id, teamId])

  useEffect(() => {
    const reqId = ++coOwnersReqIdRef.current
    setCoOwners([])
    setIsCoOwnersOpen(false)
    setFailedCoOwnerPhotoUrls(new Set())
    if (!teamId) return

    void getCoOwnersByTeam(teamId)
      .then((rows) => {
        if (!isMountedRef.current || reqId !== coOwnersReqIdRef.current) return
        setCoOwners(rows)
      })
      .catch(() => {
        // Silent on failure by design
      })
  }, [teamId])

  const handleManualOwnerRefresh = async () => {
    const overview = await fetchOwnerOverview()
    if (!isMountedRef.current || overview.reqId !== overviewReqIdRef.current) return
    const rosterOk = await loadData({ force: true })
    if (
      overview.ok &&
      overview.saleTimesOk &&
      overview.signature &&
      rosterOk &&
      isMountedRef.current &&
      overview.reqId === overviewReqIdRef.current
    ) {
      lastSyncedOverviewSigRef.current = overview.signature
    }
  }

  // Owner Panel auto-refresh: keeps purse and roster current while the tab is open
  const ownerIntervalRefreshRef = useRef<() => Promise<void>>(async () => {})
  ownerIntervalRefreshRef.current = async () => {
    const overview = await fetchOwnerOverview({ silent: true, skipSaleTimes: true })
    if (!overview.ok || !overview.matched || !overview.signature) return
    if (overview.signature === lastSyncedOverviewSigRef.current) return

    const [saleTimesOk, rosterOk] = await Promise.all([
      fetchOwnerSaleTimes(overview.matched, overview.reqId),
      loadData({ force: true })
    ])
    if (
      saleTimesOk &&
      rosterOk &&
      isMountedRef.current &&
      overview.reqId === overviewReqIdRef.current
    ) {
      lastSyncedOverviewSigRef.current = overview.signature
    }
  }

  const ownerFullRefreshRef = useRef<() => Promise<void>>(async () => {})
  ownerFullRefreshRef.current = async () => {
    const overview = await fetchOwnerOverview({ silent: true })
    if (!isMountedRef.current || overview.reqId !== overviewReqIdRef.current) return
    const rosterOk = await loadData({ force: true })
    if (
      overview.ok &&
      overview.saleTimesOk &&
      overview.signature &&
      rosterOk &&
      isMountedRef.current &&
      overview.reqId === overviewReqIdRef.current
    ) {
      lastSyncedOverviewSigRef.current = overview.signature
    }
  }

  const isOwnerAutoRefreshingRef = useRef(false)

  useEffect(() => {
    if (isAuthLoading || user?.role !== 'owner' || !teamId || !id) return

    const runRefresh = (mode: 'interval' | 'full') => {
      if (document.visibilityState !== 'visible') return
      if (isOwnerAutoRefreshingRef.current) return
      isOwnerAutoRefreshingRef.current = true
      const task =
        mode === 'full'
          ? ownerFullRefreshRef.current()
          : ownerIntervalRefreshRef.current()
      void task
        .catch(() => {})
        .finally(() => {
          isOwnerAutoRefreshingRef.current = false
        })
    }

    const runIntervalRefresh = () => runRefresh('interval')
    const runFullRefresh = () => runRefresh('full')

    const intervalId = window.setInterval(runIntervalRefresh, OWNER_PANEL_REFRESH_MS)
    document.addEventListener('visibilitychange', runFullRefresh)
    window.addEventListener('online', runFullRefresh)

    return () => {
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', runFullRefresh)
      window.removeEventListener('online', runFullRefresh)
    }
  }, [isAuthLoading, user?.role, user?.id, id, teamId])

  const ownerName = team?.owner_display_name?.trim() || ''
  const ownerPhotoUrl = team?.owner_photo_url?.trim() || ''
  const ownerInitials = getInitials(ownerName)
  const showOwnerPhoto =
    Boolean(ownerPhotoUrl) && failedOwnerPhotoUrl !== ownerPhotoUrl
  const showOwnerSection = Boolean(ownerName) || showOwnerPhoto || coOwners.length > 0

  const handleSharePublicSquad = async () => {
    if (!team || isSharingPublic) return
    if (teamPlayers.length === 0) {
      toast.toast('No players in this squad to share yet.', 'info')
      return
    }

    setIsSharingPublic(true)
    try {
      const orderedRoleKeys = [
        ...sportRoles,
        ...Array.from(
          new Set(
            teamPlayers
              .map((p) => p.playing_role)
              .filter(
                (r) =>
                  !sportRoles.some((sr) => sr.toLowerCase() === r.toLowerCase())
              )
          )
        )
      ]
      const orderedPlayers = orderedRoleKeys.flatMap((role) =>
        teamPlayers.filter(
          (p) => p.playing_role.toLowerCase() === role.toLowerCase()
        )
      )
      const playersForShare = (orderedPlayers.length > 0 ? orderedPlayers : teamPlayers).map(
        (p) => ({
          name: p.name,
          role: p.playing_role,
          role2: p.playing_role_2,
          photoUrl: p.photo_thumb_url || p.photo_url || null
        })
      )

      const { shareSquadImage } = await import('../../lib/shareSquadImage')
      const result = await shareSquadImage({
        teamName: team.name,
        sport: team.sport,
        seasonName: season?.name || activeSeason?.name || null,
        ownerName: ownerName || null,
        teamColor: getValidTeamColor(team.color),
        players: playersForShare,
        showPrices: false
      })

      if (result.outcome === 'downloaded') {
        toast.success('Squad image downloaded.')
      }
    } catch (err) {
      logError('Failed to generate squad share image:', err)
      toast.error('Could not generate squad image.')
    } finally {
      setIsSharingPublic(false)
    }
  }

  const handleShareOwnerSquad = async (
    boughtPlayers: Array<{
      name: string
      playing_role: string
      playing_role_2?: string | null
      purchase_price: number
      photo_url: string | null
    }>,
    purseSummary: { spent: number; remaining: number }
  ) => {
    if (!team || isSharingOwner) return
    if (boughtPlayers.length === 0) {
      toast.toast('No players acquired yet to share.', 'info')
      return
    }

    setIsSharingOwner(true)
    try {
      const { shareSquadImage } = await import('../../lib/shareSquadImage')
      const result = await shareSquadImage({
        teamName: team.name,
        sport: team.sport,
        seasonName: season?.name || activeSeason?.name || null,
        ownerName: ownerName || null,
        teamColor: getValidTeamColor(team.color),
        players: boughtPlayers.map((bp) => ({
          name: bp.name,
          role: bp.playing_role,
          role2: bp.playing_role_2,
          photoUrl: bp.photo_url,
          price: bp.purchase_price
        })),
        showPrices: true,
        purseSummary
      })

      if (result.outcome === 'downloaded') {
        toast.success('Squad image downloaded.')
      }
    } catch (err) {
      logError('Failed to generate owner squad share image:', err)
      toast.error('Could not generate squad image.')
    } finally {
      setIsSharingOwner(false)
    }
  }

  useEffect(() => {
    if (!isOwnerPhotoOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOwnerPhotoOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOwnerPhotoOpen])

  return (
    <div className={PUBLIC_PAGE_SHELL}>
      <HeaderBar onOpenMenu={() => setIsMenuOpen(true)} />
      <LazyNavigationMenu
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
      />

      <main className={PUBLIC_MAIN_MEDIUM}>
        <div className="mb-6">
          <Link
            to="/teams"
            onMouseEnter={() => prefetchRoute('/teams')}
            onFocus={() => prefetchRoute('/teams')}
            onTouchStart={() => prefetchRoute('/teams')}
            className={PUBLIC_BACK_LINK}
          >
            <ArrowLeft size={14} weight="regular" />
            <span>Back to Teams</span>
          </Link>
        </div>

        {isLoading ? (
          <div aria-hidden="true" className="flex flex-col gap-10">
            <div className="p-6 sm:p-8 rounded-2xl border border-border bg-surface flex flex-col md:flex-row items-center justify-between gap-6 min-w-0">
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 flex-1 min-w-0 w-full">
                <SkeletonBlock className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl shrink-0" />
                <div className="flex-1 min-w-0 w-full flex flex-col items-center sm:items-start">
                  <SkeletonBlock className="w-32 h-3.5 rounded-md mb-1.5" />
                  <SkeletonBlock className="w-56 sm:w-64 h-9 sm:h-10 rounded-xl" />
                  <SkeletonText width="w-40" className="h-4 mt-2.5" />
                </div>
              </div>
              <div className="flex flex-col md:flex-row items-center gap-5 md:gap-6 pt-6 md:pt-0 border-t md:border-t-0 md:border-l border-border md:pl-8 w-full md:w-auto justify-center md:justify-start shrink-0">
                <SkeletonBlock className="w-44 md:w-56 aspect-[4/5] rounded-2xl shrink-0" />
                <div className="flex flex-col items-center md:items-start gap-1.5">
                  <SkeletonBlock className="w-12 h-3.5 rounded" />
                  <SkeletonBlock className="w-32 h-7 md:h-8 rounded-lg" />
                </div>
              </div>
            </div>

            <section className="space-y-8">
              <div className={`${PUBLIC_SECTION_HEADER} items-center`}>
                <div className="flex items-baseline gap-3">
                  <SkeletonBlock className="h-4 w-5 rounded" />
                  <SkeletonBlock className="h-7 w-36 rounded-lg" />
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <SkeletonBlock className="h-4 w-16 rounded" />
                  <SkeletonBlock className="h-11 w-32 rounded-full" />
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-baseline justify-between gap-3 pb-2.5 border-b border-border">
                  <div className="flex items-baseline gap-2.5">
                    <SkeletonBlock className="h-4 w-5 rounded" />
                    <SkeletonBlock className="h-6 w-28 rounded-md" />
                  </div>
                  <SkeletonBlock className="h-4 w-16 rounded" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <RosterPlayerCardSkeleton key={idx} />
                  ))}
                </div>
              </div>
            </section>
          </div>
        ) : hasError ? (
          <ErrorState
            title="Failed to Load Franchise Details"
            description="We encountered an issue loading this team's roster."
            onRetry={() => void loadData({ force: true })}
            className="rounded-2xl"
          />
        ) : !team ? (
          <EmptyState
            icon={ShieldCheck}
            statusLabel="NO RECORDS"
            title="Team Not Found"
            description="The requested team does not exist for this season."
            actionLabel="Return to Teams"
            onAction={() => navigate('/teams')}
          />
        ) : (
          <div className="flex flex-col gap-10">
            {/* Team Header (Featured: corner registration ticks + 2px top team strip) */}
            {(() => {
              const teamColor = getValidTeamColor(team.color)
              return (
                <section
                  style={
                    teamColor
                      ? ({ '--team-color': teamColor } as React.CSSProperties)
                      : undefined
                  }
                  className={`pub-corner-ticks pub-enter overflow-hidden p-6 sm:p-8 rounded-2xl border border-solid flex flex-col md:flex-row items-center justify-between gap-6 min-w-0 ${
                    teamColor ? 'pub-team-card' : 'bg-surface border-border'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 flex-1 min-w-0">
                    <div
                      className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl flex items-center justify-center overflow-hidden border border-border font-syne font-extrabold text-on-accent text-2xl shrink-0"
                      style={{ backgroundColor: team.color || 'var(--accent)' }}
                    >
                      {team.logo_url ? (
                        <img
                          src={team.logo_url}
                          alt={team.name}
                          width={96}
                          height={96}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{team.short_code}</span>
                      )}
                    </div>

                    <div className="flex-1 text-center sm:text-left min-w-0">
                      <span className={PUBLIC_KICKER}>FRANCHISE ROSTER</span>
                      <h1 className={PUBLIC_PAGE_TITLE}>
                        {team.name}
                      </h1>
                      <div className={`${PUBLIC_META_ROW} justify-center sm:justify-start mt-2.5`}>
                        <span className="text-text font-semibold">{team.short_code}</span>
                        <span aria-hidden="true">·</span>
                        <span>{team.sport}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {teamPlayers.length} {teamPlayers.length === 1 ? 'player' : 'players'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {showOwnerSection && (
                    <div className="flex flex-col md:flex-row items-center gap-5 md:gap-6 pt-6 md:pt-0 border-t md:border-t-0 md:border-l border-border md:pl-8 w-full md:w-auto justify-center md:justify-start shrink-0">
                      <div className="w-44 md:w-56 shrink-0 flex flex-col gap-3">
                        {showOwnerPhoto ? (
                          <button
                            type="button"
                            onClick={() => setIsOwnerPhotoOpen(true)}
                            aria-label={`View full size photo of ${ownerName || 'Franchise Owner'}`}
                            className="w-full aspect-[4/5] rounded-2xl overflow-hidden bg-surface-2 border border-border flex items-center justify-center select-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
                          >
                            <img
                              src={ownerPhotoUrl}
                              alt={ownerName || 'Franchise Owner'}
                              width={224}
                              height={280}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              onError={() => {
                                setIsOwnerPhotoOpen(false)
                                setFailedOwnerPhotoUrl(ownerPhotoUrl)
                              }}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ) : (
                          <div className="w-full aspect-[4/5] rounded-2xl overflow-hidden bg-surface-2 border border-border flex items-center justify-center select-none">
                            {ownerInitials ? (
                              <span
                                aria-hidden="true"
                                className="font-syne font-bold text-4xl md:text-5xl text-muted tracking-tight uppercase"
                              >
                                {ownerInitials}
                              </span>
                            ) : (
                              <User
                                size={44}
                                weight="regular"
                                aria-hidden="true"
                                className="text-muted"
                              />
                            )}
                          </div>
                        )}

                        {coOwners.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setIsCoOwnersOpen(true)}
                            className={`${PUBLIC_BTN_SECONDARY} w-full min-h-[44px] px-3.5 py-2.5 text-xs whitespace-nowrap`}
                          >
                            <Users size={15} weight="regular" className="shrink-0" />
                            <span>View co-owners ({coOwners.length})</span>
                          </button>
                        )}
                      </div>

                      {(ownerName || showOwnerPhoto) && (
                        <div className="text-center md:text-left">
                          <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                            Owner
                          </span>
                          {ownerName && (
                            <span className="font-syne font-bold text-xl md:text-2xl text-text tracking-tight block mt-1">
                              {ownerName}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )
            })()}

            {isOwnerPhotoOpen && showOwnerPhoto && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label={ownerName || 'Franchise Owner photo'}
                onClick={() => setIsOwnerPhotoOpen(false)}
                className="fixed inset-0 z-50 bg-scrim flex items-center justify-center p-4 sm:p-8 cursor-pointer"
              >
                <img
                  src={ownerPhotoUrl}
                  alt={ownerName || 'Franchise Owner'}
                  width={800}
                  height={800}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-[90dvh] w-auto h-auto object-contain rounded-3xl border border-border"
                />
              </div>
            )}

            <Dialog
              isOpen={isCoOwnersOpen && coOwners.length > 0}
              onClose={() => setIsCoOwnersOpen(false)}
              eyebrow={team?.name}
              title="Co-owners"
              maxWidth="3xl"
              frosted
            >
              <div
                className={
                  coOwners.length === 1
                    ? 'grid grid-cols-1 max-w-[190px] mx-auto gap-4 sm:gap-5'
                    : coOwners.length === 2
                      ? 'grid grid-cols-2 max-w-[400px] mx-auto gap-4 sm:gap-5'
                      : coOwners.length === 3
                        ? 'grid grid-cols-2 md:grid-cols-3 max-w-[580px] mx-auto gap-4 sm:gap-5'
                        : 'grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-5'
                }
              >
                {coOwners.map((coOwner) => {
                  const photoUrl = coOwner.photo_url?.trim() || ''
                  const showPhoto = Boolean(photoUrl) && !failedCoOwnerPhotoUrls.has(photoUrl)
                  const initials = getInitials(coOwner.name)

                  return (
                    <div
                      key={coOwner.id}
                      className="flex flex-col items-center gap-2.5 min-w-0"
                    >
                      <div className="w-full aspect-[4/5] rounded-2xl border border-border bg-surface-2 overflow-hidden flex items-center justify-center select-none">
                        {showPhoto ? (
                          <img
                            src={photoUrl}
                            alt={coOwner.name}
                            width={224}
                            height={280}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() => {
                              setFailedCoOwnerPhotoUrls((prev) => {
                                const next = new Set(prev)
                                next.add(photoUrl)
                                return next
                              })
                            }}
                            className="w-full h-full object-cover"
                          />
                        ) : initials ? (
                          <span
                            aria-hidden="true"
                            className="font-syne font-bold text-3xl sm:text-4xl text-muted tracking-tight uppercase"
                          >
                            {initials}
                          </span>
                        ) : (
                          <User
                            size={36}
                            weight="regular"
                            aria-hidden="true"
                            className="text-muted"
                          />
                        )}
                      </div>
                      <span className="font-syne font-semibold text-sm sm:text-base text-text text-center leading-snug break-words line-clamp-2 w-full">
                        {coOwner.name}
                      </span>
                    </div>
                  )
                })}
              </div>
            </Dialog>

            {/* Owner Panel (Visible ONLY to signed-in owner of this specific franchise) */}
            {user?.role === 'owner' && isLoadingOverview && !ownerOverview ? (
              <div
                aria-busy="true"
                aria-label="Loading Owner Panel"
                className={`${PUBLIC_CARD} relative overflow-hidden`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-border">
                  <div className="space-y-1.5">
                    <SkeletonBlock className="h-3.5 w-48 rounded-md" />
                    <div className="flex items-center gap-2.5">
                      <SkeletonBlock className="h-8 sm:h-9 w-40 rounded-xl" />
                      <SkeletonBlock className="h-5 w-14 rounded-full" />
                    </div>
                    <SkeletonBlock className="h-3.5 w-28 rounded-md" />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 self-start shrink-0">
                    <SkeletonBlock className="hidden sm:block h-11 w-36 rounded-full" />
                    <SkeletonBlock className="h-11 w-24 rounded-full" />
                    <SkeletonBlock className="h-11 w-24 rounded-full" />
                  </div>
                </div>

                <div className="py-6 border-b border-border space-y-4">
                  <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <SkeletonBlock className="h-3.5 w-28 rounded-md mb-1" />
                      <SkeletonBlock className="h-8 sm:h-9 w-44 rounded-xl" />
                      <SkeletonBlock className="mt-3.5 h-1.5 w-full max-w-md rounded-full" />
                    </div>
                    <div className="flex flex-wrap items-start gap-x-8 gap-y-3 md:shrink-0 md:pb-0.5">
                      <div className="space-y-1">
                        <SkeletonBlock className="h-3.5 w-20 rounded-md" />
                        <SkeletonBlock className="h-6 sm:h-7 w-24 rounded-lg" />
                      </div>
                      <div className="space-y-1">
                        <SkeletonBlock className="h-3.5 w-24 rounded-md" />
                        <SkeletonBlock className="h-6 sm:h-7 w-12 rounded-lg" />
                      </div>
                    </div>
                  </div>

                  <div className="sm:hidden">
                    <SkeletonBlock className="h-11 w-full rounded-full" />
                  </div>
                </div>

                <div className="pt-6 grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {[0, 1].map((cardIdx) => (
                    <div
                      key={cardIdx}
                      className="frost border border-border rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3"
                    >
                      <SkeletonBlock className="h-3.5 w-28 rounded-md" />
                      <div className="flex flex-wrap items-center gap-2 my-auto">
                        {[0, 1, 2, 3].map((pillIdx) => (
                          <SkeletonBlock
                            key={pillIdx}
                            className="h-8 w-20 rounded-full"
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-6 space-y-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <SkeletonBlock className="h-3.5 w-32 rounded-md" />
                    <SkeletonBlock className="h-3.5 w-16 rounded-md" />
                  </div>
                  <div className="bg-bg border border-border rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto thin-scrollbar">
                      <table className="w-full min-w-[440px] text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-border bg-surface-2">
                            <th className="py-3.5 px-4">
                              <SkeletonBlock className="h-3.5 w-14 rounded" />
                            </th>
                            <th className="py-3.5 px-4">
                              <SkeletonBlock className="h-3.5 w-8 rounded" />
                            </th>
                            <th className="py-3.5 px-4">
                              <SkeletonBlock className="h-3.5 w-14 rounded ml-auto" />
                            </th>
                            <th className="py-3.5 px-4">
                              <SkeletonBlock className="h-3.5 w-12 rounded ml-auto" />
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {Array.from({ length: 3 }).map((_, idx) => (
                            <tr key={idx}>
                              <td className="py-3.5 px-4">
                                <SkeletonText width="w-32" className="h-4" />
                              </td>
                              <td className="py-3.5 px-4">
                                <SkeletonText width="w-12" className="h-3.5" />
                              </td>
                              <td className="py-3.5 px-4">
                                <SkeletonText width="w-16" className="h-4 ml-auto" />
                              </td>
                              <td className="py-3.5 px-4">
                                <SkeletonText width="w-24" className="h-3.5 ml-auto" />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            ) : ownerOverviewError && !ownerOverview ? (
              <ErrorState
                title="Could not load owner overview"
                message={ownerOverviewError}
                onRetry={() => void fetchOwnerOverview()}
                isRetrying={isLoadingOverview}
              />
            ) : ownerOverview && (() => {
              const rawPlayers =
                ownerOverview.players ??
                ownerOverview.players_bought ??
                ownerOverview.bought_players ??
                ownerOverview.squad ??
                []
              let list: Array<Record<string, unknown> | null> = []
              if (typeof rawPlayers === 'string') {
                try {
                  const parsed = JSON.parse(rawPlayers)
                  list = Array.isArray(parsed) ? parsed : []
                } catch {
                  list = []
                }
              } else if (Array.isArray(rawPlayers)) {
                list = rawPlayers
              }

              const teamPlayerRole2ByCode = new Map<string, string | null>()
              for (const tp of teamPlayers) {
                teamPlayerRole2ByCode.set(
                  formatAthleteCode(tp.athlete_code || tp.player_code),
                  tp.playing_role_2 ?? null
                )
              }

              const boughtPlayers = list.filter(Boolean).map((p, index: number) => {
                const rawPhoto = p?.photo_thumb_url ?? p?.photo_url ?? null
                const photoUrl =
                  typeof rawPhoto === 'string' && rawPhoto.trim() ? rawPhoto.trim() : null
                const rawSoldAt = (p?.sold_at ??
                  p?.purchased_at ??
                  p?.sale_at ??
                  p?.bought_at ??
                  p?.created_at ??
                  null) as string | number | null
                const parsedSoldAt =
                  rawSoldAt && !Number.isNaN(new Date(rawSoldAt).getTime())
                    ? new Date(rawSoldAt)
                    : null
                const code = formatAthleteCode(
                  (p?.athlete_code ?? p?.player_code ?? p?.code ?? p?.id) as string | number | null | undefined
                )
                const role2 =
                  typeof p?.playing_role_2 === 'string' && p.playing_role_2.trim()
                    ? p.playing_role_2.trim()
                    : typeof p?.role_2 === 'string' && p.role_2.trim()
                    ? p.role_2.trim()
                    : teamPlayerRole2ByCode.get(code) ?? null
                return {
                  index,
                  athlete_code: code,
                  name: String(p?.name || p?.player_name || 'Unnamed Player'),
                  playing_role: String(p?.playing_role || p?.role || 'Player'),
                  playing_role_2: role2,
                  purchase_price: Number(p?.purchase_price ?? p?.price ?? p?.amount ?? 0),
                  photo_url: photoUrl,
                  sold_at: parsedSoldAt
                }
              })

              const purseSpent = (ownerOverview.purse_spent ??
                ownerOverview.spent ??
                ownerOverview.spent_purse ??
                (ownerOverview.initial_purse != null && ownerOverview.current_purse != null
                  ? Math.max(0, Number(ownerOverview.initial_purse) - Number(ownerOverview.current_purse))
                  : boughtPlayers.reduce((sum, p) => sum + p.purchase_price, 0))) as number

              const currentPurse = (ownerOverview.current_purse ??
                ownerOverview.purse_remaining ??
                ownerOverview.remaining_purse ??
                0) as number

              const rosterCount = (ownerOverview.roster_count ??
                ownerOverview.player_count ??
                boughtPlayers.length) as number

              const safeSpent = Math.max(0, Number(purseSpent) || 0)
              const safeRemaining = Math.max(0, Number(currentPurse) || 0)
              const totalPurse = safeSpent + safeRemaining
              const spentRatio =
                totalPurse > 0 ? Math.min(1, Math.max(0, safeSpent / totalPurse)) : 0
              const updatedTimeLabel = overviewUpdatedAt
                ? overviewUpdatedAt.toLocaleTimeString([], {
                    hour: 'numeric',
                    minute: '2-digit'
                  })
                : null

              // 1. Squad by academic year (counts only, from the loaded team roster)
              const yearCounts = ACADEMIC_YEARS.map((y) => ({
                value: y.value as string,
                label: y.label,
                count: teamPlayers.filter((tp) => tp.academic_year === y.value).length
              }))

              // 2. Acquisition log (newest first; rows without a time go last)
              const acquisitionLog = boughtPlayers
                .map((bp) => {
                  const rawTime = ownerSoldAtByCode[bp.athlete_code]
                  const parsedTime = rawTime ? new Date(rawTime) : bp.sold_at
                  return {
                    key: `${bp.athlete_code}-${bp.index}`,
                    index: bp.index,
                    athlete_code: bp.athlete_code,
                    name: bp.name,
                    price: bp.purchase_price,
                    sold_at: parsedTime && !Number.isNaN(parsedTime.getTime()) ? parsedTime : null
                  }
                })
                .sort((a, b) => {
                  const at = a.sold_at ? a.sold_at.getTime() : null
                  const bt = b.sold_at ? b.sold_at.getTime() : null
                  if (at !== null && bt !== null && at !== bt) return bt - at
                  if (at !== null && bt === null) return -1
                  if (at === null && bt !== null) return 1
                  return a.index - b.index
                })

              // 3. Role coverage in the sport's configured role order (count player under each of their roles)
              const roleCoverageCounts = sportRoles.map((role) => {
                const target = role.trim().toLowerCase()
                const count = boughtPlayers.filter((bp) => {
                  const r1 = bp.playing_role.trim().toLowerCase()
                  const r2 = (bp.playing_role_2 || '').trim().toLowerCase()
                  return r1 === target || (r2.length > 0 && r2 === target)
                }).length
                return { role, count }
              })

              const ownerSharePayload = {
                spent: safeSpent,
                remaining: safeRemaining
              }

              return (
                <div className={`${PUBLIC_CARD} relative overflow-hidden`}>
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-border">
                    <div className="min-w-0">
                      <span className="block text-[11px] font-mono uppercase tracking-[0.16em] text-accent-bright font-semibold mb-1">
                        CONFIDENTIAL FRANCHISE PORTAL
                      </span>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h2 className="font-syne font-bold text-2xl sm:text-3xl text-text tracking-tight">
                          Owner Panel
                        </h2>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-accent-bright/15 border border-accent-bright/35 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-accent-bright shrink-0">
                          <span
                            aria-hidden="true"
                            className="w-1.5 h-1.5 rounded-full bg-accent-bright shrink-0"
                          />
                          <span>LIVE</span>
                        </span>
                      </div>
                      {updatedTimeLabel && (
                        <span className="block font-mono text-[11px] text-muted font-medium mt-1 tabular-nums">
                          Updated {updatedTimeLabel}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-start shrink-0">
                      <div className="hidden sm:block shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleShareOwnerSquad(boughtPlayers, ownerSharePayload)}
                          disabled={isSharingOwner}
                          className={`${PUBLIC_BTN_PRIMARY} px-5 py-2.5 text-sm whitespace-nowrap`}
                        >
                          {isSharingOwner ? (
                            <CircleNotch
                              size={16}
                              weight="regular"
                              className="animate-spin motion-reduce:animate-none"
                            />
                          ) : (
                            <ShareNetwork size={16} weight="regular" />
                          )}
                          <span>Share squad</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleManualOwnerRefresh()}
                        disabled={isLoadingOverview}
                        className={`${PUBLIC_BTN_SECONDARY} px-3.5 py-2 text-xs disabled:opacity-50`}
                      >
                        {isLoadingOverview ? (
                          <CircleNotch
                            size={14}
                            className="animate-spin motion-reduce:animate-none"
                          />
                        ) : (
                          <ArrowsClockwise size={14} />
                        )}
                        <span>Refresh</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => logout()}
                        className={`${PUBLIC_BTN_SECONDARY} px-3.5 py-2 text-xs text-muted hover:text-text`}
                      >
                        <SignOut size={14} />
                        <span>Sign out</span>
                      </button>
                    </div>
                  </div>

                  {/* Purse Block */}
                  <div className="py-6 border-b border-border space-y-4">
                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-muted mb-1">
                          PURSE REMAINING
                        </span>
                        <div className="font-mono text-3xl sm:text-4xl font-bold text-accent-bright tabular-nums tracking-tight leading-none">
                          {formatPoints(currentPurse)}
                        </div>
                        <div
                          role="progressbar"
                          aria-label="Purse spent"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={Math.round(spentRatio * 100)}
                          className="mt-3.5 h-1.5 w-full max-w-md rounded-full bg-surface-2 overflow-hidden"
                        >
                          <div
                            className="h-full w-full rounded-full bg-accent-bright origin-left transition-transform duration-300 motion-reduce:transition-none"
                            style={{ transform: `scaleX(${spentRatio})` }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-start gap-x-8 gap-y-3 md:shrink-0 md:pb-0.5">
                        <div>
                          <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-muted mb-0.5">
                            PURSE SPENT
                          </span>
                          <span className="font-mono text-lg sm:text-xl font-bold text-points tabular-nums">
                            {formatPoints(purseSpent)}
                          </span>
                        </div>

                        <div>
                          <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-muted mb-0.5">
                            ROSTER COUNT
                          </span>
                          <span className="font-mono text-lg sm:text-xl font-bold text-text tabular-nums">
                            {rosterCount}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Mobile primary Share squad button directly under purse stats */}
                    <div className="sm:hidden">
                      <button
                        type="button"
                        onClick={() => void handleShareOwnerSquad(boughtPlayers, ownerSharePayload)}
                        disabled={isSharingOwner}
                        className={`w-full ${PUBLIC_BTN_PRIMARY} px-5 py-3 text-sm`}
                      >
                        {isSharingOwner ? (
                          <CircleNotch
                            size={16}
                            weight="regular"
                            className="animate-spin motion-reduce:animate-none"
                          />
                        ) : (
                          <ShareNetwork size={16} weight="regular" />
                        )}
                        <span>Share squad</span>
                      </button>
                    </div>
                  </div>

                  {/* Squad by year & Role Coverage side by side on wide screens */}
                  <div
                    className={`pt-6 grid grid-cols-1 gap-4 ${
                      roleCoverageCounts.length > 0 ? 'lg:grid-cols-2' : ''
                    }`}
                  >
                    {/* 1. Squad by year */}
                    <div className="frost border border-border rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3">
                      <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                        SQUAD BY YEAR
                      </span>
                      <div className="flex flex-wrap items-center gap-2 my-auto">
                        {yearCounts.map(({ value, label, count }) => {
                          const overLimit = count > 3
                          return (
                            <div
                              key={value}
                              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border ${
                                overLimit
                                  ? 'bg-error/15 border-error/50'
                                  : 'bg-surface-2 border-border'
                              }`}
                            >
                              <span className={`text-xs ${overLimit ? 'text-error' : 'text-muted'}`}>
                                {label}
                              </span>
                              <span
                                className={`font-mono text-xs font-bold tabular-nums ${
                                  overLimit ? 'text-error' : 'text-text'
                                }`}
                              >
                                {count}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    </div>

                    {/* 2. Role Coverage */}
                    {roleCoverageCounts.length > 0 && (
                      <div className="frost border border-border rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3">
                        <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                          ROLE COVERAGE
                        </span>
                        <div className="flex flex-wrap items-center gap-2 my-auto">
                          {roleCoverageCounts.map(({ role, count }) => (
                            <div
                              key={role}
                              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-surface-2 border border-border"
                            >
                              <span className="text-xs text-muted">{role}</span>
                              <span className="font-mono text-xs font-bold text-text tabular-nums">
                                {count}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 3. Acquisition log */}
                  <div className="pt-6 space-y-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                        ACQUISITION LOG
                      </span>
                      <span className="font-mono text-xs tabular-nums text-muted">
                        {acquisitionLog.length}{' '}
                        {acquisitionLog.length === 1 ? 'entry' : 'entries'}
                      </span>
                    </div>
                    {acquisitionLog.length === 0 ? (
                      <p className="text-xs text-muted">No players acquired yet.</p>
                    ) : (
                      <div className="bg-bg border border-border rounded-2xl overflow-hidden">
                        <div className="overflow-x-auto thin-scrollbar">
                          <table className="w-full min-w-[440px] text-left border-collapse text-sm">
                            <thead>
                              <tr className="border-b border-border bg-surface-2 text-muted font-mono uppercase tracking-wider text-[11px]">
                                <th className="py-3.5 px-4 font-normal whitespace-nowrap">Player</th>
                                <th className="py-3.5 px-4 font-normal whitespace-nowrap">ID</th>
                                <th className="py-3.5 px-4 font-normal text-right whitespace-nowrap">
                                  Points
                                </th>
                                <th className="py-3.5 px-4 font-normal text-right whitespace-nowrap">
                                  Time
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                              {acquisitionLog.map((row) => (
                                <tr key={row.key} className="hover:bg-surface-2/50 transition-colors">
                                  <td className="py-3.5 px-4 font-medium text-text whitespace-nowrap">
                                    {row.name}
                                  </td>
                                  <td className="py-3.5 px-4 font-mono text-xs text-muted tabular-nums whitespace-nowrap">
                                    {row.athlete_code}
                                  </td>
                                  <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-points whitespace-nowrap">
                                    {formatPoints(row.price)}
                                  </td>
                                  <td className="py-3.5 px-4 text-right font-mono text-xs text-muted tabular-nums whitespace-nowrap">
                                    {row.sold_at
                                      ? row.sold_at.toLocaleString([], {
                                          day: 'numeric',
                                          month: 'short',
                                          hour: 'numeric',
                                          minute: '2-digit'
                                        })
                                      : '—'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )
            })()}

            {/* Team Roster Squad (flat on --bg, no card-inside-card nesting) */}
            <section className="space-y-8">
              <div className={`${PUBLIC_SECTION_HEADER} items-center`}>
                <div className="flex items-baseline gap-3">
                  <span className={PUBLIC_FOLIO}>01</span>
                  <h2 className={`${PUBLIC_SECTION_TITLE} flex items-center gap-2.5`}>
                    <Users size={19} weight="regular" className="text-accent-bright shrink-0" />
                    <span>Squad Roster</span>
                  </h2>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="font-mono text-xs tabular-nums text-muted">
                    {teamPlayers.length} {teamPlayers.length === 1 ? 'player' : 'players'}
                  </span>
                  {!ownerOverview && (
                    <button
                      type="button"
                      onClick={() => void handleSharePublicSquad()}
                      disabled={isSharingPublic}
                      className={`${PUBLIC_BTN_PRIMARY} px-4 py-2 text-xs whitespace-nowrap shrink-0`}
                    >
                      {isSharingPublic ? (
                        <CircleNotch
                          size={14}
                          weight="regular"
                          className="animate-spin motion-reduce:animate-none"
                        />
                      ) : (
                        <ShareNetwork size={14} weight="regular" />
                      )}
                      <span>Share squad</span>
                    </button>
                  )}
                </div>
              </div>

              {teamPlayers.length === 0 ? (
                <EmptyState
                  icon={Users}
                  statusLabel="AWAITING LOT"
                  title="No Players Drafted"
                  description="No players have been drafted into this team roster yet."
                />
              ) : (
                <div className="space-y-9">
                  {(() => {
                    const orderedRoleKeys = [
                      ...sportRoles,
                      ...Array.from(
                        new Set(
                          teamPlayers
                            .map((p) => p.playing_role)
                            .filter(
                              (r) =>
                                !sportRoles.some(
                                  (sr) => sr.toLowerCase() === r.toLowerCase()
                                )
                            )
                        )
                      )
                    ]

                    // Group by primary playing_role only so multi-role players are not duplicated across sections
                    const groups = orderedRoleKeys
                      .map((role) => ({
                        role,
                        players: teamPlayers.filter(
                          (p) => p.playing_role.toLowerCase() === role.toLowerCase()
                        )
                      }))
                      .filter((g) => g.players.length > 0)

                    return groups.map((group, groupIndex) => (
                      <div key={group.role} className="space-y-4">
                        <div className="flex items-baseline justify-between gap-3 pb-2.5 border-b border-border">
                          <div className="flex items-baseline gap-2.5">
                            <span className={PUBLIC_FOLIO}>
                              {String(groupIndex + 1).padStart(2, '0')}
                            </span>
                            <h3 className="font-syne font-bold text-base sm:text-lg text-text tracking-tight">
                              {group.role}
                            </h3>
                          </div>
                          <span className="font-mono text-xs tabular-nums text-muted">
                            {group.players.length}{' '}
                            {group.players.length === 1 ? 'player' : 'players'}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {group.players.map((p) => {
                            const athleteSports = p.athlete_id
                              ? sportsByAthleteId.get(p.athlete_id)
                              : undefined
                            const otherSports = athleteSports
                              ? athleteSports.filter((sp) => sp !== p.sport)
                              : []

                            return (
                              <RosterPlayerCard
                                key={p.id}
                                player={{
                                  id: p.id,
                                  player_code: p.player_code,
                                  athlete_code: p.athlete_code,
                                  name: p.name,
                                  sport: p.sport,
                                  playing_role: p.playing_role,
                                  playing_role_2: p.playing_role_2,
                                  academic_year: p.academic_year,
                                  season_id: p.season_id,
                                  photo_url: p.photo_url,
                                  photo_thumb_url: p.photo_thumb_url,
                                  purchase_price: p.purchase_price,
                                  base_points: p.base_points
                                }}
                                team={team}
                                otherSports={otherSports}
                              />
                            )
                          })}
                        </div>
                      </div>
                    ))
                  })()}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  )
}
