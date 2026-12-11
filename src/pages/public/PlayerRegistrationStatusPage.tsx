import React, { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  UserCircle
} from '@phosphor-icons/react'
import { HeaderBar } from '../../components/layout/HeaderBar'
import { LazyNavigationMenu } from '../../components/layout/LazyNavigationMenu'
import { focusElementById } from '../../components/public/focusElement'
import { ReferenceCodeWell } from '../../components/public/ReferenceCodeWell'
import {
  LookupErrorBanner,
  LookupHoneypot,
  LookupHumanCheck,
  LookupSubmitBar
} from '../../components/public/RegistrationLookupFormParts'
import { RegistrationStatusHero } from '../../components/public/RegistrationStatusHero'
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
import { getAcademicYearLabel } from '../../lib/academicYears'
import { formatAthleteCode } from '../../lib/data/client'
import {
  REGISTRATION_ROLL_NUMBER_ERROR,
  getPlayerRegistration,
  isValidRegistrationRollNo,
  normalisePlayerLookupCode
} from '../../lib/data/registrations'
import { getErrorMessage } from '../../lib/errors'
import { prefetchRoute } from '../../lib/queryCache'
import {
  refreshRegistrationStatus,
  useRegistrationStatus
} from '../../lib/registrationStatusStore'
import { formatPlayingRoles } from '../../lib/utils'
import type { PublicPlayerRegistration, RegistrationStatus } from '../../types'

type PageView = 'lookup' | 'status'

const PLAYER_STATUS_TITLE: Record<RegistrationStatus, string> = {
  pending: 'Registration received',
  approved: 'Registration confirmed',
  rejected: 'Registration not approved'
}

const PLAYER_STATUS_NEXT_STEP: Record<RegistrationStatus, string> = {
  pending:
    'Your registration is waiting for review by the tournament organizers. Check back here for updates.',
  approved:
    'Your player registration is confirmed. Your Player ID and registered sports are listed below.',
  rejected: 'Your registration was not approved by the tournament organizers.'
}

function sanitizeRollNo(value: string): string {
  return value.replace(/\D/g, '').slice(0, 5)
}

export const PlayerRegistrationStatusPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialCodeParam = searchParams.get('code')?.trim() ?? ''

  const regStatus = useRegistrationStatus()
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [view, setView] = useState<PageView>('lookup')

  // Lookup state (code and roll number are kept only in React state, never stored in browser storage)
  const [codeInput, setCodeInput] = useState(() =>
    initialCodeParam ? normalisePlayerLookupCode(initialCodeParam) : ''
  )
  const [rollInput, setRollInput] = useState('')
  const [honeypot, setHoneypot] = useState('')
  const [humanVerified, setHumanVerified] = useState(false)
  const [humanCheckKey, setHumanCheckKey] = useState(0)
  const [isLookingUp, setIsLookingUp] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)

  const [registration, setRegistration] = useState<PublicPlayerRegistration | null>(null)

  useEffect(() => {
    void refreshRegistrationStatus().catch(() => {
      // Keep cached registration open/closed status
    })
  }, [])

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isLookingUp) return
    setLookupError(null)

    const cleanCode = normalisePlayerLookupCode(codeInput)
    if (cleanCode !== codeInput) {
      setCodeInput(cleanCode)
    }
    const cleanRoll = sanitizeRollNo(rollInput)
    if (cleanRoll !== rollInput) {
      setRollInput(cleanRoll)
    }

    if (!cleanCode) {
      setLookupError('Enter your registration code (like P-0042) or Player ID (like #0001).')
      focusElementById('player-status-code')
      return
    }
    if (!isValidRegistrationRollNo(cleanRoll)) {
      setLookupError(REGISTRATION_ROLL_NUMBER_ERROR)
      focusElementById('player-status-roll')
      return
    }
    if (!humanVerified) {
      setLookupError('Complete the quick check above before continuing.')
      focusElementById('player-status-human-check')
      return
    }
    if (honeypot.trim().length > 0) {
      setLookupError('Could not check your registration.')
      return
    }

    try {
      setIsLookingUp(true)
      const data = await getPlayerRegistration({ code: cleanCode, rollNo: cleanRoll })
      setRegistration(data)
      setView('status')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err: unknown) {
      setLookupError(getErrorMessage(err, 'No registration matched those details.'))
    } finally {
      setIsLookingUp(false)
    }
  }

  const handleReset = () => {
    setRegistration(null)
    setCodeInput('')
    setRollInput('')
    setHoneypot('')
    setLookupError(null)
    setHumanVerified(false)
    setHumanCheckKey((k) => k + 1)
    setView('lookup')
    if (searchParams.has('code')) {
      setSearchParams({}, { replace: true })
    }
  }

  const formattedPlayerId =
    registration && registration.player_code !== null && registration.player_code !== undefined
      ? formatAthleteCode(registration.player_code)
      : null

  const playerProfilePath = formattedPlayerId ? `/players/${formattedPlayerId}` : null

  return (
    <div className={PUBLIC_PAGE_SHELL}>
      <HeaderBar onOpenMenu={() => setIsMenuOpen(true)} />
      <LazyNavigationMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />

      <main className={PUBLIC_MAIN_NARROW}>
        <div className="mb-6">
          <Link
            to="/register"
            onMouseEnter={() => prefetchRoute('/register')}
            onFocus={() => prefetchRoute('/register')}
            onTouchStart={() => prefetchRoute('/register')}
            className={PUBLIC_BACK_LINK}
          >
            <ArrowLeft size={14} weight="regular" />
            <span>Athlete registration</span>
          </Link>
        </div>

        <div className="space-y-6">
          <header className={PUBLIC_PAGE_HEADER}>
            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-mono uppercase tracking-widest text-muted">
                Athlete Self-Registration
              </p>
              <h1 className={PUBLIC_PAGE_TITLE}>Check my registration</h1>
            </div>
          </header>

          {view === 'lookup' && (
            <form onSubmit={handleLookup} className={`${PUBLIC_CARD} space-y-5`} noValidate>
              <LookupHoneypot
                id="player-status-website-hp"
                value={honeypot}
                onChange={setHoneypot}
              />

              <div className="space-y-1">
                <h2 className={PUBLIC_SECTION_TITLE}>Find your registration</h2>
                <p className="text-xs text-muted leading-relaxed">
                  Enter your registration code or Player ID along with the 5 digit roll number used
                  when registering.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="player-status-code" className={PUBLIC_LABEL}>
                    Registration code or Player ID *
                  </label>
                  <input
                    id="player-status-code"
                    type="text"
                    required
                    maxLength={20}
                    autoComplete="off"
                    value={codeInput}
                    onChange={(e) => {
                      setCodeInput(e.target.value)
                      setLookupError(null)
                    }}
                    onBlur={() => setCodeInput((prev) => normalisePlayerLookupCode(prev))}
                    placeholder="P-0042"
                    disabled={isLookingUp}
                    className={`${PUBLIC_INPUT} font-mono`}
                  />
                  <p className="mt-1.5 text-xs text-muted">
                    Use P-0042 style for a registration code, or #0001 style for a Player ID.
                  </p>
                </div>

                <div>
                  <label htmlFor="player-status-roll" className={PUBLIC_LABEL}>
                    Roll number *
                  </label>
                  <input
                    id="player-status-roll"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{5}"
                    required
                    minLength={5}
                    maxLength={5}
                    autoComplete="off"
                    value={rollInput}
                    onChange={(e) => {
                      setRollInput(sanitizeRollNo(e.target.value))
                      setLookupError(null)
                    }}
                    onPaste={(e) => {
                      e.preventDefault()
                      const pasted = e.clipboardData.getData('text')
                      const start = e.currentTarget.selectionStart ?? rollInput.length
                      const end = e.currentTarget.selectionEnd ?? rollInput.length
                      const raw = rollInput.slice(0, start) + pasted + rollInput.slice(end)
                      setRollInput(sanitizeRollNo(raw))
                      setLookupError(null)
                    }}
                    placeholder="23131"
                    disabled={isLookingUp}
                    className={`${PUBLIC_INPUT} font-mono`}
                  />
                  <p className="mt-1.5 text-xs text-muted">
                    Digits only. Not saved on this device.
                  </p>
                </div>
              </div>

              <LookupHumanCheck
                id="player-status-human-check"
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
            <section className={`${PUBLIC_CARD} space-y-6`}>
              <RegistrationStatusHero
                status={registration.status}
                title={PLAYER_STATUS_TITLE[registration.status]}
                nextStep={PLAYER_STATUS_NEXT_STEP[registration.status]}
                metaNote={
                  registration.status === 'rejected' ? (
                    <div className="space-y-3 pt-1">
                      {registration.rejection_reason && (
                        <div className={`${PUBLIC_WELL} p-3.5 border-error/40`}>
                          <p className="text-[11px] font-mono uppercase tracking-widest text-muted">
                            Reason
                          </p>
                          <p className="mt-1 text-sm text-text leading-relaxed whitespace-pre-line break-words">
                            {registration.rejection_reason}
                          </p>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2.5">
                        {regStatus.open ? (
                          <Link
                            to="/register"
                            onMouseEnter={() => prefetchRoute('/register')}
                            onFocus={() => prefetchRoute('/register')}
                            onTouchStart={() => prefetchRoute('/register')}
                            className={`${PUBLIC_BTN_PRIMARY} min-h-[42px] px-5 text-xs`}
                          >
                            <span>Register again</span>
                            <ArrowRight size={14} weight="regular" />
                          </Link>
                        ) : (
                          <Link
                            to="/support"
                            onMouseEnter={() => prefetchRoute('/support')}
                            onFocus={() => prefetchRoute('/support')}
                            onTouchStart={() => prefetchRoute('/support')}
                            className={`${PUBLIC_BTN_SECONDARY} min-h-[42px] px-5 text-xs`}
                          >
                            <span>Contact the organizers</span>
                            <ArrowRight size={14} weight="regular" />
                          </Link>
                        )}
                      </div>
                    </div>
                  ) : undefined
                }
              />

              <RegistrationStatusTracker
                status={registration.status}
                createdAt={registration.created_at}
                reviewedAt={registration.reviewed_at}
              />

              {registration.status === 'approved' && formattedPlayerId && (
                <div
                  className={`${PUBLIC_WELL} p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-accent-bright/40`}
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-mono uppercase tracking-widest text-muted">
                      Player ID
                    </p>
                    <p className="font-syne font-extrabold text-3xl sm:text-4xl tracking-tight text-accent-bright tabular-nums mt-1">
                      #{formattedPlayerId}
                    </p>
                  </div>

                  {playerProfilePath && (
                    <Link
                      to={playerProfilePath}
                      onMouseEnter={() => prefetchRoute(playerProfilePath)}
                      onFocus={() => prefetchRoute(playerProfilePath)}
                      onTouchStart={() => prefetchRoute(playerProfilePath)}
                      className={`${PUBLIC_BTN_PRIMARY} min-h-[44px] px-5 text-xs shrink-0 self-start sm:self-center`}
                    >
                      <UserCircle size={16} weight="regular" />
                      <span>View player profile</span>
                    </Link>
                  )}
                </div>
              )}

              {registration.reg_code && (
                <ReferenceCodeWell
                  label="Registration code"
                  code={registration.reg_code}
                  statusPath={`/register/status?code=${encodeURIComponent(registration.reg_code)}`}
                />
              )}

              {/* Athlete & Sport summary (read-only, no photo) */}
              <div className="pt-5 border-t border-border space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-syne font-bold text-lg text-text break-words min-w-0">
                    {registration.full_name}
                  </h3>
                  <span className="text-xs font-mono text-muted">
                    {getAcademicYearLabel(registration.academic_year)}
                  </span>
                </div>

                {registration.sport_entries.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted">Sports &amp; playing roles</p>
                    <div className="flex flex-wrap gap-2">
                      {registration.sport_entries.map((entry) => {
                        const rolesText = formatPlayingRoles(
                          entry.playing_role,
                          entry.playing_role_2
                        )
                        const chipLabel = rolesText
                          ? `${entry.sport} · ${rolesText}`
                          : entry.sport
                        return (
                          <span
                            key={entry.sport}
                            title={chipLabel}
                            className="inline-flex items-center max-w-full px-3 py-1 rounded-full bg-surface-2 border border-border text-xs font-mono text-text"
                          >
                            <span className="truncate">{chipLabel}</span>
                          </span>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>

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
          )}
        </div>
      </main>
    </div>
  )
}
