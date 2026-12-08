import React, { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowCounterClockwise,
  ArrowLeft,
  Check,
  CheckCircle,
  Copy,
  InstagramLogo,
  Lock,
  MagnifyingGlass,
  PencilSimple,
  WarningCircle
} from '@phosphor-icons/react'
import { HeaderBar } from '../../components/layout/HeaderBar'
import { LazyNavigationMenu } from '../../components/layout/LazyNavigationMenu'
import { SiteFooter } from '../../components/layout/SiteFooter'
import { HumanCheck } from '../../components/public/HumanCheck'
import {
  REEL_PHONE_REGEX,
  ReelRegistrationFields,
  focusElementById,
  normaliseReelPhone,
  validateReelRegistrationForm,
  type MemberDraft
} from '../../components/public/ReelRegistrationFields'
import {
  PUBLIC_BACK_LINK,
  PUBLIC_BTN_PRIMARY,
  PUBLIC_BTN_SECONDARY,
  PUBLIC_CARD,
  PUBLIC_ERROR_BANNER,
  PUBLIC_INPUT,
  PUBLIC_LABEL,
  PUBLIC_MAIN_NARROW,
  PUBLIC_PAGE_HEADER,
  PUBLIC_PAGE_SHELL,
  PUBLIC_PAGE_TITLE,
  PUBLIC_SECTION_TITLE,
  PUBLIC_WELL
} from '../../components/public/publicStyles'
import { EmptyState, SkeletonBlock, SkeletonText } from '../../components/ui'
import { getAcademicYearLabel } from '../../lib/academicYears'
import {
  getCachedReelSettings,
  getReelRegistration,
  getReelSettings,
  updateReelRegistration
} from '../../lib/data'
import { getErrorMessage } from '../../lib/errors'
import { prefetchRoute } from '../../lib/queryCache'
import { formatReelDateTime, normaliseReelName } from '../../lib/reelFormat'
import type {
  AcademicYear,
  PublicReelRegistration,
  ReelParticipation,
  ReelSettings,
  ReelSubmissionStatus
} from '../../types'

type PageView = 'lookup' | 'status' | 'edit'

const STATUS_LABEL: Record<ReelSubmissionStatus, string> = {
  pending: 'Pending',
  approved: 'Confirmed',
  rejected: 'Rejected'
}

const STATUS_EXPLANATION: Record<ReelSubmissionStatus, string> = {
  pending: 'The organizers have not reviewed this yet',
  approved: 'Your entry is confirmed',
  rejected: 'Contact the organizers for details'
}

const STATUS_CHIP: Record<ReelSubmissionStatus, string> = {
  pending: 'bg-surface-2 border-border text-muted',
  approved: 'bg-surface border-accent-bright text-accent-bright',
  rejected: 'bg-surface border-error/50 text-error'
}

const STATUS_DOT: Record<ReelSubmissionStatus, string> = {
  pending: 'bg-muted',
  approved: 'bg-accent-bright',
  rejected: 'bg-error'
}

export const ReelStatusPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialRefParam = searchParams.get('ref')?.trim() ?? ''

  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [settings, setSettings] = useState<ReelSettings | null>(() => getCachedReelSettings())
  const [isLoading, setIsLoading] = useState<boolean>(() => !getCachedReelSettings())

  const [view, setView] = useState<PageView>('lookup')

  // Lookup state (phone is kept strictly in component state, never persisted or logged)
  const [refInput, setRefInput] = useState(initialRefParam)
  const [whatsappInput, setWhatsappInput] = useState('')
  const [lookupHoneypot, setLookupHoneypot] = useState('')
  const [humanVerified, setHumanVerified] = useState(false)
  const [humanCheckKey, setHumanCheckKey] = useState(0)
  const [isLookingUp, setIsLookingUp] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)

  // Loaded registration state
  const [registration, setRegistration] = useState<PublicReelRegistration | null>(null)
  const [lookupWhatsapp, setLookupWhatsapp] = useState('')
  const [copiedRef, setCopiedRef] = useState(false)
  const copiedTimerRef = useRef<number | null>(null)
  const [savedBanner, setSavedBanner] = useState(false)

  // Edit form state
  const editOpenedAtRef = useRef<number>(Date.now())
  const memberCounterRef = useRef(0)
  const [editHoneypot, setEditHoneypot] = useState('')
  const [fullName, setFullName] = useState('')
  const [rollNo, setRollNo] = useState('')
  const [academicYear, setAcademicYear] = useState<AcademicYear | ''>('')
  const [whatsapp, setWhatsapp] = useState('')
  const [instagram, setInstagram] = useState('')
  const [participation, setParticipation] = useState<ReelParticipation>('solo')
  const [teamName, setTeamName] = useState('')
  const [members, setMembers] = useState<MemberDraft[]>([])
  const [category, setCategory] = useState('')
  const [concept, setConcept] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [editError, setEditError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    let mounted = true
    void getReelSettings(true).then((s) => {
      if (!mounted) return
      setSettings(s)
      setIsLoading(false)
    })
    return () => {
      mounted = false
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current)
      }
    }
  }, [])

  const maxTeamSize = Math.max(2, settings?.max_team_size ?? 4)
  const maxExtraMembers = maxTeamSize - 1
  const effectiveCategory =
    category && settings?.categories.includes(category) ? category : settings?.categories[0] ?? ''

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isLookingUp) return
    setLookupError(null)

    const cleanRef = refInput.trim()
    const cleanPhone = normaliseReelPhone(whatsappInput)

    if (!cleanRef) {
      setLookupError('Enter your reference code (for example R-0005).')
      focusElementById('status-ref')
      return
    }
    if (!REEL_PHONE_REGEX.test(cleanPhone)) {
      setLookupError('Enter the 10 digit WhatsApp number used when registering.')
      focusElementById('status-whatsapp')
      return
    }
    if (!humanVerified) {
      setLookupError('Complete the quick check above before continuing.')
      focusElementById('status-human-check')
      return
    }
    if (lookupHoneypot.trim().length > 0) {
      setLookupError('Could not check your registration.')
      return
    }

    try {
      setIsLookingUp(true)
      const data = await getReelRegistration({ ref: cleanRef, whatsapp: cleanPhone })
      setRegistration(data)
      setLookupWhatsapp(cleanPhone)
      setSavedBanner(false)
      setView('status')
    } catch (err: unknown) {
      setLookupError(getErrorMessage(err, 'No registration matched those details.'))
    } finally {
      setIsLookingUp(false)
    }
  }

  const handleCopyRef = async (refCode: string) => {
    try {
      await navigator.clipboard.writeText(refCode)
      setCopiedRef(true)
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current)
      }
      copiedTimerRef.current = window.setTimeout(() => {
        copiedTimerRef.current = null
        setCopiedRef(false)
      }, 2000)
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }

  const openEditMode = () => {
    if (!registration || !registration.can_edit) return
    memberCounterRef.current = registration.team_members.length
    const draftMembers: MemberDraft[] = registration.team_members.map((m, idx) => ({
      key: `em-${idx + 1}`,
      name: m.name,
      roll_no: m.roll_no,
      academic_year: m.academic_year ?? '',
      whatsapp: m.whatsapp ?? ''
    }))
    if (registration.participation === 'team' && draftMembers.length === 0) {
      memberCounterRef.current += 1
      draftMembers.push({
        key: `em-${memberCounterRef.current}`,
        name: '',
        roll_no: '',
        academic_year: '',
        whatsapp: ''
      })
    }

    setFullName(registration.full_name)
    setRollNo(registration.roll_no)
    setAcademicYear(registration.academic_year)
    setWhatsapp(registration.whatsapp || lookupWhatsapp)
    setInstagram(registration.instagram)
    setParticipation(registration.participation)
    setTeamName(registration.team_name)
    setMembers(draftMembers)
    setCategory(registration.category)
    setConcept(registration.concept)
    setEditHoneypot('')
    setFieldErrors({})
    setEditError(null)
    setSavedBanner(false)
    editOpenedAtRef.current = Date.now()
    setView('edit')
  }

  const handleSelectParticipation = (next: ReelParticipation) => {
    setParticipation(next)
    clearFieldError('teamName')
    clearFieldError('members')
    if (next === 'team' && members.length === 0) {
      memberCounterRef.current += 1
      setMembers([
        {
          key: `em-${memberCounterRef.current}`,
          name: '',
          roll_no: '',
          academic_year: '',
          whatsapp: ''
        }
      ])
    }
  }

  const addMember = (): string | null => {
    if (members.length >= maxExtraMembers) return null
    memberCounterRef.current += 1
    const newKey = `em-${memberCounterRef.current}`
    setMembers((prev) => [
      ...prev,
      {
        key: newKey,
        name: '',
        roll_no: '',
        academic_year: '',
        whatsapp: ''
      }
    ])
    clearFieldError('members')
    return newKey
  }

  const updateMember = (key: string, patch: Partial<MemberDraft>) => {
    setMembers((prev) => prev.map((m) => (m.key === key ? { ...m, ...patch } : m)))
  }

  const removeMember = (key: string) => {
    if (members.length <= 1) return
    setMembers((prev) => prev.filter((m) => m.key !== key))
    setFieldErrors((prev) => {
      const next: Record<string, string> = {}
      const prefix = `member:${key}:`
      for (const [k, v] of Object.entries(prev)) {
        if (!k.startsWith(prefix)) next[k] = v
      }
      return next
    })
  }

  const handleSaveChanges = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSaving || !settings || !registration) return
    setEditError(null)

    const result = validateReelRegistrationForm({
      mode: 'edit',
      values: {
        fullName,
        rollNo,
        academicYear,
        whatsapp,
        instagram,
        participation,
        teamName,
        members,
        category,
        concept
      },
      maxTeamSize,
      effectiveCategory
    })

    if (result.normalisedFullName !== fullName) setFullName(result.normalisedFullName)
    if (participation === 'team') setMembers(result.normalisedMembers)

    if (Object.keys(result.errors).length > 0) {
      setFieldErrors(result.errors)
      if (result.firstInvalidId) focusElementById(result.firstInvalidId)
      return
    }

    setFieldErrors({})

    const elapsedMs = Date.now() - editOpenedAtRef.current
    if (elapsedMs < 4000) {
      setEditError('Please wait a moment and review your details before saving.')
      return
    }

    try {
      setIsSaving(true)
      const updatedRef = await updateReelRegistration({
        ref: registration.ref_code,
        currentWhatsapp: lookupWhatsapp,
        fullName: result.clean.fullName,
        academicYear: result.clean.academicYear,
        newWhatsapp: result.clean.whatsapp,
        instagram: result.clean.instagram,
        participation: result.clean.participation,
        teamName: result.clean.teamName,
        teamMembers: result.clean.teamMembers,
        concept: result.clean.concept,
        category: result.clean.category,
        honeypot: editHoneypot,
        elapsedMs
      })

      const nextWhatsapp = result.clean.whatsapp
      setLookupWhatsapp(nextWhatsapp)

      try {
        const refreshed = await getReelRegistration({
          ref: updatedRef || registration.ref_code,
          whatsapp: nextWhatsapp
        })
        setRegistration(refreshed)
      } catch {
        setRegistration({
          ...registration,
          ref_code: updatedRef || registration.ref_code,
          full_name: result.clean.fullName,
          academic_year: result.clean.academicYear,
          whatsapp: nextWhatsapp,
          instagram: result.clean.instagram,
          participation: result.clean.participation,
          team_name: result.clean.teamName,
          team_members: result.clean.teamMembers,
          concept: result.clean.concept,
          category: result.clean.category,
          edited_at: new Date().toISOString()
        })
      }

      setSavedBanner(true)
      setView('status')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err: unknown) {
      setEditError(getErrorMessage(err, 'Could not save your changes. Please try again.'))
    } finally {
      setIsSaving(false)
    }
  }

  const handleReset = () => {
    setRegistration(null)
    setLookupWhatsapp('')
    setRefInput('')
    setWhatsappInput('')
    setLookupHoneypot('')
    setLookupError(null)
    setEditError(null)
    setFieldErrors({})
    setSavedBanner(false)
    setHumanVerified(false)
    setHumanCheckKey((k) => k + 1)
    setView('lookup')
    if (searchParams.has('ref')) {
      setSearchParams({}, { replace: true })
    }
  }

  const entrant =
    registration && registration.participation === 'team' && registration.team_name.trim()
      ? registration.team_name.trim()
      : registration
      ? normaliseReelName(registration.full_name) || registration.full_name
      : ''

  const leadDisplayName = registration
    ? normaliseReelName(registration.full_name) || registration.full_name
    : ''

  const registeredText = formatReelDateTime(registration?.created_at)
  const reviewedText = formatReelDateTime(registration?.reviewed_at)
  const editedText = formatReelDateTime(registration?.edited_at)

  return (
    <div className={PUBLIC_PAGE_SHELL}>
      <HeaderBar onOpenMenu={() => setIsMenuOpen(true)} />
      <LazyNavigationMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />

      <main className={PUBLIC_MAIN_NARROW}>
        <div className="mb-6">
          <Link
            to="/reels"
            onMouseEnter={() => prefetchRoute('/reels')}
            onFocus={() => prefetchRoute('/reels')}
            onTouchStart={() => prefetchRoute('/reels')}
            className={PUBLIC_BACK_LINK}
          >
            <ArrowLeft size={14} weight="regular" />
            <span>Competition details</span>
          </Link>
        </div>

        {isLoading ? (
          <div className={`${PUBLIC_CARD} space-y-5`}>
            <SkeletonText width="w-1/2" className="h-5" />
            <SkeletonBlock className="h-12 bg-bg border border-border rounded-2xl" />
            <SkeletonBlock className="h-12 bg-bg border border-border rounded-2xl" />
            <SkeletonBlock className="h-28 bg-bg border border-border rounded-2xl" />
          </div>
        ) : !settings || !settings.is_visible ? (
          <EmptyState
            icon={Lock}
            statusLabel="NO RECORDS"
            title="This page is not available"
            description="The reel competition is not live right now. Check back with the organizers."
            action={
              <Link to="/" className={`${PUBLIC_BTN_SECONDARY} px-5 py-2.5 text-xs`}>
                Back to Home
              </Link>
            }
          />
        ) : (
          <div className="space-y-6">
            <header className={PUBLIC_PAGE_HEADER}>
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-mono uppercase tracking-widest text-muted">
                  {settings.title || 'Reel Competition'}
                </p>
                <h1 className={PUBLIC_PAGE_TITLE}>
                  {view === 'edit' ? 'Edit your registration' : 'Check my registration'}
                </h1>
              </div>
            </header>

            {view === 'lookup' && (
              <form onSubmit={handleLookup} className={`${PUBLIC_CARD} space-y-5`} noValidate>
                <div
                  aria-hidden="true"
                  className="absolute -left-[9999px] top-auto w-px h-px overflow-hidden opacity-0 pointer-events-none"
                >
                  <label htmlFor="status-website-hp">Website</label>
                  <input
                    id="status-website-hp"
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={lookupHoneypot}
                    onChange={(e) => setLookupHoneypot(e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <h2 className={PUBLIC_SECTION_TITLE}>Find your entry</h2>
                  <p className="text-xs text-muted leading-relaxed">
                    Enter your reference code and the team lead WhatsApp number used when
                    registering.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="status-ref" className={PUBLIC_LABEL}>
                      Reference code *
                    </label>
                    <input
                      id="status-ref"
                      type="text"
                      required
                      maxLength={20}
                      autoComplete="off"
                      value={refInput}
                      onChange={(e) => {
                        setRefInput(e.target.value)
                        setLookupError(null)
                      }}
                      placeholder="e.g. R-0005"
                      disabled={isLookingUp}
                      className={`${PUBLIC_INPUT} font-mono`}
                    />
                    <p className="mt-1.5 text-xs text-muted">
                      Accepts R-0005, r5, or 5.
                    </p>
                  </div>

                  <div>
                    <label htmlFor="status-whatsapp" className={PUBLIC_LABEL}>
                      Lead WhatsApp number *
                    </label>
                    <input
                      id="status-whatsapp"
                      type="tel"
                      inputMode="numeric"
                      required
                      maxLength={14}
                      autoComplete="off"
                      value={whatsappInput}
                      onChange={(e) => {
                        setWhatsappInput(e.target.value.replace(/[^\d+\s]/g, ''))
                        setLookupError(null)
                      }}
                      placeholder="10 digit number"
                      disabled={isLookingUp}
                      className={`${PUBLIC_INPUT} font-mono`}
                    />
                    <p className="mt-1.5 text-xs text-muted">
                      10 digits (+91 is fine). Never stored in your browser.
                    </p>
                  </div>
                </div>

                <div id="status-human-check" tabIndex={-1}>
                  <HumanCheck
                    key={humanCheckKey}
                    onVerified={() => {
                      setHumanVerified(true)
                      setLookupError(null)
                    }}
                    disabled={isLookingUp}
                  />
                </div>

                {lookupError && (
                  <div role="alert" className={PUBLIC_ERROR_BANNER}>
                    <WarningCircle size={16} weight="regular" className="text-error shrink-0" />
                    <span>{lookupError}</span>
                  </div>
                )}

                <div className="pt-4 border-t border-border flex justify-end">
                  <button
                    type="submit"
                    disabled={isLookingUp || !humanVerified}
                    className={`${PUBLIC_BTN_PRIMARY} min-h-[46px] px-7 text-sm shrink-0`}
                  >
                    <MagnifyingGlass size={16} weight="regular" />
                    <span>{isLookingUp ? 'Checking...' : 'Check registration'}</span>
                  </button>
                </div>
              </form>
            )}

            {view === 'status' && registration && (
              <div className="space-y-5">
                {savedBanner && (
                  <div
                    role="status"
                    className="p-3.5 rounded-2xl bg-surface border border-accent-bright/50 flex items-center gap-2.5 text-sm text-text"
                  >
                    <CheckCircle
                      size={18}
                      weight="regular"
                      className="text-accent-bright shrink-0"
                    />
                    <span>Changes saved</span>
                  </div>
                )}

                <section className={`${PUBLIC_CARD} space-y-6`}>
                  {/* Status header */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-medium ${STATUS_CHIP[registration.status]}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[registration.status]}`}
                        />
                        <span>{STATUS_LABEL[registration.status]}</span>
                      </span>
                      <p className="text-sm text-muted leading-relaxed">
                        {STATUS_EXPLANATION[registration.status]}
                      </p>
                    </div>

                    {registration.can_edit && (
                      <button
                        type="button"
                        onClick={openEditMode}
                        className={`${PUBLIC_BTN_PRIMARY} min-h-[42px] px-5 text-xs shrink-0 self-start`}
                      >
                        <PencilSimple size={15} weight="regular" />
                        <span>Edit registration</span>
                      </button>
                    )}
                  </div>

                  {/* Reference code well */}
                  {registration.ref_code && (
                    <div
                      className={`${PUBLIC_WELL} p-4 sm:p-5 flex items-center justify-between gap-3`}
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-mono uppercase tracking-widest text-muted">
                          Reference code
                        </p>
                        <p className="font-mono text-lg sm:text-xl font-medium text-text tabular-nums mt-0.5">
                          {registration.ref_code}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyRef(registration.ref_code)}
                        className={`${PUBLIC_BTN_SECONDARY} min-h-[40px] px-4 text-xs shrink-0`}
                      >
                        {copiedRef ? (
                          <Check size={15} weight="bold" />
                        ) : (
                          <Copy size={15} weight="regular" />
                        )}
                        <span>{copiedRef ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  )}

                  {/* Entry details */}
                  <div className="pt-5 border-t border-border space-y-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2 className="font-syne font-bold text-lg text-text break-words min-w-0">
                        {entrant}
                      </h2>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-muted">
                        <span>
                          {registration.participation === 'team'
                            ? `Team of ${registration.team_members.length + 1}`
                            : 'Solo'}
                        </span>
                        {registration.category && (
                          <>
                            <span aria-hidden="true">/</span>
                            <span>{registration.category}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className={`${PUBLIC_WELL} p-4 space-y-2.5`}>
                      <p className="text-[11px] font-mono uppercase tracking-widest text-muted">
                        Lead
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="font-medium text-text break-words">
                          {leadDisplayName}
                        </span>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                          <span className="font-mono tabular-nums text-text">
                            Roll {registration.roll_no}
                          </span>
                          <span>{getAcademicYearLabel(registration.academic_year)}</span>
                        </div>
                      </div>
                      {registration.instagram && (
                        <p className="inline-flex items-center gap-1.5 text-xs font-mono text-muted">
                          <InstagramLogo size={13} weight="regular" />
                          <span>@{registration.instagram}</span>
                        </p>
                      )}
                    </div>

                    {registration.participation === 'team' &&
                      registration.team_members.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-muted">Team members</p>
                            <span className="text-[11px] font-mono tabular-nums text-muted">
                              {registration.team_members.length + 1} people
                            </span>
                          </div>
                          <div className="overflow-x-auto rounded-xl border border-border bg-bg">
                            <table className="w-full text-left border-collapse text-xs leading-tight">
                              <thead>
                                <tr className="border-b border-border bg-surface-2/60 text-[11px] text-muted">
                                  <th className="py-1.5 pl-3 pr-1.5 font-medium whitespace-nowrap w-7">
                                    #
                                  </th>
                                  <th className="py-1.5 px-2.5 font-medium whitespace-nowrap">
                                    Name
                                  </th>
                                  <th className="py-1.5 px-2.5 font-medium whitespace-nowrap">
                                    Roll
                                  </th>
                                  <th className="py-1.5 px-2.5 font-medium whitespace-nowrap">
                                    Year
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border">
                                {registration.team_members.map((m, idx) => (
                                  <tr
                                    key={`${m.roll_no}-${idx}`}
                                    className="odd:bg-transparent even:bg-surface-2/35"
                                  >
                                    <td className="py-1.5 pl-3 pr-1.5 font-mono tabular-nums text-[11px] text-muted whitespace-nowrap">
                                      {idx + 2}
                                    </td>
                                    <td className="py-1.5 px-2.5 text-text break-words">
                                      {normaliseReelName(m.name) || m.name}
                                    </td>
                                    <td className="py-1.5 px-2.5 font-mono tabular-nums text-text whitespace-nowrap">
                                      {m.roll_no}
                                    </td>
                                    <td className="py-1.5 px-2.5 text-muted whitespace-nowrap">
                                      {m.academic_year
                                        ? getAcademicYearLabel(m.academic_year)
                                        : '-'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}

                    {registration.concept.trim() && (
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-muted">Reel idea</p>
                        <p className="text-sm text-text leading-relaxed whitespace-pre-line break-words">
                          {registration.concept}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Dates */}
                  <dl className="pt-5 border-t border-border grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <dt className="text-muted">Registered</dt>
                      <dd className="mt-0.5 font-mono tabular-nums text-text">
                        {registeredText || '-'}
                      </dd>
                    </div>
                    {reviewedText && (
                      <div>
                        <dt className="text-muted">Last reviewed</dt>
                        <dd className="mt-0.5 font-mono tabular-nums text-text">{reviewedText}</dd>
                      </div>
                    )}
                    {editedText && (
                      <div>
                        <dt className="text-muted">Last edited</dt>
                        <dd className="mt-0.5 font-mono tabular-nums text-text">{editedText}</dd>
                      </div>
                    )}
                  </dl>

                  {/* Non-editable note */}
                  {!registration.can_edit && (
                    <div className={`${PUBLIC_WELL} p-4 space-y-1.5 text-xs text-muted`}>
                      <p className="font-medium text-text">
                        {registration.status === 'rejected'
                          ? 'This registration cannot be edited'
                          : 'Editing is closed'}
                      </p>
                      {settings.contact_text.trim() && (
                        <p className="leading-relaxed">{settings.contact_text.trim()}</p>
                      )}
                    </div>
                  )}

                  {/* Footer action */}
                  <div className="pt-4 border-t border-border flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-text transition-colors cursor-pointer"
                    >
                      <ArrowCounterClockwise size={14} weight="regular" />
                      <span>Check another registration</span>
                    </button>
                  </div>
                </section>
              </div>
            )}

            {view === 'edit' && registration && (
              <form onSubmit={handleSaveChanges} className={`${PUBLIC_CARD} space-y-6`} noValidate>
                <div
                  aria-hidden="true"
                  className="absolute -left-[9999px] top-auto w-px h-px overflow-hidden opacity-0 pointer-events-none"
                >
                  <label htmlFor="edit-website-hp">Website</label>
                  <input
                    id="edit-website-hp"
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={editHoneypot}
                    onChange={(e) => setEditHoneypot(e.target.value)}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-border">
                  <span className="text-xs font-mono tabular-nums text-muted">
                    Reference {registration.ref_code}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-medium ${STATUS_CHIP[registration.status]}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[registration.status]}`}
                    />
                    <span>{STATUS_LABEL[registration.status]}</span>
                  </span>
                </div>

                <ReelRegistrationFields
                  mode="edit"
                  values={{
                    fullName,
                    rollNo,
                    academicYear,
                    whatsapp,
                    instagram,
                    participation,
                    teamName,
                    members,
                    category,
                    concept
                  }}
                  settings={settings}
                  effectiveCategory={effectiveCategory}
                  fieldErrors={fieldErrors}
                  disabled={isSaving}
                  onFullNameChange={setFullName}
                  onRollNoChange={setRollNo}
                  onAcademicYearChange={setAcademicYear}
                  onWhatsappChange={setWhatsapp}
                  onInstagramChange={setInstagram}
                  onSelectParticipation={handleSelectParticipation}
                  onTeamNameChange={setTeamName}
                  onAddMember={addMember}
                  onUpdateMember={updateMember}
                  onRemoveMember={removeMember}
                  onCategoryChange={setCategory}
                  onConceptChange={setConcept}
                  clearFieldError={clearFieldError}
                />

                {editError && (
                  <div role="alert" className={PUBLIC_ERROR_BANNER}>
                    <WarningCircle size={16} weight="regular" className="text-error shrink-0" />
                    <span>{editError}</span>
                  </div>
                )}

                <div className="pt-4 border-t border-border flex flex-wrap items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => {
                      setEditError(null)
                      setFieldErrors({})
                      setView('status')
                    }}
                    className={`${PUBLIC_BTN_SECONDARY} min-h-[46px] px-6 text-sm shrink-0 disabled:opacity-50`}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className={`${PUBLIC_BTN_PRIMARY} min-h-[46px] px-7 text-sm shrink-0`}
                  >
                    {isSaving ? 'Saving...' : 'Save changes'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  )
}
