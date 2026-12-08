import React, { Suspense, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check, CheckCircle, Copy, Lock, WarningCircle } from '@phosphor-icons/react'
import { HeaderBar } from '../../components/layout/HeaderBar'
import { LazyNavigationMenu } from '../../components/layout/LazyNavigationMenu'
import { SiteFooter } from '../../components/layout/SiteFooter'
import { HumanCheck } from '../../components/public/HumanCheck'
import {
  REEL_CONCEPT_MAX,
  ReelRegistrationFields,
  digitsOnly,
  focusElementById,
  isAcademicYear,
  validateReelRegistrationForm,
  type MemberDraft
} from '../../components/public/ReelRegistrationFields'
import { lazyWithRetry } from '../../lib/lazyWithRetry'
const MarkdownContent = lazyWithRetry(() =>
  import('../../components/common/MarkdownContent').then((m) => ({
    default: m.MarkdownContent
  }))
)
import {
  PUBLIC_BACK_LINK,
  PUBLIC_BTN_PRIMARY,
  PUBLIC_BTN_SECONDARY,
  PUBLIC_CARD,
  PUBLIC_ERROR_BANNER,
  PUBLIC_MAIN_NARROW,
  PUBLIC_PAGE_HEADER,
  PUBLIC_PAGE_SHELL,
  PUBLIC_PAGE_TITLE,
  PUBLIC_SECTION_TITLE,
  PUBLIC_WELL
} from '../../components/public/publicStyles'
import { SkeletonBlock, SkeletonText } from '../../components/ui'
import {
  DEFAULT_REEL_CLOSED_MESSAGE,
  DEFAULT_REEL_CONFIRMATION,
  getCachedReelSettings,
  getReelPhase,
  getReelSettings,
  registerForReels
} from '../../lib/data'
import { getErrorMessage } from '../../lib/errors'
import { prefetchRoute } from '../../lib/queryCache'
import { formatReelDateTime } from '../../lib/reelFormat'
import type { AcademicYear, ReelParticipation, ReelSettings } from '../../types'

const DRAFT_STORAGE_KEY = 'fieldr_reel_register_draft_v2'

interface StoredDraft {
  fullName: string
  rollNo: string
  academicYear: AcademicYear | ''
  instagram: string
  participation: ReelParticipation
  teamName: string
  members: Array<Omit<MemberDraft, 'whatsapp'>>
  category: string
  concept: string
}

function loadDraft(): StoredDraft | null {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredDraft>
    if (!parsed || typeof parsed !== 'object') return null
    const safeYear =
      typeof parsed.academicYear === 'string' && isAcademicYear(parsed.academicYear)
        ? parsed.academicYear
        : ''
    const safeMembers: Array<Omit<MemberDraft, 'whatsapp'>> = Array.isArray(parsed.members)
      ? parsed.members
          .filter((m): m is Omit<MemberDraft, 'whatsapp'> => Boolean(m && typeof m === 'object'))
          .slice(0, 11)
          .map((m, idx) => ({
            key: typeof m.key === 'string' && m.key ? m.key : `m-restored-${idx + 1}`,
            name: typeof m.name === 'string' ? m.name : '',
            roll_no: typeof m.roll_no === 'string' ? digitsOnly(m.roll_no, 5) : '',
            academic_year:
              typeof m.academic_year === 'string' && isAcademicYear(m.academic_year)
                ? m.academic_year
                : ''
          }))
      : []
    return {
      fullName: typeof parsed.fullName === 'string' ? parsed.fullName : '',
      rollNo: typeof parsed.rollNo === 'string' ? digitsOnly(parsed.rollNo, 5) : '',
      academicYear: safeYear,
      instagram: typeof parsed.instagram === 'string' ? parsed.instagram : '',
      participation: parsed.participation === 'team' ? 'team' : 'solo',
      teamName: typeof parsed.teamName === 'string' ? parsed.teamName : '',
      members: safeMembers,
      category: typeof parsed.category === 'string' ? parsed.category : '',
      concept: typeof parsed.concept === 'string' ? parsed.concept.slice(0, REEL_CONCEPT_MAX) : ''
    }
  } catch {
    return null
  }
}

function clearDraft(): void {
  try {
    window.sessionStorage.removeItem(DRAFT_STORAGE_KEY)
  } catch {
    // Ignore storage access errors
  }
}

interface SubmittedSummary {
  refCode: string
  entrant: string
  category: string
  participation: ReelParticipation
  memberNames: string[]
}

export const ReelRegisterPage: React.FC = () => {
  const initialDraftRef = useRef<StoredDraft | null | undefined>(undefined)
  if (initialDraftRef.current === undefined) {
    initialDraftRef.current = loadDraft()
  }
  const initial = initialDraftRef.current

  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [settings, setSettings] = useState<ReelSettings | null>(() => getCachedReelSettings())
  const [isLoading, setIsLoading] = useState<boolean>(() => !getCachedReelSettings())

  const loadedAtRef = useRef<number>(Date.now())
  const memberCounterRef = useRef(initial?.members.length ?? 0)
  const [honeypot, setHoneypot] = useState('')
  const [humanVerified, setHumanVerified] = useState<boolean>(false)

  const [fullName, setFullName] = useState(initial?.fullName ?? '')
  const [rollNo, setRollNo] = useState(initial?.rollNo ?? '')
  const [academicYear, setAcademicYear] = useState<AcademicYear | ''>(initial?.academicYear ?? '')
  const [whatsapp, setWhatsapp] = useState('')
  const [instagram, setInstagram] = useState(initial?.instagram ?? '')
  const [participation, setParticipation] = useState<ReelParticipation>(
    initial?.participation ?? 'solo'
  )
  const [teamName, setTeamName] = useState(initial?.teamName ?? '')
  const [members, setMembers] = useState<MemberDraft[]>(() => {
    const restored: MemberDraft[] = (initial?.members ?? []).map((m) => ({
      ...m,
      whatsapp: ''
    }))
    if (initial?.participation === 'team') {
      if (restored.length > 0) return restored
      memberCounterRef.current += 1
      return [
        {
          key: `m-${memberCounterRef.current}`,
          name: '',
          roll_no: '',
          academic_year: '',
          whatsapp: ''
        }
      ]
    }
    return restored
  })
  const [category, setCategory] = useState(initial?.category ?? '')
  const [concept, setConcept] = useState(initial?.concept ?? '')
  const [consentOriginal, setConsentOriginal] = useState(false)
  const [consentRules, setConsentRules] = useState(false)
  const [consentShare, setConsentShare] = useState(false)

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState<SubmittedSummary | null>(null)
  const [copiedRef, setCopiedRef] = useState(false)
  const copiedTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current)
      }
    }
  }, [])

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

  // Persist non-phone draft fields in sessionStorage (never phone numbers, consents, or human check)
  useEffect(() => {
    if (submitted) return
    try {
      const payload: StoredDraft = {
        fullName,
        rollNo,
        academicYear,
        instagram,
        participation,
        teamName,
        members: members.map(({ key, name, roll_no, academic_year }) => ({
          key,
          name,
          roll_no,
          academic_year
        })),
        category,
        concept
      }
      window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload))
    } catch {
      // Ignore storage access errors
    }
  }, [
    submitted,
    fullName,
    rollNo,
    academicYear,
    instagram,
    participation,
    teamName,
    members,
    category,
    concept
  ])

  const effectiveCategory =
    category && settings?.categories.includes(category) ? category : settings?.categories[0] ?? ''

  const phase = settings ? getReelPhase(settings) : 'hidden'
  const isOpen = phase === 'open'
  const maxTeamSize = Math.max(2, settings?.max_team_size ?? 4)
  const maxExtraMembers = maxTeamSize - 1

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const handleSelectParticipation = (next: ReelParticipation) => {
    setParticipation(next)
    clearFieldError('teamName')
    clearFieldError('members')
    if (next === 'team' && members.length === 0) {
      memberCounterRef.current += 1
      setMembers([
        {
          key: `m-${memberCounterRef.current}`,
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
    const newKey = `m-${memberCounterRef.current}`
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting || !settings) return
    setServerError(null)

    const result = validateReelRegistrationForm({
      mode: 'register',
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
      effectiveCategory,
      consentsOk: consentOriginal && consentRules && consentShare,
      humanVerified
    })

    if (result.normalisedFullName !== fullName) setFullName(result.normalisedFullName)
    if (participation === 'team') setMembers(result.normalisedMembers)

    if (Object.keys(result.errors).length > 0) {
      setFieldErrors(result.errors)
      if (result.firstInvalidId) focusElementById(result.firstInvalidId)
      return
    }

    setFieldErrors({})

    const elapsedMs = Date.now() - loadedAtRef.current
    if (elapsedMs < 4000) {
      setServerError('Please wait a moment and review your details before registering.')
      return
    }

    try {
      setIsSubmitting(true)
      const refCode = await registerForReels({
        fullName: result.clean.fullName,
        rollNo: result.clean.rollNo,
        academicYear: result.clean.academicYear,
        whatsapp: result.clean.whatsapp,
        instagram: result.clean.instagram,
        participation: result.clean.participation,
        teamName: result.clean.teamName,
        teamMembers: result.clean.teamMembers,
        concept: result.clean.concept,
        category: result.clean.category,
        consentOriginal,
        consentRules,
        consentShare,
        honeypot,
        elapsedMs
      })
      clearDraft()
      setSubmitted({
        refCode,
        entrant:
          result.clean.participation === 'team' ? result.clean.teamName : result.clean.fullName,
        category: result.clean.category,
        participation: result.clean.participation,
        memberNames:
          result.clean.participation === 'team'
            ? [result.clean.fullName, ...result.clean.teamMembers.map((m) => m.name)]
            : [result.clean.fullName]
      })
    } catch (err: unknown) {
      setServerError(
        getErrorMessage(err, 'Your registration could not be completed. Please try again.')
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const closesText = formatReelDateTime(settings?.closes_at)
  const opensText = formatReelDateTime(settings?.opens_at)
  const hasInstructions = Boolean(settings?.instructions_md.trim())
  const showInfoCard = hasInstructions || Boolean(closesText)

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

        <header className={PUBLIC_PAGE_HEADER}>
          <div className="space-y-1.5 min-w-0">
            <p className="text-xs font-mono uppercase tracking-widest text-muted">
              {settings?.title || 'Reel Competition'}
            </p>
            <h1 className={PUBLIC_PAGE_TITLE}>Register for the reel competition</h1>
          </div>
        </header>

        {isLoading ? (
          <div className={`${PUBLIC_CARD} space-y-5`}>
            <SkeletonText width="w-1/2" className="h-5" />
            <SkeletonBlock className="h-12 bg-bg border border-border rounded-2xl" />
            <SkeletonBlock className="h-12 bg-bg border border-border rounded-2xl" />
            <SkeletonBlock className="h-36 bg-bg border border-border rounded-2xl" />
          </div>
        ) : submitted && settings ? (
          <section className={`${PUBLIC_CARD} space-y-6`}>
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-2xl bg-surface-2 border border-accent-bright/40 flex items-center justify-center text-accent-bright shrink-0">
                <CheckCircle size={24} weight="regular" />
              </div>
              <div className="space-y-2 min-w-0 flex-1">
                <h2 className={PUBLIC_SECTION_TITLE}>Registration received</h2>
                <Suspense fallback={<SkeletonText width="w-full" className="h-4" />}>
                  <MarkdownContent
                    content={settings.confirmation_message || DEFAULT_REEL_CONFIRMATION}
                  />
                </Suspense>
              </div>
            </div>

            {submitted.refCode && (
              <div className={`${PUBLIC_WELL} p-4 sm:p-5 space-y-3`}>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-mono uppercase tracking-widest text-muted">
                      Reference code
                    </p>
                    <p className="font-mono text-lg sm:text-xl font-medium text-text tabular-nums mt-0.5">
                      {submitted.refCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyRef(submitted.refCode)}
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
                <p className="text-xs text-muted leading-relaxed">
                  Use this code and your WhatsApp number to check your status or edit your
                  registration later
                </p>
                <div>
                  <Link
                    to={`/reels/status?ref=${encodeURIComponent(submitted.refCode)}`}
                    onMouseEnter={() => prefetchRoute('/reels/status')}
                    onFocus={() => prefetchRoute('/reels/status')}
                    onTouchStart={() => prefetchRoute('/reels/status')}
                    className={`${PUBLIC_BTN_SECONDARY} min-h-[40px] px-4 text-xs`}
                  >
                    Check my registration
                  </Link>
                </div>
              </div>
            )}

            <div className={`${PUBLIC_WELL} p-4 sm:p-5 space-y-3`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-sm text-text break-words min-w-0">
                  {submitted.entrant}
                </span>
                <span className="text-xs font-mono text-muted">{submitted.category}</span>
              </div>
              {submitted.participation === 'team' && submitted.memberNames.length > 0 && (
                <div className="pt-3 border-t border-border space-y-1.5">
                  <p className="text-xs text-muted">Team members</p>
                  <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-text">
                    {submitted.memberNames.map((memberName, idx) => (
                      <li key={`${memberName}-${idx}`} className="break-words">
                        {memberName}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <p className="text-xs text-muted">
              Take a screenshot of this screen for your records.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Link to="/reels" className={`${PUBLIC_BTN_PRIMARY} min-h-[44px] px-6 text-sm`}>
                Back to competition
              </Link>
              <Link to="/" className={`${PUBLIC_BTN_SECONDARY} min-h-[44px] px-6 text-sm`}>
                Return Home
              </Link>
            </div>
          </section>
        ) : !settings || !isOpen ? (
          <section className={`${PUBLIC_CARD} space-y-5`}>
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-2xl bg-surface-2 border border-border flex items-center justify-center text-muted shrink-0">
                <Lock size={22} weight="regular" />
              </div>
              <div className="space-y-1.5 min-w-0">
                <h2 className={PUBLIC_SECTION_TITLE}>Registrations are closed</h2>
                <p className="text-sm text-muted leading-relaxed">
                  {settings && phase === 'upcoming' && opensText
                    ? `Registrations open on ${opensText}.`
                    : settings && phase === 'ended' && closesText
                    ? `Registrations closed on ${closesText}.`
                    : settings?.closed_message || DEFAULT_REEL_CLOSED_MESSAGE}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link to="/reels" className={`${PUBLIC_BTN_SECONDARY} min-h-[42px] px-5 text-sm`}>
                Competition details
              </Link>
              {settings?.is_visible && (
                <Link
                  to="/reels/status"
                  onMouseEnter={() => prefetchRoute('/reels/status')}
                  onFocus={() => prefetchRoute('/reels/status')}
                  onTouchStart={() => prefetchRoute('/reels/status')}
                  className={`${PUBLIC_BTN_SECONDARY} min-h-[42px] px-5 text-sm`}
                >
                  Check my registration
                </Link>
              )}
            </div>
          </section>
        ) : (
          <div className="space-y-6">
            {showInfoCard && (
              <section className={`${PUBLIC_CARD} space-y-4`}>
                {hasInstructions && (
                  <Suspense fallback={<SkeletonText width="w-full" className="h-4" />}>
                    <MarkdownContent content={settings.instructions_md} />
                  </Suspense>
                )}
                {closesText && (
                  <p className="text-xs font-mono text-muted">Closes {closesText}</p>
                )}
              </section>
            )}

            <form onSubmit={handleSubmit} className={`${PUBLIC_CARD} space-y-6`} noValidate>
              <div
                aria-hidden="true"
                className="absolute -left-[9999px] top-auto w-px h-px overflow-hidden opacity-0 pointer-events-none"
              >
                <label htmlFor="reel-website-hp">Website</label>
                <input
                  id="reel-website-hp"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              <ReelRegistrationFields
                mode="register"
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
                disabled={isSubmitting}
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

              {/* Confirmations */}
              <div className="pt-5 border-t border-border space-y-3">
                <h2 className={PUBLIC_SECTION_TITLE}>Confirmations</h2>

                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    id="reel-consent-original"
                    type="checkbox"
                    checked={consentOriginal}
                    aria-describedby={fieldErrors.consents ? 'reel-consents-err' : undefined}
                    onChange={(e) => {
                      setConsentOriginal(e.target.checked)
                      clearFieldError('consents')
                    }}
                    disabled={isSubmitting}
                    className="mt-1 h-4 w-4 rounded border-border bg-bg accent-accent-bright shrink-0 cursor-pointer"
                  />
                  <span className="text-sm text-text leading-relaxed">{settings.consent_text}</span>
                </label>

                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={consentRules}
                    onChange={(e) => {
                      setConsentRules(e.target.checked)
                      clearFieldError('consents')
                    }}
                    disabled={isSubmitting}
                    className="mt-1 h-4 w-4 rounded border-border bg-bg accent-accent-bright shrink-0 cursor-pointer"
                  />
                  <span className="text-sm text-text leading-relaxed">
                    I have read and accept the{' '}
                    <Link
                      to="/reels"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent-bright underline underline-offset-4"
                    >
                      competition rules
                    </Link>
                    .
                  </span>
                </label>

                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={consentShare}
                    onChange={(e) => {
                      setConsentShare(e.target.checked)
                      clearFieldError('consents')
                    }}
                    disabled={isSubmitting}
                    className="mt-1 h-4 w-4 rounded border-border bg-bg accent-accent-bright shrink-0 cursor-pointer"
                  />
                  <span className="text-sm text-text leading-relaxed">
                    The organizers may share my reel and name (or team name) on the Fieldr site
                    and college channels. See the{' '}
                    <Link
                      to="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent-bright underline underline-offset-4"
                    >
                      privacy policy
                    </Link>
                    .
                  </span>
                </label>

                {fieldErrors.consents && (
                  <p id="reel-consents-err" role="alert" className="text-xs text-error">
                    {fieldErrors.consents}
                  </p>
                )}
              </div>

              <div id="reel-human-check" tabIndex={-1} className="space-y-1.5">
                <HumanCheck
                  onVerified={() => {
                    setHumanVerified(true)
                    clearFieldError('human')
                  }}
                  disabled={isSubmitting}
                />
                {fieldErrors.human && (
                  <p role="alert" className="text-xs text-error">
                    {fieldErrors.human}
                  </p>
                )}
              </div>

              {serverError && (
                <div role="alert" className={PUBLIC_ERROR_BANNER}>
                  <WarningCircle size={16} weight="regular" className="text-error shrink-0" />
                  <span>{serverError}</span>
                </div>
              )}

              <div className="pt-4 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-muted">
                  Registrations are checked by the organizers before they are counted.
                </p>
                <button
                  type="submit"
                  disabled={isSubmitting || !humanVerified}
                  className={`${PUBLIC_BTN_PRIMARY} min-h-[46px] px-7 text-sm shrink-0`}
                >
                  {isSubmitting ? 'Registering...' : 'Register'}
                </button>
              </div>
            </form>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  )
}
