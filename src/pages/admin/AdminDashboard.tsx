import { logError } from '../../lib/logger'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowsLeftRight,
  CircleNotch,
  Coins,
  Megaphone,
  PaperPlaneTilt,
  ShieldCheck,
  Television,
  Users
} from '@phosphor-icons/react'
import { Button, EmptyState } from '../../components/ui'
import {
  ADMIN_CARD,
  ADMIN_CARD_HEADER,
  ADMIN_CARD_TITLE,
  ADMIN_COUNT_PILL,
  ADMIN_PAGE_HEADER,
  ADMIN_PAGE_TITLE,
  ADMIN_PAGE_WRAPPER,
  ADMIN_TABLE_SHELL,
  ADMIN_TEXTAREA,
  ADMIN_WELL
} from '../../components/admin/adminStyles'
import { supabase } from '../../lib/data/client'
import { useAdminRealtimeTopics } from '../../hooks/useAdminRealtime'
import { useToast } from '../../lib/ToastContext'
import type { AdminTab, Player, PurseTransaction, Season, Team } from '../../types'

interface OwnerAnnouncementRow {
  id: string
  season_id: string
  message: string
  is_active: boolean
  created_at: string
}

const MAX_ANNOUNCEMENT_LENGTH = 200

function formatAnnouncementTime(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
}

interface AdminDashboardProps {
  activeSeason: Season | null
  teams: Team[]
  players: Player[]
  transactions: PurseTransaction[]
  onGoToTab: (tab: AdminTab) => void
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  activeSeason,
  teams,
  players,
  transactions,
  onGoToTab
}) => {
  const toast = useToast()
  const safeTeams = Array.isArray(teams) ? teams : []
  const safePlayers = Array.isArray(players) ? players : []
  const safeTransactions = Array.isArray(transactions) ? transactions : []
  const totalPurse = safeTeams.reduce((acc, t) => acc + Number(t?.current_purse ?? 0), 0)
  const soldPlayers = safePlayers.filter((p) => p?.status === 'sold')
  const availablePlayers = safePlayers.filter((p) => p?.status === 'available')

  // Owner announcement state (a single live message per season, like the projector broadcast)
  const [announcementText, setAnnouncementText] = useState('')
  const [currentAnnouncement, setCurrentAnnouncement] = useState<OwnerAnnouncementRow | null>(null)
  const [isLoadingAnnouncement, setIsLoadingAnnouncement] = useState(false)
  const [announcementError, setAnnouncementError] = useState<string | null>(null)
  const [isAnnouncementPending, setIsAnnouncementPending] = useState(false)

  const isMountedRef = useRef(true)
  const latestReqIdRef = useRef(0)
  const announcementInFlightRef = useRef(false)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const loadAnnouncement = useCallback(async () => {
    const reqId = ++latestReqIdRef.current
    if (!supabase || !activeSeason?.id) {
      setCurrentAnnouncement(null)
      setAnnouncementError(null)
      return
    }
    setIsLoadingAnnouncement(true)
    setAnnouncementError(null)
    try {
      const { data, error } = await supabase
        .from('owner_announcements')
        .select('id, season_id, message, is_active, created_at')
        .eq('season_id', activeSeason.id)
        .maybeSingle()

      if (!isMountedRef.current || reqId !== latestReqIdRef.current) return

      if (error) {
        logError('Failed to load owner announcement:', error.message)
        setAnnouncementError(error.message || 'Could not load the owner announcement.')
        return
      }

      setCurrentAnnouncement((data as OwnerAnnouncementRow | null) ?? null)
    } catch (err) {
      if (!isMountedRef.current || reqId !== latestReqIdRef.current) return
      logError('Failed to load owner announcement:', err)
      setAnnouncementError(
        err instanceof Error ? err.message : 'Could not load the owner announcement.'
      )
    } finally {
      if (isMountedRef.current && reqId === latestReqIdRef.current) {
        setIsLoadingAnnouncement(false)
      }
    }
  }, [activeSeason?.id])

  useEffect(() => {
    void loadAnnouncement()
  }, [loadAnnouncement])

  useAdminRealtimeTopics(
    ['owner_announcements'],
    () => {
      void loadAnnouncement()
    },
    Boolean(activeSeason?.id)
  )

  const activeAnnouncementMessage = currentAnnouncement?.is_active
    ? currentAnnouncement.message.trim()
    : ''

  // Replaces the live announcement, or clears it when message is null
  const saveAnnouncement = async (message: string | null): Promise<boolean> => {
    if (!supabase || !activeSeason?.id || announcementInFlightRef.current) return false
    announcementInFlightRef.current = true
    setIsAnnouncementPending(true)
    try {
      const { error } = await supabase.rpc('set_owner_announcement', {
        p_season_id: activeSeason.id,
        p_message: message
      })
      if (error) {
        toast.error(error.message || 'Could not update the announcement.')
        return false
      }
      await loadAnnouncement()
      return true
    } catch (err) {
      logError('Failed to update owner announcement:', err)
      toast.error('Could not update the announcement.')
      return false
    } finally {
      announcementInFlightRef.current = false
      setIsAnnouncementPending(false)
    }
  }

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = announcementText.trim()
    if (!trimmed || isAnnouncementPending) return
    if (trimmed.length > MAX_ANNOUNCEMENT_LENGTH) {
      toast.error(`Announcement must be ${MAX_ANNOUNCEMENT_LENGTH} characters or fewer.`)
      return
    }
    if (await saveAnnouncement(trimmed)) {
      setAnnouncementText('')
      toast.success('Announcement sent to owners.')
    }
  }

  const handleClearAnnouncement = async () => {
    if (!activeAnnouncementMessage || isAnnouncementPending) return
    if (await saveAnnouncement(null)) {
      toast.success('Announcement cleared.')
    }
  }

  const trimmedAnnouncement = announcementText.trim()
  const canSendAnnouncement =
    Boolean(supabase && activeSeason?.id) &&
    trimmedAnnouncement.length > 0 &&
    announcementText.length <= MAX_ANNOUNCEMENT_LENGTH &&
    !isAnnouncementPending

  return (
    <div className={ADMIN_PAGE_WRAPPER}>
      <header className={ADMIN_PAGE_HEADER}>
        <h1 className={ADMIN_PAGE_TITLE}>
          {activeSeason?.name || 'Tournament Dashboard'}
        </h1>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <Button
            type="button"
            variant="primary"
            size="md"
            leftIcon={Television}
            onClick={() => onGoToTab('projector')}
            className="rounded-full px-5"
          >
            Switch Projector Scene
          </Button>
        </div>
      </header>

      {/* Top Two-Column Row: Season Overview & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Season Overview Stats Card */}
        <section className={ADMIN_CARD}>
          <div className={ADMIN_CARD_HEADER}>
            <h2 className={ADMIN_CARD_TITLE}>Overview</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Registered Teams */}
            <div className={`${ADMIN_WELL} p-5 flex flex-col justify-between gap-4`}>
              <div className="flex items-center justify-between gap-2 text-muted">
                <span className="text-sm font-medium text-muted">Registered Teams</span>
                <span className="w-9 h-9 rounded-full bg-surface-2 border border-border flex items-center justify-center shrink-0">
                  <ShieldCheck size={18} weight="regular" className="text-accent-bright" />
                </span>
              </div>
              <div className="flex items-end justify-between gap-2">
                <div className="font-syne font-bold text-3xl text-text tabular-nums">
                  {safeTeams.length}
                </div>
                <button
                  type="button"
                  onClick={() => onGoToTab('teams')}
                  className="relative hit-44 h-7 px-3 rounded-full bg-surface-2 border border-border text-xs font-medium text-accent-bright hover:border-accent-bright transition-colors cursor-pointer"
                >
                  View
                </button>
              </div>
            </div>

            {/* Player Pool */}
            <div className={`${ADMIN_WELL} p-5 flex flex-col justify-between gap-4`}>
              <div className="flex items-center justify-between gap-2 text-muted">
                <span className="text-sm font-medium text-muted">Player Pool</span>
                <span className="w-9 h-9 rounded-full bg-surface-2 border border-border flex items-center justify-center shrink-0">
                  <Users size={18} weight="regular" className="text-accent-bright" />
                </span>
              </div>
              <div>
                <div className="font-syne font-bold text-3xl text-text tabular-nums">
                  {safePlayers.length}
                </div>
                <div className="text-xs text-muted mt-1.5 flex items-center gap-2 flex-wrap">
                  <span className="text-accent-bright font-medium tabular-nums">
                    {soldPlayers.length} drafted
                  </span>
                  <span>·</span>
                  <span className="tabular-nums">{availablePlayers.length} available</span>
                </div>
              </div>
            </div>

            {/* Total Active Purse */}
            <div className={`${ADMIN_WELL} p-5 flex flex-col justify-between gap-4`}>
              <div className="flex items-center justify-between gap-2 text-muted">
                <span className="text-sm font-medium text-muted">Total Active Purse</span>
                <span className="w-9 h-9 rounded-full bg-surface-2 border border-border flex items-center justify-center shrink-0">
                  <Coins size={18} weight="regular" className="text-points" />
                </span>
              </div>
              <div className="font-syne font-bold text-3xl text-points tabular-nums">
                {totalPurse.toLocaleString()}
              </div>
            </div>

            {/* Purse Transactions */}
            <div className={`${ADMIN_WELL} p-5 flex flex-col justify-between gap-4`}>
              <div className="flex items-center justify-between gap-2 text-muted">
                <span className="text-sm font-medium text-muted">Purse Transactions</span>
                <span className="w-9 h-9 rounded-full bg-surface-2 border border-border flex items-center justify-center shrink-0">
                  <ArrowsLeftRight size={18} weight="regular" className="text-muted" />
                </span>
              </div>
              <div className="font-syne font-bold text-3xl text-text tabular-nums">
                {safeTransactions.length}
              </div>
            </div>
          </div>
        </section>

        {/* Quick Actions Card */}
        <section className={ADMIN_CARD}>
          <div className={ADMIN_CARD_HEADER}>
            <h2 className={ADMIN_CARD_TITLE}>Quick Actions</h2>
          </div>

          <div className="grid grid-cols-1 gap-3">
            <button
              type="button"
              onClick={() => onGoToTab('players')}
              className={`${ADMIN_WELL} px-4 py-3.5 hover:border-accent-bright text-left transition-colors flex items-center justify-between gap-3 group cursor-pointer`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-full bg-surface-2 border border-border flex items-center justify-center shrink-0">
                  <Users size={18} weight="regular" className="text-accent-bright" />
                </span>
                <span className="text-sm font-medium text-text group-hover:text-accent-bright transition-colors truncate">
                  Register New Player
                </span>
              </div>
              <ArrowRight size={16} weight="regular" className="text-muted group-hover:text-accent-bright shrink-0 transition-colors" />
            </button>

            <button
              type="button"
              onClick={() => onGoToTab('teams')}
              className={`${ADMIN_WELL} px-4 py-3.5 hover:border-accent-bright text-left transition-colors flex items-center justify-between gap-3 group cursor-pointer`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-full bg-surface-2 border border-border flex items-center justify-center shrink-0">
                  <ShieldCheck size={18} weight="regular" className="text-accent-bright" />
                </span>
                <span className="text-sm font-medium text-text group-hover:text-accent-bright transition-colors truncate">
                  Create New Franchise Team
                </span>
              </div>
              <ArrowRight size={16} weight="regular" className="text-muted group-hover:text-accent-bright shrink-0 transition-colors" />
            </button>

            <button
              type="button"
              onClick={() => onGoToTab('purses')}
              className={`${ADMIN_WELL} px-4 py-3.5 hover:border-accent-bright text-left transition-colors flex items-center justify-between gap-3 group cursor-pointer`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-full bg-surface-2 border border-border flex items-center justify-center shrink-0">
                  <Coins size={18} weight="regular" className="text-points" />
                </span>
                <span className="text-sm font-medium text-text group-hover:text-accent-bright transition-colors truncate">
                  Reset Starting Purses
                </span>
              </div>
              <ArrowRight size={16} weight="regular" className="text-muted group-hover:text-accent-bright shrink-0 transition-colors" />
            </button>

            <button
              type="button"
              onClick={() => onGoToTab('projector')}
              className={`${ADMIN_WELL} px-4 py-3.5 hover:border-accent-bright text-left transition-colors flex items-center justify-between gap-3 group cursor-pointer`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-full bg-surface-2 border border-border flex items-center justify-center shrink-0">
                  <Television size={18} weight="regular" className="text-accent-bright" />
                </span>
                <span className="text-sm font-medium text-text group-hover:text-accent-bright transition-colors truncate">
                  Broadcast Player Spotlight
                </span>
              </div>
              <ArrowRight size={16} weight="regular" className="text-muted group-hover:text-accent-bright shrink-0 transition-colors" />
            </button>
          </div>
        </section>
      </div>

      {/* Owner Announcement Card */}
      <section className={ADMIN_CARD}>
        <div className={ADMIN_CARD_HEADER}>
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-surface-2 border border-border flex items-center justify-center shrink-0">
              <Megaphone size={18} weight="regular" className="text-accent-bright" />
            </span>
            <div className="min-w-0">
              <h2 className={ADMIN_CARD_TITLE}>Owner announcement</h2>
              <p className="text-xs text-muted mt-0.5">
                One live banner for team owners in this season. Sending replaces it.
              </p>
            </div>
          </div>
          <span className={ADMIN_COUNT_PILL}>{activeAnnouncementMessage ? 'Live' : 'Off'}</span>
        </div>

        <form onSubmit={handleSendAnnouncement} className="space-y-3">
          <div>
            <label htmlFor="owner-announcement-input" className="sr-only">
              Announcement message
            </label>
            <textarea
              id="owner-announcement-input"
              rows={2}
              maxLength={MAX_ANNOUNCEMENT_LENGTH}
              value={announcementText}
              onChange={(e) => setAnnouncementText(e.target.value)}
              disabled={!supabase || !activeSeason?.id || isAnnouncementPending}
              placeholder={
                activeSeason
                  ? 'Write a short update for team owners...'
                  : 'Select an active season to send announcements.'
              }
              className={ADMIN_TEXTAREA}
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="font-mono text-xs tabular-nums text-muted">
              {announcementText.length} / {MAX_ANNOUNCEMENT_LENGTH}
            </span>
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              leftIcon={PaperPlaneTilt}
              isLoading={isAnnouncementPending}
              disabled={!canSendAnnouncement}
              className="rounded-full px-5"
            >
              {activeAnnouncementMessage ? 'Replace' : 'Send'}
            </Button>
          </div>
        </form>

        <div className="pt-4 border-t border-border space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
              Live now
            </span>
            {isLoadingAnnouncement && (
              <CircleNotch
                size={14}
                weight="regular"
                className="text-muted animate-spin motion-reduce:animate-none"
              />
            )}
          </div>

          {announcementError && !currentAnnouncement ? (
            <div className={`${ADMIN_WELL} px-4 py-4 text-center space-y-2`}>
              <p className="text-xs text-error">{announcementError}</p>
              <button
                type="button"
                onClick={() => void loadAnnouncement()}
                className="text-xs font-medium text-muted hover:text-text transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright rounded"
              >
                Retry
              </button>
            </div>
          ) : activeAnnouncementMessage ? (
            <div
              className={`${ADMIN_WELL} px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm text-text break-words leading-snug">
                  {activeAnnouncementMessage}
                </p>
                <span className="block text-[11px] font-mono text-muted tabular-nums">
                  {currentAnnouncement ? formatAnnouncementTime(currentAnnouncement.created_at) : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleClearAnnouncement()}
                disabled={isAnnouncementPending}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-2 border border-border text-xs font-medium text-muted hover:text-text hover:border-accent-bright/50 transition-colors disabled:opacity-45 cursor-pointer shrink-0 self-start sm:self-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
              >
                Clear
              </button>
            </div>
          ) : (
            <p className={`${ADMIN_WELL} px-4 py-4 text-xs text-muted text-center`}>
              No announcement is live for this season.
            </p>
          )}
        </div>
      </section>

      {/* Recent Purse Activity Card */}
      <section className={ADMIN_CARD}>
        <div className={ADMIN_CARD_HEADER}>
          <h2 className={ADMIN_CARD_TITLE}>Recent Purse Activity</h2>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onGoToTab('purses')}
            className="rounded-full self-start sm:self-auto"
          >
            Manage purses
          </Button>
        </div>

        {safeTransactions.length === 0 ? (
          <EmptyState
            icon={Coins}
            title="No transactions recorded yet"
            description="Purse adjustments and player auction deductions for this season will appear here."
          />
        ) : (
          <div className={ADMIN_TABLE_SHELL}>
            <div className="overflow-x-auto thin-scrollbar">
              <table className="w-full min-w-[640px] text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-2 text-muted font-mono uppercase tracking-wider text-[11px]">
                    <th className="py-3.5 px-4 font-normal whitespace-nowrap">Team</th>
                    <th className="py-3.5 px-4 font-normal whitespace-nowrap">Type</th>
                    <th className="py-3.5 px-4 font-normal text-right whitespace-nowrap">Amount</th>
                    <th className="py-3.5 px-4 font-normal text-right whitespace-nowrap">Balance</th>
                    <th className="py-3.5 px-4 font-normal whitespace-nowrap">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {safeTransactions.slice(0, 6).map((tx) => {
                    const team = safeTeams.find((t) => t.id === tx.team_id)
                    const isDebit = tx.type === 'deduct' || tx.type === 'purchase'
                    const isCredit = tx.type === 'add' || tx.type === 'refund'
                    return (
                      <tr key={tx.id} className="hover:bg-surface-2/50 transition-colors">
                        <td className="py-3.5 px-4 font-medium text-text whitespace-nowrap">
                          <span className="flex items-center gap-2.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0 border border-border"
                              style={{ backgroundColor: team?.color || 'var(--accent)' }}
                            />
                            <span>{team?.name || 'Team'}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-mono uppercase text-[11px] ${
                              isDebit
                                ? 'bg-error/10 border-error/25 text-error font-medium'
                                : isCredit
                                ? 'bg-accent/10 border-accent-bright/30 text-accent-bright font-medium'
                                : 'bg-surface-2 border-border text-muted'
                            }`}
                          >
                            {tx.type}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-text whitespace-nowrap">
                          {isDebit ? '-' : '+'}
                          {Math.abs(Number(tx?.amount ?? 0)).toLocaleString()}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-points font-semibold whitespace-nowrap">
                          {Number(tx?.balance_after ?? 0).toLocaleString()}
                        </td>
                        <td className="py-3.5 px-4 text-muted text-xs truncate max-w-xs">
                          {tx.reason || 'Manual ledger action'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
