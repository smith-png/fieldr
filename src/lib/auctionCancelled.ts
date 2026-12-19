import { useLocation } from 'react-router-dom'
import { useSyncExternalStore } from 'react'
import { supabase } from './data/client'

/** site_settings key holding the on/off switch (boolean). */
export const AUCTION_CANCELLED_SETTING_KEY = 'auction_cancelled'

/** site_settings key holding the editable message text (string). */
export const AUCTION_CANCELLED_MESSAGE_SETTING_KEY = 'auction_cancelled_message'
export const AUCTION_CANCELLED_DEFAULT_MESSAGE =
  'Auction has been cancelled! Thank you for your cooperation!'
export const AUCTION_CANCELLED_MESSAGE_MAX_LENGTH = 600

/** site_settings key holding the background song link (string, YouTube; empty means no song). */
export const AUCTION_CANCELLED_SONG_SETTING_KEY = 'auction_cancelled_song'
export const AUCTION_CANCELLED_SONG_MAX_LENGTH = 300

const STORAGE_KEY = 'fieldr_auction_cancelled_v1'
const MESSAGE_STORAGE_KEY = 'fieldr_auction_cancelled_message_v1'
const SONG_STORAGE_KEY = 'fieldr_auction_cancelled_song_v1'
const REFRESH_INTERVAL_MS = 60_000

/**
 * Public routes that stay usable while the auction is cancelled: sign-in pages
 * (so admins can always reach the dashboard and switch this off), the admin and
 * projector areas, and the non-auction utility pages. Everything else under the
 * public layout shows the cancelled screen. Game pages live outside that
 * layout and are never affected.
 */
const OPEN_EXACT_PATHS = new Set(['/login', '/owner-login', '/privacy', '/status', '/system-map'])
const OPEN_PREFIXES = ['/admin', '/projector']

export function parseAuctionCancelled(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const enabled = (raw as { enabled?: unknown }).enabled
    if (typeof enabled === 'boolean') return enabled
  }
  return false
}

export function parseAuctionCancelledMessage(raw: unknown): string {
  if (typeof raw !== 'string') return AUCTION_CANCELLED_DEFAULT_MESSAGE
  const trimmed = raw.replace(/\s+/g, ' ').trim()
  return trimmed ? trimmed.slice(0, AUCTION_CANCELLED_MESSAGE_MAX_LENGTH) : AUCTION_CANCELLED_DEFAULT_MESSAGE
}

/** Pulls the 11-character video id out of a YouTube link (or a bare id). Returns null if none. */
export function parseYouTubeVideoId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const text = raw.trim()
  if (!text) return null
  if (/^[A-Za-z0-9_-]{11}$/.test(text)) return text
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
    const host = url.hostname.replace(/^www\./, '').replace(/^m\./, '')
    let id: string | null = null
    if (host === 'youtu.be') {
      id = url.pathname.split('/')[1] ?? null
    } else if (host === 'youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
      const parts = url.pathname.split('/').filter(Boolean)
      if (parts[0] === 'watch') id = url.searchParams.get('v')
      else if (['embed', 'shorts', 'live', 'v'].includes(parts[0] ?? '')) id = parts[1] ?? null
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null
  } catch {
    return null
  }
}

/** The stored song link, or an empty string when none is set or the link is not a YouTube link. */
export function parseAuctionCancelledSong(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  const trimmed = raw.trim().slice(0, AUCTION_CANCELLED_SONG_MAX_LENGTH)
  return parseYouTubeVideoId(trimmed) ? trimmed : ''
}

export function isAuctionCancelledPath(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (OPEN_EXACT_PATHS.has(path)) return false
  return !OPEN_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))
}

function readStored(): boolean {
  try {
    if (typeof window === 'undefined') return false
    return window.localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function writeStored(value: boolean): void {
  try {
    if (typeof window === 'undefined') return
    if (value) window.localStorage.setItem(STORAGE_KEY, '1')
    else window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage can be blocked; the live value still works for this visit.
  }
}

function readStoredMessage(): string {
  try {
    if (typeof window === 'undefined') return AUCTION_CANCELLED_DEFAULT_MESSAGE
    return parseAuctionCancelledMessage(window.localStorage.getItem(MESSAGE_STORAGE_KEY))
  } catch {
    return AUCTION_CANCELLED_DEFAULT_MESSAGE
  }
}

function writeStoredMessage(value: string): void {
  try {
    if (typeof window === 'undefined') return
    if (value === AUCTION_CANCELLED_DEFAULT_MESSAGE) window.localStorage.removeItem(MESSAGE_STORAGE_KEY)
    else window.localStorage.setItem(MESSAGE_STORAGE_KEY, value)
  } catch {
    // Storage can be blocked; the live value still works for this visit.
  }
}

function readStoredSong(): string {
  try {
    if (typeof window === 'undefined') return ''
    return parseAuctionCancelledSong(window.localStorage.getItem(SONG_STORAGE_KEY))
  } catch {
    return ''
  }
}

function writeStoredSong(value: string): void {
  try {
    if (typeof window === 'undefined') return
    if (value) window.localStorage.setItem(SONG_STORAGE_KEY, value)
    else window.localStorage.removeItem(SONG_STORAGE_KEY)
  } catch {
    // Storage can be blocked; the live value still works for this visit.
  }
}

let current = readStored()
let currentMessage = readStoredMessage()
let currentSong = readStoredSong()
const listeners = new Set<() => void>()
let inflight: Promise<void> | null = null
let timer: number | null = null

function emit(): void {
  listeners.forEach((listener) => listener())
}

/** Updates the in-memory and on-device copy (used after the admin saves). */
export function setAuctionCancelledLocal(value: boolean): void {
  writeStored(value)
  if (value === current) return
  current = value
  emit()
}

/** Updates the in-memory and on-device copy of the message text. */
export function setAuctionCancelledMessageLocal(value: string): void {
  const next = parseAuctionCancelledMessage(value)
  writeStoredMessage(next)
  if (next === currentMessage) return
  currentMessage = next
  emit()
}

/** Updates the in-memory and on-device copy of the song link. */
export function setAuctionCancelledSongLocal(value: string): void {
  const next = parseAuctionCancelledSong(value)
  writeStoredSong(next)
  if (next === currentSong) return
  currentSong = next
  emit()
}

export interface AuctionCancelledState {
  enabled: boolean
  message: string
  song: string
}

/** Reads the two settings rows in one request. Returns null when the request fails. */
export async function fetchAuctionCancelledState(): Promise<AuctionCancelledState | null> {
  try {
    if (!supabase) return null
    const { data, error } = await supabase
      .from('site_settings')
      .select('key, value')
      .in('key', [
        AUCTION_CANCELLED_SETTING_KEY,
        AUCTION_CANCELLED_MESSAGE_SETTING_KEY,
        AUCTION_CANCELLED_SONG_SETTING_KEY
      ])
    if (error || !data) return null
    const rows = data as Array<{ key: string; value: unknown }>
    const enabledRow = rows.find((row) => row.key === AUCTION_CANCELLED_SETTING_KEY)
    const messageRow = rows.find((row) => row.key === AUCTION_CANCELLED_MESSAGE_SETTING_KEY)
    const songRow = rows.find((row) => row.key === AUCTION_CANCELLED_SONG_SETTING_KEY)
    return {
      enabled: parseAuctionCancelled(enabledRow?.value),
      message: parseAuctionCancelledMessage(messageRow?.value),
      song: parseAuctionCancelledSong(songRow?.value)
    }
  } catch {
    return null
  }
}

/** Reads only the on/off switch. Returns null when the request fails. */
export async function fetchAuctionCancelled(): Promise<boolean | null> {
  const state = await fetchAuctionCancelledState()
  return state ? state.enabled : null
}

function refreshAuctionCancelled(): Promise<void> {
  if (inflight) return inflight
  inflight = fetchAuctionCancelledState()
    .then((state) => {
      if (!state) return
      setAuctionCancelledMessageLocal(state.message)
      setAuctionCancelledSongLocal(state.song)
      setAuctionCancelledLocal(state.enabled)
    })
    .finally(() => {
      inflight = null
    })
  return inflight
}

function handleVisibility(): void {
  if (document.visibilityState === 'visible') void refreshAuctionCancelled()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1 && typeof window !== 'undefined') {
    timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshAuctionCancelled()
    }, REFRESH_INTERVAL_MS)
    document.addEventListener('visibilitychange', handleVisibility)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && typeof window !== 'undefined') {
      if (timer !== null) window.clearInterval(timer)
      timer = null
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }
}

// Start the check as soon as the app loads; the last known value paints first.
if (typeof window !== 'undefined') {
  void refreshAuctionCancelled()
}

/** True while the cancelled switch is on (regardless of route). */
function useAuctionCancelled(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => false
  )
}

/** The message shown on the cancelled screen. */
export function useAuctionCancelledMessage(): string {
  return useSyncExternalStore(
    subscribe,
    () => currentMessage,
    () => AUCTION_CANCELLED_DEFAULT_MESSAGE
  )
}

/** The background song link for the cancelled screen ('' when none). */
export function useAuctionCancelledSong(): string {
  return useSyncExternalStore(
    subscribe,
    () => currentSong,
    () => ''
  )
}

/** True when the cancelled screen replaces the page at the current route. */
export function useAuctionCancelledActive(): boolean {
  const cancelled = useAuctionCancelled()
  const { pathname } = useLocation()
  return cancelled && isAuctionCancelledPath(pathname)
}
