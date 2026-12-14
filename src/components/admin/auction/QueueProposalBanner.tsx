import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CaretDown, CaretUp, CheckCircle, WarningCircle } from '@phosphor-icons/react'
import type { Player } from '../../../types'
import {
  acceptQueueProposal,
  formatAthleteCode,
  getPendingQueueProposals,
  getPlayersByIdsForProposal,
  rejectQueueProposal,
  type QueueProposal,
  type QueueProposalPlayerRef
} from '../../../lib/data'
import { useAdminRealtimeTopics } from '../../../hooks/useAdminRealtime'
import { getErrorMessage } from '../../../lib/errors'
import {
  buildProposalAcceptSummary,
  buildProposalPreviewText,
  formatRelativeSentTime
} from '../../../lib/queueProposalFormat'
import { useToast } from '../../../lib/ToastContext'
import { Button } from '../../ui'

export interface QueueProposalBannerProps {
  seasonId: string | null
  players: Player[]
  onQueueChanged: () => Promise<void>
}

interface ResolvedPlayerInfo {
  name: string
  codeLabel: string
}

interface TransientResultBanner {
  proposal: QueueProposal
  summary: string
}

const ACCEPTED_BANNER_DURATION_MS = 6_000
const ALREADY_HANDLED_DURATION_MS = 2_500

function formatPlayerCodeLabel(
  athleteCode: number | null | undefined,
  playerCode: string | null | undefined
): string {
  if (typeof athleteCode === 'number' && Number.isFinite(athleteCode) && athleteCode > 0) {
    return `#${formatAthleteCode(athleteCode)}`
  }
  const clean = typeof playerCode === 'string' ? playerCode.trim() : ''
  if (clean) {
    return `#${formatAthleteCode(clean)}`
  }
  return '-'
}

function dedupeNewestPerSport(proposals: readonly QueueProposal[]): QueueProposal[] {
  const seenSports = new Set<string>()
  const result: QueueProposal[] = []
  for (const proposal of proposals) {
    const sportKey = proposal.sport.trim().toLowerCase()
    if (!sportKey || seenSports.has(sportKey)) continue
    seenSports.add(sportKey)
    result.push(proposal)
  }
  return result
}

export const QueueProposalBanner: React.FC<QueueProposalBannerProps> = ({
  seasonId,
  players,
  onQueueChanged
}) => {
  const { error: toastError } = useToast()

  const [pendingProposals, setPendingProposals] = useState<QueueProposal[]>([])
  const [extraPlayersById, setExtraPlayersById] = useState<
    Record<string, QueueProposalPlayerRef>
  >({})
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})
  const [busyById, setBusyById] = useState<Record<string, 'accept' | 'reject'>>({})
  const [errorById, setErrorById] = useState<Record<string, string>>({})
  const [resultBanners, setResultBanners] = useState<Record<string, TransientResultBanner>>({})
  const [nowMs, setNowMs] = useState<number>(() => Date.now())

  const isMountedRef = useRef(true)
  const loadReqIdRef = useRef(0)
  const missingFetchInFlightRef = useRef<Set<string>>(new Set())
  const resultTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())

  const clearAllResultTimers = useCallback(() => {
    for (const timer of resultTimersRef.current.values()) {
      clearTimeout(timer)
    }
    resultTimersRef.current.clear()
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      clearAllResultTimers()
    }
  }, [clearAllResultTimers])

  // Reset transient state on season switch
  useEffect(() => {
    clearAllResultTimers()
    setPendingProposals([])
    setExtraPlayersById({})
    setExpandedIds({})
    setBusyById({})
    setErrorById({})
    setResultBanners({})
    missingFetchInFlightRef.current.clear()
  }, [seasonId, clearAllResultTimers])

  const loadProposals = useCallback(async () => {
    if (!seasonId) {
      setPendingProposals([])
      return
    }
    const reqId = ++loadReqIdRef.current
    try {
      const list = await getPendingQueueProposals(seasonId)
      if (!isMountedRef.current || reqId !== loadReqIdRef.current) return
      setPendingProposals(dedupeNewestPerSport(list))
      setNowMs(Date.now())
    } catch {
      // Keep current list on transient background refresh error
    }
  }, [seasonId])

  // Initial load on mount and season change
  useEffect(() => {
    void loadProposals()
  }, [loadProposals])

  // Realtime updates when any proposal is submitted or decided
  useAdminRealtimeTopics(
    ['queue_proposals'],
    () => {
      void loadProposals()
    },
    Boolean(seasonId)
  )

  // Refetch when tab becomes visible
  useEffect(() => {
    if (!seasonId || typeof document === 'undefined') return
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void loadProposals()
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [seasonId, loadProposals])

  // Keep relative timestamps fresh while proposals are visible
  useEffect(() => {
    if (pendingProposals.length === 0) return
    const interval = window.setInterval(() => {
      setNowMs(Date.now())
    }, 30_000)
    return () => window.clearInterval(interval)
  }, [pendingProposals.length])

  const playersById = useMemo(() => {
    const map = new Map<string, ResolvedPlayerInfo>()
    for (const p of players) {
      map.set(p.id, {
        name: p.name || 'Unknown player',
        codeLabel: formatPlayerCodeLabel(p.athlete_code, p.player_code)
      })
    }
    for (const extra of Object.values(extraPlayersById)) {
      if (!map.has(extra.id)) {
        map.set(extra.id, {
          name: extra.name || 'Unknown player',
          codeLabel: formatPlayerCodeLabel(extra.athlete_code, extra.player_code)
        })
      }
    }
    return map
  }, [players, extraPlayersById])

  // Fetch any player ids referenced in pending proposals that aren't already loaded in one query
  useEffect(() => {
    if (pendingProposals.length === 0) return
    const missingIds: string[] = []
    for (const proposal of pendingProposals) {
      for (const playerId of proposal.player_ids) {
        if (!playersById.has(playerId) && !missingFetchInFlightRef.current.has(playerId)) {
          missingIds.push(playerId)
        }
      }
    }
    const uniqueMissing = Array.from(new Set(missingIds))
    if (uniqueMissing.length === 0) return

    for (const id of uniqueMissing) {
      missingFetchInFlightRef.current.add(id)
    }

    let cancelled = false
    void getPlayersByIdsForProposal(uniqueMissing)
      .then((fetched) => {
        if (cancelled || !isMountedRef.current || fetched.length === 0) return
        setExtraPlayersById((prev) => {
          const next = { ...prev }
          for (const item of fetched) {
            next[item.id] = item
          }
          return next
        })
      })
      .catch(() => {
        // Fall back to "Unknown player" if lookup fails
      })

    return () => {
      cancelled = true
    }
  }, [pendingProposals, playersById])

  const scheduleRemoveResultBanner = useCallback((proposalId: string, durationMs: number) => {
    const existing = resultTimersRef.current.get(proposalId)
    if (existing) clearTimeout(existing)
    const timer = setTimeout(() => {
      resultTimersRef.current.delete(proposalId)
      if (!isMountedRef.current) return
      setResultBanners((prev) => {
        if (!(proposalId in prev)) return prev
        const next = { ...prev }
        delete next[proposalId]
        return next
      })
    }, durationMs)
    resultTimersRef.current.set(proposalId, timer)
  }, [])

  const handleAccept = async (proposal: QueueProposal) => {
    if (busyById[proposal.id]) return
    setBusyById((prev) => ({ ...prev, [proposal.id]: 'accept' }))
    setErrorById((prev) => {
      if (!(proposal.id in prev)) return prev
      const next = { ...prev }
      delete next[proposal.id]
      return next
    })

    try {
      const result = await acceptQueueProposal(proposal.id)
      if (!isMountedRef.current) return

      setPendingProposals((prev) => prev.filter((item) => item.id !== proposal.id))
      setExpandedIds((prev) => {
        if (!(proposal.id in prev)) return prev
        const next = { ...prev }
        delete next[proposal.id]
        return next
      })

      if (result.ok) {
        await onQueueChanged()
        if (!isMountedRef.current) return
        const summary = buildProposalAcceptSummary(result)
        setResultBanners((prev) => ({
          ...prev,
          [proposal.id]: { proposal, summary }
        }))
        scheduleRemoveResultBanner(proposal.id, ACCEPTED_BANNER_DURATION_MS)
      } else {
        setResultBanners((prev) => ({
          ...prev,
          [proposal.id]: { proposal, summary: 'Already handled' }
        }))
        scheduleRemoveResultBanner(proposal.id, ALREADY_HANDLED_DURATION_MS)
      }
    } catch (err) {
      if (!isMountedRef.current) return
      const message = getErrorMessage(err, 'Failed to accept queue proposal.')
      setErrorById((prev) => ({ ...prev, [proposal.id]: message }))
      toastError(message)
    } finally {
      if (isMountedRef.current) {
        setBusyById((prev) => {
          if (!(proposal.id in prev)) return prev
          const next = { ...prev }
          delete next[proposal.id]
          return next
        })
      }
    }
  }

  const handleReject = async (proposal: QueueProposal) => {
    if (busyById[proposal.id]) return
    setBusyById((prev) => ({ ...prev, [proposal.id]: 'reject' }))
    setErrorById((prev) => {
      if (!(proposal.id in prev)) return prev
      const next = { ...prev }
      delete next[proposal.id]
      return next
    })

    try {
      await rejectQueueProposal(proposal.id)
      if (!isMountedRef.current) return
      setPendingProposals((prev) => prev.filter((item) => item.id !== proposal.id))
      setExpandedIds((prev) => {
        if (!(proposal.id in prev)) return prev
        const next = { ...prev }
        delete next[proposal.id]
        return next
      })
    } catch (err) {
      if (!isMountedRef.current) return
      const message = getErrorMessage(err, 'Failed to reject queue proposal.')
      setErrorById((prev) => ({ ...prev, [proposal.id]: message }))
      toastError(message)
    } finally {
      if (isMountedRef.current) {
        setBusyById((prev) => {
          if (!(proposal.id in prev)) return prev
          const next = { ...prev }
          delete next[proposal.id]
          return next
        })
      }
    }
  }

  const visibleResultBanners = useMemo(
    () => Object.values(resultBanners),
    [resultBanners]
  )

  // Filter out any pending proposal currently showing its transient post-accept result
  const activePending = useMemo(
    () => pendingProposals.filter((p) => !(p.id in resultBanners)),
    [pendingProposals, resultBanners]
  )

  if (activePending.length === 0 && visibleResultBanners.length === 0) {
    return null
  }

  return (
    <div className="space-y-3 min-w-0 w-full" aria-label="Queue proposals">
      {visibleResultBanners.map(({ proposal, summary }) => (
        <div
          key={`result-${proposal.id}`}
          role="status"
          className="relative rounded-2xl bg-surface border border-border overflow-hidden shadow-sm"
        >
          <div aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-accent-bright" />
          <div className="p-4 pl-5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-accent-bright">
                Queue proposal
              </span>
              <span className="font-mono text-[11px] text-muted">{proposal.sport}</span>
            </div>
            <div className="flex items-center gap-2 text-xs font-medium text-text">
              <CheckCircle size={16} weight="fill" className="text-accent-bright shrink-0" />
              <span>{summary}</span>
            </div>
          </div>
        </div>
      ))}

      {activePending.map((proposal) => {
        const count = proposal.player_ids.length || proposal.player_count
        const resolvedRows = proposal.player_ids.map((id) => {
          const found = playersById.get(id)
          return {
            id,
            name: found?.name ?? 'Unknown player',
            codeLabel: found?.codeLabel ?? '-'
          }
        })
        const previewText = buildProposalPreviewText(
          resolvedRows.map((row) => row.name),
          3
        )
        const isExpanded = Boolean(expandedIds[proposal.id])
        const busyAction = busyById[proposal.id]
        const cardError = errorById[proposal.id]
        const relativeTime = formatRelativeSentTime(proposal.created_at, nowMs)

        return (
          <section
            key={proposal.id}
            aria-label={`${proposal.sport} queue proposal`}
            className="relative rounded-2xl bg-surface border border-border overflow-hidden shadow-sm"
          >
            <div aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-accent-bright" />

            <div className="p-4 pl-5 space-y-3">
              {/* Top row: mono label + relative time */}
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-accent-bright">
                  Queue proposal
                </span>
                {relativeTime && (
                  <span className="font-mono text-[11px] text-muted tabular-nums shrink-0">
                    {relativeTime}
                  </span>
                )}
              </div>

              {/* Title + preview names */}
              <div className="space-y-1 min-w-0">
                <h3 className="font-syne font-bold text-sm sm:text-base text-text tracking-tight">
                  {proposal.sport}: {count} {count === 1 ? 'player' : 'players'} sent
                </h3>
                {previewText && (
                  <p className="text-xs text-muted leading-relaxed break-words">{previewText}</p>
                )}
              </div>

              {/* Expandable ordered list */}
              {resolvedRows.length > 0 && (
                <div className="space-y-2">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedIds((prev) => ({
                        ...prev,
                        [proposal.id]: !prev[proposal.id]
                      }))
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-text transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright rounded-md"
                  >
                    <span>View order</span>
                    {isExpanded ? (
                      <CaretUp size={13} weight="bold" aria-hidden="true" />
                    ) : (
                      <CaretDown size={13} weight="bold" aria-hidden="true" />
                    )}
                  </button>

                  {isExpanded && (
                    <ol className="max-h-52 overflow-y-auto rounded-xl bg-bg border border-border divide-y divide-border">
                      {resolvedRows.map((row, idx) => (
                        <li
                          key={`${proposal.id}-${row.id}-${idx}`}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs min-w-0"
                        >
                          <span className="font-mono text-[11px] text-muted tabular-nums w-5 shrink-0 text-right">
                            {idx + 1}.
                          </span>
                          <span className="font-mono text-[11px] font-medium text-accent-bright tabular-nums shrink-0">
                            {row.codeLabel}
                          </span>
                          <span className="text-text truncate flex-1">{row.name}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}

              {cardError && (
                <div className="p-2.5 rounded-xl bg-error/10 border border-error/35 flex items-center gap-2 text-xs text-text">
                  <WarningCircle size={16} weight="regular" className="text-error shrink-0" />
                  <span>{cardError}</span>
                </div>
              )}

              {/* Accept / Reject actions */}
              <div className="flex items-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  isLoading={busyAction === 'accept'}
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleAccept(proposal)}
                  className="rounded-full min-h-[38px] px-4 flex-1 justify-center"
                >
                  Accept
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  isLoading={busyAction === 'reject'}
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleReject(proposal)}
                  className="rounded-full min-h-[38px] px-4 flex-1 justify-center"
                >
                  Reject
                </Button>
              </div>
            </div>
          </section>
        )
      })}
    </div>
  )
}
