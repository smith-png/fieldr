import { useLocation } from 'react-router-dom'
import { useSyncExternalStore } from 'react'
import { supabase } from './data/client'

/** site_settings key holding the on/off switch (boolean). */
export const AUCTION_CANCELLED_SETTING_KEY = 'auction_cancelled'

const STORAGE_KEY = 'fieldr_auction_cancelled_v1'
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

let current = readStored()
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

/** Reads only the one settings row. Returns null when the request fails. */
export async function fetchAuctionCancelled(): Promise<boolean | null> {
  try {
    if (!supabase) return null
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', AUCTION_CANCELLED_SETTING_KEY)
      .limit(1)
      .maybeSingle()
    if (error) return null
    return parseAuctionCancelled(data?.value)
  } catch {
    return null
  }
}

export function refreshAuctionCancelled(): Promise<void> {
  if (inflight) return inflight
  inflight = fetchAuctionCancelled()
    .then((value) => {
      if (value !== null) setAuctionCancelledLocal(value)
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
export function useAuctionCancelled(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => false
  )
}

/** True when the cancelled screen replaces the page at the current route. */
export function useAuctionCancelledActive(): boolean {
  const cancelled = useAuctionCancelled()
  const { pathname } = useLocation()
  return cancelled && isAuctionCancelledPath(pathname)
}
