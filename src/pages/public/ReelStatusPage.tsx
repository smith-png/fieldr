import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  InstagramLogo,
  Lock,
  PencilSimple
} from '@phosphor-icons/react'
import { HeaderBar } from '../../components/layout/HeaderBar'
import { LazyNavigationMenu } from '../../components/layout/LazyNavigationMenu'
import { focusElementById } from '../../components/public/focusElement'
import {
  REEL_PHONE_REGEX,
  ReelRegistrationFields,
  normaliseReelPhone,
  validateReelRegistrationForm,
  type MemberDraft
} from '../../components/public/ReelRegistrationFields'
import { ReferenceCodeWell } from '../../components/public/ReferenceCodeWell'
import {
  LookupErrorBanner,
  LookupHoneypot,
  LookupHumanCheck,
  LookupSubmitBar
} from '../../components/public/RegistrationLookupFormParts'
import {
  REGISTRATION_STATUS_CHIP,
  REGISTRATION_STATUS_DOT,
  REGISTRATION_STATUS_LABEL,
  RegistrationStatusHero
} from '../../components/public/RegistrationStatusHero'
import { RegistrationStatusTracker } from '../../components/public/RegistrationStatusTracker'
import {
  PUBLIC_BACK_LINK,
  PUBLIC_BTN_PRIMARY,
  PUBLIC_BTN_SECONDARY,
  PUBLIC_CARD,
  PUBLIC_INPUT,
  PUBLIC_LABEL,
  PUBLIC_MAIN_NARROW,
  PUBLIC_PAGE_HEADER,
  PUBLIC_PAGE_SHELL,
  PUBLIC_PAGE_TITLE,
  PUBLIC_SECTION_TITLE,
  PUBLIC_WELL
} from '../../components/public/publicStyles'
import { Dialog, EmptyState, SkeletonBlock, SkeletonText } from '../../components/ui'
import { getAcademicYearLabel } from '../../lib/academicYears'
import {
  getCachedReelSettings,
  getReelRegistration,
  getReelSettings,
  updateReelRegistration
} from '../../lib/data/reels'
import { getErrorMessage } from '../../lib/errors'
import { prefetchRoute } from '../../lib/queryCache'
import {
  formatReelDateTime,
  normaliseReelName,
  normaliseReelRefCode
} from '../../lib/reelFormat'
import type {
  AcademicYear,
  PublicReelRegistration,
  ReelParticipation,
  ReelSettings,
  ReelSubmissionStatus
} from '../../types'

type PageView = 'lookup' | 'status' | 'edit'

const REEL_STATUS_TITLE: Record<ReelSubmissionStatus, string> = {
  pending: 'Registration received',
  approved: 'Entry confirmed',
  rejected: 'Entry not approved'
}

function getReelNextStep(status: ReelSubmissionStatus, canEdit: boolean): string {
  if (status === 'approved') {
    return 'Your entry is confirmed for the reel competition. Keep your reference code handy.'
  }
  if (status === 'rejected') {
    return 'This entry was not approved. Reach out to the organizers if you have questions.'
  }
  return canEdit
    ? 'The organizers have not reviewed this entry yet. You can still update your details while editing is open.'
    : 'The organizers have not reviewed this entry yet. Check back here for updates.'
}

function serializeReelDraft(input: {
  fullName: string
  academicYear: AcademicYear | ''
  whatsapp: string
  instagram: string
  participation: ReelParticipation
  teamName: string
  members: MemberDraft[]
  category: string
  concept: string
}): string {
  return JSON.stringify({
    fullName: input.fullName,
    academicYear: input.academicYear,
    whatsapp: input.whatsapp,
    instagram: input.instagram,
    participation: input.participation,
    teamName: input.teamName,
    members: input.members.map((m) => ({
      name: m.name,
      roll_no: m.roll_no,
      academic_year: m.academic_year,
      whatsapp: m.whatsapp
    })),
    category: input.category,
    concept: input.concept
  })
}

export const ReelStatusPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialRefParam = searchParams.get('ref')?.trim() ?? ''

  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [settings, setSettings] = useState<ReelSettings | null>(() => getCachedReelSettings())
  const [isLoading, setIsLoading] = useState<boolean>(() => !getCachedReelSettings())

  const [view, setView] = useState<PageView>('lookup')

  // Lookup state (phone is kept strictly in component state, never persisted or logged)
  const [refInput, setRefInput] = useState(() =>
    initialRefParam ? normaliseReelRefCode(initialRefParam) : ''
  )
  const [whatsappInput, setWhatsappInput] = useState('')
  const [lookupHoneypot, setLookupHoneypot] = useState('')
  const [humanVerified, setHumanVerified] = useState(false)
  const [humanCheckKey, setHumanCheckKey] = useState(0)
  const [isLookingUp, setIsLookingUp] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)

  // Loaded registration state
  const [registration, setRegistration] = useState<PublicReelRegistration | null>(null)
  const [lookupWhatsapp, setLookupWhatsapp] = useState('')
  const [savedBanner, setSavedBanner] = useState(false)

  // Edit form state
  const editOpenedAtRef = useRef<number>(Date.now())
  const memberCounterRef = useRef(0)
  const initialEditSnapshotRef = useRef<string>('')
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
  const [showDiscardDialog, setShowDiscardDialog] = useState(false)

  useEffect(() => {
    let mounted = true
    void getReelSettings(true).then((s) => {
      if (!mounted) return
      setSettings(s)
      setIsLoading(false)
    })
    return () => {
      mounted = false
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

  const currentEditSnapshot = useMemo(
    () =>
      serializeReelDraft({
        fullName,
        academicYear,
        whatsapp,
        instagram,
        participation,
        teamName,
        members,
        category,
        concept
      }),
    [fullName, academicYear, whatsapp, instagram, participation, teamName, members, category, concept]
  )

  const hasUnsavedChanges =
    view === 'edit' &&
    initialEditSnapshotRef.current.length > 0 &&
    currentEditSnapshot !== initialEditSnapshotRef.current

  useEffect(() => {
    if (!hasUnsavedChanges || isSaving) return
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasUnsavedChanges, isSaving])

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isLookingUp) return
    setLookupError(null)

    const cleanRef = normaliseReelRefCode(refInput)
    if (cleanRef !== refInput) {
      setRefInput(cleanRef)
    }
    const cleanPhone = normaliseReelPhone(whatsappInput)

    if (!cleanRef) {
      setLookupError('Enter your reference code (for example R-0012).')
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

    const nextWhatsapp = registration.whatsapp || lookupWhatsapp
    initialEditSnapshotRef.current = serializeReelDraft({
      fullName: registration.full_name,
      academicYear: registration.academic_year,
      whatsapp: nextWhatsapp,
      instagram: registration.instagram,
      participation: registration.participation,
      teamName: registration.team_name,
      members: draftMembers,
      category: registration.category,
      concept: registration.concept
    })

    setFullName(registration.full_name)
    setRollNo(registration.roll_no)
    setAcademicYear(registration.academic_year)
    setWhatsapp(nextWhatsapp)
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
    setShowDiscardDialog(false)
    editOpenedAtRef.current = Date.now()
    setView('edit')
  }

  const exitEditMode = () => {
    setShowDiscardDialog(false)
    setEditError(null)
    setFieldErrors({})
    initialEditSnapshotRef.current = ''
    setView('status')
  }

  const handleRequestCancelEdit = () => {
    if (hasUnsavedChanges) {
      setShowDiscardDialog(true)
      return
    }
    exitEditMode()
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

  const closesFormatted = formatReelDateTime(settings?.closes_at)
  const hasStickyMobileEdit = view === 'status' && Boolean(registration?.can_edit)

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
              <Link to="/" className={`${PUBLIC_BACK_LINK} glass-pill-surface px-5 py-2.5`}>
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
                <LookupHoneypot
                  id="status-website-hp"
                  value={lookupHoneypot}
                  onChange={setLookupHoneypot}
                />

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
                      onBlur={() => setRefInput((prev) => normaliseReelRefCode(prev))}
                      placeholder="R-0012"
                      disabled={isLookingUp}
                      className={`${PUBLIC_INPUT} font-mono`}
                    />
                    <p className="mt-1.5 text-xs text-muted">
                      Shown on your confirmation screen. R-0012, r12 and 12 all work.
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
                      placeholder="9876543210"
                      disabled={isLookingUp}
                      className={`${PUBLIC_INPUT} font-mono`}
                    />
                    <p className="mt-1.5 text-xs text-muted">
                      10 digit mobile number, without +91. Not saved on this device.
                    </p>
                  </div>
                </div>

                <LookupHumanCheck
                  id="status-human-check"
                  checkKey={humanCheckKey}
                  onVerified={() => {
                    setHumanVerified(true)
                    setLookupError(null)
                  }}
                  disabled={isLookingUp}
                />

                <LookupErrorBanner error={lookupError} />

                <LookupSubmitBar
                  disabled={isLookingUp || !humanVerified}
                  isLoading={isLookingUp}
                />
              </form>
            )}

            {view === 'status' && registration && (
              <div className={`space-y-5 ${hasStickyMobileEdit ? 'pb-24 sm:pb-0' : ''}`}>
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
                  <RegistrationStatusHero
                    status={registration.status}
                    title={REEL_STATUS_TITLE[registration.status]}
                    nextStep={getReelNextStep(registration.status, registration.can_edit)}
                    metaNote={
                      <div className="space-y-2">
                        {registration.can_edit && closesFormatted && (
                          <p className="text-xs font-mono tabular-nums text-muted">
                            Editable until {closesFormatted}
                          </p>
                        )}

                        {!registration.can_edit && (
                          <p className="text-xs font-medium text-muted">Editing is closed</p>
                        )}

                        {registration.status === 'rejected' && (
                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            <Link
                              to="/support"
                              onMouseEnter={() => prefetchRoute('/support')}
                              onFocus={() => prefetchRoute('/support')}
                              onTouchStart={() => prefetchRoute('/support')}
                              className={`${PUBLIC_BTN_SECONDARY} min-h-[40px] px-4 text-xs`}
                            >
                              <span>Contact the organizers</span>
                              <ArrowRight size={14} weight="regular" />
                            </Link>
                          </div>
                        )}

                        {(registration.status === 'rejected' || !registration.can_edit) &&
                          settings.contact_text.trim() && (
                            <p className="text-xs text-muted leading-relaxed">
                              {settings.contact_text.trim()}
                            </p>
                          )}
                      </div>
                    }
                    action={
                      registration.can_edit ? (
                        <button
                          type="button"
                          onClick={openEditMode}
                          className={`hidden sm:inline-flex ${PUBLIC_BTN_PRIMARY} min-h-[42px] px-5 text-xs shrink-0`}
                        >
                          <PencilSimple size={15} weight="regular" />
                          <span>Edit registration</span>
                        </button>
                      ) : undefined
                    }
                  />

                  <RegistrationStatusTracker
                    status={registration.status}
                    createdAt={registration.created_at}
                    reviewedAt={registration.reviewed_at}
                    editedAt={registration.edited_at}
                  />

                  {registration.ref_code && (
                    <ReferenceCodeWell
                      label="Reference code"
                      code={registration.ref_code}
                      statusPath={`/reels/status?ref=${encodeURIComponent(registration.ref_code)}`}
                    />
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
                <LookupHoneypot
                  id="edit-website-hp"
                  value={editHoneypot}
                  onChange={setEditHoneypot}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-border">
                  <span className="text-xs font-mono tabular-nums text-muted">
                    Reference {registration.ref_code}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-medium ${REGISTRATION_STATUS_CHIP[registration.status]}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full ${REGISTRATION_STATUS_DOT[registration.status]}`}
                    />
                    <span>{REGISTRATION_STATUS_LABEL[registration.status]}</span>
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

                <LookupErrorBanner error={editError} />

                <div className="pt-4 border-t border-border flex flex-wrap items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleRequestCancelEdit}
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

      {hasStickyMobileEdit && (
        <div className="sm:hidden fixed inset-x-0 bottom-0 z-30 border-t border-border frost-strong px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
          <button
            type="button"
            onClick={openEditMode}
            className={`${PUBLIC_BTN_PRIMARY} w-full min-h-[46px] px-5 text-sm`}
          >
            <PencilSimple size={16} weight="regular" />
            <span>Edit registration</span>
          </button>
        </div>
      )}

      <Dialog
        isOpen={showDiscardDialog}
        onClose={() => setShowDiscardDialog(false)}
        title="Discard unsaved changes?"
        description="Your edits to this reel registration have not been saved yet."
        size="sm"
      >
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => setShowDiscardDialog(false)}
            className={`${PUBLIC_BTN_SECONDARY} min-h-[42px] px-4 text-xs`}
          >
            Keep editing
          </button>
          <button
            type="button"
            onClick={exitEditMode}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-full bg-error text-white text-xs font-medium hover:opacity-90 active:scale-[0.985] transition-[opacity,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
          >
            Discard changes
          </button>
        </div>
      </Dialog>
    </div>
  )
}
