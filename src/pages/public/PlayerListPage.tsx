import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  defaultDropAnimationSideEffects,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
  type DropAnimation
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  DotsSixVertical,
  DownloadSimple,
  Lock,
  LockKeyOpen,
  PaperPlaneTilt,
  WarningCircle
} from '@phosphor-icons/react'
import { BrandMark } from '../../components/layout/BrandMark'
import {
  PUBLIC_CARD,
  PUBLIC_ERROR_BANNER,
  PUBLIC_INPUT,
  PUBLIC_LABEL,
  PUBLIC_PAGE_SHELL,
  PUBLIC_PAGE_TITLE
} from '../../components/public/publicStyles'
import { Button, Dialog, SkeletonBlock } from '../../components/ui'
import { SuccessCheck } from '../../components/SuccessCheck'
import { useShake } from '../../hooks/useShake'
import { useToast } from '../../lib/ToastContext'
import { DEFAULT_SPORTS } from '../../lib/data/client'
import {
  fetchPlayerListExport,
  verifyPlayerListAccessCode
} from '../../lib/data/playerList'
import { submitQueueProposal } from '../../lib/data/queueProposals'
import { getSports } from '../../lib/data/teams'
import { getErrorMessage } from '../../lib/errors'
import type { SortDirection } from '../../lib/exportSort'
import {
  extractPlayerIdsInOrder,
  formatPlayerListBidPrice,
  formatPlayerListId,
  formatPlayerListStatus,
  sortPlayerListRows,
  type PlayerListRow,
  type PlayerListSortField
} from '../../lib/playerList'
import { exportPlayerListPdf } from '../../lib/playerListPdf'
import type { Sport } from '../../types'

const HANDBOOK_SESSION_KEY = 'fieldr_handbook_access_code'
const SENT_SESSION_KEY = 'fieldr_player_list_sent_times'

function readSessionSentTimes(): Record<string, string> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = sessionStorage.getItem(SENT_SESSION_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const clean: Record<string, string> = {}
      for (const [key, val] of Object.entries(parsed)) {
        if (typeof val === 'string') clean[key] = val
      }
      return clean
    }
  } catch {
    // Ignore storage access errors
  }
  return {}
}

const SORT_SHORTCUTS: ReadonlyArray<{ field: PlayerListSortField; label: string }> = [
  { field: 'player_code', label: 'Player ID' },
  { field: 'name', label: 'Name' },
  { field: 'roll_no', label: 'Roll No' },
  { field: 'status', label: 'Status' },
  { field: 'bid_price', label: 'Bid Price' }
]

const DROP_ANIMATION: DropAnimation = {
  duration: 200,
  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  sideEffects: defaultDropAnimationSideEffects({
    styles: {
      active: {
        opacity: '0.45'
      }
    }
  })
}

function statusPillClasses(status: string): string {
  const lower = status.trim().toLowerCase()
  if (lower === 'sold') {
    return 'bg-accent-bright/12 text-accent-bright border-accent-bright/30'
  }
  if (lower === 'unsold') {
    return 'bg-surface-2 text-muted border-border'
  }
  return 'bg-surface-2 text-text border-border'
}

interface RowContentProps {
  row: PlayerListRow
  isOverlay?: boolean
  handleProps?: React.ButtonHTMLAttributes<HTMLButtonElement>
  position?: number
  isFound?: boolean
  onPositionClick?: () => void
}

const PlayerListRowInner: React.FC<RowContentProps> = ({
  row,
  isOverlay = false,
  handleProps,
  position,
  isFound = false,
  onPositionClick
}) => {
  const formattedId = formatPlayerListId(row)
  const formattedStatus = formatPlayerListStatus(row.status)
  const formattedPrice = formatPlayerListBidPrice(row.bid_price)
  const hasPrice = row.bid_price !== null

  return (
    <div
      className={`py-2.5 md:px-2 transition-colors ${
        isOverlay
          ? 'bg-surface border border-accent-bright rounded-2xl px-2 shadow-xl ring-2 ring-accent-bright/20'
          : isFound
            ? 'bg-accent-bright/12 border-b border-accent-bright'
            : 'border-b border-border md:hover:bg-surface-2/50'
      }`}
    >
      <div className="flex items-center gap-2 sm:gap-3 md:grid md:grid-cols-[36px_minmax(88px,0.9fr)_minmax(92px,1fr)_minmax(160px,2.2fr)_minmax(96px,0.9fr)_minmax(88px,0.9fr)_44px] md:items-center md:gap-3">
        <button
          type="button"
          aria-label={`Drag to reorder ${row.name || formattedId}`}
          className="inline-flex items-center justify-center w-11 h-11 order-last -mr-2 md:mr-0 rounded-xl text-muted hover:text-text hover:bg-surface-2 touch-none cursor-grab active:cursor-grabbing shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
          {...handleProps}
        >
          <DotsSixVertical size={20} weight="bold" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label={`Position ${position ?? ''}, move ${row.name || formattedId}`}
          onClick={onPositionClick}
          className="w-9 min-h-[44px] shrink-0 rounded-lg font-mono text-sm tabular-nums text-muted bg-surface-2"
        >
          {position}
        </button>

        {/* Mobile & compact tablet stacked body */}
        <div className="min-w-0 flex-1 md:hidden">
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-medium text-sm text-text truncate">
              {row.name || '-'}
            </span>
            <span
              className={`font-mono text-sm tabular-nums shrink-0 ${
                hasPrice ? 'text-points font-semibold' : 'text-muted'
              }`}
            >
              {formattedPrice}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            <span className="font-mono font-medium text-accent-bright tabular-nums">
              {formattedId}
            </span>
            <span className="text-muted/50" aria-hidden="true">
              /
            </span>
            <span className="font-mono text-muted tabular-nums">
              {row.roll_no.trim() || '-'}
            </span>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-medium ${statusPillClasses(row.status)}`}
            >
              {formattedStatus}
            </span>
          </div>
        </div>

        {/* Tablet landscape & desktop columns */}
        <div className="hidden md:block font-mono text-xs font-medium text-accent-bright tabular-nums truncate">
          {formattedId}
        </div>
        <div className="hidden md:block font-mono text-xs text-muted tabular-nums truncate">
          {row.roll_no.trim() || '-'}
        </div>
        <div className="hidden md:block text-sm font-medium text-text truncate">
          {row.name || '-'}
        </div>
        <div className="hidden md:flex items-center min-w-0">
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-medium truncate ${statusPillClasses(row.status)}`}
          >
            {formattedStatus}
          </span>
        </div>
        <div
          className={`hidden md:block font-mono text-sm tabular-nums text-right ${
            hasPrice ? 'text-points font-semibold' : 'text-muted'
          }`}
        >
          {formattedPrice}
        </div>
      </div>
    </div>
  )
}

type SortablePlayerRowProps = Pick<
  RowContentProps,
  'row' | 'position' | 'isFound' | 'onPositionClick'
>

const SortablePlayerRow: React.FC<SortablePlayerRowProps> = ({ row, ...rest }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: row.id })

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition
  }

  return (
    <div
      ref={setNodeRef}
      id={`player-row-${row.id}`}
      style={style}
      className={isDragging ? 'opacity-35' : 'opacity-100'}
    >
      <PlayerListRowInner
        row={row}
        {...rest}
        handleProps={{
          ...attributes,
          ...listeners
        }}
      />
    </div>
  )
}

export const PlayerListPage: React.FC = () => {
  const toast = useToast()

  const [sports, setSports] = useState<Sport[]>(DEFAULT_SPORTS)
  const [selectedSport, setSelectedSport] = useState<string>(DEFAULT_SPORTS[0]?.name ?? 'Cricket')

  const [codeInput, setCodeInput] = useState<string>('')
  const [activeCode, setActiveCode] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string>('')
  const [isUnlocking, setIsUnlocking] = useState<boolean>(false)
  const [isCheckingSession, setIsCheckingSession] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    try {
      return Boolean(sessionStorage.getItem(HANDBOOK_SESSION_KEY))
    } catch {
      return false
    }
  })

  const [loadedRows, setLoadedRows] = useState<PlayerListRow[]>([])
  const [rows, setRows] = useState<PlayerListRow[]>([])
  const [isLoadingPlayers, setIsLoadingPlayers] = useState<boolean>(false)
  const [loadError, setLoadError] = useState<string>('')
  const [activeSort, setActiveSort] = useState<{
    field: PlayerListSortField
    direction: SortDirection
  } | null>({ field: 'player_code', direction: 'asc' })
  const [activeDragId, setActiveDragId] = useState<string | null>(null)
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false)
  const [isSendDialogOpen, setIsSendDialogOpen] = useState<boolean>(false)
  const [isSendingToAdmin, setIsSendingToAdmin] = useState<boolean>(false)
  const [sendDialogError, setSendDialogError] = useState<string>('')
  const [sendDialogSuccess, setSendDialogSuccess] = useState<boolean>(false)
  const [sentTimesBySport, setSentTimesBySport] = useState<Record<string, string>>(() =>
    readSessionSentTimes()
  )

  const [isSortOpen, setIsSortOpen] = useState(false)
  const [pendingChange, setPendingChange] = useState<(() => void) | null>(null)
  const [moveId, setMoveId] = useState<string | null>(null)
  const [moveTo, setMoveTo] = useState('')
  const [search, setSearch] = useState('')
  const [foundId, setFoundId] = useState<string | null>(null)

  const isMountedRef = useRef(true)
  const unlockReqIdRef = useRef(0)
  const fetchReqIdRef = useRef(0)
  const skipNextSportFetchRef = useRef(false)
  const sportsNamesRef = useRef<string[]>(DEFAULT_SPORTS.map((s) => s.name))

  const { ref: formRef, flashClass, triggerShake } = useShake<HTMLFormElement>()

  // Keep /player-list out of search indexes while mounted
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    return () => {
      if (meta.parentNode) {
        meta.parentNode.removeChild(meta)
      }
    }
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 }
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 8 }
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates
    })
  )

  const loadPlayersForSport = useCallback(async (code: string, sport: string) => {
    const reqId = ++fetchReqIdRef.current
    setIsLoadingPlayers(true)
    setLoadError('')

    try {
      const fetched = await fetchPlayerListExport(code, sport)
      if (!isMountedRef.current || reqId !== fetchReqIdRef.current) return
      setLoadedRows(fetched)
      setRows(fetched)
      setActiveSort({ field: 'player_code', direction: 'asc' })
    } catch {
      if (!isMountedRef.current || reqId !== fetchReqIdRef.current) return
      setLoadedRows([])
      setRows([])
      setLoadError('Could not load players for this sport. Please try again.')
    } finally {
      if (isMountedRef.current && reqId === fetchReqIdRef.current) {
        setIsLoadingPlayers(false)
      }
    }
  }, [])

  const unlockWithCode = useCallback(
    async (rawCode: string, fromSession = false, sportNamesOverride?: string[]) => {
      const reqId = ++unlockReqIdRef.current
      const trimmed = rawCode.trim()
      if (!trimmed) {
        if (fromSession) {
          try {
            sessionStorage.removeItem(HANDBOOK_SESSION_KEY)
          } catch {
            // Ignore storage access errors
          }
          setIsCheckingSession(false)
        } else {
          setErrorMsg('Invalid code.')
          triggerShake()
        }
        setActiveCode(null)
        return
      }

      try {
        if (!fromSession) {
          setIsUnlocking(true)
        }
        setErrorMsg('')

        const candidateSports =
          sportNamesOverride && sportNamesOverride.length > 0
            ? sportNamesOverride
            : sportsNamesRef.current

        const verification = await verifyPlayerListAccessCode(trimmed, candidateSports)
        if (!isMountedRef.current || reqId !== unlockReqIdRef.current) return

        if (!verification.valid) {
          try {
            sessionStorage.removeItem(HANDBOOK_SESSION_KEY)
          } catch {
            // Ignore storage access errors
          }
          setActiveCode(null)
          setLoadedRows([])
          setRows([])
          if (!fromSession) {
            setErrorMsg('Invalid code.')
            triggerShake()
          }
          return
        }

        try {
          sessionStorage.setItem(HANDBOOK_SESSION_KEY, trimmed)
        } catch {
          // Ignore storage access errors
        }

        if (verification.prefetchedSport && verification.prefetchedRows) {
          skipNextSportFetchRef.current = true
          setSelectedSport(verification.prefetchedSport)
          setLoadedRows(verification.prefetchedRows)
          setRows(verification.prefetchedRows)
          setActiveSort({ field: 'player_code', direction: 'asc' })
          setLoadError('')
        }

        setActiveCode(trimmed)
        setErrorMsg('')
      } catch {
        if (!isMountedRef.current || reqId !== unlockReqIdRef.current) return
        try {
          sessionStorage.removeItem(HANDBOOK_SESSION_KEY)
        } catch {
          // Ignore storage access errors
        }
        setActiveCode(null)
        if (!fromSession) {
          setErrorMsg('Invalid code.')
          triggerShake()
        }
      } finally {
        if (isMountedRef.current && reqId === unlockReqIdRef.current) {
          setIsUnlocking(false)
          setIsCheckingSession(false)
        }
      }
    },
    [triggerShake]
  )

  // Load sports list and check any saved session access code on mount
  useEffect(() => {
    let cancelled = false

    const init = async () => {
      let resolvedSports = DEFAULT_SPORTS
      try {
        const fetchedSports = await getSports()
        if (!cancelled && fetchedSports.length > 0) {
          resolvedSports = fetchedSports
          setSports(fetchedSports)
          setSelectedSport((prev) =>
            fetchedSports.some((s) => s.name === prev) ? prev : fetchedSports[0].name
          )
        }
      } catch {
        // Keep DEFAULT_SPORTS fallback
      }

      if (cancelled) return
      const sportNames = resolvedSports.map((s) => s.name)
      sportsNamesRef.current = sportNames

      let savedCode: string | null
      try {
        savedCode = sessionStorage.getItem(HANDBOOK_SESSION_KEY)
      } catch {
        savedCode = null
      }

      if (savedCode) {
        await unlockWithCode(savedCode, true, sportNames)
      } else if (!cancelled) {
        setIsCheckingSession(false)
      }
    }

    void init()
    return () => {
      cancelled = true
    }
  }, [unlockWithCode])

  // Auto-load rows whenever unlocked or sport changes
  useEffect(() => {
    if (!activeCode || !selectedSport) return
    if (skipNextSportFetchRef.current) {
      skipNextSportFetchRef.current = false
      return
    }
    void loadPlayersForSport(activeCode, selectedSport)
  }, [activeCode, selectedSport, loadPlayersForSport])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    await unlockWithCode(codeInput, false)
  }

  const handleLock = (nextErrorMsg = '') => {
    try {
      sessionStorage.removeItem(HANDBOOK_SESSION_KEY)
      sessionStorage.removeItem(SENT_SESSION_KEY)
    } catch {
      // Ignore storage access errors
    }
    setActiveCode(null)
    setLoadedRows([])
    setRows([])
    setCodeInput('')
    setErrorMsg(nextErrorMsg)
    setLoadError('')
    setActiveDragId(null)
    setIsSendDialogOpen(false)
    setSendDialogError('')
    setSendDialogSuccess(false)
    setSentTimesBySport({})
  }

  const handleSortClick = (field: PlayerListSortField) => {
    const nextDirection: SortDirection =
      activeSort && activeSort.field === field && activeSort.direction === 'asc'
        ? 'desc'
        : 'asc'
    setActiveSort({ field, direction: nextDirection })
    setRows((prev) => sortPlayerListRows(prev, field, nextDirection))
  }

  const handleResetOrder = () => {
    setRows([...loadedRows])
    setActiveSort({ field: 'player_code', direction: 'asc' })
  }

  // A manual order (activeSort === null) is only replaced after confirming
  const guardOrder = (change: () => void) => {
    setIsSortOpen(false)
    if (activeSort === null) setPendingChange(() => change)
    else change()
  }

  const moveRow = (position: number) => {
    const from = rows.findIndex((r) => r.id === moveId)
    const to = Math.min(Math.max(Math.trunc(position), 1), rows.length) - 1
    if (from >= 0 && Number.isFinite(to) && from !== to) {
      setRows(arrayMove(rows, from, to))
      setActiveSort(null)
    }
    setMoveId(null)
    setMoveTo('')
  }

  // Jumps to the next match without filtering the list
  const handleFind = (e: React.FormEvent) => {
    e.preventDefault()
    const q = search.trim().toLowerCase()
    if (!q) return setFoundId(null)
    const start = rows.findIndex((r) => r.id === foundId) + 1
    const match = [...rows.slice(start), ...rows.slice(0, start)].find((r) =>
      `${r.name} ${r.roll_no} ${formatPlayerListId(r)}`.toLowerCase().includes(q)
    )
    if (!match) {
      setFoundId(null)
      toast.error('No player matches that search')
      return
    }
    setFoundId(match.id)
    document.getElementById(`player-row-${match.id}`)?.scrollIntoView({ block: 'center' })
  }

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id))
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    setActiveDragId(null)
    if (!over || active.id === over.id) return

    setRows((prev) => {
      const oldIndex = prev.findIndex((item) => item.id === active.id)
      const newIndex = prev.findIndex((item) => item.id === over.id)
      if (oldIndex < 0 || newIndex < 0) return prev
      return arrayMove(prev, oldIndex, newIndex)
    })
    setActiveSort(null)
  }

  const handleDragCancel = () => {
    setActiveDragId(null)
  }

  const seasonName = useMemo(
    () => rows.find((r) => r.season_name.trim())?.season_name.trim() ?? '',
    [rows]
  )

  const activeDragRow = useMemo(
    () => (activeDragId ? rows.find((r) => r.id === activeDragId) ?? null : null),
    [activeDragId, rows]
  )

  const rowIds = useMemo(() => rows.map((r) => r.id), [rows])
  const playerIdsToSend = useMemo(() => extractPlayerIdsInOrder(rows), [rows])
  const lastSentTime = sentTimesBySport[selectedSport] ?? null

  const handleExportPdf = async () => {
    if (rows.length === 0 || isExportingPdf) return
    setIsExportingPdf(true)
    try {
      const result = await exportPlayerListPdf({
        rows,
        sport: selectedSport,
        seasonName
      })
      if (result.usedFallbackFont) {
        toast.error('Custom PDF fonts could not be loaded. Exported with Helvetica fallback.')
      } else {
        toast.success('Player list PDF exported')
      }
    } catch {
      toast.error('Failed to export PDF. Please try again.')
    } finally {
      if (isMountedRef.current) {
        setIsExportingPdf(false)
      }
    }
  }

  const handleOpenSendDialog = () => {
    if (rows.length === 0 || isLoadingPlayers || isSendingToAdmin) return
    setSendDialogError('')
    setSendDialogSuccess(false)
    setIsSendDialogOpen(true)
  }

  const handleCloseSendDialog = () => {
    if (isSendingToAdmin) return
    setIsSendDialogOpen(false)
    setSendDialogError('')
    setSendDialogSuccess(false)
  }

  const handleConfirmSendToAdmin = async () => {
    if (!activeCode || isSendingToAdmin) return
    const ids = extractPlayerIdsInOrder(rows)
    setIsSendingToAdmin(true)
    setSendDialogError('')

    try {
      await submitQueueProposal(activeCode, selectedSport, ids)
      if (!isMountedRef.current) return
      const timeLabel = new Date().toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit'
      })
      setSentTimesBySport((prev) => {
        const next = { ...prev, [selectedSport]: timeLabel }
        try {
          sessionStorage.setItem(SENT_SESSION_KEY, JSON.stringify(next))
        } catch {
          // Ignore storage access errors
        }
        return next
      })
      setSendDialogSuccess(true)
    } catch (err) {
      if (!isMountedRef.current) return
      const message = getErrorMessage(err, 'Failed to send list to admin.')
      toast.error(message)
      if (message.trim().toLowerCase() === 'invalid code') {
        handleLock('Invalid code.')
        return
      }
      setSendDialogError(message)
    } finally {
      if (isMountedRef.current) {
        setIsSendingToAdmin(false)
      }
    }
  }

  const isUnlocked = activeCode !== null

  return (
    <div className={`${PUBLIC_PAGE_SHELL} px-4 py-6 sm:px-6 md:px-10 md:py-10`}>
      <div className="flex items-center justify-between max-w-5xl mx-auto w-full gap-4">
        <BrandMark />
        {isUnlocked && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            leftIcon={Lock}
            onClick={() => handleLock()}
            className="rounded-full min-h-[44px] px-4"
          >
            Lock
          </Button>
        )}
      </div>

      <div
        className={`w-full mx-auto ${
          isUnlocked ? 'max-w-5xl py-6 sm:py-8' : 'max-w-md my-auto py-10'
        }`}
      >
        <div
          className={`${PUBLIC_CARD} relative ${
            isUnlocked ? 'max-md:!bg-transparent max-md:!border-0 max-md:!p-0' : ''
          }`}
        >
          {/* Card Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 mb-6 border-b border-border">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <h1 className={PUBLIC_PAGE_TITLE}>Player List</h1>
                {isUnlocked && <SuccessCheck size={22} className="text-accent-bright shrink-0" />}
              </div>
              {isUnlocked && seasonName && (
                <p className="text-xs font-mono text-muted mt-1 truncate">
                  {selectedSport} - {seasonName}
                </p>
              )}
            </div>

            {isUnlocked && lastSentTime && (
              <span className="text-xs font-mono text-muted tabular-nums">Sent {lastSentTime}</span>
            )}
          </div>

          {isCheckingSession ? (
            <div aria-hidden="true" className="space-y-4">
              <div>
                <SkeletonBlock className="h-5 w-24 rounded-md mb-2" />
                <SkeletonBlock className="h-11 w-full rounded-2xl" />
              </div>
              <SkeletonBlock className="h-12 w-full rounded-full" />
            </div>
          ) : !isUnlocked ? (
            <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div className={PUBLIC_ERROR_BANNER}>
                  <WarningCircle size={18} weight="regular" className="text-error shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label htmlFor="player-list-access-code" className={PUBLIC_LABEL}>
                  Access Code
                </label>
                <input
                  id="player-list-access-code"
                  type="text"
                  value={codeInput}
                  onChange={(e) => {
                    setCodeInput(e.target.value)
                    if (errorMsg) setErrorMsg('')
                  }}
                  placeholder="Enter access code"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  disabled={isUnlocking}
                  className={`${PUBLIC_INPUT} font-mono ${flashClass}`}
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                leftIcon={LockKeyOpen}
                isLoading={isUnlocking}
                disabled={isUnlocking}
                className="w-full justify-center rounded-full"
              >
                Unlock
              </Button>
            </form>
          ) : (
            <div className="space-y-4 min-w-0">
              {/* Sport, search and sort */}
              <div className="flex flex-col md:flex-row gap-2">
                <div className="flex gap-1 p-1 md:shrink-0 rounded-full bg-surface-2 border border-border overflow-x-auto">
                  {sports.map((sport) => (
                    <button
                      key={sport.id}
                      type="button"
                      disabled={isLoadingPlayers}
                      aria-pressed={sport.name === selectedSport}
                      onClick={() => {
                        if (sport.name !== selectedSport)
                          guardOrder(() => setSelectedSport(sport.name))
                      }}
                      className={`flex-1 min-h-[40px] px-3 rounded-full text-sm font-medium ${
                        sport.name === selectedSport ? 'bg-btn-bg text-btn-fg' : 'text-muted'
                      }`}
                    >
                      {sport.name}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2 md:flex-1">
                  <form onSubmit={handleFind} className="flex-1 min-w-0">
                    <input
                      type="search"
                      enterKeyHint="search"
                      aria-label="Find a player"
                      placeholder="Name, roll no or ID"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value)
                        setFoundId(null)
                      }}
                      className={`${PUBLIC_INPUT} !text-base`}
                    />
                  </form>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setIsSortOpen(true)}
                    className="rounded-full min-h-[44px] px-4"
                  >
                    Sort
                  </Button>
                </div>
              </div>

              {/* Count and drag hint */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted px-0.5">
                <span className="font-mono tabular-nums">
                  {isLoadingPlayers
                    ? 'Loading players...'
                    : `${rows.length} ${rows.length === 1 ? 'player' : 'players'}`}
                </span>
                <span>Order is not saved.</span>
              </div>

              {loadError && (
                <div className={PUBLIC_ERROR_BANNER}>
                  <WarningCircle size={18} weight="regular" className="text-error shrink-0" />
                  <span>{loadError}</span>
                </div>
              )}

              {isLoadingPlayers ? (
                <div aria-hidden="true" className="space-y-2.5">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <SkeletonBlock key={idx} className="h-14 w-full rounded-2xl" />
                  ))}
                </div>
              ) : rows.length === 0 ? (
                <div className="rounded-2xl border border-border bg-bg px-6 py-10 text-center">
                  <p className="text-sm text-muted">No players found for this sport</p>
                </div>
              ) : (
                <div className="space-y-2 min-w-0">
                  {/* Desktop / landscape tablet column headers */}
                  <div
                    aria-hidden="true"
                    className="hidden md:grid md:grid-cols-[36px_minmax(88px,0.9fr)_minmax(92px,1fr)_minmax(160px,2.2fr)_minmax(96px,0.9fr)_minmax(88px,0.9fr)_44px] md:items-center md:gap-3 px-2 py-1.5 text-[11px] font-mono uppercase tracking-wider text-muted"
                  >
                    <span>No.</span>
                    <span>Player ID</span>
                    <span>Roll No</span>
                    <span>Player Name</span>
                    <span>Status</span>
                    <span className="text-right">Bid Price</span>
                    <span />
                  </div>

                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                    onDragCancel={handleDragCancel}
                  >
                    <SortableContext items={rowIds} strategy={verticalListSortingStrategy}>
                      <div>
                        {rows.map((row, index) => (
                          <SortablePlayerRow
                            key={row.id}
                            row={row}
                            position={index + 1}
                            isFound={row.id === foundId}
                            onPositionClick={() => setMoveId(row.id)}
                          />
                        ))}
                      </div>
                    </SortableContext>

                    <DragOverlay dropAnimation={DROP_ANIMATION}>
                      {activeDragRow ? <PlayerListRowInner row={activeDragRow} isOverlay /> : null}
                    </DragOverlay>
                  </DndContext>
                </div>
              )}

              <div className="sticky bottom-0 z-10 flex md:justify-end gap-2 bg-bg md:bg-surface border-t border-border pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
                <Button
                  type="button"
                  variant="secondary"
                  leftIcon={DownloadSimple}
                  isLoading={isExportingPdf}
                  disabled={rows.length === 0 || isLoadingPlayers || isExportingPdf}
                  onClick={handleExportPdf}
                  className="flex-1 md:flex-none justify-center rounded-full min-h-[44px] md:px-6"
                >
                  Export PDF
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  leftIcon={PaperPlaneTilt}
                  isLoading={isSendingToAdmin}
                  disabled={rows.length === 0 || isLoadingPlayers || isSendingToAdmin}
                  onClick={handleOpenSendDialog}
                  className="flex-1 md:flex-none justify-center rounded-full min-h-[44px] md:px-6"
                >
                  Send to admin
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <Dialog isOpen={isSortOpen} onClose={() => setIsSortOpen(false)} title="Sort" size="sm">
        <div className="grid gap-2">
          {SORT_SHORTCUTS.map((option) => (
            <Button
              key={option.field}
              type="button"
              variant={activeSort?.field === option.field ? 'primary' : 'secondary'}
              onClick={() => guardOrder(() => handleSortClick(option.field))}
              className="justify-center rounded-full min-h-[44px]"
            >
              {option.label}
              {activeSort?.field === option.field &&
                (activeSort.direction === 'asc' ? ', ascending' : ', descending')}
            </Button>
          ))}
          <Button
            type="button"
            variant="secondary"
            onClick={() => guardOrder(handleResetOrder)}
            className="justify-center rounded-full min-h-[44px]"
          >
            Reset
          </Button>
        </div>
      </Dialog>

      <Dialog
        isOpen={pendingChange !== null}
        onClose={() => setPendingChange(null)}
        title="Replace your order?"
        size="sm"
      >
        <p className="text-sm text-text mb-4">Your manual order will be lost.</p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setPendingChange(null)}>
            Keep order
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              pendingChange?.()
              setPendingChange(null)
            }}
          >
            Replace
          </Button>
        </div>
      </Dialog>

      <Dialog
        isOpen={moveId !== null}
        onClose={() => {
          setMoveId(null)
          setMoveTo('')
        }}
        title={rows.find((r) => r.id === moveId)?.name || 'Move player'}
        size="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (moveTo) moveRow(Number(moveTo))
          }}
          className="space-y-3"
        >
          <Button
            type="button"
            variant="secondary"
            onClick={() => moveRow(1)}
            className="w-full justify-center rounded-full min-h-[44px]"
          >
            Move to top
          </Button>
          <div className="flex gap-2">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={rows.length}
              aria-label="New position"
              placeholder={`Position 1 to ${rows.length}`}
              value={moveTo}
              onChange={(e) => setMoveTo(e.target.value)}
              className={`${PUBLIC_INPUT} !text-base`}
            />
            <Button type="submit" variant="primary" disabled={!moveTo} className="rounded-full">
              Move
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        isOpen={isSendDialogOpen}
        onClose={handleCloseSendDialog}
        title={sendDialogSuccess ? 'Sent to admin' : 'Send to admin'}
        size="sm"
      >
        {sendDialogSuccess ? (
          <div className="space-y-5">
            <div className="flex items-center gap-3 rounded-2xl bg-bg border border-border px-4 py-3.5">
              <SuccessCheck size={22} className="text-accent-bright shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-text">Sent to admin</p>
                <p className="text-xs text-muted mt-0.5">
                  {playerIdsToSend.length} {selectedSport}{' '}
                  {playerIdsToSend.length === 1 ? 'player' : 'players'} sent in your current order.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end pt-2 border-t border-border">
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={handleCloseSendDialog}
                className="rounded-full min-h-[44px] px-6"
              >
                Done
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {sendDialogError && (
              <div className={PUBLIC_ERROR_BANNER}>
                <WarningCircle size={18} weight="regular" className="text-error shrink-0" />
                <span>{sendDialogError}</span>
              </div>
            )}

            <p className="text-sm text-text leading-relaxed">
              Send {playerIdsToSend.length} {selectedSport}{' '}
              {playerIdsToSend.length === 1 ? 'player' : 'players'} to the admin in this order?
              The admin can accept or reject it. A previous pending list for this sport will be
              replaced.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border">
              <Button
                type="button"
                variant="secondary"
                size="md"
                disabled={isSendingToAdmin}
                onClick={handleCloseSendDialog}
                className="rounded-full min-h-[44px] px-5"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="md"
                leftIcon={PaperPlaneTilt}
                isLoading={isSendingToAdmin}
                disabled={isSendingToAdmin}
                onClick={() => void handleConfirmSendToAdmin()}
                className="rounded-full min-h-[44px] px-5"
              >
                Send
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  )
}
