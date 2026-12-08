import React, { useEffect, useMemo, useRef } from 'react'
import { Lock, Plus, Trash } from '@phosphor-icons/react'
import { ACADEMIC_YEARS, getAcademicYearLabel } from '../../lib/academicYears'
import { normaliseReelName } from '../../lib/reelFormat'
import type { AcademicYear, ReelParticipation, ReelSettings, ReelTeamMember } from '../../types'
import {
  PUBLIC_BTN_SECONDARY,
  PUBLIC_INPUT,
  PUBLIC_LABEL,
  PUBLIC_SECTION_TITLE,
  PUBLIC_WELL
} from './publicStyles'

export const REEL_ROLL_REGEX = /^\d{1,5}$/
export const REEL_PHONE_REGEX = /^[6-9]\d{9}$/
export const REEL_INSTAGRAM_REGEX = /^[A-Za-z0-9._]{1,30}$/
export const REEL_CONCEPT_MAX = 300

const MEMBER_INPUT =
  'w-full min-h-[38px] bg-bg border border-border rounded-xl px-3 py-1.5 text-sm text-text placeholder:text-muted/60 focus:outline-none focus:border-accent-bright focus:ring-2 focus:ring-accent-bright/20 transition-colors disabled:opacity-50'

export function digitsOnly(value: string, max: number): string {
  return value.replace(/\D/g, '').slice(0, max)
}

export function normaliseReelPhone(value: string): string {
  const digits = value.replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2)
  return digits.slice(0, 10)
}

export function cleanInstagram(value: string): string {
  return value.trim().replace(/^@+/, '')
}

export function isAcademicYear(value: string): value is AcademicYear {
  return value === '1st' || value === '2nd' || value === '3rd' || value === 'Final'
}

export interface MemberDraft {
  key: string
  name: string
  roll_no: string
  academic_year: AcademicYear | ''
  whatsapp: string
}

export interface ReelFormValues {
  fullName: string
  rollNo: string
  academicYear: AcademicYear | ''
  whatsapp: string
  instagram: string
  participation: ReelParticipation
  teamName: string
  members: MemberDraft[]
  category: string
  concept: string
}

export interface ValidatedReelForm {
  errors: Record<string, string>
  firstInvalidId: string | null
  normalisedFullName: string
  normalisedMembers: MemberDraft[]
  clean: {
    fullName: string
    rollNo: string
    academicYear: AcademicYear
    whatsapp: string
    instagram: string
    participation: ReelParticipation
    teamName: string
    teamMembers: ReelTeamMember[]
    concept: string
    category: string
  }
}

export function validateReelRegistrationForm(options: {
  mode: 'register' | 'edit'
  values: ReelFormValues
  maxTeamSize: number
  effectiveCategory: string
  consentsOk?: boolean
  humanVerified?: boolean
}): ValidatedReelForm {
  const { mode, values, maxTeamSize, effectiveCategory, consentsOk = true, humanVerified = true } =
    options
  const maxExtraMembers = Math.max(1, maxTeamSize - 1)

  const name = normaliseReelName(values.fullName)
  const roll = values.rollNo.trim()
  const phone = normaliseReelPhone(values.whatsapp)
  const ig = cleanInstagram(values.instagram)
  const cleanConcept = values.concept.trim()
  const cleanTeamName =
    values.participation === 'team' ? values.teamName.trim().replace(/\s+/g, ' ') : ''

  const errors: Record<string, string> = {}
  let firstInvalidId: string | null = null
  const addError = (key: string, elementId: string, message: string) => {
    if (!(key in errors)) {
      errors[key] = message
      if (!firstInvalidId) firstInvalidId = elementId
    }
  }

  if (name.length < 2 || name.length > 100) {
    addError('fullName', 'reel-name', 'Enter your full name (2 to 100 characters).')
  }
  if (mode === 'register' && !REEL_ROLL_REGEX.test(roll)) {
    addError(
      'rollNo',
      'reel-roll',
      'Enter your roll number using digits only (for example 23131).'
    )
  }
  if (!isAcademicYear(values.academicYear)) {
    addError('academicYear', 'reel-year', 'Select your academic year.')
  }
  if (!REEL_PHONE_REGEX.test(phone)) {
    addError('whatsapp', 'reel-phone', 'Enter a valid 10 digit WhatsApp number.')
  }
  if (ig && !REEL_INSTAGRAM_REGEX.test(ig)) {
    addError(
      'instagram',
      'reel-instagram',
      'Use only letters, numbers, dots and underscores (up to 30 characters).'
    )
  }

  const seenRolls = new Set<string>()
  if (roll) seenRolls.add(roll)

  const normalisedMembers = values.members.map((m) => ({
    ...m,
    name: normaliseReelName(m.name)
  }))

  const cleanMembers: ReelTeamMember[] = []
  if (values.participation === 'team') {
    if (cleanTeamName.length < 2 || cleanTeamName.length > 60) {
      addError('teamName', 'reel-team', 'Enter a team name (2 to 60 characters).')
    }
    if (values.members.length < 1) {
      addError(
        'members',
        'reel-add-member',
        'A team needs at least 2 people. Add at least one more member.'
      )
    } else if (values.members.length > maxExtraMembers) {
      addError(
        'members',
        `reel-member-name-${maxExtraMembers}`,
        `Too many team members. A team can have at most ${maxTeamSize} people including you.`
      )
    }

    normalisedMembers.forEach((m, idx) => {
      const mName = m.name
      const mRoll = m.roll_no.trim()
      const mYear = m.academic_year
      const mPhone = m.whatsapp.trim() ? normaliseReelPhone(m.whatsapp) : ''

      if (mName.length < 2 || mName.length > 100) {
        addError(
          `member:${m.key}:name`,
          `reel-member-name-${idx}`,
          'Enter a full name (2 to 100 characters).'
        )
      }
      if (!REEL_ROLL_REGEX.test(mRoll)) {
        addError(
          `member:${m.key}:roll_no`,
          `reel-member-roll-${idx}`,
          'Enter a roll number using digits only.'
        )
      } else if (seenRolls.has(mRoll)) {
        addError(
          `member:${m.key}:roll_no`,
          `reel-member-roll-${idx}`,
          `Roll number ${mRoll} is already entered in this form.`
        )
        if (mode === 'register' && mRoll === roll && !errors.rollNo) {
          errors.rollNo = `Roll number ${mRoll} is already entered in this form.`
        }
      } else {
        seenRolls.add(mRoll)
      }
      if (!isAcademicYear(mYear)) {
        addError(
          `member:${m.key}:academic_year`,
          `reel-member-year-${idx}`,
          'Select an academic year.'
        )
      }
      if (m.whatsapp.trim() && !REEL_PHONE_REGEX.test(mPhone)) {
        addError(
          `member:${m.key}:whatsapp`,
          `reel-member-phone-${idx}`,
          'Enter a valid 10 digit WhatsApp number, or leave blank.'
        )
      }

      cleanMembers.push({
        name: mName,
        roll_no: mRoll,
        academic_year: isAcademicYear(mYear) ? mYear : '',
        whatsapp: mPhone
      })
    })
  }

  if (!effectiveCategory) {
    addError('category', 'reel-category', 'Choose a category.')
  }
  if (cleanConcept.length > REEL_CONCEPT_MAX) {
    addError('concept', 'reel-concept', `Keep your reel idea within ${REEL_CONCEPT_MAX} characters.`)
  }
  if (mode === 'register') {
    if (!consentsOk) {
      addError('consents', 'reel-consent-original', 'Tick all three confirmations to register.')
    }
    if (!humanVerified) {
      addError('human', 'reel-human-check', 'Complete the quick check above before registering.')
    }
  }

  return {
    errors,
    firstInvalidId,
    normalisedFullName: name,
    normalisedMembers,
    clean: {
      fullName: name,
      rollNo: roll,
      academicYear: (isAcademicYear(values.academicYear) ? values.academicYear : '1st') as AcademicYear,
      whatsapp: phone,
      instagram: ig,
      participation: values.participation,
      teamName: cleanTeamName,
      teamMembers: cleanMembers,
      concept: cleanConcept,
      category: effectiveCategory
    }
  }
}

export function focusElementById(elementId: string): void {
  window.requestAnimationFrame(() => {
    const el = document.getElementById(elementId)
    if (!el) return
    el.focus({ preventScroll: true })
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' })
  })
}

interface ReelRegistrationFieldsProps {
  mode: 'register' | 'edit'
  values: ReelFormValues
  settings: ReelSettings
  effectiveCategory: string
  fieldErrors: Record<string, string>
  disabled: boolean
  onFullNameChange: (value: string) => void
  onRollNoChange: (value: string) => void
  onAcademicYearChange: (value: AcademicYear | '') => void
  onWhatsappChange: (value: string) => void
  onInstagramChange: (value: string) => void
  onSelectParticipation: (value: ReelParticipation) => void
  onTeamNameChange: (value: string) => void
  onAddMember: () => string | null
  onUpdateMember: (key: string, patch: Partial<MemberDraft>) => void
  onRemoveMember: (key: string) => void
  onCategoryChange: (value: string) => void
  onConceptChange: (value: string) => void
  clearFieldError: (key: string) => void
}

export const ReelRegistrationFields: React.FC<ReelRegistrationFieldsProps> = ({
  mode,
  values,
  settings,
  effectiveCategory,
  fieldErrors,
  disabled,
  onFullNameChange,
  onRollNoChange,
  onAcademicYearChange,
  onWhatsappChange,
  onInstagramChange,
  onSelectParticipation,
  onTeamNameChange,
  onAddMember,
  onUpdateMember,
  onRemoveMember,
  onCategoryChange,
  onConceptChange,
  clearFieldError
}) => {
  const memberRowRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const memberNameRefs = useRef<Record<string, HTMLInputElement | null>>({})
  const pendingFocusMemberKeyRef = useRef<string | null>(null)

  const maxTeamSize = Math.max(2, settings.max_team_size ?? 4)
  const maxExtraMembers = maxTeamSize - 1
  const atMemberLimit = values.members.length >= maxExtraMembers
  const singleCategory = settings.categories.length === 1 ? settings.categories[0] : null

  // When a member is added via the button, scroll the new row into view and focus its name field
  useEffect(() => {
    const key = pendingFocusMemberKeyRef.current
    if (!key) return
    pendingFocusMemberKeyRef.current = null
    const raf = window.requestAnimationFrame(() => {
      const rowEl = memberRowRefs.current[key]
      const nameEl = memberNameRefs.current[key]
      const prefersReduced =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      rowEl?.scrollIntoView({
        behavior: prefersReduced ? 'auto' : 'smooth',
        block: 'center'
      })
      nameEl?.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(raf)
  }, [values.members])

  // Live duplicate roll detection across lead and team members
  const duplicateRolls = useMemo(() => {
    const counts = new Map<string, number>()
    const leadRoll = values.rollNo.trim()
    if (leadRoll) counts.set(leadRoll, (counts.get(leadRoll) ?? 0) + 1)
    if (values.participation === 'team') {
      for (const m of values.members) {
        const mr = m.roll_no.trim()
        if (mr) counts.set(mr, (counts.get(mr) ?? 0) + 1)
      }
    }
    const dups = new Set<string>()
    for (const [r, c] of counts) {
      if (c > 1) dups.add(r)
    }
    return dups
  }, [values.rollNo, values.participation, values.members])

  const leadRollError =
    mode === 'register'
      ? fieldErrors.rollNo ||
        (values.rollNo.trim() && duplicateRolls.has(values.rollNo.trim())
          ? `Roll number ${values.rollNo.trim()} is already entered in this form.`
          : undefined)
      : undefined

  const handleAddMemberClick = () => {
    if (atMemberLimit) return
    const newKey = onAddMember()
    if (newKey) {
      pendingFocusMemberKeyRef.current = newKey
    }
  }

  return (
    <>
      {/* About you */}
      <div className="space-y-4">
        <h2 className={PUBLIC_SECTION_TITLE}>About you</h2>

        <div>
          <label htmlFor="reel-name" className={PUBLIC_LABEL}>
            Full name *
          </label>
          <input
            id="reel-name"
            type="text"
            required
            maxLength={100}
            autoComplete="name"
            aria-invalid={Boolean(fieldErrors.fullName)}
            aria-describedby={fieldErrors.fullName ? 'reel-name-err' : undefined}
            value={values.fullName}
            onChange={(e) => {
              onFullNameChange(e.target.value)
              clearFieldError('fullName')
            }}
            onBlur={() => {
              const next = normaliseReelName(values.fullName)
              if (next !== values.fullName) onFullNameChange(next)
            }}
            disabled={disabled}
            className={`${PUBLIC_INPUT} ${fieldErrors.fullName ? 'border-error' : ''}`}
          />
          {fieldErrors.fullName && (
            <p id="reel-name-err" role="alert" className="mt-1.5 text-xs text-error">
              {fieldErrors.fullName}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {mode === 'edit' ? (
            <div>
              <span className={PUBLIC_LABEL}>Roll number</span>
              <div className="w-full min-h-[44px] bg-surface-2 border border-border rounded-2xl px-4 py-2.5 text-sm font-mono text-muted flex items-center justify-between gap-2">
                <span className="tabular-nums">{values.rollNo}</span>
                <Lock size={15} weight="regular" className="text-muted shrink-0" aria-hidden="true" />
              </div>
              <p className="mt-1.5 text-xs text-muted">The lead roll number cannot be changed</p>
            </div>
          ) : (
            <div>
              <label htmlFor="reel-roll" className={PUBLIC_LABEL}>
                Roll number *
              </label>
              <input
                id="reel-roll"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                required
                maxLength={5}
                autoComplete="off"
                aria-invalid={Boolean(leadRollError)}
                aria-describedby={leadRollError ? 'reel-roll-err' : undefined}
                value={values.rollNo}
                onChange={(e) => {
                  onRollNoChange(digitsOnly(e.target.value, 5))
                  clearFieldError('rollNo')
                }}
                placeholder="e.g. 23131"
                disabled={disabled}
                className={`${PUBLIC_INPUT} font-mono ${leadRollError ? 'border-error' : ''}`}
              />
              {leadRollError ? (
                <p id="reel-roll-err" role="alert" className="mt-1.5 text-xs text-error">
                  {leadRollError}
                </p>
              ) : (
                <p className="mt-1.5 text-xs text-muted">
                  Digits only. Used for verification, never shown publicly.
                </p>
              )}
            </div>
          )}

          <div>
            <label htmlFor="reel-year" className={PUBLIC_LABEL}>
              Academic year *
            </label>
            <select
              id="reel-year"
              required
              aria-invalid={Boolean(fieldErrors.academicYear)}
              aria-describedby={fieldErrors.academicYear ? 'reel-year-err' : undefined}
              value={values.academicYear}
              onChange={(e) => {
                const val = e.target.value
                onAcademicYearChange(isAcademicYear(val) ? val : '')
                clearFieldError('academicYear')
              }}
              disabled={disabled}
              className={`${PUBLIC_INPUT} ${
                !values.academicYear ? 'text-muted' : ''
              } ${fieldErrors.academicYear ? 'border-error' : ''}`}
            >
              <option value="">Select year</option>
              {ACADEMIC_YEARS.map((yr) => (
                <option key={yr.value} value={yr.value}>
                  {getAcademicYearLabel(yr.value)}
                </option>
              ))}
            </select>
            {fieldErrors.academicYear && (
              <p id="reel-year-err" role="alert" className="mt-1.5 text-xs text-error">
                {fieldErrors.academicYear}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="reel-phone" className={PUBLIC_LABEL}>
              WhatsApp number *
            </label>
            <input
              id="reel-phone"
              type="tel"
              inputMode="numeric"
              required
              maxLength={14}
              autoComplete="tel-national"
              aria-invalid={Boolean(fieldErrors.whatsapp)}
              aria-describedby={fieldErrors.whatsapp ? 'reel-phone-err' : undefined}
              value={values.whatsapp}
              onChange={(e) => {
                onWhatsappChange(e.target.value.replace(/[^\d+\s]/g, ''))
                clearFieldError('whatsapp')
              }}
              placeholder="10 digit number"
              disabled={disabled}
              className={`${PUBLIC_INPUT} font-mono ${
                fieldErrors.whatsapp ? 'border-error' : ''
              }`}
            />
            {fieldErrors.whatsapp ? (
              <p id="reel-phone-err" role="alert" className="mt-1.5 text-xs text-error">
                {fieldErrors.whatsapp}
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-muted">
                {mode === 'edit'
                  ? 'If you change this number, use the new one to check your registration next time'
                  : 'Only the organizers use this, to contact you about your entry. Never shown publicly.'}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="reel-instagram" className={PUBLIC_LABEL}>
              Instagram handle
            </label>
            <input
              id="reel-instagram"
              type="text"
              maxLength={31}
              autoComplete="off"
              aria-invalid={Boolean(fieldErrors.instagram)}
              aria-describedby={fieldErrors.instagram ? 'reel-instagram-err' : undefined}
              value={values.instagram}
              onChange={(e) => {
                onInstagramChange(e.target.value)
                clearFieldError('instagram')
              }}
              placeholder="@username"
              disabled={disabled}
              className={`${PUBLIC_INPUT} font-mono ${
                fieldErrors.instagram ? 'border-error' : ''
              }`}
            />
            {fieldErrors.instagram ? (
              <p id="reel-instagram-err" role="alert" className="mt-1.5 text-xs text-error">
                {fieldErrors.instagram}
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-muted">Optional, so we can credit you.</p>
            )}
          </div>
        </div>
      </div>

      {/* Entry type */}
      <div className="pt-5 border-t border-border space-y-4">
        <h2 className={PUBLIC_SECTION_TITLE}>Entry type</h2>

        <div
          role="radiogroup"
          aria-label="Entry type"
          className="inline-flex flex-nowrap items-center gap-1 p-1 rounded-full bg-surface-2 border border-border w-max"
        >
          {(['solo', 'team'] as const).map((opt) => {
            const selected = values.participation === opt
            return (
              <button
                key={opt}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={disabled}
                onClick={() => onSelectParticipation(opt)}
                className={`min-h-[36px] px-5 py-1 rounded-full text-sm transition-colors cursor-pointer ${
                  selected
                    ? 'bg-btn-bg text-btn-fg font-medium'
                    : 'text-muted hover:text-text font-normal'
                }`}
              >
                {opt === 'solo' ? 'Solo' : 'Team'}
              </button>
            )
          })}
        </div>

        {values.participation === 'team' && (
          <div className="space-y-4">
            <div className="max-w-sm">
              <label htmlFor="reel-team" className={PUBLIC_LABEL}>
                Team name *
              </label>
              <input
                id="reel-team"
                type="text"
                required
                maxLength={60}
                aria-invalid={Boolean(fieldErrors.teamName)}
                aria-describedby={fieldErrors.teamName ? 'reel-team-err' : undefined}
                value={values.teamName}
                onChange={(e) => {
                  onTeamNameChange(e.target.value)
                  clearFieldError('teamName')
                }}
                disabled={disabled}
                className={`${PUBLIC_INPUT} ${fieldErrors.teamName ? 'border-error' : ''}`}
              />
              {fieldErrors.teamName && (
                <p id="reel-team-err" role="alert" className="mt-1.5 text-xs text-error">
                  {fieldErrors.teamName}
                </p>
              )}
            </div>

            <div className="space-y-2.5">
              {/* Lead summary row */}
              <div
                className={`${PUBLIC_WELL} px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2`}
              >
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                  <span className="text-xs font-medium text-muted shrink-0">
                    Member 1 (you, team lead)
                  </span>
                  <span className="text-sm text-text break-words">
                    {values.fullName.trim() || 'Filled in About you above'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-muted">
                  {values.rollNo.trim() && <span>Roll {values.rollNo.trim()}</span>}
                  {values.academicYear && <span>{getAcademicYearLabel(values.academicYear)}</span>}
                </div>
              </div>

              {values.members.map((m, idx) => {
                const nameErrKey = `member:${m.key}:name`
                const rollErrKey = `member:${m.key}:roll_no`
                const yearErrKey = `member:${m.key}:academic_year`
                const phoneErrKey = `member:${m.key}:whatsapp`
                const memberRollError =
                  fieldErrors[rollErrKey] ||
                  (m.roll_no.trim() && duplicateRolls.has(m.roll_no.trim())
                    ? `Roll number ${m.roll_no.trim()} is already entered in this form.`
                    : undefined)

                return (
                  <div
                    key={m.key}
                    ref={(el) => {
                      if (el) memberRowRefs.current[m.key] = el
                      else delete memberRowRefs.current[m.key]
                    }}
                    className={`${PUBLIC_WELL} p-3 sm:p-3.5 space-y-2.5`}
                  >
                    <div className="flex items-center justify-between gap-2 min-h-[28px]">
                      <span className="text-xs font-medium text-muted">Member {idx + 2}</span>
                      {values.members.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onRemoveMember(m.key)}
                          disabled={disabled}
                          aria-label={`Remove Member ${idx + 2}`}
                          className="relative hit-44 inline-flex items-center gap-1 h-7 px-2.5 rounded-full border border-border bg-surface-2 text-[11px] font-medium text-muted hover:text-error hover:border-error/40 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Trash size={13} weight="regular" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>

                    {/* Row 1: Name and roll */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor={`reel-member-name-${idx}`}
                          className="block text-[11px] font-medium text-muted mb-1"
                        >
                          Full name *
                        </label>
                        <input
                          id={`reel-member-name-${idx}`}
                          ref={(el) => {
                            if (el) memberNameRefs.current[m.key] = el
                            else delete memberNameRefs.current[m.key]
                          }}
                          type="text"
                          required
                          maxLength={100}
                          aria-invalid={Boolean(fieldErrors[nameErrKey])}
                          aria-describedby={
                            fieldErrors[nameErrKey] ? `reel-member-name-${idx}-err` : undefined
                          }
                          value={m.name}
                          onChange={(e) => {
                            onUpdateMember(m.key, { name: e.target.value })
                            clearFieldError(nameErrKey)
                          }}
                          onBlur={() => {
                            const next = normaliseReelName(m.name)
                            if (next !== m.name) onUpdateMember(m.key, { name: next })
                          }}
                          disabled={disabled}
                          className={`${MEMBER_INPUT} ${
                            fieldErrors[nameErrKey] ? 'border-error' : ''
                          }`}
                        />
                        {fieldErrors[nameErrKey] && (
                          <p
                            id={`reel-member-name-${idx}-err`}
                            role="alert"
                            className="mt-1 text-xs text-error"
                          >
                            {fieldErrors[nameErrKey]}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor={`reel-member-roll-${idx}`}
                          className="block text-[11px] font-medium text-muted mb-1"
                        >
                          Roll number *
                        </label>
                        <input
                          id={`reel-member-roll-${idx}`}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          required
                          maxLength={5}
                          aria-invalid={Boolean(memberRollError)}
                          aria-describedby={
                            memberRollError ? `reel-member-roll-${idx}-err` : undefined
                          }
                          value={m.roll_no}
                          onChange={(e) => {
                            onUpdateMember(m.key, {
                              roll_no: digitsOnly(e.target.value, 5)
                            })
                            clearFieldError(rollErrKey)
                          }}
                          placeholder="e.g. 23132"
                          disabled={disabled}
                          className={`${MEMBER_INPUT} font-mono ${
                            memberRollError ? 'border-error' : ''
                          }`}
                        />
                        {memberRollError && (
                          <p
                            id={`reel-member-roll-${idx}-err`}
                            role="alert"
                            className="mt-1 text-xs text-error"
                          >
                            {memberRollError}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Row 2: Year and optional WhatsApp */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor={`reel-member-year-${idx}`}
                          className="block text-[11px] font-medium text-muted mb-1"
                        >
                          Academic year *
                        </label>
                        <select
                          id={`reel-member-year-${idx}`}
                          required
                          aria-invalid={Boolean(fieldErrors[yearErrKey])}
                          aria-describedby={
                            fieldErrors[yearErrKey] ? `reel-member-year-${idx}-err` : undefined
                          }
                          value={m.academic_year}
                          onChange={(e) => {
                            const val = e.target.value
                            onUpdateMember(m.key, {
                              academic_year: isAcademicYear(val) ? val : ''
                            })
                            clearFieldError(yearErrKey)
                          }}
                          disabled={disabled}
                          className={`${MEMBER_INPUT} ${
                            !m.academic_year ? 'text-muted' : ''
                          } ${fieldErrors[yearErrKey] ? 'border-error' : ''}`}
                        >
                          <option value="">Select year</option>
                          {ACADEMIC_YEARS.map((yr) => (
                            <option key={yr.value} value={yr.value}>
                              {getAcademicYearLabel(yr.value)}
                            </option>
                          ))}
                        </select>
                        {fieldErrors[yearErrKey] && (
                          <p
                            id={`reel-member-year-${idx}-err`}
                            role="alert"
                            className="mt-1 text-xs text-error"
                          >
                            {fieldErrors[yearErrKey]}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor={`reel-member-phone-${idx}`}
                          className="block text-[11px] font-medium text-muted mb-1"
                        >
                          WhatsApp (optional)
                        </label>
                        <input
                          id={`reel-member-phone-${idx}`}
                          type="tel"
                          inputMode="numeric"
                          maxLength={14}
                          aria-invalid={Boolean(fieldErrors[phoneErrKey])}
                          aria-describedby={
                            fieldErrors[phoneErrKey] ? `reel-member-phone-${idx}-err` : undefined
                          }
                          value={m.whatsapp}
                          onChange={(e) => {
                            onUpdateMember(m.key, {
                              whatsapp: e.target.value.replace(/[^\d+\s]/g, '')
                            })
                            clearFieldError(phoneErrKey)
                          }}
                          placeholder="10 digit number"
                          disabled={disabled}
                          className={`${MEMBER_INPUT} font-mono ${
                            fieldErrors[phoneErrKey] ? 'border-error' : ''
                          }`}
                        />
                        {fieldErrors[phoneErrKey] && (
                          <p
                            id={`reel-member-phone-${idx}-err`}
                            role="alert"
                            className="mt-1 text-xs text-error"
                          >
                            {fieldErrors[phoneErrKey]}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}

              {fieldErrors.members && (
                <p role="alert" className="text-xs text-error">
                  {fieldErrors.members}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-xs font-mono tabular-nums text-muted">
                  Team of {values.members.length + 1} of max {maxTeamSize}
                </span>
                <button
                  id="reel-add-member"
                  type="button"
                  onClick={handleAddMemberClick}
                  disabled={disabled || atMemberLimit}
                  className={`${PUBLIC_BTN_SECONDARY} px-4 text-xs shrink-0 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-surface-2 disabled:hover:border-border`}
                >
                  <Plus size={14} weight="bold" />
                  <span>Add member</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Category */}
      <div className="pt-5 border-t border-border space-y-3">
        {singleCategory ? (
          <p className="text-sm text-muted">
            Category: <span className="font-medium text-text">{singleCategory}</span>
          </p>
        ) : (
          <>
            <h2 className={PUBLIC_SECTION_TITLE}>Category</h2>
            <div className="max-w-sm">
              <label htmlFor="reel-category" className={PUBLIC_LABEL}>
                Category *
              </label>
              <select
                id="reel-category"
                aria-invalid={Boolean(fieldErrors.category)}
                aria-describedby={fieldErrors.category ? 'reel-category-err' : undefined}
                value={effectiveCategory}
                onChange={(e) => {
                  onCategoryChange(e.target.value)
                  clearFieldError('category')
                }}
                disabled={disabled}
                className={`${PUBLIC_INPUT} ${fieldErrors.category ? 'border-error' : ''}`}
              >
                {settings.categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {fieldErrors.category && (
                <p id="reel-category-err" role="alert" className="mt-1.5 text-xs text-error">
                  {fieldErrors.category}
                </p>
              )}
            </div>
          </>
        )}
      </div>

      {/* Idea */}
      <div className="pt-5 border-t border-border space-y-3">
        <h2 className={PUBLIC_SECTION_TITLE}>Idea</h2>
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <label htmlFor="reel-concept" className="text-sm font-medium text-text">
              Reel idea
            </label>
            <span className="text-xs font-mono tabular-nums text-muted">
              {values.concept.length}/{REEL_CONCEPT_MAX}
            </span>
          </div>
          <textarea
            id="reel-concept"
            rows={3}
            maxLength={REEL_CONCEPT_MAX}
            aria-invalid={Boolean(fieldErrors.concept)}
            aria-describedby={fieldErrors.concept ? 'reel-concept-err' : 'reel-concept-hint'}
            value={values.concept}
            onChange={(e) => {
              onConceptChange(e.target.value)
              clearFieldError('concept')
            }}
            disabled={disabled}
            className={`${PUBLIC_INPUT} resize-y leading-relaxed ${
              fieldErrors.concept ? 'border-error' : ''
            }`}
          />
          {fieldErrors.concept ? (
            <p id="reel-concept-err" role="alert" className="mt-1.5 text-xs text-error">
              {fieldErrors.concept}
            </p>
          ) : (
            <p id="reel-concept-hint" className="mt-1.5 text-xs text-muted">
              One or two lines about what you plan to film
            </p>
          )}
        </div>
      </div>
    </>
  )
}
