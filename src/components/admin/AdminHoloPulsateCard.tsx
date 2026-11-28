import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowCounterClockwise, Check, FloppyDisk, WarningCircle } from '@phosphor-icons/react'
import { getSiteSettings, updateSiteSetting } from '../../lib/data/site'
import { useToast } from '../../lib/ToastContext'
import { getErrorMessage } from '../../lib/errors'
import { Button } from '../ui'
import {
  ADMIN_CARD,
  ADMIN_CARD_HEADER,
  ADMIN_CARD_TITLE,
  ADMIN_LABEL,
  ADMIN_WELL
} from './adminStyles'
import {
  DEFAULT_HOLO_PULSATE,
  HOLO_PULSATE_RANGES,
  HOLO_PULSATE_SETTING_KEY,
  type HoloPulsateDurationKey,
  type HoloPulsateSettings,
  clampHoloPulsate
} from '../../features/holo/pulsateSettings'

interface DurationFieldConfig {
  key: HoloPulsateDurationKey
  id: string
  label: string
  helper: string
}

const DURATION_FIELDS: readonly DurationFieldConfig[] = [
  {
    key: 'chargeDurationMs',
    id: 'holo-pulsate-charge-ms',
    label: 'Charge duration (ms)',
    helper: 'Time to charge from idle to full'
  },
  {
    key: 'holdDurationMs',
    id: 'holo-pulsate-hold-ms',
    label: 'Hold duration (ms)',
    helper: 'Time held at maximum charge'
  },
  {
    key: 'releaseDurationMs',
    id: 'holo-pulsate-release-ms',
    label: 'Release duration (ms)',
    helper: 'Length of the release shockwave'
  },
  {
    key: 'restDurationMs',
    id: 'holo-pulsate-rest-ms',
    label: 'Rest between pulses (ms)',
    helper: 'Pause before the next charge begins'
  }
]

type DraftValues = Record<HoloPulsateDurationKey, string>

function toDraft(settings: HoloPulsateSettings): DraftValues {
  return {
    chargeDurationMs: String(settings.chargeDurationMs),
    holdDurationMs: String(settings.holdDurationMs),
    releaseDurationMs: String(settings.releaseDurationMs),
    restDurationMs: String(settings.restDurationMs)
  }
}

function validateDurationInput(raw: string, key: HoloPulsateDurationKey): {
  value: number | null
  error: string | null
} {
  const { min, max } = HOLO_PULSATE_RANGES[key]
  const trimmed = raw.trim()
  if (!trimmed) {
    return { value: null, error: `Enter a value between ${min} and ${max.toLocaleString()} ms` }
  }
  const num = Number(trimmed)
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < min || num > max) {
    return {
      value: null,
      error: `Enter a whole number between ${min} and ${max.toLocaleString()} ms`
    }
  }
  return { value: num, error: null }
}

function settingsEqual(a: HoloPulsateSettings, b: HoloPulsateSettings): boolean {
  return (
    a.enabled === b.enabled &&
    a.chargeDurationMs === b.chargeDurationMs &&
    a.holdDurationMs === b.holdDurationMs &&
    a.releaseDurationMs === b.releaseDurationMs &&
    a.restDurationMs === b.restDurationMs
  )
}

export const AdminHoloPulsateCard: React.FC = () => {
  const { showToast } = useToast()
  const [savedSettings, setSavedSettings] = useState<HoloPulsateSettings>(() => ({
    ...DEFAULT_HOLO_PULSATE
  }))
  const [enabled, setEnabled] = useState<boolean>(DEFAULT_HOLO_PULSATE.enabled)
  const [drafts, setDrafts] = useState<DraftValues>(() => toDraft(DEFAULT_HOLO_PULSATE))
  const [isSaving, setIsSaving] = useState(false)
  const [savedIndicator, setSavedIndicator] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    void (async () => {
      try {
        const site = await getSiteSettings()
        if (!mountedRef.current) return
        const loaded = clampHoloPulsate(site?.[HOLO_PULSATE_SETTING_KEY])
        setSavedSettings(loaded)
        setEnabled(loaded.enabled)
        setDrafts(toDraft(loaded))
      } catch {
        // Keep defaults if settings cannot be fetched on mount.
      }
    })()

    return () => {
      mountedRef.current = false
    }
  }, [])

  const validation = useMemo(() => {
    const errors: Partial<Record<HoloPulsateDurationKey, string>> = {}
    const parsed: Partial<Record<HoloPulsateDurationKey, number>> = {}

    for (const field of DURATION_FIELDS) {
      const result = validateDurationInput(drafts[field.key], field.key)
      if (result.error !== null) {
        errors[field.key] = result.error
      } else if (result.value !== null) {
        parsed[field.key] = result.value
      }
    }

    const hasErrors = Object.keys(errors).length > 0
    const nextSettings: HoloPulsateSettings | null = hasErrors
      ? null
      : {
          enabled,
          chargeDurationMs: parsed.chargeDurationMs as number,
          holdDurationMs: parsed.holdDurationMs as number,
          releaseDurationMs: parsed.releaseDurationMs as number,
          restDurationMs: parsed.restDurationMs as number
        }

    return { errors, hasErrors, nextSettings }
  }, [drafts, enabled])

  const isDirty = useMemo(() => {
    if (!validation.nextSettings) return true
    return !settingsEqual(validation.nextSettings, savedSettings)
  }, [savedSettings, validation.nextSettings])

  const isAtDefaults = useMemo(() => {
    if (!validation.nextSettings) return false
    return settingsEqual(validation.nextSettings, DEFAULT_HOLO_PULSATE)
  }, [validation.nextSettings])

  const totalCycleSeconds = useMemo(() => {
    if (!validation.nextSettings) return null
    const totalMs =
      validation.nextSettings.chargeDurationMs +
      validation.nextSettings.holdDurationMs +
      validation.nextSettings.releaseDurationMs +
      validation.nextSettings.restDurationMs
    return (totalMs / 1000).toFixed(1)
  }, [validation.nextSettings])

  const handleToggle = () => {
    setEnabled((prev) => !prev)
    setSavedIndicator(false)
    setSaveError(null)
  }

  const handleDurationChange = (key: HoloPulsateDurationKey, value: string) => {
    setDrafts((prev) => ({ ...prev, [key]: value }))
    setSavedIndicator(false)
    setSaveError(null)
  }

  const handleReset = () => {
    setEnabled(DEFAULT_HOLO_PULSATE.enabled)
    setDrafts(toDraft(DEFAULT_HOLO_PULSATE))
    setSavedIndicator(false)
    setSaveError(null)
  }

  const handleSave = async () => {
    if (isSaving || validation.hasErrors || !validation.nextSettings) return
    const payload = clampHoloPulsate(validation.nextSettings)
    setIsSaving(true)
    setSaveError(null)
    setSavedIndicator(false)
    try {
      await updateSiteSetting(HOLO_PULSATE_SETTING_KEY, payload)
      if (!mountedRef.current) return
      setSavedSettings(payload)
      setEnabled(payload.enabled)
      setDrafts(toDraft(payload))
      setSavedIndicator(true)
      showToast('Holo pulsate settings saved', 'success')
    } catch (err: unknown) {
      if (!mountedRef.current) return
      const message = getErrorMessage(err, 'Could not save holo pulsate settings.')
      setSaveError(message)
      showToast(message, 'error')
    } finally {
      if (mountedRef.current) {
        setIsSaving(false)
      }
    }
  }

  return (
    <section className={ADMIN_CARD}>
      <div className={ADMIN_CARD_HEADER}>
        <div className="space-y-1 min-w-0">
          <h2 className={ADMIN_CARD_TITLE}>Holo pulsate</h2>
          <p className="text-xs text-muted">
            Loop the /holo charge-up, max hold, and release animation automatically without touch
            input.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Pulsate"
          disabled={isSaving}
          onClick={handleToggle}
          className="inline-flex items-center gap-2.5 min-h-[38px] px-3.5 py-1.5 rounded-full bg-bg border border-border hover:border-text/30 transition-colors shrink-0 self-start sm:self-center cursor-pointer disabled:opacity-50"
        >
          <span
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
              enabled ? 'bg-accent-bright' : 'bg-surface-2 border border-border'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                enabled ? 'translate-x-5 bg-on-accent' : 'translate-x-0.5 bg-muted'
              }`}
            />
          </span>
          <span className="text-xs font-medium text-text">{enabled ? 'On' : 'Off'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {DURATION_FIELDS.map((field) => {
          const { min, max } = HOLO_PULSATE_RANGES[field.key]
          const fieldError = validation.errors[field.key]
          return (
            <div key={field.key} className={`${ADMIN_WELL} p-4 space-y-2.5`}>
              <div className="space-y-0.5">
                <label htmlFor={field.id} className={`block ${ADMIN_LABEL}`}>
                  {field.label}
                </label>
                <p className="text-xs text-muted">{field.helper}</p>
              </div>

              <div className="flex items-center gap-2.5">
                <input
                  id={field.id}
                  type="number"
                  inputMode="numeric"
                  min={min}
                  max={max}
                  step={100}
                  disabled={isSaving}
                  value={drafts[field.key]}
                  onChange={(e) => handleDurationChange(field.key, e.target.value)}
                  className={`w-full max-w-[160px] min-h-[42px] bg-surface border rounded-xl px-3.5 py-2 font-mono text-sm font-medium text-text placeholder:text-muted focus:outline-none disabled:opacity-50 ${
                    fieldError
                      ? 'border-error focus:border-error'
                      : 'border-border focus:border-accent-bright'
                  }`}
                />
                <span className="font-mono text-xs text-muted">
                  {min}–{max.toLocaleString()} ms
                </span>
              </div>

              {fieldError && (
                <div className="flex items-center gap-1.5 text-xs text-error">
                  <WarningCircle size={14} weight="regular" className="shrink-0" />
                  <span>{fieldError}</span>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>
          Manual card input is ignored while pulsate is on. Respects reduced-motion preferences.
        </span>
        {totalCycleSeconds && (
          <span className="font-mono tabular-nums text-text/80">
            Cycle: {totalCycleSeconds} s
          </span>
        )}
      </div>

      {saveError && (
        <p role="alert" className="text-xs text-error">
          {saveError}
        </p>
      )}

      <div className="pt-5 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Button
          type="button"
          variant="ghost"
          size="md"
          leftIcon={ArrowCounterClockwise}
          disabled={isSaving || isAtDefaults}
          onClick={handleReset}
          className="rounded-full self-start sm:self-auto"
        >
          Reset to defaults
        </Button>

        <div className="flex items-center gap-3 self-end sm:self-auto">
          {savedIndicator && !isDirty && (
            <span className="text-xs text-accent-bright inline-flex items-center gap-1">
              <Check size={14} weight="regular" />
              <span>Saved</span>
            </span>
          )}
          <Button
            type="button"
            variant="primary"
            size="md"
            leftIcon={FloppyDisk}
            disabled={!isDirty || validation.hasErrors || isSaving}
            isLoading={isSaving}
            onClick={() => void handleSave()}
            className="rounded-full px-5"
          >
            Save
          </Button>
        </div>
      </div>
    </section>
  )
}
