import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CaretDown,
  ChatCircle,
  Check,
  Copy,
  DownloadSimple,
  FilmSlate,
  InstagramLogo,
  MagnifyingGlass,
  Phone,
  Trash,
  Users,
  WarningCircle,
  X
} from '@phosphor-icons/react'
import {
  deleteReelSubmissions,
  listReelSubmissions,
  reelParticipantsToCsv,
  reelSubmissionsToCsv,
  updateReelSubmission
} from '../../lib/data'
import { ACADEMIC_YEAR_VALUES, getAcademicYearLabel } from '../../lib/academicYears'
import { useToast } from '../../lib/ToastContext'
import { getErrorMessage } from '../../lib/errors'
import {
  formatReelDateTime,
  formatReelDayHeader,
  formatReelRelative,
  normaliseReelName
} from '../../lib/reelFormat'
import { useAdminRealtimeTopics } from '../../hooks/useAdminRealtime'
import { Button, Dialog, EmptyState, Pagination, SkeletonBlock } from '../ui'
import {
  ADMIN_CARD,
  ADMIN_CARD_HEADER,
  ADMIN_CARD_TITLE,
  ADMIN_COUNT_PILL,
  ADMIN_DIALOG_CLASS,
  ADMIN_ICON_BTN,
  ADMIN_ICON_BTN_DANGER,
  ADMIN_INPUT,
  ADMIN_PILL_BAR,
  ADMIN_PILL_BAR_OUTER,
  ADMIN_SELECT,
  ADMIN_TEXTAREA,
  ADMIN_WELL
} from './adminStyles'
import type {
  AcademicYear,
  ReelParticipation,
  ReelSubmission,
  ReelSubmissionStatus
} from '../../types'

type StatusFilter = 'all' | ReelSubmissionStatus
type YearFilter = 'all' | AcademicYear
type TypeFilter = 'all' | ReelParticipation
type SortMode = 'newest' | 'oldest' | 'name' | 'team_size'

const PAGE_SIZE = 15

const STATUS_LABEL: Record<ReelSubmissionStatus, string> = {
  pending: 'Pending',
  approved: 'Confirmed',
  rejected: 'Rejected'
}

const STATUS_PILL: Record<ReelSubmissionStatus, string> = {
  pending: 'bg-surface-2 border-border text-muted',
  approved: 'bg-surface border-accent-bright text-accent-bright',
  rejected: 'bg-surface border-error/50 text-error'
}

const STATUS_DOT: Record<ReelSubmissionStatus, string> = {
  pending: 'bg-muted',
  approved: 'bg-accent-bright',
  rejected: 'bg-error'
}

const STATUS_RIM: Record<ReelSubmissionStatus, string> = {
  pending: 'border-l-[3px] border-l-muted/50',
  approved: 'border-l-[3px] border-l-accent-bright',
  rejected: 'border-l-[3px] border-l-error'
}

function getEntrantLabel(row: ReelSubmission): string {
  if (row.participation === 'team' && row.team_name.trim()) {
    return row.team_name.trim()
  }
  return normaliseReelName(row.full_name) || row.full_name
}

function getParticipantCount(row: ReelSubmission): number {
  return row.participation === 'team' ? row.team_members.length + 1 : 1
}

function localDayKey(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'unknown'
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`
}

function digitsOnlyPhone(value: string): string {
  const d = value.replace(/\D/g, '')
  if (d.length === 12 && d.startsWith('91')) return d.slice(2)
  return d
}

function downloadCsv(filename: string, content: string): void {
  const blob = new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

type ClearAction =
  | { kind: 'delete-one'; row: ReelSubmission }
  | { kind: 'rejected' }
  | { kind: 'all' }

export const ReelSubmissionsCard: React.FC = () => {
  const { showToast } = useToast()

  const [rows, setRows] = useState<ReelSubmission[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [yearFilter, setYearFilter] = useState<YearFilter>('all')
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [sortMode, setSortMode] = useState<SortMode>('newest')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [clearAction, setClearAction] = useState<ClearAction | null>(null)
  const [isClearing, setIsClearing] = useState(false)

  const load = useCallback(async (options?: { silent?: boolean }) => {
    const silent = Boolean(options?.silent)
    try {
      if (!silent) setIsLoading(true)
      setLoadError(null)
      setRows(await listReelSubmissions())
    } catch (err: unknown) {
      if (!silent) {
        setLoadError(getErrorMessage(err, 'Could not load registrations.'))
      }
    } finally {
      if (!silent) setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useAdminRealtimeTopics(['reels'], () => {
    void load({ silent: true })
  })

  const summary = useMemo(() => {
    const statusCounts = { all: rows.length, pending: 0, approved: 0, rejected: 0 }
    const yearCounts: Record<AcademicYear, number> = {
      '1st': 0,
      '2nd': 0,
      '3rd': 0,
      Final: 0
    }
    let participants = 0
    let teamCount = 0
    let soloCount = 0
    const categories = new Set<string>()

    for (const r of rows) {
      statusCounts[r.status] += 1
      if (r.category.trim()) categories.add(r.category.trim())
      if (r.participation === 'team') {
        teamCount += 1
        participants += r.team_members.length + 1
      } else {
        soloCount += 1
        participants += 1
      }
      yearCounts[r.academic_year] += 1
      for (const m of r.team_members) {
        if (
          m.academic_year === '1st' ||
          m.academic_year === '2nd' ||
          m.academic_year === '3rd' ||
          m.academic_year === 'Final'
        ) {
          yearCounts[m.academic_year] += 1
        }
      }
    }

    return {
      statusCounts,
      yearCounts,
      participants,
      teamCount,
      soloCount,
      hasMultipleCategories: categories.size > 1
    }
  }, [rows])

  // Attention flags per row ID
  const attentionMap = useMemo(() => {
    const rollToRegIds = new Map<string, Set<string>>()
    const selfDuplicateRegIds = new Set<string>()

    for (const r of rows) {
      const seenInRow = new Set<string>()
      const rolls = [r.roll_no.trim(), ...r.team_members.map((m) => m.roll_no.trim())].filter(
        Boolean
      )
      for (const roll of rolls) {
        if (seenInRow.has(roll)) {
          selfDuplicateRegIds.add(r.id)
        }
        seenInRow.add(roll)
        if (r.status !== 'rejected') {
          let set = rollToRegIds.get(roll)
          if (!set) {
            set = new Set<string>()
            rollToRegIds.set(roll, set)
          }
          set.add(r.id)
        }
      }
    }

    const crossRepeatedRolls = new Set<string>()
    for (const [roll, regSet] of rollToRegIds) {
      if (regSet.size > 1) crossRepeatedRolls.add(roll)
    }

    const map = new Map<
      string,
      { rollRepeated: boolean; teamOfOne: boolean; missingConsent: boolean }
    >()
    for (const r of rows) {
      const rolls = [r.roll_no.trim(), ...r.team_members.map((m) => m.roll_no.trim())].filter(
        Boolean
      )
      const rollRepeated =
        selfDuplicateRegIds.has(r.id) ||
        (r.status !== 'rejected' && rolls.some((roll) => crossRepeatedRolls.has(roll)))
      const teamOfOne = r.participation === 'team' && r.team_members.length === 0
      const missingConsent = !(r.consent_original && r.consent_rules && r.consent_share)
      map.set(r.id, { rollRepeated, teamOfOne, missingConsent })
    }
    return map
  }, [rows])

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = rows.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false
      if (typeFilter !== 'all' && r.participation !== typeFilter) return false
      if (yearFilter !== 'all') {
        const matchesYear =
          r.academic_year === yearFilter ||
          r.team_members.some((m) => m.academic_year === yearFilter)
        if (!matchesYear) return false
      }
      if (!q) return true
      if (
        r.full_name.toLowerCase().includes(q) ||
        r.roll_no.toLowerCase().includes(q) ||
        r.team_name.toLowerCase().includes(q) ||
        (r.ref_code && r.ref_code.toLowerCase().includes(q)) ||
        r.whatsapp.toLowerCase().includes(q) ||
        r.instagram.toLowerCase().includes(q)
      ) {
        return true
      }
      return r.team_members.some(
        (m) => m.name.toLowerCase().includes(q) || m.roll_no.toLowerCase().includes(q)
      )
    })

    const sorted = [...list]
    if (sortMode === 'newest') {
      sorted.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    } else if (sortMode === 'oldest') {
      sorted.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    } else if (sortMode === 'name') {
      sorted.sort((a, b) => getEntrantLabel(a).localeCompare(getEntrantLabel(b)))
    } else if (sortMode === 'team_size') {
      sorted.sort((a, b) => {
        const diff = getParticipantCount(b) - getParticipantCount(a)
        return diff !== 0 ? diff : Date.parse(b.created_at) - Date.parse(a.created_at)
      })
    }
    return sorted
  }, [rows, statusFilter, yearFilter, typeFilter, search, sortMode])

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageRows = filteredAndSorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const showDayHeaders = sortMode === 'newest' || sortMode === 'oldest'

  const dayGroups = useMemo(() => {
    if (!showDayHeaders) return [{ key: 'flat', label: '', items: pageRows }]
    const groups: { key: string; label: string; items: ReelSubmission[] }[] = []
    for (const row of pageRows) {
      const key = localDayKey(row.created_at)
      const last = groups[groups.length - 1]
      if (last && last.key === key) {
        last.items.push(row)
      } else {
        groups.push({
          key,
          label: formatReelDayHeader(row.created_at) || 'Unknown date',
          items: [row]
        })
      }
    }
    return groups
  }, [showDayHeaders, pageRows])

  const replaceRow = (next: ReelSubmission) =>
    setRows((prev) => prev.map((r) => (r.id === next.id ? next : r)))

  const setStatus = async (row: ReelSubmission, status: ReelSubmissionStatus) => {
    if (busyId || row.status === status) return
    try {
      setBusyId(row.id)
      replaceRow(await updateReelSubmission(row.id, { status }))
      showToast(`Marked ${STATUS_LABEL[status].toLowerCase()}`, 'success')
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Could not update the registration'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const saveNote = async (row: ReelSubmission) => {
    const note = (noteDrafts[row.id] ?? row.admin_note).trim()
    if (busyId || note === row.admin_note) return
    try {
      setBusyId(row.id)
      replaceRow(await updateReelSubmission(row.id, { admin_note: note }))
      showToast('Note saved', 'success')
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Could not save the note'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const copyValue = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      showToast(`${label} copied`, 'success')
    } catch {
      showToast(`Could not copy ${label.toLowerCase()}`, 'error')
    }
  }

  const exportRegistrationsCsv = () => {
    if (filteredAndSorted.length === 0) return
    const dateStamp = new Date().toISOString().slice(0, 10)
    downloadCsv(`reel-registrations-${dateStamp}.csv`, reelSubmissionsToCsv(filteredAndSorted))
  }

  const exportParticipantsCsv = () => {
    if (filteredAndSorted.length === 0) return
    const dateStamp = new Date().toISOString().slice(0, 10)
    downloadCsv(`reel-participants-${dateStamp}.csv`, reelParticipantsToCsv(filteredAndSorted))
  }

  const confirmClear = async () => {
    if (!clearAction || isClearing) return
    let ids: string[]
    if (clearAction.kind === 'delete-one') ids = [clearAction.row.id]
    else if (clearAction.kind === 'rejected')
      ids = rows.filter((r) => r.status === 'rejected').map((r) => r.id)
    else ids = rows.map((r) => r.id)
    try {
      setIsClearing(true)
      await deleteReelSubmissions(ids)
      const gone = new Set(ids)
      setRows((prev) => prev.filter((r) => !gone.has(r.id)))
      setClearAction(null)
      showToast(
        ids.length === 1 ? 'Registration deleted' : `${ids.length} registrations deleted`,
        'success'
      )
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Could not delete registrations'), 'error')
    } finally {
      setIsClearing(false)
    }
  }

  const filterOptions: { value: StatusFilter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'pending', label: 'Pending' },
    { value: 'approved', label: 'Confirmed' },
    { value: 'rejected', label: 'Rejected' }
  ]

  const renderRow = (row: ReelSubmission) => {
    const isExpanded = expandedId === row.id
    const isBusy = busyId === row.id
    const entrant = getEntrantLabel(row)
    const leadDisplayName = normaliseReelName(row.full_name) || row.full_name
    const participantCount = getParticipantCount(row)
    const attention = attentionMap.get(row.id)
    const leadPhoneDigits = digitsOnlyPhone(row.whatsapp)
    const fullCreated = formatReelDateTime(row.created_at)
    const fullReviewed = formatReelDateTime(row.reviewed_at)
    const fullEdited = formatReelDateTime(row.edited_at)
    const leadFirstName = leadDisplayName.trim().split(/\s+/)[0] || leadDisplayName
    const statusText = STATUS_LABEL[row.status]
    const origin = typeof window !== 'undefined' ? window.location.origin : ''
    const statusLink = row.ref_code
      ? `${origin}/reels/status?ref=${encodeURIComponent(row.ref_code)}`
      : `${origin}/reels/status`
    const chatMessage = row.ref_code
      ? `Hi ${leadFirstName}, your reel registration ${row.ref_code} is ${statusText}. You can check or edit it here: ${statusLink}`
      : `Hi ${leadFirstName}, your reel registration is ${statusText}. You can check or edit it here: ${statusLink}`
    const chatHref = leadPhoneDigits
      ? `https://wa.me/91${leadPhoneDigits}?text=${encodeURIComponent(chatMessage)}`
      : ''

    return (
      <li
        key={row.id}
        className={`${ADMIN_WELL} ${STATUS_RIM[row.status]} p-4 space-y-3 min-w-0`}
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
          <div className="space-y-1.5 min-w-0">
            {/* Line 1: entrant */}
            <p className="font-syne font-bold text-base text-text leading-snug break-words">
              {entrant}
            </p>

            {/* Line 2: Lead + roll chip + year chip */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
              <span className="break-words">Lead {leadDisplayName}</span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface-2 border border-border font-mono tabular-nums text-[11px] text-text">
                {row.roll_no}
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface-2 border border-border text-[11px] text-muted">
                {getAcademicYearLabel(row.academic_year)}
              </span>
            </div>

            {/* Line 3: type, category (if multiple), ref code, instagram, attention chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-2 border border-border text-[11px] text-muted">
                {row.participation === 'team' ? `Team of ${participantCount}` : 'Solo'}
              </span>
              {summary.hasMultipleCategories && row.category && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-2 border border-border text-[11px] text-muted">
                  {row.category}
                </span>
              )}
              {row.ref_code && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-2 border border-border font-mono tabular-nums text-[11px] text-text">
                  {row.ref_code}
                </span>
              )}
              {row.instagram && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-surface-2 border border-border font-mono text-[11px] text-muted">
                  <InstagramLogo size={12} weight="regular" />
                  <span>@{row.instagram}</span>
                </span>
              )}
              {row.edited_at && (
                <span
                  title={formatReelRelative(row.edited_at) || undefined}
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-2 border border-border text-[11px] text-muted"
                >
                  Edited
                </span>
              )}
              {attention?.rollRepeated && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-error/50 text-[11px] font-medium text-error">
                  <WarningCircle size={12} weight="regular" />
                  <span>Roll repeated</span>
                </span>
              )}
              {attention?.teamOfOne && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-error/50 text-[11px] font-medium text-error">
                  <WarningCircle size={12} weight="regular" />
                  <span>Team of 1</span>
                </span>
              )}
              {attention?.missingConsent && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-error/50 text-[11px] font-medium text-error">
                  <WarningCircle size={12} weight="regular" />
                  <span>Missing consent</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-medium ${STATUS_PILL[row.status]}`}
            >
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[row.status]}`}
              />
              <span>{STATUS_LABEL[row.status]}</span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {row.status === 'pending' && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => void setStatus(row, 'approved')}
                  className="rounded-full"
                >
                  Confirm
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => void setStatus(row, 'rejected')}
                  className="rounded-full"
                >
                  Reject
                </Button>
              </>
            )}
            {row.status === 'approved' && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => void setStatus(row, 'rejected')}
                  className="rounded-full"
                >
                  Reject
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => void setStatus(row, 'pending')}
                  className="rounded-full"
                >
                  Back to pending
                </Button>
              </>
            )}
            {row.status === 'rejected' && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => void setStatus(row, 'approved')}
                  className="rounded-full"
                >
                  Confirm
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => void setStatus(row, 'pending')}
                  className="rounded-full"
                >
                  Back to pending
                </Button>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span
              title={fullCreated || undefined}
              className="text-xs font-mono text-muted tabular-nums"
            >
              {formatReelRelative(row.created_at)}
            </span>
            <button
              type="button"
              aria-label={`Delete registration for ${entrant}`}
              onClick={() => setClearAction({ kind: 'delete-one', row })}
              className={ADMIN_ICON_BTN_DANGER}
            >
              <Trash size={15} weight="regular" />
            </button>
            <button
              type="button"
              aria-expanded={isExpanded}
              aria-label={isExpanded ? 'Hide details' : 'Show details'}
              onClick={() => setExpandedId(isExpanded ? null : row.id)}
              className={ADMIN_ICON_BTN}
            >
              <CaretDown
                size={15}
                weight="regular"
                className={`transition-transform motion-reduce:transition-none ${
                  isExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>
        </div>

        {isExpanded && (
          <div className="pt-4 border-t border-border space-y-5 text-xs">
            {/* Contact */}
            <div className="space-y-2.5">
              <h3 className="font-syne font-bold text-xs uppercase tracking-wider text-muted">
                Contact
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5 min-w-0">
                  <p className="text-muted">Lead WhatsApp</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-text tabular-nums">{row.whatsapp}</span>
                    {leadPhoneDigits && (
                      <>
                        <button
                          type="button"
                          onClick={() => void copyValue(leadPhoneDigits, 'WhatsApp number')}
                          aria-label={`Copy WhatsApp number for ${leadDisplayName}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-border bg-surface-2 text-[11px] text-muted hover:text-text cursor-pointer"
                        >
                          <Copy size={12} weight="regular" />
                          <span>Copy</span>
                        </button>
                        <a
                          href={`tel:+91${leadPhoneDigits}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-border bg-surface-2 text-[11px] text-text hover:border-accent-bright"
                        >
                          <Phone size={12} weight="regular" />
                          <span>Call</span>
                        </a>
                        <a
                          href={chatHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-border bg-surface-2 text-[11px] text-accent-bright hover:border-accent-bright"
                        >
                          <ChatCircle size={12} weight="regular" />
                          <span>Chat</span>
                        </a>
                      </>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5 min-w-0">
                  <p className="text-muted">Instagram</p>
                  {row.instagram ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`https://instagram.com/${encodeURIComponent(row.instagram)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-accent-bright hover:underline break-all"
                      >
                        @{row.instagram}
                      </a>
                      <button
                        type="button"
                        onClick={() => void copyValue(`@${row.instagram}`, 'Instagram handle')}
                        aria-label={`Copy Instagram handle @${row.instagram}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-border bg-surface-2 text-[11px] text-muted hover:text-text cursor-pointer"
                      >
                        <Copy size={12} weight="regular" />
                        <span>Copy</span>
                      </button>
                    </div>
                  ) : (
                    <p className="text-muted">Not provided</p>
                  )}
                </div>

                {row.ref_code && (
                  <div className="space-y-1.5 min-w-0">
                    <p className="text-muted">Reference code</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-text tabular-nums">{row.ref_code}</span>
                      <button
                        type="button"
                        onClick={() => void copyValue(row.ref_code || '', 'Reference code')}
                        aria-label={`Copy reference code ${row.ref_code}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-border bg-surface-2 text-[11px] text-muted hover:text-text cursor-pointer"
                      >
                        <Copy size={12} weight="regular" />
                        <span>Copy</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Team */}
            {(row.participation === 'team' || row.team_members.length > 0) && (
              <div className="pt-3 border-t border-border space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-syne font-bold text-xs uppercase tracking-wider text-muted">
                    Team
                  </h3>
                  <span className="text-[11px] font-mono tabular-nums text-muted">
                    {participantCount} {participantCount === 1 ? 'person' : 'people'}
                  </span>
                </div>
                <div className="overflow-x-auto rounded-xl border border-border bg-surface">
                  <table className="w-full text-left border-collapse text-xs leading-tight">
                    <thead>
                      <tr className="border-b border-border bg-surface-2/60 text-[11px] text-muted">
                        <th className="py-1.5 pl-2.5 pr-1.5 font-medium whitespace-nowrap w-7">
                          #
                        </th>
                        <th className="py-1.5 px-2.5 font-medium whitespace-nowrap">Name</th>
                        <th className="py-1.5 px-2.5 font-medium whitespace-nowrap">Roll</th>
                        <th className="py-1.5 px-2.5 font-medium whitespace-nowrap">Year</th>
                        <th className="py-1.5 px-2.5 font-medium whitespace-nowrap">WhatsApp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      <tr className="odd:bg-transparent even:bg-surface-2/35">
                        <td className="py-1.5 pl-2.5 pr-1.5 font-mono tabular-nums text-[11px] text-muted whitespace-nowrap">
                          1
                        </td>
                        <td className="py-1.5 px-2.5 text-text">
                          <div className="flex items-center gap-1.5 min-w-[120px]">
                            <span className="break-words">{leadDisplayName}</span>
                            <span className="px-1.5 py-0.5 rounded-full bg-surface-2 border border-border text-[10px] leading-none text-muted shrink-0">
                              Lead
                            </span>
                          </div>
                        </td>
                        <td className="py-1.5 px-2.5 font-mono tabular-nums text-text whitespace-nowrap">
                          {row.roll_no}
                        </td>
                        <td className="py-1.5 px-2.5 text-muted whitespace-nowrap">
                          {getAcademicYearLabel(row.academic_year)}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono tabular-nums text-text whitespace-nowrap">
                          {leadPhoneDigits ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span>{leadPhoneDigits}</span>
                              <button
                                type="button"
                                onClick={() => void copyValue(leadPhoneDigits, 'WhatsApp number')}
                                aria-label={`Copy WhatsApp number for ${leadDisplayName}`}
                                className="text-muted hover:text-text cursor-pointer"
                              >
                                <Copy size={12} weight="regular" />
                              </button>
                            </span>
                          ) : (
                            <span className="text-muted">-</span>
                          )}
                        </td>
                      </tr>
                      {row.team_members.map((m, idx) => {
                        const memberPhone = digitsOnlyPhone(m.whatsapp || '')
                        const memberName = normaliseReelName(m.name) || m.name
                        return (
                          <tr
                            key={`${m.roll_no}-${idx}`}
                            className="odd:bg-transparent even:bg-surface-2/35"
                          >
                            <td className="py-1.5 pl-2.5 pr-1.5 font-mono tabular-nums text-[11px] text-muted whitespace-nowrap">
                              {idx + 2}
                            </td>
                            <td className="py-1.5 px-2.5 text-text">
                              <span className="block min-w-[120px] break-words">{memberName}</span>
                            </td>
                            <td className="py-1.5 px-2.5 font-mono tabular-nums text-text whitespace-nowrap">
                              {m.roll_no}
                            </td>
                            <td className="py-1.5 px-2.5 text-muted whitespace-nowrap">
                              {m.academic_year ? getAcademicYearLabel(m.academic_year) : '-'}
                            </td>
                            <td className="py-1.5 px-2.5 font-mono tabular-nums text-text whitespace-nowrap">
                              {memberPhone ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <span>{memberPhone}</span>
                                  <button
                                    type="button"
                                    onClick={() => void copyValue(memberPhone, 'WhatsApp number')}
                                    aria-label={`Copy WhatsApp number for ${memberName}`}
                                    className="text-muted hover:text-text cursor-pointer"
                                  >
                                    <Copy size={12} weight="regular" />
                                  </button>
                                </span>
                              ) : (
                                <span className="text-muted">-</span>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Idea */}
            {row.concept.trim() && (
              <div className="pt-3 border-t border-border space-y-1.5">
                <h3 className="font-syne font-bold text-xs uppercase tracking-wider text-muted">
                  Idea
                </h3>
                <p className="text-text leading-relaxed whitespace-pre-line break-words">
                  {row.concept}
                </p>
              </div>
            )}

            {/* Review */}
            <div className="pt-3 border-t border-border space-y-3">
              <h3 className="font-syne font-bold text-xs uppercase tracking-wider text-muted">
                Review
              </h3>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <dt className="text-muted">Registered</dt>
                  <dd className="text-text font-mono tabular-nums">{fullCreated || '-'}</dd>
                </div>
                {fullReviewed && (
                  <div>
                    <dt className="text-muted">Reviewed</dt>
                    <dd className="text-text font-mono tabular-nums">{fullReviewed}</dd>
                  </div>
                )}
                {fullEdited && (
                  <div>
                    <dt className="text-muted">Last edited</dt>
                    <dd className="text-text font-mono tabular-nums">
                      {fullEdited}
                      {row.edit_count > 0 && (
                        <span className="text-muted">
                          {' '}
                          ({row.edit_count} {row.edit_count === 1 ? 'edit' : 'edits'})
                        </span>
                      )}
                    </dd>
                  </div>
                )}
              </dl>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                {(
                  [
                    { label: 'Original work', ok: row.consent_original },
                    { label: 'Competition rules', ok: row.consent_rules },
                    { label: 'Sharing consent', ok: row.consent_share }
                  ] as const
                ).map((item) => (
                  <span
                    key={item.label}
                    className={`inline-flex items-center gap-1 ${
                      item.ok ? 'text-text' : 'text-error'
                    }`}
                  >
                    {item.ok ? (
                      <Check size={13} weight="bold" className="text-accent-bright" />
                    ) : (
                      <X size={13} weight="bold" className="text-error" />
                    )}
                    <span>{item.label}</span>
                  </span>
                ))}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`reel-note-${row.id}`}
                  className="block text-xs font-medium text-muted"
                >
                  Admin note (not shown publicly)
                </label>
                <textarea
                  id={`reel-note-${row.id}`}
                  rows={2}
                  maxLength={500}
                  value={noteDrafts[row.id] ?? row.admin_note}
                  onChange={(e) =>
                    setNoteDrafts((prev) => ({ ...prev, [row.id]: e.target.value }))
                  }
                  className={`${ADMIN_TEXTAREA} resize-y`}
                />
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    isLoading={isBusy}
                    disabled={
                      isBusy || (noteDrafts[row.id] ?? row.admin_note).trim() === row.admin_note
                    }
                    onClick={() => void saveNote(row)}
                    className="rounded-full"
                  >
                    Save note
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </li>
    )
  }

  return (
    <section className={ADMIN_CARD}>
      <div className={ADMIN_CARD_HEADER}>
        <div className="space-y-1">
          <h2 className={ADMIN_CARD_TITLE}>Reel registrations</h2>
          <p className="text-xs text-muted">
            Review registrations, confirm entries, and export the list.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            leftIcon={DownloadSimple}
            disabled={filteredAndSorted.length === 0}
            onClick={exportRegistrationsCsv}
            className="rounded-full"
          >
            Export CSV
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            leftIcon={Users}
            disabled={filteredAndSorted.length === 0}
            onClick={exportParticipantsCsv}
            className="rounded-full"
          >
            Export participants
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <SkeletonBlock className="h-16 bg-bg border border-border rounded-2xl" />
            <SkeletonBlock className="h-16 bg-bg border border-border rounded-2xl" />
            <SkeletonBlock className="h-16 bg-bg border border-border rounded-2xl" />
            <SkeletonBlock className="h-16 bg-bg border border-border rounded-2xl" />
          </div>
          <SkeletonBlock className="h-11 bg-bg border border-border rounded-2xl" />
          <SkeletonBlock className="h-28 bg-bg border border-border rounded-2xl" />
          <SkeletonBlock className="h-28 bg-bg border border-border rounded-2xl" />
        </div>
      ) : loadError ? (
        <div className="p-3.5 rounded-2xl bg-error/10 border border-error/40 flex items-start gap-2.5 text-xs text-text">
          <WarningCircle size={16} weight="regular" className="text-error shrink-0 mt-0.5" />
          <span>{loadError}</span>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Summary strip */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className={`${ADMIN_WELL} p-3.5 space-y-1`}>
                <p className="text-[11px] text-muted">Registrations</p>
                <p className="font-mono tabular-nums text-lg font-medium text-text">
                  {rows.length}
                </p>
              </div>
              <div className={`${ADMIN_WELL} p-3.5 space-y-1`}>
                <p className="text-[11px] text-muted">Participants</p>
                <p className="font-mono tabular-nums text-lg font-medium text-text">
                  {summary.participants}
                </p>
              </div>
              <div className={`${ADMIN_WELL} p-3.5 space-y-1`}>
                <p className="text-[11px] text-muted">Teams / Solo</p>
                <p className="font-mono tabular-nums text-lg font-medium text-text">
                  {summary.teamCount} / {summary.soloCount}
                </p>
              </div>
              <div className={`${ADMIN_WELL} p-3.5 space-y-1`}>
                <p className="text-[11px] text-muted">Confirmed</p>
                <p className="font-mono tabular-nums text-lg font-medium text-text">
                  {summary.statusCounts.approved}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {ACADEMIC_YEAR_VALUES.map((yr) => (
                <span
                  key={yr}
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-2 border border-border text-[11px] text-muted"
                >
                  <span>{getAcademicYearLabel(yr)}</span>
                  <span className="font-mono tabular-nums text-text">
                    {summary.yearCounts[yr]}
                  </span>
                </span>
              ))}
            </div>
          </div>

          {/* Filters, sort, search */}
          <div className="space-y-3">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div className={ADMIN_PILL_BAR_OUTER}>
                <div role="radiogroup" aria-label="Filter by status" className={ADMIN_PILL_BAR}>
                  {filterOptions.map((opt) => {
                    const selected = statusFilter === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => {
                          setStatusFilter(opt.value)
                          setPage(1)
                        }}
                        className={`min-h-[32px] px-3.5 py-1 rounded-full text-xs whitespace-nowrap shrink-0 inline-flex items-center gap-2 transition-colors cursor-pointer ${
                          selected
                            ? 'bg-btn-bg text-btn-fg font-medium'
                            : 'text-muted hover:text-text font-normal'
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span className="font-mono tabular-nums opacity-80">
                          {summary.statusCounts[opt.value]}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by academic year"
                  value={yearFilter}
                  onChange={(e) => {
                    setYearFilter(e.target.value as YearFilter)
                    setPage(1)
                  }}
                  className={`${ADMIN_SELECT} text-xs min-h-[38px] py-1.5`}
                >
                  <option value="all">Year: All</option>
                  {ACADEMIC_YEAR_VALUES.map((yr) => (
                    <option key={yr} value={yr}>
                      {getAcademicYearLabel(yr)}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by entry type"
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value as TypeFilter)
                    setPage(1)
                  }}
                  className={`${ADMIN_SELECT} text-xs min-h-[38px] py-1.5`}
                >
                  <option value="all">Type: All</option>
                  <option value="solo">Solo</option>
                  <option value="team">Team</option>
                </select>

                <select
                  aria-label="Sort registrations"
                  value={sortMode}
                  onChange={(e) => {
                    setSortMode(e.target.value as SortMode)
                    setPage(1)
                  }}
                  className={`${ADMIN_SELECT} text-xs min-h-[38px] py-1.5`}
                >
                  <option value="newest">Sort: Newest</option>
                  <option value="oldest">Sort: Oldest</option>
                  <option value="name">Sort: Name A to Z</option>
                  <option value="team_size">Sort: Team size</option>
                </select>
              </div>
            </div>

            <div className="relative w-full sm:max-w-md">
              <MagnifyingGlass
                size={15}
                weight="regular"
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
              />
              <input
                type="search"
                aria-label="Search registrations"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="Ref, name, roll, WhatsApp, Instagram or team"
                className={`${ADMIN_INPUT} pl-9`}
              />
            </div>
          </div>

          {pageRows.length === 0 ? (
            <EmptyState
              icon={FilmSlate}
              title={rows.length === 0 ? 'No registrations yet' : 'No registrations match'}
              description={
                rows.length === 0
                  ? 'Registrations appear here as soon as someone submits the form.'
                  : 'Try a different filter or search.'
              }
            />
          ) : showDayHeaders ? (
            <div className="space-y-5">
              {dayGroups.map((group) => (
                <div key={group.key} className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <h3 className="text-xs font-mono uppercase tracking-wider text-muted">
                      {group.label}
                    </h3>
                    <span className="text-[11px] font-mono tabular-nums text-muted">
                      {group.items.length}
                    </span>
                  </div>
                  <ul className="space-y-3">{group.items.map(renderRow)}</ul>
                </div>
              ))}
            </div>
          ) : (
            <ul className="space-y-3">{pageRows.map(renderRow)}</ul>
          )}

          {filteredAndSorted.length > PAGE_SIZE && (
            <Pagination
              currentPage={safePage}
              totalPages={totalPages}
              totalCount={filteredAndSorted.length}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          )}

          {rows.length > 0 && (
            <div className="pt-5 border-t border-border flex flex-wrap items-center justify-between gap-3">
              <span className={ADMIN_COUNT_PILL}>{rows.length} total</span>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={summary.statusCounts.rejected === 0}
                  onClick={() => setClearAction({ kind: 'rejected' })}
                  className="rounded-full"
                >
                  Clear rejected
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setClearAction({ kind: 'all' })}
                  className="rounded-full border-error/50 text-error hover:bg-error/10 hover:border-error"
                >
                  Clear all submissions
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      <Dialog
        isOpen={Boolean(clearAction)}
        onClose={() => {
          if (!isClearing) setClearAction(null)
        }}
        title={
          clearAction?.kind === 'delete-one'
            ? 'Delete registration'
            : clearAction?.kind === 'rejected'
            ? 'Clear rejected registrations'
            : 'Clear all submissions'
        }
        description={
          clearAction?.kind === 'delete-one'
            ? `Permanently delete the registration for "${getEntrantLabel(clearAction.row)}" (roll ${
                clearAction.row.roll_no
              }). This frees their roll number to register again.`
            : clearAction?.kind === 'rejected'
            ? `Permanently delete ${summary.statusCounts.rejected} rejected ${
                summary.statusCounts.rejected === 1 ? 'registration' : 'registrations'
              }.`
            : `Permanently delete all ${rows.length} registrations, including confirmed ones. Export the CSV first if you need a record.`
        }
        size="sm"
        className={ADMIN_DIALOG_CLASS}
      >
        <div className="pt-4 border-t border-border flex justify-end gap-2.5">
          <Button
            type="button"
            variant="secondary"
            size="md"
            disabled={isClearing}
            onClick={() => setClearAction(null)}
            className="rounded-full"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            size="md"
            isLoading={isClearing}
            disabled={isClearing}
            onClick={() => void confirmClear()}
            className="rounded-full"
          >
            Delete
          </Button>
        </div>
      </Dialog>
    </section>
  )
}
