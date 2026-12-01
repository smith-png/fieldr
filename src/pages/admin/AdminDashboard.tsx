import { logError } from '../../lib/logger'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  ArrowRight,
  ArrowsLeftRight,
  CircleNotch,
  Coins,
  EyeSlash,
  Megaphone,
  PaperPlaneTilt,
  ShieldCheck,
  Television,
  Users,
  X
} from '@phosphor-icons/react'
import { Button, EmptyState, ErrorState } from '../../components/ui'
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
import { SplashScreenSettingCard } from '../../components/admin/SplashScreenSettingCard'
import type { AdminTab, Player, PurseTransaction, Season, Team } from '../../types'

interface OwnerAnnouncementRow {
  id: string
  season_id: string
  message: string
  is_active: boolean
  created_at: string
}

const MAX_ANNOUNCEMENT_LENGTH = 200
const MAX_DISMISSED_ANNOUNCEMENT_IDS = 100
const DISMISSED_ANNOUNCEMENTS_KEY_PREFIX = 'fieldr_admin_dismissed_announcements_'

function getDismissedAnnouncementsStorageKey(seasonId: string): string {
  return `${DISMISSED_ANNOUNCEMENTS_KEY_PREFIX}${seasonId}`
}

function normalizeDismissedIds(ids: string[]): string[] {
  const seen = new Set<string>()
  const deduped: string[] = []
  for (const raw of ids) {
    if (typeof raw !== 'string') continue
    const trimmed = raw.trim()
    if (!trimmed || seen.has(trimmed)) continue
    seen.add(trimmed)
    deduped.push(trimmed)
  }
  return deduped.slice(-MAX_DISMISSED_ANNOUNCEMENT_IDS)
}

function readDismissedAnnouncementIds(seasonId?: string | null): string[] {
  if (!seasonId || typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(getDismissedAnnouncementsStorageKey(seasonId))
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return normalizeDismissedIds(parsed.filter((item): item is string => typeof item === 'string'))
  } catch {
    return []
  }
}

function writeDismissedAnnouncementIds(seasonId: string, ids: string[]): void {
  if (!seasonId || typeof window === 'undefined') return
  try {
    const capped = normalizeDismissedIds(ids)
    window.localStorage.setItem(
      getDismissedAnnouncementsStorageKey(seasonId),
      JSON.stringify(capped)
    )
  } catch {
    // Ignore storage quota or access errors
  }
}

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

  // Owner Announcements state
  const prefersReducedMotion = Boolean(useReducedMotion())
  const [announcementText, setAnnouncementText] = useState('')
  const [recentAnnouncements, setRecentAnnouncements] = useState<OwnerAnnouncementRow[]>([])
  const [isLoadingAnnouncements, setIsLoadingAnnouncements] = useState(false)
  const [announcementsError, setAnnouncementsError] = useState<string | null>(null)
  const [isSendingAnnouncement, setIsSendingAnnouncement] = useState(false)
  const [hidingAnnouncementId, setHidingAnnouncementId] = useState<string | null>(null)
  const [dismissedAnnouncementIds, setDismissedAnnouncementIds] = useState<string[]>(() =>
    readDismissedAnnouncementIds(activeSeason?.id)
  )
  const [confirmDismissId, setConfirmDismissId] = useState<string | null>(null)

  const isMountedRef = useRef(true)
  const latestReqIdRef = useRef(0)
  const announcementInFlightRef = useRef(false)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  useEffect(() => {
    setDismissedAnnouncementIds(readDismissedAnnouncementIds(activeSeason?.id))
    setConfirmDismissId(null)
  }, [activeSeason?.id])

  const loadAnnouncements = useCallback(async () => {
    const reqId = ++latestReqIdRef.current
    if (!supabase || !activeSeason?.id) {
      setRecentAnnouncements([])
      setAnnouncementsError(null)
      return
    }
    setIsLoadingAnnouncements(true)
    setAnnouncementsError(null)
    try {
      const { data, error } = await supabase
        .from('owner_announcements')
        .select('id, season_id, message, is_active, created_at')
        .eq('season_id', activeSeason.id)
        .order('created_at', { ascending: false })
        .limit(5)

      if (!isMountedRef.current || reqId !== latestReqIdRef.current) return

      if (error) {
        logError('Failed to load owner announcements:', error.message)
        setAnnouncementsError(error.message || 'Could not load recent announcements.')
        return
      }

      setRecentAnnouncements(Array.isArray(data) ? (data as OwnerAnnouncementRow[]) : [])
      setAnnouncementsError(null)
    } catch (err) {
      if (!isMountedRef.current || reqId !== latestReqIdRef.current) return
      logError('Failed to load owner announcements:', err)
      setAnnouncementsError(
        err instanceof Error ? err.message : 'Could not load recent announcements.'
      )
    } finally {
      if (isMountedRef.current && reqId === latestReqIdRef.current) {
        setIsLoadingAnnouncements(false)
      }
    }
  }, [activeSeason?.id])

  useEffect(() => {
    void loadAnnouncements()
  }, [loadAnnouncements])

  useAdminRealtimeTopics(
    ['owner_announcements'],
    () => {
      void loadAnnouncements()
    },
    Boolean(activeSeason?.id)
  )

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase || !activeSeason?.id || isSendingAnnouncement || announcementInFlightRef.current) {
      return
    }

    const trimmed = announcementText.trim()
    if (!trimmed) return
    if (trimmed.length > MAX_ANNOUNCEMENT_LENGTH) {
      toast.error(`Announcement must be ${MAX_ANNOUNCEMENT_LENGTH} characters or fewer.`)
      return
    }

    announcementInFlightRef.current = true
    setIsSendingAnnouncement(true)
    try {
      const { error } = await supabase.from('owner_announcements').insert({
        season_id: activeSeason.id,
        message: trimmed,
        is_active: true
      })

      if (error) {
        toast.error(error.message || 'Could not send announcement.')
        return
      }

      setAnnouncementText('')
      toast.success('Announcement sent to owners.')
      await loadAnnouncements()
    } catch (err) {
      logError('Failed to send announcement:', err)
      toast.error('Could not send announcement.')
    } finally {
      announcementInFlightRef.current = false
      setIsSendingAnnouncement(false)
    }
  }

  const dismissAnnouncements = useCallback(
    (idsToDismiss: string[]) => {
      if (!activeSeason?.id || idsToDismiss.length === 0) return
      const seasonId = activeSeason.id
      setDismissedAnnouncementIds((prev) => {
        const next = normalizeDismissedIds([...prev, ...idsToDismiss])
        writeDismissedAnnouncementIds(seasonId, next)
        return next
      })
      setConfirmDismissId((prev) => (prev && idsToDismiss.includes(prev) ? null : prev))
    },
    [activeSeason?.id]
  )

  const handleHideAnnouncement = async (announcementId: string): Promise<boolean> => {
    if (!supabase || !activeSeason?.id || hidingAnnouncementId || announcementInFlightRef.current) {
      return false
    }

    announcementInFlightRef.current = true
    setHidingAnnouncementId(announcementId)
    try {
      const { error } = await supabase
        .from('owner_announcements')
        .update({ is_active: false })
        .eq('id', announcementId)
        .eq('season_id', activeSeason.id)

      if (error) {
        toast.error(error.message || 'Could not hide announcement.')
        return false
      }

      setRecentAnnouncements((prev) =>
        prev.map((item) =>
          item.id === announcementId ? { ...item, is_active: false } : item
        )
      )
      setConfirmDismissId((prev) => (prev === announcementId ? null : prev))
      toast.success('Announcement hidden.')
      return true
    } catch (err) {
      logError('Failed to hide announcement:', err)
      toast.error('Could not hide announcement.')
      return false
    } finally {
      announcementInFlightRef.current = false
      setHidingAnnouncementId(null)
    }
  }

  const handleConfirmHideAndDismiss = async (announcementId: string) => {
    const hidden = await handleHideAnnouncement(announcementId)
    if (hidden) {
      dismissAnnouncements([announcementId])
    }
  }

  const dismissedAnnouncementIdSet = useMemo(
    () => new Set(dismissedAnnouncementIds),
    [dismissedAnnouncementIds]
  )

  const visibleAnnouncements = useMemo(
    () => recentAnnouncements.filter((item) => !dismissedAnnouncementIdSet.has(item.id)),
    [recentAnnouncements, dismissedAnnouncementIdSet]
  )

  const visibleHiddenIds = useMemo(
    () => visibleAnnouncements.filter((item) => !item.is_active).map((item) => item.id),
    [visibleAnnouncements]
  )

  const trimmedAnnouncement = announcementText.trim()
  const canSendAnnouncement =
    Boolean(supabase && activeSeason?.id) &&
    trimmedAnnouncement.length > 0 &&
    announcementText.length <= MAX_ANNOUNCEMENT_LENGTH &&
    !isSendingAnnouncement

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

      {/* Splash Screen Setting Card */}
      <SplashScreenSettingCard />

      {/* Owner Announcements Card */}
      <section className={ADMIN_CARD}>
        <div className={ADMIN_CARD_HEADER}>
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-surface-2 border border-border flex items-center justify-center shrink-0">
              <Megaphone size={18} weight="regular" className="text-accent-bright" />
            </span>
            <div className="min-w-0">
              <h2 className={ADMIN_CARD_TITLE}>Owner announcements</h2>
              <p className="text-xs text-muted mt-0.5">
                Broadcast a live banner update to team owners in this season.
              </p>
            </div>
          </div>
          <span className={ADMIN_COUNT_PILL}>{recentAnnouncements.length}</span>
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
              disabled={!supabase || !activeSeason?.id || isSendingAnnouncement}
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
              isLoading={isSendingAnnouncement}
              disabled={!canSendAnnouncement}
              className="rounded-full px-5"
            >
              Send
            </Button>
          </div>
        </form>

        <div className="pt-4 border-t border-border space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
              Recent announcements
            </span>
            <div className="flex items-center gap-3">
              {visibleHiddenIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => dismissAnnouncements(visibleHiddenIds)}
                  disabled={Boolean(hidingAnnouncementId)}
                  className="text-xs font-medium text-muted hover:text-text transition-colors disabled:opacity-45 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright rounded"
                >
                  Clear hidden
                </button>
              )}
              {isLoadingAnnouncements && (
                <CircleNotch
                  size={14}
                  weight="regular"
                  className="text-muted animate-spin motion-reduce:animate-none"
                />
              )}
            </div>
          </div>

          {announcementsError && recentAnnouncements.length === 0 ? (
            <ErrorState
              title="Could not load announcements"
              message={announcementsError}
              onRetry={() => void loadAnnouncements()}
              isRetrying={isLoadingAnnouncements}
              className="py-6"
            />
          ) : recentAnnouncements.length === 0 ? (
            <p className={`${ADMIN_WELL} px-4 py-4 text-xs text-muted text-center`}>
              No announcements sent for this season yet.
            </p>
          ) : visibleAnnouncements.length === 0 ? (
            <p className={`${ADMIN_WELL} px-4 py-4 text-xs text-muted text-center`}>
              No recent announcements. Dismissed items are only hidden from this list.
            </p>
          ) : (
            <ul>
              <AnimatePresence initial={false}>
                {visibleAnnouncements.map((item) => {
                  const isHiding = hidingAnnouncementId === item.id
                  const isConfirmingActiveDismiss = item.is_active && confirmDismissId === item.id
                  return (
                    <motion.li
                      key={item.id}
                      initial={false}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0, transition: { duration: 0.01 } }
                          : {
                              opacity: 0,
                              height: 0,
                              transition: { duration: 0.2, ease: 'easeOut' }
                            }
                      }
                      className="overflow-hidden"
                    >
                      <div className="pb-2">
                        <div
                          className={`${ADMIN_WELL} px-4 py-3 ${
                            item.is_active ? '' : 'opacity-60'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-1">
                              <p className="text-sm text-text break-words leading-snug">
                                {item.message}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-muted tabular-nums">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full border ${
                                    item.is_active
                                      ? 'bg-accent/10 border-accent-bright/30 text-accent-bright font-medium'
                                      : 'bg-surface-2 border-border text-muted'
                                  }`}
                                >
                                  {item.is_active ? 'Active' : 'Hidden'}
                                </span>
                                <span>{formatAnnouncementTime(item.created_at)}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                              {item.is_active && (
                                <button
                                  type="button"
                                  onClick={() => void handleHideAnnouncement(item.id)}
                                  disabled={Boolean(hidingAnnouncementId)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-2 border border-border text-xs font-medium text-muted hover:text-text hover:border-accent-bright/50 transition-colors disabled:opacity-45 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
                                >
                                  {isHiding ? (
                                    <CircleNotch
                                      size={13}
                                      weight="regular"
                                      className="animate-spin motion-reduce:animate-none"
                                    />
                                  ) : (
                                    <EyeSlash size={13} weight="regular" />
                                  )}
                                  <span>Hide</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  if (item.is_active) {
                                    setConfirmDismissId((prev) =>
                                      prev === item.id ? null : item.id
                                    )
                                  } else {
                                    dismissAnnouncements([item.id])
                                  }
                                }}
                                disabled={Boolean(hidingAnnouncementId)}
                                aria-label="Dismiss from list"
                                className="relative hit-44 w-8 h-8 rounded-full bg-surface-2 border border-border inline-flex items-center justify-center text-muted hover:text-text hover:border-accent-bright/50 transition-colors disabled:opacity-45 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
                              >
                                <X size={14} weight="bold" />
                              </button>
                            </div>
                          </div>

                          {isConfirmingActiveDismiss && (
                            <div className="mt-3 pt-2.5 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                              <p className="text-xs text-muted">
                                This is still visible to owners. Hide it and remove from list?
                              </p>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDismissId(null)}
                                  disabled={isHiding}
                                  className="px-3 py-1 rounded-full bg-surface-2 border border-border text-xs font-medium text-muted hover:text-text transition-colors disabled:opacity-45 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleConfirmHideAndDismiss(item.id)}
                                  disabled={Boolean(hidingAnnouncementId)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-btn-bg text-btn-fg text-xs font-medium hover:opacity-90 transition-opacity disabled:opacity-45 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
                                >
                                  {isHiding && (
                                    <CircleNotch
                                      size={12}
                                      weight="regular"
                                      className="animate-spin motion-reduce:animate-none"
                                    />
                                  )}
                                  <span>Hide and remove</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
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
