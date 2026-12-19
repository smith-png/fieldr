import { logError } from '../../lib/logger'
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowCounterClockwise,
  ArrowRight,
  CheckCircle,
  Coins,
  Gavel,
  Prohibit,
  ShieldCheck,
  Trash,
  User
} from '@phosphor-icons/react'
import type {
  AuctionBid,
  AuctionSale,
  AuctionSettings,
  Player,
  ProjectorState,
  Season,
  Sport,
  Team
} from '../../types'
import {
  type AuctionQueueEntry,
  auctionBackToIdle,
  auctionBringToStage,
  auctionClearBid,
  auctionMarkUnsold,
  auctionPlaceBid,
  auctionSecure,
  auctionUndoLastSale,
  formatAthleteCode,
  getAuctionBidsForPlayer,
  getAuctionQueue,
  getAuctionSettings,
  getDefaultAuctionSettings,
  getPlayers,
  getProjectorState,
  getRecentAuctionSales,
  getTeams,
  queueAddByCodes,
  queueAddPlayer,
  queueClear,
  queueMove,
  queueRemove,
  undoLastBid
} from '../../lib/data'
import { useAdminRealtimeTopics } from '../../hooks/useAdminRealtime'
import { getAcademicYearLabel } from '../../lib/academicYears'
import { getErrorMessage } from '../../lib/errors'
import { formatPlayingRoles, getValidTeamColor } from '../../lib/utils'
import { useToast } from '../../lib/ToastContext'
import { Button, Dialog, EmptyState } from '../../components/ui'
import { FitText } from '../../components/ui/FitText'
import { AnimatedNumber } from '../../components/AnimatedNumber'
import { SwapText } from '../../components/SwapText'
import {
  ADMIN_CARD,
  ADMIN_INPUT,
  ADMIN_PILL_BAR,
  ADMIN_PILL_BAR_OUTER
} from '../../components/admin/adminStyles'
import { SquadAlertsTable } from '../../components/admin/SquadAlertsTable'
import { QueueTable, type QueueTab } from '../../components/admin/auction/QueueTable'
import { QueueProposalBanner } from '../../components/admin/auction/QueueProposalBanner'
import { BidHistoryTable } from '../../components/admin/auction/BidHistoryTable'
import { RecentSalesTable } from '../../components/admin/auction/RecentSalesTable'

interface AdminAuctionProps {
  activeSeason: Season | null
  sports: Sport[]
  players: Player[]
  teams: Team[]
  projectorState: ProjectorState
  onRefresh: () => Promise<void>
}

const RECENT_SALES_LIMIT = 2

export const AdminAuction: React.FC<AdminAuctionProps> = ({
  activeSeason,
  sports,
  players: initialPlayers,
  teams: initialTeams,
  projectorState: initialProjectorState,
  onRefresh
}) => {
  const { success, error } = useToast()

  // Live synced state for the active season
  const [players, setPlayers] = useState<Player[]>(initialPlayers)
  const [teams, setTeams] = useState<Team[]>(initialTeams)
  const [projectorState, setProjectorState] = useState<ProjectorState>(initialProjectorState)
  const projectorStateRef = useRef<ProjectorState>(projectorState)
  useEffect(() => {
    projectorStateRef.current = projectorState
  }, [projectorState])
  const [auctionSettings, setAuctionSettings] = useState<AuctionSettings>(() =>
    getDefaultAuctionSettings(activeSeason?.id || '')
  )
  const [playerBids, setPlayerBids] = useState<AuctionBid[]>([])
  const [recentSales, setRecentSales] = useState<AuctionSale[]>([])

  // Selected sport tab (case-insensitive match with sports table)
  const [selectedSportName, setSelectedSportName] = useState<string>(() => {
    return sports[0]?.name || 'Cricket'
  })

  // Queue state & controls
  const [queueEntries, setQueueEntries] = useState<AuctionQueueEntry[]>([])
  const [queueTab, setQueueTab] = useState<QueueTab>('queue')
  const [addPlayerSearch, setAddPlayerSearch] = useState<string>('')
  const [bulkCodesInput, setBulkCodesInput] = useState<string>('')
  const [bulkResultMessage, setBulkResultMessage] = useState<string | null>(null)
  const [unsoldSearch, setUnsoldSearch] = useState<string>('')
  const queueListRef = useRef<HTMLDivElement | null>(null)
  const queueScrollTopRef = useRef<number>(0)

  // Bid input field
  const [bidAmountInput, setBidAmountInput] = useState<string>('')

  // Two-tap undo last bid confirmation state (3s window)
  const [isConfirmingUndoBid, setIsConfirmingUndoBid] = useState<boolean>(false)
  const undoBidConfirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const resetUndoBidConfirm = useCallback(() => {
    if (undoBidConfirmTimerRef.current) {
      clearTimeout(undoBidConfirmTimerRef.current)
      undoBidConfirmTimerRef.current = null
    }
    setIsConfirmingUndoBid(false)
  }, [])

  // Pending state + synchronous mutex to prevent double taps
  const [isPending, setIsPending] = useState<boolean>(false)
  const actionInFlightRef = useRef<boolean>(false)

  // Confirmation dialogs
  const [isSecureConfirmOpen, setIsSecureConfirmOpen] = useState<boolean>(false)
  const [isUnsoldConfirmOpen, setIsUnsoldConfirmOpen] = useState<boolean>(false)
  const [isUndoSaleConfirmOpen, setIsUndoSaleConfirmOpen] = useState<boolean>(false)
  const [isClearQueueConfirmOpen, setIsClearQueueConfirmOpen] = useState<boolean>(false)
  const [pendingReplacePlayer, setPendingReplacePlayer] = useState<Player | null>(null)

  // Keep props synced if parent refreshes
  useEffect(() => {
    setPlayers(initialPlayers)
  }, [initialPlayers])

  useEffect(() => {
    setTeams(initialTeams)
  }, [initialTeams])

  useEffect(() => {
    setProjectorState(initialProjectorState)
  }, [initialProjectorState])

  // Ensure selectedSportName is valid when sports list loads
  useEffect(() => {
    if (Array.isArray(sports) && sports.length > 0) {
      const exists = sports.some(
        (s) => (s?.name || '').toLowerCase() === (selectedSportName || '').toLowerCase()
      )
      if (!exists && sports[0]?.name) {
        setSelectedSportName(sports[0].name)
      }
    }
  }, [sports, selectedSportName])

  const latestFetchReqIdRef = useRef(0)
  const isMountedRef = useRef(true)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      if (undoBidConfirmTimerRef.current) {
        clearTimeout(undoBidConfirmTimerRef.current)
        undoBidConfirmTimerRef.current = null
      }
    }
  }, [])

  // Fetch all auction data for the current season (silent background refresh, guarded against out-of-order responses)
  const fetchLiveAuctionState = useCallback(async () => {
    if (!activeSeason?.id) return
    const reqId = ++latestFetchReqIdRef.current
    try {
      const [freshState, freshPlayers, freshTeams, freshSettings, freshSales, freshQueue] =
        await Promise.all([
          getProjectorState(activeSeason.id),
          getPlayers(activeSeason.id),
          getTeams(activeSeason.id),
          getAuctionSettings(activeSeason.id),
          getRecentAuctionSales(activeSeason.id, RECENT_SALES_LIMIT),
          getAuctionQueue(activeSeason.id).catch((err) => {
            logError('Failed to fetch auction queue:', err)
            return [] as AuctionQueueEntry[]
          })
        ])
      if (!isMountedRef.current || reqId !== latestFetchReqIdRef.current) return

      const bids = freshState.player_id
        ? await getAuctionBidsForPlayer(freshState.player_id)
        : []
      if (!isMountedRef.current || reqId !== latestFetchReqIdRef.current) return

      setProjectorState(freshState)
      setPlayers(freshPlayers)
      setTeams(freshTeams)
      setAuctionSettings(freshSettings)
      setRecentSales(freshSales)
      setQueueEntries(freshQueue)
      setPlayerBids(bids)
    } catch (err) {
      if (isMountedRef.current && reqId === latestFetchReqIdRef.current) {
        logError(
          'Failed to refresh live auction state:',
          err instanceof Error ? err.message : err,
          err
        )
      }
    }
  }, [activeSeason?.id])

  // Light refresh after a bid or a cleared bid: only the stage state and the bid list
  // change, so skip the full players/teams/transactions reload. Falls back to the
  // full refresh if the stage moved to another player/mode or the quick fetch fails.
  const stageReqIdRef = useRef(0)
  const refreshStageAfterBid = useCallback(async () => {
    if (!activeSeason?.id) return
    const reqId = ++stageReqIdRef.current
    const knownPlayerId = projectorStateRef.current?.player_id || null
    const knownMode = projectorStateRef.current?.mode || null
    try {
      const [freshState, bids] = await Promise.all([
        getProjectorState(activeSeason.id),
        knownPlayerId ? getAuctionBidsForPlayer(knownPlayerId) : Promise.resolve([] as AuctionBid[])
      ])
      if (!isMountedRef.current || reqId !== stageReqIdRef.current) return
      if (
        (freshState?.player_id || null) !== knownPlayerId ||
        (freshState?.mode || null) !== knownMode
      ) {
        await fetchLiveAuctionState()
        return
      }
      const current = projectorStateRef.current
      if (current?.updated_at && freshState?.updated_at && freshState.updated_at < current.updated_at) {
        return
      }
      if (freshState) setProjectorState(freshState)
      setPlayerBids(Array.isArray(bids) ? bids : [])
    } catch {
      await fetchLiveAuctionState()
    }
  }, [activeSeason?.id, fetchLiveAuctionState])

  // Targeted debounced refetches for shared admin realtime topics
  const refreshQueueOnly = useCallback(async () => {
    if (!activeSeason?.id) return
    try {
      const freshQueue = await getAuctionQueue(activeSeason.id)
      if (isMountedRef.current) setQueueEntries(freshQueue)
    } catch {
      // Keep current queue on transient error
    }
  }, [activeSeason?.id])

  const refreshSettingsOnly = useCallback(async () => {
    if (!activeSeason?.id) return
    try {
      const freshSettings = await getAuctionSettings(activeSeason.id)
      if (isMountedRef.current) setAuctionSettings(freshSettings)
    } catch {
      // Keep current settings on transient error
    }
  }, [activeSeason?.id])

  const rosterPursesReqIdRef = useRef(0)
  const rosterPursesTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const refreshRosterAndPursesOnly = useCallback(async () => {
    if (!activeSeason?.id) return
    const reqId = ++rosterPursesReqIdRef.current
    try {
      const [freshPlayers, freshTeams, freshSales] = await Promise.all([
        getPlayers(activeSeason.id),
        getTeams(activeSeason.id),
        getRecentAuctionSales(activeSeason.id, RECENT_SALES_LIMIT)
      ])
      if (!isMountedRef.current || reqId !== rosterPursesReqIdRef.current) return
      setPlayers(freshPlayers)
      setTeams(freshTeams)
      setRecentSales(freshSales)
    } catch {
      // Keep current state on transient error
    }
  }, [activeSeason?.id])

  const scheduleRosterAndPursesRefresh = useCallback(() => {
    if (rosterPursesTimerRef.current) {
      clearTimeout(rosterPursesTimerRef.current)
    }
    rosterPursesTimerRef.current = setTimeout(() => {
      rosterPursesTimerRef.current = null
      void refreshRosterAndPursesOnly()
    }, 150)
  }, [refreshRosterAndPursesOnly])

  useEffect(() => {
    rosterPursesReqIdRef.current += 1
    if (rosterPursesTimerRef.current) {
      clearTimeout(rosterPursesTimerRef.current)
      rosterPursesTimerRef.current = null
    }
    return () => {
      rosterPursesReqIdRef.current += 1
      if (rosterPursesTimerRef.current) {
        clearTimeout(rosterPursesTimerRef.current)
        rosterPursesTimerRef.current = null
      }
    }
  }, [activeSeason?.id])

  // Initial load on season change
  useEffect(() => {
    if (!activeSeason?.id) return
    void fetchLiveAuctionState()
  }, [activeSeason?.id, fetchLiveAuctionState])

  // Subscribe to the single shared admin realtime hub (debounced ~300ms per topic)
  useAdminRealtimeTopics(
    ['projector_state'],
    () => {
      void refreshStageAfterBid()
    },
    Boolean(activeSeason?.id)
  )
  useAdminRealtimeTopics(
    ['players', 'teams', 'purse_transactions'],
    () => {
      scheduleRosterAndPursesRefresh()
    },
    Boolean(activeSeason?.id)
  )
  useAdminRealtimeTopics(
    ['auction_queue'],
    () => {
      void refreshQueueOnly()
    },
    Boolean(activeSeason?.id)
  )
  useAdminRealtimeTopics(
    ['auction_settings'],
    () => {
      void refreshSettingsOnly()
    },
    Boolean(activeSeason?.id)
  )

  // Resolve stage player and leading team
  const stagePlayerId = projectorState?.player_id || projectorState?.sale_player_id || null
  const stagePlayer = useMemo(
    () => (stagePlayerId ? (Array.isArray(players) ? players : []).find((p) => p.id === stagePlayerId) || null : null),
    [players, stagePlayerId]
  )

  const leadingTeamId =
    projectorState?.mode === 'sold'
      ? projectorState?.sale_team_id || projectorState?.team_id || stagePlayer?.team_id || null
      : projectorState?.team_id || null

  const leadingTeam = useMemo(
    () => (leadingTeamId ? (Array.isArray(teams) ? teams : []).find((t) => t.id === leadingTeamId) || null : null),
    [teams, leadingTeamId]
  )

  // Automatically switch sport tab when a new player is brought to stage
  const prevStagePlayerIdRef = useRef<string | null>(null)
  useEffect(() => {
    if (stagePlayer && stagePlayer.id !== prevStagePlayerIdRef.current) {
      prevStagePlayerIdRef.current = stagePlayer.id
      const matchingSport = sports.find(
        (s) =>
          s.name.toLowerCase() === stagePlayer.sport.toLowerCase() ||
          s.id.toLowerCase() === stagePlayer.sport.toLowerCase()
      )
      if (matchingSport) {
        setSelectedSportName(matchingSport.name)
      }
    } else if (!stagePlayer) {
      prevStagePlayerIdRef.current = null
    }
  }, [stagePlayer, sports])

  // Smallest increment from auction_settings (default 5)
  const smallestIncrement = useMemo(() => {
    if (!auctionSettings.bid_increments || auctionSettings.bid_increments.length === 0) {
      return 5
    }
    return Math.min(...auctionSettings.bid_increments)
  }, [auctionSettings.bid_increments])

  // Suggested next bid:
  // Opening bid = base points when there is no leading team, otherwise current bid + smallest increment
  const suggestedNextBid = useMemo(() => {
    if (!stagePlayer) return 0
    if (!projectorState.team_id) {
      return Number(stagePlayer.base_points || 0)
    }
    const current = Number(projectorState.current_bid ?? stagePlayer.base_points ?? 0)
    return current + smallestIncrement
  }, [stagePlayer, projectorState.team_id, projectorState.current_bid, smallestIncrement])

  // Pre-fill amount field whenever stage player, leading team, or current bid changes
  useEffect(() => {
    if (stagePlayer?.id) {
      setBidAmountInput(String(suggestedNextBid))
    } else {
      setBidAmountInput('')
    }
  }, [
    stagePlayer?.id,
    stagePlayer?.base_points,
    projectorState.team_id,
    projectorState.current_bid,
    suggestedNextBid
  ])

  // Reset two-tap undo confirmation whenever stage player, mode, leading team, or bid changes
  useEffect(() => {
    resetUndoBidConfirm()
  }, [
    stagePlayer?.id,
    projectorState.mode,
    projectorState.team_id,
    projectorState.current_bid,
    resetUndoBidConfirm
  ])

  // Players for the selected sport (case-insensitive match)
  const sportPlayers = useMemo(() => {
    const target = selectedSportName.toLowerCase()
    const matchedSportObj = sports.find(
      (s) => s.name.toLowerCase() === target || s.id.toLowerCase() === target
    )
    const targetId = matchedSportObj?.id.toLowerCase() || target

    return players.filter((p) => {
      const ps = p.sport.toLowerCase()
      return ps === target || ps === targetId
    })
  }, [players, selectedSportName, sports])

  // Queued players for the active season and selected sport, ordered by sort_order
  const queuedPlayersForSport = useMemo(() => {
    const target = selectedSportName.toLowerCase()
    const matchedSportObj = sports.find(
      (s) => s.name.toLowerCase() === target || s.id.toLowerCase() === target
    )
    const targetId = matchedSportObj?.id.toLowerCase() || target
    const playerById = new Map<string, Player>()
    for (const p of players) {
      playerById.set(p.id, p)
    }

    return queueEntries
      .filter((entry) => {
        if (activeSeason?.id && entry.season_id && entry.season_id !== activeSeason.id) {
          return false
        }
        const entrySport = (entry.sport || entry.player?.sport || '').toLowerCase()
        return entrySport === target || entrySport === targetId
      })
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((entry) => {
        const enriched = playerById.get(entry.player_id)
        if (enriched && entry.player) {
          return {
            ...entry.player,
            ...enriched
          }
        }
        return enriched || entry.player
      })
      .filter((p): p is Player => Boolean(p))
  }, [queueEntries, activeSeason?.id, selectedSportName, sports, players])

  const queuedPlayerIds = useMemo(
    () => new Set(queuedPlayersForSport.map((p) => p.id)),
    [queuedPlayersForSport]
  )

  // Matching players for the "Add player" search box (same season & sport, available or unsold, not already queued)
  const matchingAddablePlayers = useMemo(() => {
    const q = addPlayerSearch.trim().toLowerCase().replace(/^#/, '')
    if (!q) return []

    return sportPlayers
      .filter((p) => {
        if (p.status !== 'available' && p.status !== 'unsold') return false
        if (queuedPlayerIds.has(p.id)) return false
        const formattedCode = formatAthleteCode(p.player_code || p.athlete_code).toLowerCase()
        const rawCode = String(p.player_code || '').toLowerCase()
        return (
          p.name.toLowerCase().includes(q) ||
          formattedCode.includes(q) ||
          rawCode.includes(q)
        )
      })
      .slice(0, 8)
  }, [addPlayerSearch, sportPlayers, queuedPlayerIds])

  const queueUnsoldPlayers = useMemo(
    () =>
      sportPlayers
        .filter((p) => p.status === 'unsold')
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })),
    [sportPlayers]
  )

  const displayedQueuePlayers = useMemo(() => {
    if (queueTab === 'queue') {
      return queuedPlayersForSport
    }
    const q = unsoldSearch.trim().toLowerCase().replace(/^#/, '')
    if (!q) return queueUnsoldPlayers

    return queueUnsoldPlayers.filter((p) => {
      const code = formatAthleteCode(p.athlete_code || p.player_code).toLowerCase()
      const rawCode = String(p.player_code || '').toLowerCase()
      return (
        p.name.toLowerCase().includes(q) ||
        code.includes(q) ||
        rawCode.includes(q) ||
        p.playing_role.toLowerCase().includes(q) ||
        (p.playing_role_2 ? p.playing_role_2.toLowerCase().includes(q) : false)
      )
    })
  }, [queueTab, queuedPlayersForSport, queueUnsoldPlayers, unsoldSearch])

  // Preserve Queue list scroll position across stage updates and realtime refreshes
  useLayoutEffect(() => {
    const el = queueListRef.current
    if (!el) return
    if (Math.abs(el.scrollTop - queueScrollTopRef.current) > 1) {
      el.scrollTop = queueScrollTopRef.current
    }
  }, [displayedQueuePlayers, stagePlayerId, projectorState])

  // Teams for the selected sport (or stage player's sport if a player is on stage)
  const activeSportForTeams = stagePlayer ? stagePlayer.sport : selectedSportName
  const sportTeams = useMemo(() => {
    const target = activeSportForTeams.toLowerCase()
    const matchedSportObj = sports.find(
      (s) => s.name.toLowerCase() === target || s.id.toLowerCase() === target
    )
    const targetId = matchedSportObj?.id.toLowerCase() || target

    return teams.filter((t) => {
      const ts = t.sport.toLowerCase()
      return ts === target || ts === targetId
    })
  }, [teams, activeSportForTeams, sports])

  // Squad count per team
  const squadCountsByTeam = useMemo(() => {
    const map: Record<string, number> = {}
    for (const p of players) {
      if (p.status === 'sold' && p.team_id) {
        map[p.team_id] = (map[p.team_id] || 0) + 1
      }
    }
    return map
  }, [players])

  const parsedBidAmount = Number(bidAmountInput)
  const isBidAmountValid = !isNaN(parsedBidAmount) && parsedBidAmount > 0

  const handleActionFailure = async (err: unknown, fallbackMessage: string) => {
    const message = getErrorMessage(err, fallbackMessage)
    resetUndoBidConfirm()
    if (/^stale\b/i.test(message.trim())) {
      setIsSecureConfirmOpen(false)
      setIsUnsoldConfirmOpen(false)
      setIsUndoSaleConfirmOpen(false)
      setIsClearQueueConfirmOpen(false)
      setPendingReplacePlayer(null)
      error('Another admin changed the stage. Check the screen and try again.')
      await Promise.all([fetchLiveAuctionState(), onRefresh()])
      return
    }
    error(message)
  }

  const hasActiveStageBid =
    projectorState.mode === 'auction' &&
    Boolean(stagePlayer) &&
    Boolean(projectorState.team_id)

  // Handlers for all auction actions (synchronous ref lock + disabled button state)
  const executeBringToStage = async (player: Player) => {
    if (actionInFlightRef.current || isPending) return
    actionInFlightRef.current = true
    setIsPending(true)
    try {
      await auctionBringToStage(player.id)
      setPendingReplacePlayer(null)
      await fetchLiveAuctionState()
      success(`${player.name} brought to stage`)
    } catch (err: unknown) {
      await handleActionFailure(err, 'Failed to bring player to stage')
    } finally {
      actionInFlightRef.current = false
      setIsPending(false)
    }
  }

  const handleBringToStage = (player: Player) => {
    if (actionInFlightRef.current || isPending) return
    if (hasActiveStageBid && stagePlayer?.id !== player.id) {
      setPendingReplacePlayer(player)
      return
    }
    void executeBringToStage(player)
  }

  const handleAddIncrement = (inc: number) => {
    const currentVal = Number(bidAmountInput)
    const baseVal = isNaN(currentVal) ? suggestedNextBid : currentVal
    setBidAmountInput(String(baseVal + inc))
  }

  const handlePlaceBid = async (team: Team) => {
    if (actionInFlightRef.current || isPending) return
    if (!isBidAmountValid) {
      error('Please enter a valid bid amount')
      return
    }
    const expectedPlayerId = stagePlayer?.id ?? projectorState.player_id ?? null
    actionInFlightRef.current = true
    setIsPending(true)
    try {
      await auctionPlaceBid(team.id, parsedBidAmount, expectedPlayerId)
      await refreshStageAfterBid()
      scheduleRosterAndPursesRefresh()
      success(`Bid placed: ${team.short_code} at ${parsedBidAmount.toLocaleString()} PTS`)
    } catch (err: unknown) {
      await handleActionFailure(err, 'Failed to place bid')
    } finally {
      actionInFlightRef.current = false
      setIsPending(false)
    }
  }

  const handleClearBid = async () => {
    if (!activeSeason || actionInFlightRef.current || isPending) return
    const expectedPlayerId = stagePlayer?.id ?? projectorState.player_id ?? null
    const expectedBid =
      projectorState.current_bid != null ? Number(projectorState.current_bid) : null
    actionInFlightRef.current = true
    setIsPending(true)
    try {
      await auctionClearBid(activeSeason.id, expectedPlayerId, expectedBid)
      await refreshStageAfterBid()
      scheduleRosterAndPursesRefresh()
      success('Current bid cleared')
    } catch (err: unknown) {
      await handleActionFailure(err, 'Failed to clear bid')
    } finally {
      actionInFlightRef.current = false
      setIsPending(false)
    }
  }

  const handleUndoLastBidClick = async () => {
    if (!activeSeason || actionInFlightRef.current || isPending) return
    if (projectorState.mode !== 'auction' || !stagePlayer || !projectorState.team_id) return

    if (!isConfirmingUndoBid) {
      setIsConfirmingUndoBid(true)
      if (undoBidConfirmTimerRef.current) {
        clearTimeout(undoBidConfirmTimerRef.current)
      }
      undoBidConfirmTimerRef.current = setTimeout(() => {
        undoBidConfirmTimerRef.current = null
        setIsConfirmingUndoBid(false)
      }, 3000)
      return
    }

    resetUndoBidConfirm()
    const expectedPlayerId = stagePlayer.id ?? projectorState.player_id ?? null
    const expectedBid =
      projectorState.current_bid != null ? Number(projectorState.current_bid) : null
    actionInFlightRef.current = true
    setIsPending(true)
    try {
      await undoLastBid(activeSeason.id, expectedPlayerId, expectedBid)
      await refreshStageAfterBid()
      scheduleRosterAndPursesRefresh()
      success('Last bid undone')
    } catch (err: unknown) {
      await handleActionFailure(err, 'Failed to undo last bid')
    } finally {
      actionInFlightRef.current = false
      setIsPending(false)
    }
  }

  const handleConfirmSecure = async () => {
    if (!activeSeason || actionInFlightRef.current || isPending) return
    const expectedPlayerId = stagePlayer?.id ?? projectorState.player_id ?? null
    const expectedBid =
      projectorState.current_bid != null ? Number(projectorState.current_bid) : null
    actionInFlightRef.current = true
    setIsPending(true)
    try {
      await auctionSecure(activeSeason.id, expectedPlayerId, expectedBid)
      setIsSecureConfirmOpen(false)
      await fetchLiveAuctionState()
      success(
        stagePlayer && leadingTeam
          ? `Secured ${stagePlayer.name} for ${leadingTeam.name}`
          : 'Player sale secured'
      )
    } catch (err: unknown) {
      await handleActionFailure(err, 'Failed to secure sale')
    } finally {
      actionInFlightRef.current = false
      setIsPending(false)
    }
  }

  const handleConfirmMarkUnsold = async () => {
    if (!activeSeason || actionInFlightRef.current || isPending) return
    const expectedPlayerId = stagePlayer?.id ?? projectorState.player_id ?? null
    const expectedBid =
      projectorState.current_bid != null ? Number(projectorState.current_bid) : null
    actionInFlightRef.current = true
    setIsPending(true)
    try {
      await auctionMarkUnsold(activeSeason.id, expectedPlayerId, expectedBid)
      setIsUnsoldConfirmOpen(false)
      await fetchLiveAuctionState()
      success(stagePlayer ? `Marked ${stagePlayer.name} as unsold` : 'Player marked unsold')
    } catch (err: unknown) {
      await handleActionFailure(err, 'Failed to mark player unsold')
    } finally {
      actionInFlightRef.current = false
      setIsPending(false)
    }
  }

  const handleBackToIdle = async () => {
    if (!activeSeason || actionInFlightRef.current || isPending) return
    actionInFlightRef.current = true
    setIsPending(true)
    try {
      await auctionBackToIdle(activeSeason.id)
      await Promise.all([fetchLiveAuctionState(), onRefresh()])
      success('Stage reset to idle')
    } catch (err: unknown) {
      await handleActionFailure(err, 'Failed to reset stage to idle')
    } finally {
      actionInFlightRef.current = false
      setIsPending(false)
    }
  }

  const handleConfirmUndoLastSale = async () => {
    if (!activeSeason || actionInFlightRef.current || isPending) return
    actionInFlightRef.current = true
    setIsPending(true)
    try {
      await auctionUndoLastSale(activeSeason.id)
      setIsUndoSaleConfirmOpen(false)
      await fetchLiveAuctionState()
      success('Last sale reversed')
    } catch (err: unknown) {
      await handleActionFailure(err, 'Failed to undo last sale')
    } finally {
      actionInFlightRef.current = false
      setIsPending(false)
    }
  }

  // Queue RPC handlers
  const handleQueueAddSinglePlayer = async (player: Player) => {
    if (actionInFlightRef.current || isPending) return
    actionInFlightRef.current = true
    setIsPending(true)
    try {
      await queueAddPlayer(player.id)
      setAddPlayerSearch('')
      await refreshQueueOnly()
      scheduleRosterAndPursesRefresh()
      success(`Added ${player.name} to queue`)
    } catch (err: unknown) {
      await handleActionFailure(err, 'Failed to add player to queue')
    } finally {
      actionInFlightRef.current = false
      setIsPending(false)
    }
  }

  const handleQueueBulkAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeSeason || actionInFlightRef.current || isPending) return

    const codes = bulkCodesInput
      .split(',')
      .map((s) => s.trim().replace(/^#/, ''))
      .filter(Boolean)

    if (codes.length === 0) return

    // Pre-compute client-side classification in case the RPC returns only a count or minimal payload
    const preNotFound: string[] = []
    const preAlreadyQueued: string[] = []
    const preNotAvailable: string[] = []
    let preAdded = 0
    const seenInBatch = new Set<string>()

    for (const rawCode of codes) {
      const normCode = rawCode.toLowerCase()
      const matched = sportPlayers.find(
        (p) =>
          (p.player_code || '').toLowerCase() === normCode ||
          formatAthleteCode(p.player_code || p.athlete_code).toLowerCase() === normCode
      )
      if (!matched) {
        preNotFound.push(rawCode)
      } else if (queuedPlayerIds.has(matched.id) || seenInBatch.has(matched.id)) {
        preAlreadyQueued.push(rawCode)
      } else if (matched.status !== 'available' && matched.status !== 'unsold') {
        preNotAvailable.push(rawCode)
      } else {
        seenInBatch.add(matched.id)
        preAdded++
      }
    }

    actionInFlightRef.current = true
    setIsPending(true)
    try {
      const res = await queueAddByCodes(activeSeason.id, selectedSportName, codes)
      await refreshQueueOnly()
      scheduleRosterAndPursesRefresh()

      const hasDetailedRpcBreakdown =
        res.notFound.length > 0 ||
        res.alreadyQueued.length > 0 ||
        res.notAvailable.length > 0 ||
        res.addedCount > 0

      const finalAdded = hasDetailedRpcBreakdown ? res.addedCount : preAdded
      const finalNotFound =
        res.notFound.length > 0 || hasDetailedRpcBreakdown ? res.notFound : preNotFound
      const finalAlreadyQueued =
        res.alreadyQueued.length > 0 || hasDetailedRpcBreakdown
          ? res.alreadyQueued
          : preAlreadyQueued
      const finalNotAvailable =
        res.notAvailable.length > 0 || hasDetailedRpcBreakdown
          ? res.notAvailable
          : preNotAvailable

      const parts: string[] = []
      if (
        finalAdded > 0 ||
        (finalNotFound.length === 0 &&
          finalAlreadyQueued.length === 0 &&
          finalNotAvailable.length === 0)
      ) {
        parts.push(`${finalAdded} added.`)
      }
      if (finalNotFound.length > 0) {
        parts.push(`Not found: ${finalNotFound.join(', ')}.`)
      }
      if (finalAlreadyQueued.length > 0) {
        parts.push(`Already queued: ${finalAlreadyQueued.join(', ')}.`)
      }
      if (finalNotAvailable.length > 0) {
        parts.push(`Not available: ${finalNotAvailable.join(', ')}.`)
      }

      const summary = parts.join(' ')
      setBulkResultMessage(summary)
      if (finalAdded > 0) {
        setBulkCodesInput('')
        success(summary)
      } else {
        error(summary)
      }
    } catch (err: unknown) {
      await handleActionFailure(err, 'Failed to bulk add players to queue')
    } finally {
      actionInFlightRef.current = false
      setIsPending(false)
    }
  }

  const handleQueueRemovePlayer = async (playerId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    if (actionInFlightRef.current || isPending) return
    actionInFlightRef.current = true
    setIsPending(true)
    try {
      await queueRemove(playerId)
      await refreshQueueOnly()
      scheduleRosterAndPursesRefresh()
    } catch (err: unknown) {
      await handleActionFailure(err, 'Failed to remove player from queue')
    } finally {
      actionInFlightRef.current = false
      setIsPending(false)
    }
  }

  const handleQueueMovePlayer = async (
    playerId: string,
    direction: 'up' | 'down',
    e: React.MouseEvent
  ) => {
    e.stopPropagation()
    if (actionInFlightRef.current || isPending) return
    actionInFlightRef.current = true
    setIsPending(true)
    try {
      await queueMove(playerId, direction)
      await refreshQueueOnly()
      scheduleRosterAndPursesRefresh()
    } catch (err: unknown) {
      await handleActionFailure(err, 'Failed to reorder queue')
    } finally {
      actionInFlightRef.current = false
      setIsPending(false)
    }
  }

  const handleConfirmClearQueue = async () => {
    if (!activeSeason || actionInFlightRef.current || isPending) return
    actionInFlightRef.current = true
    setIsPending(true)
    try {
      await queueClear(activeSeason.id, selectedSportName)
      setIsClearQueueConfirmOpen(false)
      await refreshQueueOnly()
      scheduleRosterAndPursesRefresh()
      success(`Cleared ${selectedSportName} queue`)
    } catch (err: unknown) {
      await handleActionFailure(err, 'Failed to clear queue')
    } finally {
      actionInFlightRef.current = false
      setIsPending(false)
    }
  }

  if (!activeSeason) {
    return (
      <EmptyState
        icon={Gavel}
        title="No Active Season Selected"
        description="Select or activate a tournament season in the Seasons tab to run the live auction."
      />
    )
  }

  const effectiveMode = projectorState.mode
  const isAuctionActive = effectiveMode === 'auction' && !!stagePlayer
  const isSoldState = effectiveMode === 'sold' && !!stagePlayer
  const isUnsoldState = effectiveMode === 'unsold' && !!stagePlayer
  const isIdleState =
    effectiveMode === 'idle' || (!isAuctionActive && !isSoldState && !isUnsoldState)

  const displayedPrice =
    effectiveMode === 'sold'
      ? Number(
          projectorState.sale_price ??
            projectorState.current_bid ??
            stagePlayer?.purchase_price ??
            stagePlayer?.base_points ??
            0
        )
      : projectorState.team_id && projectorState.current_bid != null
      ? Number(projectorState.current_bid)
      : null

  const newestSale = recentSales[0] || null
  const newestSalePlayer = newestSale
    ? players.find((p) => p.id === newestSale.player_id)
    : null
  const newestSaleTeam = newestSale ? teams.find((t) => t.id === newestSale.team_id) : null

  const stageStatusLabel = isAuctionActive
    ? 'LIVE'
    : isSoldState
    ? 'SOLD'
    : isUnsoldState
    ? 'UNSOLD'
    : 'IDLE'

  const stageStatusText = isAuctionActive
    ? 'LIVE AUCTION'
    : isSoldState
    ? 'SOLD'
    : isUnsoldState
    ? 'UNSOLD'
    : 'IDLE'

  const leadingTeamColor = getValidTeamColor(leadingTeam?.color)

  const priceDisplayValue =
    displayedPrice !== null ? displayedPrice : stagePlayer ? stagePlayer.base_points : 0

  return (
    <div className="font-sans min-w-0">
      {/* Two zones on 768px+: Main zone (2/3) = Header, Stage, Squad Alerts, Bid History + Recent Sales;
          Right rail (1/3) = Queue, sticky.
          Below 768px: single column in order Header -> Stage -> Squad Alerts -> Queue -> Bid History -> Recent Sales. */}
      <div className="grid grid-cols-1 md:grid-cols-12 md:grid-rows-[auto_auto_auto_1fr] gap-6 items-start min-w-0">
        {/* 1. HEADER / SPORT BAR */}
        <header
          className={`${ADMIN_CARD} space-y-0! px-5! py-3.5! sm:px-6! md:py-0! md:col-start-1 md:col-span-8 md:row-start-1 h-auto md:h-[72px] pr-[72px] sm:pr-16 md:pr-6! flex flex-wrap md:flex-nowrap items-center justify-between gap-3`}
        >
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <h1 className="font-syne font-extrabold text-xl sm:text-2xl tracking-tight text-text whitespace-nowrap">
              Auction Room
            </h1>
            <span
              className={`inline-flex items-center h-6 px-2.5 rounded-full font-mono text-[11px] uppercase tracking-wider font-semibold shrink-0 ${
                isAuctionActive
                  ? 'bg-accent-bright/10 text-accent-bright'
                  : isSoldState
                  ? 'bg-points/15 text-points'
                  : isUnsoldState
                  ? 'bg-error/10 text-error'
                  : 'bg-surface-2 text-muted'
              }`}
            >
              {stageStatusLabel}
            </span>
          </div>

          <div className={`${ADMIN_PILL_BAR_OUTER} min-w-0`}>
            <div role="tablist" aria-label="Select Auction Sport" className={ADMIN_PILL_BAR}>
              {sports.map((sport) => {
                const isSelected =
                  sport.name.toLowerCase() === selectedSportName.toLowerCase() ||
                  sport.id.toLowerCase() === selectedSportName.toLowerCase()
                const availableCount = players.filter(
                  (p) =>
                    (p.sport.toLowerCase() === sport.name.toLowerCase() ||
                      p.sport.toLowerCase() === sport.id.toLowerCase()) &&
                    (p.status === 'available' || p.status === 'unsold')
                ).length

                return (
                  <button
                    key={sport.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setSelectedSportName(sport.name)}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-sans whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright ${
                      isSelected
                        ? 'bg-btn-bg text-btn-fg font-medium'
                        : 'text-muted hover:text-text font-normal'
                    }`}
                  >
                    <span>{sport.name}</span>
                    <span className="font-mono text-xs tabular-nums opacity-75">
                      {availableCount}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </header>

        {/* 2. ORIGINAL STAGE PANEL */}
        <section
          aria-label="Auction Stage"
          className="md:col-start-1 md:col-span-8 md:row-start-2 min-w-0 rounded-3xl bg-surface border border-border p-5 sm:p-6 xl:p-8 shadow-sm min-h-[540px] flex flex-col gap-7"
        >
          {/* Top Status Bar */}
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-border">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                aria-hidden="true"
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  isAuctionActive
                    ? 'bg-accent-bright'
                    : isSoldState
                    ? 'bg-points'
                    : isUnsoldState
                    ? 'bg-error'
                    : 'bg-muted'
                }`}
              />
              <span className="font-mono text-xs uppercase tracking-wider text-muted truncate">
                STAGE STATUS:{' '}
                <span
                  className={`font-semibold ${
                    isAuctionActive
                      ? 'text-accent-bright'
                      : isSoldState
                      ? 'text-points'
                      : isUnsoldState
                      ? 'text-error'
                      : 'text-text'
                  }`}
                >
                  {stageStatusText}
                </span>
              </span>
            </div>

            {!isIdleState && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => void handleBackToIdle()}
                className="h-8 px-3.5 rounded-full bg-transparent border border-border text-xs font-medium text-muted hover:text-text hover:bg-surface-2 transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer whitespace-nowrap shrink-0"
              >
                Back to idle
              </button>
            )}
          </div>

          {isIdleState || !stagePlayer ? (
            /* Idle State */
            <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-4">
              <div className="w-16 h-16 rounded-2xl bg-surface-2 border border-border flex items-center justify-center text-muted mb-5">
                <Gavel size={30} weight="duotone" />
              </div>
              <h2 className="font-syne font-extrabold text-xl sm:text-2xl text-text tracking-tight">
                No Player Currently on Stage
              </h2>
              <p className="text-sm text-muted mt-2 max-w-sm">
                Bring a player to stage from the queue.
              </p>
            </div>
          ) : (
            /* Active / Sold / Unsold Stage */
            <div className="flex-1 flex flex-col gap-6 min-w-0">
              {/* SOLD Banner */}
              {isSoldState && (
                <div className="rounded-2xl bg-points/12 border border-points/30 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle size={20} weight="fill" className="text-points shrink-0" />
                    <div className="min-w-0">
                      <span className="font-mono text-xs uppercase tracking-wider font-bold text-points mr-2">
                        SOLD
                      </span>
                      <span className="text-sm font-semibold text-text break-words">
                        Secured by {leadingTeam?.name || 'Team'}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-base text-points tabular-nums whitespace-nowrap">
                    {(displayedPrice ?? 0).toLocaleString()} PTS
                  </span>
                </div>
              )}

              {/* UNSOLD Banner */}
              {isUnsoldState && (
                <div className="rounded-2xl bg-error/10 border border-error/30 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Prohibit size={20} weight="bold" className="text-error shrink-0" />
                    <div className="min-w-0">
                      <span className="font-mono text-xs uppercase tracking-wider font-bold text-error mr-2">
                        UNSOLD
                      </span>
                      <span className="text-sm font-medium text-text break-words">
                        {stagePlayer.name} passed without a winning bid.
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Player Header + Highest Bid */}
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5 pb-6 border-b border-border min-w-0">
                <div className="flex items-start gap-4 min-w-0 flex-1">
                  <div className="w-20 h-24 sm:w-24 sm:h-28 rounded-2xl bg-bg border border-border overflow-hidden shrink-0 flex items-center justify-center">
                    {stagePlayer.photo_url || stagePlayer.photo_thumb_url ? (
                      <img
                        src={stagePlayer.photo_url || stagePlayer.photo_thumb_url}
                        alt={stagePlayer.name}
                        width={96}
                        height={112}
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <User size={34} className="text-muted" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted">
                      <span className="tabular-nums">
                        #{formatAthleteCode(stagePlayer.athlete_code || stagePlayer.player_code)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="uppercase">{stagePlayer.sport}</span>
                      <span aria-hidden="true">·</span>
                      <span>{getAcademicYearLabel(stagePlayer.academic_year)}</span>
                    </div>

                    <FitText
                      as="h2"
                      maxLines={2}
                      minFontPx={18}
                      stepPx={1}
                      className="w-full font-syne font-semibold text-2xl sm:text-3xl text-text tracking-tight leading-tight"
                    >
                      {stagePlayer.name}
                    </FitText>

                    <div className="flex flex-wrap items-center gap-2.5 text-sm text-muted pt-0.5 min-w-0">
                      {(() => {
                        const roleText = formatPlayingRoles(
                          stagePlayer.playing_role,
                          stagePlayer.playing_role_2
                        )
                        return (
                          <span title={roleText} className="truncate max-w-full">
                            {roleText}
                          </span>
                        )
                      })()}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-points tabular-nums">
                        Base <AnimatedNumber value={stagePlayer.base_points} /> PTS
                      </span>
                    </div>
                  </div>
                </div>

                {/* Highest Bid / Leading Team Box */}
                <div className="rounded-2xl bg-bg border border-border px-5 py-4 lg:min-w-[230px] lg:max-w-[300px] min-w-0 flex flex-col justify-center lg:items-end lg:text-right shrink-0">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
                    {isSoldState
                      ? 'Final Price'
                      : isUnsoldState
                      ? 'Base Price'
                      : 'Highest Bid'}
                  </span>

                  <div
                    className={`font-mono font-extrabold text-3xl sm:text-4xl leading-none tabular-nums mt-1.5 ${
                      displayedPrice !== null ? 'text-points' : 'text-text'
                    }`}
                  >
                    <AnimatedNumber value={priceDisplayValue} />
                    <span className="text-sm font-normal text-muted ml-1.5">PTS</span>
                  </div>

                  <div className="mt-2.5 flex items-start lg:justify-end gap-2 text-sm min-w-0">
                    {isUnsoldState ? (
                      <span className="text-error font-medium">Passed without bid</span>
                    ) : leadingTeam ? (
                      <>
                        {leadingTeamColor && (
                          <span
                            aria-hidden="true"
                            className="w-2.5 h-2.5 rounded-full border border-border shrink-0 mt-1"
                            style={{ backgroundColor: leadingTeamColor }}
                          />
                        )}
                        <span
                          className="font-semibold text-text break-words leading-snug"
                          style={{ textWrap: 'balance' }}
                        >
                          {leadingTeam.name}
                        </span>
                        <span className="font-mono text-xs text-muted shrink-0 mt-0.5">
                          {leadingTeam.short_code}
                        </span>
                      </>
                    ) : (
                      <span className="text-muted">No bids yet</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Bid Amount Input + Quick Increments */}
              {isAuctionActive && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="auction-bid-amount"
                      className="font-mono text-xs uppercase tracking-wider text-muted"
                    >
                      Next Bid Amount
                    </label>
                    {auctionSettings.max_squad_size ? (
                      <span className="font-mono text-xs text-muted tabular-nums">
                        Max squad: {auctionSettings.max_squad_size}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative w-44 sm:w-48 shrink-0">
                      <Coins
                        size={16}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-points pointer-events-none"
                      />
                      <input
                        id="auction-bid-amount"
                        type="number"
                        min={0}
                        step={1}
                        value={bidAmountInput}
                        onChange={(e) => setBidAmountInput(e.target.value)}
                        disabled={isPending}
                        aria-label="Next bid amount in points"
                        className={`${ADMIN_INPUT} min-h-[46px] pl-10 pr-12 font-mono text-base font-bold tabular-nums`}
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-xs text-muted pointer-events-none">
                        PTS
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {auctionSettings.bid_increments.map((inc) => (
                        <button
                          key={inc}
                          type="button"
                          disabled={isPending}
                          onClick={() => handleAddIncrement(inc)}
                          className="min-h-[44px] px-4 rounded-xl bg-surface-2 hover:bg-bg border border-border font-mono font-semibold text-sm text-text tabular-nums transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                        >
                          +{inc.toLocaleString()}
                        </button>
                      ))}

                      {Number(bidAmountInput) !== suggestedNextBid && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => setBidAmountInput(String(suggestedNextBid))}
                          className="min-h-[44px] px-3.5 rounded-xl bg-transparent border border-border font-mono text-xs text-accent-bright hover:bg-surface-2 transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                        >
                          Reset ({suggestedNextBid.toLocaleString()})
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Full Team Bidding List (all teams visible, no inner scroll box) */}
              {isAuctionActive && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-mono text-xs uppercase tracking-wider text-muted">
                      Select Team to Place Bid
                    </h3>
                    <span className="font-mono text-xs text-muted tabular-nums">
                      {sportTeams.length} {sportTeams.length === 1 ? 'team' : 'teams'}
                    </span>
                  </div>

                  {sportTeams.length === 0 ? (
                    <div className="rounded-2xl bg-bg border border-border p-6 text-center text-sm text-muted">
                      No franchise teams configured for {stagePlayer.sport}.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {sportTeams.map((team) => {
                        const squadCount = squadCountsByTeam[team.id] || 0
                        const maxSquad = auctionSettings.max_squad_size
                        const isSquadFull =
                          maxSquad !== null &&
                          maxSquad !== undefined &&
                          maxSquad > 0 &&
                          squadCount >= maxSquad
                        const isPurseTooLow =
                          isBidAmountValid && team.current_purse < parsedBidAmount
                        const isLeading = leadingTeam?.id === team.id
                        const tileTeamColor = getValidTeamColor(team.color)

                        let disableReason: string | null = null
                        if (isSquadFull) {
                          disableReason = 'Squad full'
                        } else if (isPurseTooLow) {
                          disableReason = 'Purse low'
                        }

                        const isTileDisabled =
                          isPending || !isBidAmountValid || isSquadFull || isPurseTooLow

                        return (
                          <button
                            key={team.id}
                            type="button"
                            disabled={isTileDisabled}
                            onClick={() => void handlePlaceBid(team)}
                            className={`rounded-2xl border p-4 text-left transition-all flex flex-col justify-between gap-3 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright ${
                              isLeading
                                ? 'bg-accent-bright/8 border-accent-bright'
                                : 'bg-bg border-border hover:border-accent-bright/60 hover:bg-surface-2/60'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2 min-w-0">
                              <div className="flex items-start gap-2 min-w-0">
                                {tileTeamColor && (
                                  <span
                                    aria-hidden="true"
                                    className="w-2.5 h-2.5 rounded-full border border-border shrink-0 mt-1.5"
                                    style={{ backgroundColor: tileTeamColor }}
                                  />
                                )}
                                <div className="min-w-0">
                                  <div
                                    title={team.name}
                                    className="font-semibold text-sm text-text leading-snug break-words"
                                    style={{ textWrap: 'balance' }}
                                  >
                                    {team.name}
                                  </div>
                                  <div className="font-mono text-[11px] text-muted">
                                    {team.short_code}
                                  </div>
                                </div>
                              </div>

                              {isLeading && (
                                <span className="font-mono text-[10px] uppercase tracking-wider font-semibold text-accent-bright bg-accent-bright/12 px-2 py-0.5 rounded-full shrink-0">
                                  Leading
                                </span>
                              )}
                            </div>

                            <div className="flex items-end justify-between gap-2 pt-2 border-t border-border/70">
                              <div>
                                <div className="font-mono text-sm font-bold text-points tabular-nums">
                                  <AnimatedNumber value={team.current_purse} /> PTS
                                </div>
                                <div className="font-mono text-[11px] text-muted tabular-nums">
                                  Squad <AnimatedNumber value={squadCount} />
                                  {maxSquad ? `/${maxSquad}` : ''}
                                </div>
                              </div>

                              {disableReason ? (
                                <span className="font-mono text-[11px] font-semibold text-error shrink-0">
                                  {disableReason}
                                </span>
                              ) : (
                                <span className="font-mono text-xs font-semibold text-text bg-surface-2 border border-border px-2.5 py-1 rounded-full tabular-nums shrink-0">
                                  {isBidAmountValid ? parsedBidAmount.toLocaleString() : '—'}
                                </span>
                              )}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Action Row */}
              <div className="pt-5 border-t border-border mt-auto flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    leftIcon={ShieldCheck}
                    disabled={!isAuctionActive || isPending || !leadingTeam}
                    onClick={() => setIsSecureConfirmOpen(true)}
                    className="min-h-[48px]"
                  >
                    Secure
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    leftIcon={Prohibit}
                    disabled={!isAuctionActive || isPending}
                    onClick={() => setIsUnsoldConfirmOpen(true)}
                    className="min-h-[48px] border-error/50 text-error hover:bg-error/10"
                  >
                    Mark unsold
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    leftIcon={ArrowCounterClockwise}
                    disabled={!isAuctionActive || isPending || !projectorState.team_id}
                    onClick={() => void handleUndoLastBidClick()}
                    className={`min-h-[48px] min-w-[172px] justify-center whitespace-nowrap ${
                      isConfirmingUndoBid ? 'border-accent-bright text-text' : ''
                    }`}
                  >
                    <SwapText
                      text={isConfirmingUndoBid ? 'Confirm undo' : 'Undo last bid'}
                      labels={['Undo last bid', 'Confirm undo']}
                    />
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    leftIcon={Trash}
                    disabled={!isAuctionActive || isPending || !projectorState.team_id}
                    onClick={() => void handleClearBid()}
                    className="min-h-[48px]"
                  >
                    Clear bid
                  </Button>

                  <Button
                    type="button"
                    variant={isSoldState || isUnsoldState ? 'primary' : 'outline'}
                    size="lg"
                    rightIcon={ArrowRight}
                    disabled={isPending}
                    onClick={() => void handleBackToIdle()}
                    className="min-h-[48px]"
                  >
                    Next player
                  </Button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 3. SQUAD ALERTS */}
        <SquadAlertsTable
          className="md:col-start-1 md:col-span-8 md:row-start-3"
          players={players}
          teams={teams}
        />

        {/* 4. QUEUE RAIL (4th below 768px; sticky right rail on 768px+) */}
        <div className="md:col-start-9 md:col-span-4 md:row-start-1 md:row-span-4 md:sticky md:top-4 flex flex-col gap-4 min-w-0">
          <QueueTable
            selectedSportName={selectedSportName}
            queueTab={queueTab}
            queuedPlayersCount={queuedPlayersForSport.length}
            unsoldPlayersCount={queueUnsoldPlayers.length}
            displayedQueuePlayers={displayedQueuePlayers}
            matchingAddablePlayers={matchingAddablePlayers}
            queuedPlayerIds={queuedPlayerIds}
            stagePlayerId={stagePlayer?.id ?? null}
            isIdleState={isIdleState}
            isPending={isPending}
            addPlayerSearch={addPlayerSearch}
            bulkCodesInput={bulkCodesInput}
            bulkResultMessage={bulkResultMessage}
            unsoldSearch={unsoldSearch}
            queueListRef={queueListRef}
            onQueueScroll={(e) => {
              queueScrollTopRef.current = e.currentTarget.scrollTop
            }}
            onSelectTab={setQueueTab}
            onAddPlayerSearchChange={setAddPlayerSearch}
            onBulkCodesInputChange={(val) => {
              setBulkCodesInput(val)
              if (bulkResultMessage) setBulkResultMessage(null)
            }}
            onUnsoldSearchChange={setUnsoldSearch}
            onAddSinglePlayer={(player) => void handleQueueAddSinglePlayer(player)}
            onBulkAdd={(e) => void handleQueueBulkAdd(e)}
            onBringToStage={handleBringToStage}
            onMovePlayer={(playerId, direction, e) =>
              void handleQueueMovePlayer(playerId, direction, e)
            }
            onRemovePlayer={(playerId, e) => void handleQueueRemovePlayer(playerId, e)}
            onRequestClearQueue={() => setIsClearQueueConfirmOpen(true)}
          />
          <QueueProposalBanner
            seasonId={activeSeason.id}
            players={players}
            onQueueChanged={refreshQueueOnly}
          />
        </div>

        {/* 5 & 6. BID HISTORY & RECENT SALES (side by side on 768px+) */}
        <div className="md:col-start-1 md:col-span-8 md:row-start-4 min-w-0 grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          <BidHistoryTable
            stagePlayer={stagePlayer}
            playerBids={playerBids}
            teams={teams}
          />
          <RecentSalesTable
            recentSales={recentSales}
            players={players}
            teams={teams}
            isPending={isPending}
            onRequestUndoLastSale={() => setIsUndoSaleConfirmOpen(true)}
          />
        </div>
      </div>

      {/* CONFIRM DIALOG: SECURE SALE */}
      <Dialog
        isOpen={isSecureConfirmOpen}
        onClose={() => !isPending && setIsSecureConfirmOpen(false)}
        title="Confirm Player Sale"
        size="sm"
      >
        <div className="space-y-5">
          <p className="text-sm text-text leading-relaxed">
            Secure{' '}
            <strong className="font-semibold">{stagePlayer?.name || 'Player'}</strong> for{' '}
            <strong className="font-semibold">{leadingTeam?.name || 'Team'}</strong> at{' '}
            <strong className="font-mono text-points tabular-nums">
              {Number(projectorState.current_bid ?? stagePlayer?.base_points ?? 0).toLocaleString()}{' '}
              PTS
            </strong>
            ?
          </p>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={isPending}
              onClick={() => setIsSecureConfirmOpen(false)}
              className="min-h-[48px]"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              isLoading={isPending}
              disabled={isPending}
              onClick={handleConfirmSecure}
              className="min-h-[48px]"
            >
              Confirm Secure
            </Button>
          </div>
        </div>
      </Dialog>

      {/* CONFIRM DIALOG: MARK UNSOLD */}
      <Dialog
        isOpen={isUnsoldConfirmOpen}
        onClose={() => !isPending && setIsUnsoldConfirmOpen(false)}
        title="Mark Player Unsold"
        size="sm"
      >
        <div className="space-y-5">
          <p className="text-sm text-text leading-relaxed">
            Mark <strong className="font-semibold">{stagePlayer?.name || 'this player'}</strong> as
            unsold? Any active bids on stage will be cleared.
          </p>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={isPending}
              onClick={() => setIsUnsoldConfirmOpen(false)}
              className="min-h-[48px]"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="lg"
              isLoading={isPending}
              disabled={isPending}
              onClick={handleConfirmMarkUnsold}
              className="min-h-[48px]"
            >
              Mark Unsold
            </Button>
          </div>
        </div>
      </Dialog>

      {/* CONFIRM DIALOG: UNDO LAST SALE */}
      <Dialog
        isOpen={isUndoSaleConfirmOpen}
        onClose={() => !isPending && setIsUndoSaleConfirmOpen(false)}
        title="Undo Last Sale"
        size="sm"
      >
        <div className="space-y-5">
          <p className="text-sm text-text leading-relaxed">
            Reverse the sale of{' '}
            <strong className="font-semibold">{newestSalePlayer?.name || 'the last player'}</strong>{' '}
            {newestSaleTeam ? (
              <>
                to <strong className="font-semibold">{newestSaleTeam.name}</strong>{' '}
              </>
            ) : null}
            {newestSale ? (
              <>
                for{' '}
                <strong className="font-mono text-points tabular-nums">
                  {newestSale.price.toLocaleString()} PTS
                </strong>
              </>
            ) : null}
            ? This will refund the team purse and return the player to the queue.
          </p>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={isPending}
              onClick={() => setIsUndoSaleConfirmOpen(false)}
              className="min-h-[48px]"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="lg"
              isLoading={isPending}
              disabled={isPending}
              onClick={handleConfirmUndoLastSale}
              className="min-h-[48px]"
            >
              Undo Last Sale
            </Button>
          </div>
        </div>
      </Dialog>

      {/* CONFIRM DIALOG: CLEAR QUEUE */}
      <Dialog
        isOpen={isClearQueueConfirmOpen}
        onClose={() => !isPending && setIsClearQueueConfirmOpen(false)}
        title={`Clear ${selectedSportName} Queue`}
        size="sm"
      >
        <div className="space-y-5">
          <p className="text-sm text-text leading-relaxed">
            Clear all <strong className="font-semibold">{queuedPlayersForSport.length}</strong>{' '}
            players from the <strong className="font-semibold">{selectedSportName}</strong> queue?
          </p>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={isPending}
              onClick={() => setIsClearQueueConfirmOpen(false)}
              className="min-h-[48px]"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="lg"
              isLoading={isPending}
              disabled={isPending}
              onClick={handleConfirmClearQueue}
              className="min-h-[48px]"
            >
              Clear Queue
            </Button>
          </div>
        </div>
      </Dialog>

      {/* CONFIRM DIALOG: REPLACE STAGE PLAYER WITH BID */}
      <Dialog
        isOpen={Boolean(pendingReplacePlayer)}
        onClose={() => !isPending && setPendingReplacePlayer(null)}
        title="Replace Player on Stage"
        size="sm"
      >
        <div className="space-y-5">
          <p className="text-sm text-text leading-relaxed">
            Another player is on stage with a bid. Replace them?
          </p>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={isPending}
              onClick={() => setPendingReplacePlayer(null)}
              className="min-h-[48px]"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="lg"
              isLoading={isPending}
              disabled={isPending}
              onClick={() => {
                if (pendingReplacePlayer) {
                  void executeBringToStage(pendingReplacePlayer)
                }
              }}
              className="min-h-[48px]"
            >
              Replace
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  )
}
