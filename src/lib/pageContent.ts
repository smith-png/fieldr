import { supabase } from './data/client'
import { publicCache } from './publicCache'
import { setCachedQuery } from './queryCache'
import type { PageContentSetting } from '../types'

export type PageContentKey = 'help_page' | 'about_page' | 'rules_page' | 'privacy_page'

const STORAGE_PREFIX = 'fieldr_page_content_v1:'

interface StoredPageContent {
  title: string
  body: string
  savedAt: number
}

const inflight = new Map<PageContentKey, Promise<PageContentSetting | null>>()

function isPageContent(value: unknown): value is PageContentSetting {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  return typeof v.title === 'string' && typeof v.body === 'string'
}

/** Last copy saved on this device, so repeat visits paint real text at once. */
export function readStoredPageContent(key: PageContentKey): PageContentSetting | null {
  try {
    if (typeof window === 'undefined') return null
    const raw = window.localStorage.getItem(STORAGE_PREFIX + key)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!isPageContent(parsed)) return null
    return { title: parsed.title, body: parsed.body }
  } catch {
    return null
  }
}

function writeStoredPageContent(key: PageContentKey, value: PageContentSetting | null): void {
  try {
    if (typeof window === 'undefined') return
    if (!value) {
      window.localStorage.removeItem(STORAGE_PREFIX + key)
      return
    }
    const payload: StoredPageContent = {
      title: value.title,
      body: value.body,
      savedAt: Date.now()
    }
    window.localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(payload))
  } catch {
    // Storage can be full or blocked; the page still works without it.
  }
}

/**
 * Fetches only the one settings row a content page needs (not all of site_settings).
 * Concurrent calls share one request, so an early prefetch and the page itself
 * never double-fetch. Returns null when the row is missing or the request fails.
 */
export function fetchPageContent(key: PageContentKey): Promise<PageContentSetting | null> {
  const existing = inflight.get(key)
  if (existing) return existing

  const request = (async (): Promise<PageContentSetting | null> => {
    if (!supabase) return null
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', key)
      .maybeSingle()
    if (error) throw error
    const value = (data as { value?: unknown } | null)?.value
    const next = isPageContent(value) ? { title: value.title, body: value.body } : null
    publicCache.pageContent.set(key, next)
    setCachedQuery(`public:contentPage:${key}`, next)
    writeStoredPageContent(key, next)
    return next
  })().finally(() => {
    inflight.delete(key)
  })

  inflight.set(key, request)
  return request
}

/** Called at startup so the fetch runs in parallel with the page's code loading. */
export function prefetchPageContentForPath(pathname: string): void {
  const clean = pathname.replace(/\/+$/, '')
  const key: PageContentKey | null =
    clean === '/help'
      ? 'help_page'
      : clean === '/about'
        ? 'about_page'
        : clean === '/rules'
          ? 'rules_page'
          : clean === '/privacy'
            ? 'privacy_page'
            : null
  if (!key) return
  void fetchPageContent(key).catch(() => {
    // The page retries and shows its own fallback.
  })
}
