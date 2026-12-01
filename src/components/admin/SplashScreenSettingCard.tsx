import React, { useCallback, useEffect, useRef, useState } from 'react'
import { CircleNotch, Sparkle } from '@phosphor-icons/react'
import { getSiteSettings, updateSiteSetting } from '../../lib/data/site'
import { useAdminRealtimeTopics } from '../../hooks/useAdminRealtime'
import { useToast } from '../../lib/ToastContext'
import {
  SPLASH_SCREEN_SETTING_KEY,
  parseSplashScreenEnabled
} from '../brand/splashSettings'
import {
  ADMIN_CARD,
  ADMIN_CARD_HEADER,
  ADMIN_CARD_TITLE,
  ADMIN_WELL
} from './adminStyles'

export const SplashScreenSettingCard: React.FC = () => {
  const toast = useToast()
  const [enabled, setEnabled] = useState<boolean>(true)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [isSaving, setIsSaving] = useState<boolean>(false)
  const isMountedRef = useRef(true)
  const savingRef = useRef(false)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const loadSetting = useCallback(async () => {
    try {
      const settings = await getSiteSettings()
      if (!isMountedRef.current) return
      setEnabled(parseSplashScreenEnabled(settings?.[SPLASH_SCREEN_SETTING_KEY]))
    } catch {
      if (!isMountedRef.current) return
      setEnabled(true)
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    void loadSetting()
  }, [loadSetting])

  useAdminRealtimeTopics(['site_settings'], () => {
    void loadSetting()
  })

  const handleToggle = async () => {
    if (isLoading || isSaving || savingRef.current) return
    const previous = enabled
    const next = !previous
    savingRef.current = true
    setIsSaving(true)
    setEnabled(next)

    try {
      await updateSiteSetting(SPLASH_SCREEN_SETTING_KEY, next)
      toast.success(next ? 'Splash screen enabled.' : 'Splash screen disabled.')
    } catch (err: unknown) {
      if (isMountedRef.current) {
        setEnabled(previous)
      }
      const message =
        err instanceof Error ? err.message : 'Could not update splash screen setting.'
      toast.error(message)
    } finally {
      savingRef.current = false
      if (isMountedRef.current) {
        setIsSaving(false)
      }
    }
  }

  return (
    <section className={ADMIN_CARD}>
      <div className={ADMIN_CARD_HEADER}>
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-full bg-surface-2 border border-border flex items-center justify-center shrink-0">
            <Sparkle size={18} weight="regular" className="text-accent-bright" />
          </span>
          <div className="min-w-0">
            <h2 className={ADMIN_CARD_TITLE}>Splash screen</h2>
            <p className="text-xs text-muted mt-0.5">
              Show the Fieldr liquid glass intro once per session on public pages.
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-mono uppercase tracking-wider text-[11px] shrink-0 ${
            enabled
              ? 'bg-accent/10 border-accent-bright/30 text-accent-bright font-medium'
              : 'bg-surface-2 border-border text-muted'
          }`}
        >
          {isLoading ? 'Loading' : enabled ? 'Enabled' : 'Disabled'}
        </span>
      </div>

      <div className={`${ADMIN_WELL} p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
        <div className="space-y-1 min-w-0">
          <p className="text-sm font-medium text-text">Logo intro animation</p>
          <p className="text-xs text-muted leading-relaxed">
            Automatically skipped for reduced motion, Save-Data, devices without WebGL, and on
            Admin, Projector, and Owner Panel routes.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Enable splash screen"
          disabled={isLoading || isSaving}
          onClick={() => void handleToggle()}
          className={`relative inline-flex items-center shrink-0 w-12 h-7 rounded-full border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${
            enabled
              ? 'bg-accent-bright border-accent-bright'
              : 'bg-surface-2 border-border'
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-flex items-center justify-center w-5 h-5 rounded-full bg-surface shadow-sm transition-transform ${
              enabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          >
            {isSaving && (
              <CircleNotch
                size={12}
                weight="bold"
                className="text-muted animate-spin motion-reduce:animate-none"
              />
            )}
          </span>
        </button>
      </div>
    </section>
  )
}
