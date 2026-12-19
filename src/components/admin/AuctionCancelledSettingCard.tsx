import React, { useCallback, useEffect, useRef, useState } from 'react'
import { CircleNotch, Prohibit } from '@phosphor-icons/react'
import { updateSiteSetting } from '../../lib/data/site'
import { useAdminRealtimeTopics } from '../../hooks/useAdminRealtime'
import { useToast } from '../../lib/ToastContext'
import {
  AUCTION_CANCELLED_DEFAULT_MESSAGE,
  AUCTION_CANCELLED_MESSAGE_MAX_LENGTH,
  AUCTION_CANCELLED_MESSAGE_SETTING_KEY,
  AUCTION_CANCELLED_SETTING_KEY,
  AUCTION_CANCELLED_SONG_MAX_LENGTH,
  AUCTION_CANCELLED_SONG_SETTING_KEY,
  fetchAuctionCancelledState,
  setAuctionCancelledLocal,
  setAuctionCancelledMessageLocal,
  setAuctionCancelledSongLocal,
  parseYouTubeVideoId
} from '../../lib/auctionCancelled'
import {
  ADMIN_CARD,
  ADMIN_CARD_HEADER,
  ADMIN_CARD_TITLE,
  ADMIN_INPUT,
  ADMIN_LABEL,
  ADMIN_TEXTAREA,
  ADMIN_WELL
} from './adminStyles'

export const AuctionCancelledSettingCard: React.FC = () => {
  const toast = useToast()
  const [enabled, setEnabled] = useState<boolean>(false)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [isSaving, setIsSaving] = useState<boolean>(false)
  const [isConfirming, setIsConfirming] = useState<boolean>(false)
  const [savedMessage, setSavedMessage] = useState<string>(AUCTION_CANCELLED_DEFAULT_MESSAGE)
  const [draftMessage, setDraftMessage] = useState<string>(AUCTION_CANCELLED_DEFAULT_MESSAGE)
  const [isSavingMessage, setIsSavingMessage] = useState<boolean>(false)
  const draftDirtyRef = useRef(false)
  const [savedSong, setSavedSong] = useState<string>('')
  const [draftSong, setDraftSong] = useState<string>('')
  const [isSavingSong, setIsSavingSong] = useState<boolean>(false)
  const songDirtyRef = useRef(false)
  const isMountedRef = useRef(true)
  const savingRef = useRef(false)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const loadSetting = useCallback(async () => {
    const state = await fetchAuctionCancelledState()
    if (!isMountedRef.current) return
    if (state) {
      setEnabled(state.enabled)
      setAuctionCancelledLocal(state.enabled)
      setSavedMessage(state.message)
      setAuctionCancelledMessageLocal(state.message)
      if (!draftDirtyRef.current) setDraftMessage(state.message)
      setSavedSong(state.song)
      setAuctionCancelledSongLocal(state.song)
      if (!songDirtyRef.current) setDraftSong(state.song)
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

  const normalizedDraft = draftMessage.replace(/\s+/g, ' ').trim()
  const canSaveMessage =
    !isLoading && !isSavingMessage && normalizedDraft.length > 0 && normalizedDraft !== savedMessage

  const handleDraftChange = (value: string) => {
    draftDirtyRef.current = true
    setDraftMessage(value)
  }

  const saveMessage = async (next: string) => {
    if (isSavingMessage) return
    setIsSavingMessage(true)
    try {
      await updateSiteSetting(AUCTION_CANCELLED_MESSAGE_SETTING_KEY, next)
      setAuctionCancelledMessageLocal(next)
      setSavedMessage(next)
      setDraftMessage(next)
      draftDirtyRef.current = false
      toast.success('Cancelled message saved.')
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not save the cancelled message.')
    } finally {
      if (isMountedRef.current) setIsSavingMessage(false)
    }
  }

  const trimmedSong = draftSong.trim()
  const songIsValid = trimmedSong === '' || parseYouTubeVideoId(trimmedSong) !== null
  const canSaveSong = !isLoading && !isSavingSong && songIsValid && trimmedSong !== savedSong

  const handleSongChange = (value: string) => {
    songDirtyRef.current = true
    setDraftSong(value)
  }

  const saveSong = async (next: string) => {
    if (isSavingSong) return
    setIsSavingSong(true)
    try {
      await updateSiteSetting(AUCTION_CANCELLED_SONG_SETTING_KEY, next)
      setAuctionCancelledSongLocal(next)
      setSavedSong(next)
      setDraftSong(next)
      songDirtyRef.current = false
      toast.success(next ? 'Cancelled song saved.' : 'Cancelled song removed.')
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not save the cancelled song.')
    } finally {
      if (isMountedRef.current) setIsSavingSong(false)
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
          <h2 className={ADMIN_CARD_TITLE}>Auction cancelled message</h2>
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
        <p className="text-sm font-medium text-text min-w-0">Show the cancelled message</p>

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

      <div className={`${ADMIN_WELL} p-4 sm:p-5 space-y-3`}>
        <label htmlFor="auction-cancelled-message" className={ADMIN_LABEL}>
          Message
        </label>
        <textarea
          id="auction-cancelled-message"
          value={draftMessage}
          onChange={(event) => handleDraftChange(event.target.value)}
          maxLength={AUCTION_CANCELLED_MESSAGE_MAX_LENGTH}
          rows={4}
          disabled={isLoading}
          className={ADMIN_TEXTAREA}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-[11px] text-muted">
            {draftMessage.length}/{AUCTION_CANCELLED_MESSAGE_MAX_LENGTH}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSavingMessage || savedMessage === AUCTION_CANCELLED_DEFAULT_MESSAGE}
              onClick={() => void saveMessage(AUCTION_CANCELLED_DEFAULT_MESSAGE)}
              className="h-9 px-4 rounded-full bg-surface-2 border border-border text-xs font-medium text-text hover:border-accent-bright transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Reset
            </button>
            <button
              type="button"
              disabled={!canSaveMessage}
              onClick={() => void saveMessage(normalizedDraft)}
              className="h-9 px-4 rounded-full bg-btn-bg border border-btn-bg text-xs font-medium text-btn-fg hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSavingMessage ? 'Saving' : 'Save'}
            </button>
          </div>
        </div>
      </div>

      <div className={`${ADMIN_WELL} p-4 sm:p-5 space-y-3`}>
        <label htmlFor="auction-cancelled-song" className={ADMIN_LABEL}>
          Song (YouTube link)
        </label>
        <input
          id="auction-cancelled-song"
          type="url"
          inputMode="url"
          value={draftSong}
          onChange={(event) => handleSongChange(event.target.value)}
          maxLength={AUCTION_CANCELLED_SONG_MAX_LENGTH}
          disabled={isLoading}
          aria-invalid={!songIsValid}
          className={`${ADMIN_INPUT} ${songIsValid ? '' : 'border-error'}`}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-error min-h-4">{songIsValid ? '' : 'Not a YouTube link'}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSavingSong || savedSong === ''}
              onClick={() => void saveSong('')}
              className="h-9 px-4 rounded-full bg-surface-2 border border-border text-xs font-medium text-text hover:border-accent-bright transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Remove
            </button>
            <button
              type="button"
              disabled={!canSaveSong}
              onClick={() => void saveSong(trimmedSong)}
              className="h-9 px-4 rounded-full bg-btn-bg border border-btn-bg text-xs font-medium text-btn-fg hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSavingSong ? 'Saving' : 'Save'}
            </button>
          </div>
        </div>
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
