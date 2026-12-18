import React, { useCallback, useEffect, useRef, useState } from 'react'
import { CircleNotch, Prohibit } from '@phosphor-icons/react'
import { updateSiteSetting } from '../../lib/data/site'
import { useAdminRealtimeTopics } from '../../hooks/useAdminRealtime'
import { useToast } from '../../lib/ToastContext'
import {
  AUCTION_CANCELLED_SETTING_KEY,
  fetchAuctionCancelled,
  setAuctionCancelledLocal
} from '../../lib/auctionCancelled'
import { ADMIN_CARD, ADMIN_CARD_HEADER, ADMIN_CARD_TITLE, ADMIN_WELL } from './adminStyles'

export const AuctionCancelledSettingCard: React.FC = () => {
  const toast = useToast()
  const [enabled, setEnabled] = useState<boolean>(false)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [isSaving, setIsSaving] = useState<boolean>(false)
  const [isConfirming, setIsConfirming] = useState<boolean>(false)
  const isMountedRef = useRef(true)
  const savingRef = useRef(false)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const loadSetting = useCallback(async () => {
    const value = await fetchAuctionCancelled()
    if (!isMountedRef.current) return
    if (value !== null) {
      setEnabled(value)
      setAuctionCancelledLocal(value)
    }
    setIsLoading(false)
  }, [])

  useEffect(() => {
    void loadSetting()
  }, [loadSetting])

  useAdminRealtimeTopics(['site_settings'], () => {
    if (!savingRef.current) void loadSetting()
  })

  const save = async (next: boolean) => {
    if (isLoading || savingRef.current) return
    const previous = enabled
    savingRef.current = true
    setIsSaving(true)
    setIsConfirming(false)
    setEnabled(next)

    try {
      await updateSiteSetting(AUCTION_CANCELLED_SETTING_KEY, next)
      setAuctionCancelledLocal(next)
      toast.success(next ? 'Cancelled message is now live.' : 'Cancelled message turned off.')
    } catch (err: unknown) {
      if (isMountedRef.current) setEnabled(previous)
      const message =
        err instanceof Error ? err.message : 'Could not update the cancelled message setting.'
      toast.error(message)
    } finally {
      savingRef.current = false
      if (isMountedRef.current) setIsSaving(false)
    }
  }

  const handleSwitch = () => {
    if (isLoading || isSaving) return
    if (enabled) {
      void save(false)
    } else {
      setIsConfirming(true)
    }
  }

  return (
    <section className={ADMIN_CARD}>
      <div className={ADMIN_CARD_HEADER}>
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-full bg-surface-2 border border-border flex items-center justify-center shrink-0">
            <Prohibit size={18} weight="regular" className="text-error" />
          </span>
          <div className="min-w-0">
            <h2 className={ADMIN_CARD_TITLE}>Auction cancelled message</h2>
            <p className="text-xs text-muted mt-0.5">
              Replace every public auction page with a black screen and a cancellation notice.
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-mono uppercase tracking-wider text-[11px] shrink-0 ${
            enabled
              ? 'bg-error/10 border-error/40 text-error font-medium'
              : 'bg-surface-2 border-border text-muted'
          }`}
        >
          {isLoading ? 'Loading' : enabled ? 'Live' : 'Off'}
        </span>
      </div>

      <div
        className={`${ADMIN_WELL} p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}
      >
        <div className="space-y-1 min-w-0">
          <p className="text-sm font-medium text-text">Show the cancelled message</p>
          <p className="text-xs text-muted leading-relaxed">
            The header and menu stay visible, but every menu link opens the same message. Admin,
            Projector, sign-in, Privacy, Status and the game pages stay online. Page content is not
            changed and returns as soon as this is switched off. Open tabs pick up a change within
            about a minute.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Show the auction cancelled message"
          disabled={isLoading || isSaving}
          onClick={handleSwitch}
          className={`relative inline-flex items-center shrink-0 w-12 h-7 rounded-full border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${
            enabled ? 'bg-error border-error' : 'bg-surface-2 border-border'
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

      {isConfirming && (
        <div
          role="alertdialog"
          aria-label="Confirm cancelled message"
          className={`${ADMIN_WELL} p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-error/40`}
        >
          <p className="text-sm text-text">
            This replaces the public auction pages for everyone right now. Continue?
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsConfirming(false)}
              className="h-9 px-4 rounded-full bg-surface-2 border border-border text-xs font-medium text-text hover:border-accent-bright transition-colors cursor-pointer"
            >
              Keep site live
            </button>
            <button
              type="button"
              onClick={() => void save(true)}
              className="h-9 px-4 rounded-full bg-error border border-error text-xs font-medium text-white hover:opacity-90 transition-opacity cursor-pointer"
            >
              Show message
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
