import { logError } from '../logger'
import type {
  CarouselItem,
  HomeLayoutVariant,
  PrimaryIconVariant,
  RosterDefaultSort,
  RosterSortDirection,
  RosterSortField,
  Season,
  SiteSettings,
  Sport
} from '../../types'
import type { SportSlug } from '../sports'
import { AppError } from '../errors'
import { publicCache } from '../publicCache'
import {
  supabase,
  DEFAULT_CAROUSEL,
  DEFAULT_SETTINGS,
  FALLBACK_CAROUSEL_TEXTS
} from './client'
import type { SiteService } from './types'

let activeCarouselCache: { data: CarouselItem[]; expiresAt: number } | null = null

function invalidateCarouselCache(): void {
  activeCarouselCache = null
  invalidateCachedPublicHome()
}

const supabaseSiteService: SiteService = {
  invalidateCarouselCache,

  async getCarouselItems(activeOnly = false): Promise<CarouselItem[]> {
    try {
      if (activeOnly && activeCarouselCache && Date.now() < activeCarouselCache.expiresAt) {
        return activeCarouselCache.data
      }

      if (!supabase) return activeOnly ? DEFAULT_CAROUSEL.filter((i) => i.active) : DEFAULT_CAROUSEL

      let query = supabase
        .from('carousel_items')
        .select('id, text, sort_order, active, season_id, created_at')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true })
        .limit(activeOnly ? 25 : 100)

      if (activeOnly) {
        query = query.eq('active', true)
      }

      const { data, error } = await query
      if (error || !data || !Array.isArray(data) || data.length === 0) {
        if (error) logError('getCarouselItems error from Supabase:', error)
        return activeOnly ? DEFAULT_CAROUSEL.filter((i) => i.active) : DEFAULT_CAROUSEL
      }

      const result: CarouselItem[] = data as CarouselItem[]
      if (activeOnly) {
        activeCarouselCache = { data: result, expiresAt: Date.now() + 60_000 }
      }
      return result
    } catch (err) {
      logError('getCarouselItems caught unexpected error:', err)
      return activeOnly ? DEFAULT_CAROUSEL.filter((i) => i.active) : DEFAULT_CAROUSEL
    }
  },

  async createCarouselItem(
    text: string,
    sortOrder: number,
    seasonId?: string
  ): Promise<CarouselItem> {
    const trimmed = text.trim()
    if (!trimmed || trimmed.length > 80) {
      throw new AppError('Carousel item must be between 1 and 80 characters.')
    }

    invalidateCarouselCache()

    if (!supabase) throw new AppError('Supabase not configured')

    const { data, error } = await supabase
      .from('carousel_items')
      .insert([{ text: trimmed, sort_order: sortOrder, active: true, season_id: seasonId || null }])
      .select('id, text, sort_order, active, season_id, created_at')
      .single()

    if (error) throw new AppError(error.message, { original: error })
    return data as CarouselItem
  },

  async updateCarouselItem(
    id: string,
    updates: Partial<CarouselItem>
  ): Promise<CarouselItem> {
    if (updates.text !== undefined) {
      const trimmed = updates.text.trim()
      if (!trimmed || trimmed.length > 80) {
        throw new AppError('Carousel item must be between 1 and 80 characters.')
      }
      updates.text = trimmed
    }

    invalidateCarouselCache()

    if (!supabase) throw new AppError('Supabase not configured')

    if (updates.active === false) {
      const { data: activeItems } = await supabase
        .from('carousel_items')
        .select('id')
        .eq('active', true)
        .limit(25)

      if (activeItems && activeItems.filter((i) => i.id !== id).length === 0) {
        throw new AppError('At least 1 active ticker item is required.')
      }
    }

    const { data, error } = await supabase
      .from('carousel_items')
      .update(updates)
      .eq('id', id)
      .select('id, text, sort_order, active, season_id, created_at')
      .single()

    if (error) throw new AppError(error.message, { original: error })
    return data as CarouselItem
  },

  async deleteCarouselItem(id: string): Promise<void> {
    invalidateCarouselCache()

    if (!supabase) throw new AppError('Supabase not configured')

    const { data: activeItems } = await supabase
      .from('carousel_items')
      .select('id')
      .eq('active', true)
      .limit(25)

    if (activeItems && activeItems.length <= 1 && activeItems[0]?.id === id) {
      throw new AppError('At least 1 active ticker item is required.')
    }

    const { error } = await supabase.from('carousel_items').delete().eq('id', id)
    if (error) throw new AppError(error.message, { original: error })
  },

  async swapCarouselItems(id1: string, id2: string): Promise<void> {
    invalidateCarouselCache()

    if (!supabase) return

    // Load every item in display order, swap the two in the list, then renumber the whole
    // list 0..n-1. Swapping raw sort_order values does nothing when two items share a number.
    const { data: rows, error: loadErr } = await supabase
      .from('carousel_items')
      .select('id, sort_order')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true })
      .limit(100)
    if (loadErr) throw new AppError(loadErr.message, { original: loadErr })

    const list = (rows || []) as Array<{ id: string; sort_order: number }>
    const i1 = list.findIndex((r) => r.id === id1)
    const i2 = list.findIndex((r) => r.id === id2)
    if (i1 === -1 || i2 === -1) return

    const reordered = [...list]
    ;[reordered[i1], reordered[i2]] = [reordered[i2], reordered[i1]]

    for (let i = 0; i < reordered.length; i++) {
      if (reordered[i].sort_order === i) continue
      const { error: updErr } = await supabase
        .from('carousel_items')
        .update({ sort_order: i })
        .eq('id', reordered[i].id)
      if (updErr) throw new AppError(updErr.message, { original: updErr })
    }
  },

  async getSiteSettings(): Promise<SiteSettings> {
    if (!supabase) return DEFAULT_SETTINGS

    const { data, error } = await supabase
      .from('site_settings')
      .select('key, value, updated_at')
      .limit(50)
    if (error) {
      logError('Supabase getSiteSettings error:', error.message, error)
      return DEFAULT_SETTINGS
    }
    if (!data) return DEFAULT_SETTINGS

    const result: SiteSettings = { ...DEFAULT_SETTINGS }
    for (const row of data) {
      result[row.key] = row.value
    }
    syncCachedPrimaryIcon(normalizePrimaryIcon(result.primary_icon))
    syncCachedHomeLayout(normalizeHomeLayout(result.home_layout))
    syncCachedHeroSweep(normalizeHeroSweep(result.hero_sweep))
    syncCachedRosterDefaultSort(normalizeRosterDefaultSort(result.roster_default_sort))
    return result
  },

  async updateSiteSetting(key: string, value: unknown): Promise<void> {
    if (!supabase) throw new AppError('Supabase not configured')

    const { error } = await supabase
      .from('site_settings')
      .upsert({ key, value, updated_at: new Date().toISOString() })

    if (error) throw new AppError(error.message, { original: error })
  }
}

export const DEFAULT_TICKER_SPEED = 5

export function normalizeTickerSpeed(raw: unknown): number {
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') {
    return DEFAULT_TICKER_SPEED
  }
  const num = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(num) || num < 1 || num > 10) {
    return DEFAULT_TICKER_SPEED
  }
  return Math.round(num)
}

export function getTickerSpeedMultiplier(value: unknown): number {
  const v = normalizeTickerSpeed(value)
  if (v <= 5) {
    return 0.4 + (v - 1) * 0.15
  }
  return 1 + (v - 5) * 0.24
}

export async function getTickerSpeedSetting(): Promise<number | null> {
  try {
    if (!supabase) return DEFAULT_TICKER_SPEED

    const { data, error } = await supabase
      .from('site_settings')
      .select('key, value')
      .eq('key', 'ticker_speed')
      .limit(1)
      .maybeSingle()

    if (error || !data || data.value === undefined) {
      return null
    }
    return normalizeTickerSpeed(data.value)
  } catch {
    return null
  }
}

const VALID_ROSTER_SORT_FIELDS = new Set<RosterSortField>([
  'name',
  'player_code',
  'academic_year',
  'playing_role'
])

const VALID_ROSTER_SORT_DIRECTIONS = new Set<RosterSortDirection>(['asc', 'desc'])

export const DEFAULT_ROSTER_DEFAULT_SORT: RosterDefaultSort = {
  field: 'name',
  direction: 'asc'
}

export function normalizeRosterDefaultSort(raw: unknown): RosterDefaultSort {
  let candidate: unknown = raw
  if (typeof candidate === 'string') {
    const trimmed = candidate.trim()
    if (!trimmed) return { ...DEFAULT_ROSTER_DEFAULT_SORT }
    try {
      candidate = JSON.parse(trimmed)
    } catch {
      return { ...DEFAULT_ROSTER_DEFAULT_SORT }
    }
  }

  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return { ...DEFAULT_ROSTER_DEFAULT_SORT }
  }

  const obj = candidate as { field?: unknown; direction?: unknown }
  if (
    typeof obj.field === 'string' &&
    VALID_ROSTER_SORT_FIELDS.has(obj.field as RosterSortField) &&
    typeof obj.direction === 'string' &&
    VALID_ROSTER_SORT_DIRECTIONS.has(obj.direction as RosterSortDirection)
  ) {
    return {
      field: obj.field as RosterSortField,
      direction: obj.direction as RosterSortDirection
    }
  }

  return { ...DEFAULT_ROSTER_DEFAULT_SORT }
}

let cachedRosterDefaultSort: RosterDefaultSort | null = null
let pendingRosterDefaultSortPromise: Promise<RosterDefaultSort> | null = null

function syncCachedRosterDefaultSort(value: RosterDefaultSort): void {
  const normalized = normalizeRosterDefaultSort(value)
  const changed =
    cachedRosterDefaultSort !== null &&
    (cachedRosterDefaultSort.field !== normalized.field ||
      cachedRosterDefaultSort.direction !== normalized.direction)
  cachedRosterDefaultSort = normalized
  if (publicCache.siteSettings.loaded) {
    publicCache.siteSettings = {
      loaded: true,
      value: { ...publicCache.siteSettings.value, roster_default_sort: normalized }
    }
  }
  if (changed) {
    publicCache.rosterPagedQueries.clear()
  }
}

export function getRosterDefaultSortSnapshot(): RosterDefaultSort | null {
  if (cachedRosterDefaultSort) {
    return cachedRosterDefaultSort
  }
  if (
    publicCache.siteSettings.loaded &&
    publicCache.siteSettings.value.roster_default_sort !== undefined
  ) {
    const normalized = normalizeRosterDefaultSort(
      publicCache.siteSettings.value.roster_default_sort
    )
    cachedRosterDefaultSort = normalized
    return normalized
  }
  return null
}

export async function getRosterDefaultSortSetting(force = false): Promise<RosterDefaultSort> {
  if (!force) {
    const snapshot = getRosterDefaultSortSnapshot()
    if (snapshot) return snapshot
    if (pendingRosterDefaultSortPromise) return pendingRosterDefaultSortPromise
  }

  const run = async (): Promise<RosterDefaultSort> => {
    try {
      if (!supabase) {
        const fallback = { ...DEFAULT_ROSTER_DEFAULT_SORT }
        syncCachedRosterDefaultSort(fallback)
        return fallback
      }

      const { data, error } = await supabase
        .from('site_settings')
        .select('key, value')
        .eq('key', 'roster_default_sort')
        .limit(1)
        .maybeSingle()

      if (error) {
        return cachedRosterDefaultSort ?? { ...DEFAULT_ROSTER_DEFAULT_SORT }
      }

      const resolved = normalizeRosterDefaultSort(data?.value)
      syncCachedRosterDefaultSort(resolved)
      return resolved
    } catch {
      return cachedRosterDefaultSort ?? { ...DEFAULT_ROSTER_DEFAULT_SORT }
    }
  }

  const promise = run()
  pendingRosterDefaultSortPromise = promise
  try {
    return await promise
  } finally {
    if (pendingRosterDefaultSortPromise === promise) {
      pendingRosterDefaultSortPromise = null
    }
  }
}

export async function setRosterDefaultSortSetting(
  value: RosterDefaultSort
): Promise<RosterDefaultSort> {
  const normalized = normalizeRosterDefaultSort(value)
  await updateSiteSetting('roster_default_sort', normalized)
  return normalized
}

export async function getConfettiFallSpeedSetting(): Promise<number | null> {
  try {
    if (!supabase) return null

    const { data, error } = await supabase
      .from('site_settings')
      .select('key, value')
      .eq('key', 'confetti_fall_speed')
      .limit(1)
      .maybeSingle()

    if (
      error ||
      !data ||
      data.value === undefined ||
      data.value === null ||
      data.value === '' ||
      typeof data.value === 'boolean'
    ) {
      return null
    }

    const num = typeof data.value === 'number' ? data.value : Number(data.value)
    return Number.isFinite(num) && num >= 1 && num <= 10 ? Math.round(num) : null
  } catch {
    return null
  }
}

const PUBLIC_TICKER_CACHE_KEY = 'fieldr_public_ticker_v1'
const PUBLIC_HOME_CACHE_KEY = 'fieldr_public_home_v1'
const PUBLIC_PRIMARY_ICON_CACHE_KEY = 'fieldr_public_primary_icon_v1'
const PUBLIC_HOME_LAYOUT_CACHE_KEY = 'fieldr_public_home_layout_v1'
const HOME_CACHE_TTL_MS = 5 * 60 * 1000

export const DEFAULT_PRIMARY_ICON: PrimaryIconVariant = 'classic'

export function normalizePrimaryIcon(raw: unknown): PrimaryIconVariant {
  if (raw === 'floodlights' || raw === 'flames' || raw === 'classic') {
    return raw
  }
  return DEFAULT_PRIMARY_ICON
}

function readStoredPrimaryIcon(): { value: PrimaryIconVariant; timestamp: number } | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const raw = window.localStorage.getItem(PUBLIC_PRIMARY_ICON_CACHE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const obj = parsed as { value?: unknown; timestamp?: unknown }
    if (typeof obj.timestamp !== 'number' || !Number.isFinite(obj.timestamp)) return null
    return {
      value: normalizePrimaryIcon(obj.value),
      timestamp: obj.timestamp
    }
  } catch {
    return null
  }
}

function writeStoredPrimaryIcon(value: PrimaryIconVariant, timestamp: number): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    window.localStorage.setItem(
      PUBLIC_PRIMARY_ICON_CACHE_KEY,
      JSON.stringify({ value, timestamp })
    )
  } catch {
    // Ignore localStorage errors
  }
}

const initialStoredPrimaryIcon = readStoredPrimaryIcon()
let cachedPrimaryIcon: PrimaryIconVariant =
  initialStoredPrimaryIcon?.value ?? DEFAULT_PRIMARY_ICON
let cachedPrimaryIconAt: number = initialStoredPrimaryIcon?.timestamp ?? 0
let pendingPrimaryIconPromise: Promise<PrimaryIconVariant> | null = null
const primaryIconListeners = new Set<() => void>()

function notifyPrimaryIconListeners(): void {
  for (const listener of primaryIconListeners) {
    listener()
  }
}

function syncCachedPrimaryIcon(value: PrimaryIconVariant, timestamp = Date.now()): void {
  const normalized = normalizePrimaryIcon(value)
  const changed = cachedPrimaryIcon !== normalized
  cachedPrimaryIcon = normalized
  cachedPrimaryIconAt = timestamp
  writeStoredPrimaryIcon(normalized, timestamp)
  if (publicCache.siteSettings.loaded) {
    publicCache.siteSettings = {
      loaded: true,
      value: { ...publicCache.siteSettings.value, primary_icon: normalized }
    }
  }
  if (changed) {
    notifyPrimaryIconListeners()
  }
}

export function getPrimaryIconSnapshot(): PrimaryIconVariant {
  return cachedPrimaryIcon
}

export function subscribePrimaryIcon(listener: () => void): () => void {
  primaryIconListeners.add(listener)
  void getPrimaryIconSetting()
  return () => {
    primaryIconListeners.delete(listener)
  }
}

async function getPrimaryIconSetting(force = false): Promise<PrimaryIconVariant> {
  if (
    !force &&
    publicCache.siteSettings.loaded &&
    publicCache.siteSettings.value.primary_icon !== undefined
  ) {
    const fromCache = normalizePrimaryIcon(publicCache.siteSettings.value.primary_icon)
    if (fromCache !== cachedPrimaryIcon) {
      syncCachedPrimaryIcon(fromCache)
    }
    return cachedPrimaryIcon
  }

  if (
    !force &&
    cachedPrimaryIconAt > 0 &&
    Date.now() - cachedPrimaryIconAt < HOME_CACHE_TTL_MS
  ) {
    return cachedPrimaryIcon
  }

  if (!force && pendingPrimaryIconPromise) {
    return pendingPrimaryIconPromise
  }

  const run = async (): Promise<PrimaryIconVariant> => {
    try {
      if (!supabase) return cachedPrimaryIcon

      const { data, error } = await supabase
        .from('site_settings')
        .select('key, value')
        .eq('key', 'primary_icon')
        .limit(1)
        .maybeSingle()

      if (error) {
        return cachedPrimaryIcon
      }

      const resolved = normalizePrimaryIcon(data?.value)
      syncCachedPrimaryIcon(resolved)
      return resolved
    } catch {
      return cachedPrimaryIcon
    }
  }

  const promise = run()
  pendingPrimaryIconPromise = promise
  try {
    return await promise
  } finally {
    if (pendingPrimaryIconPromise === promise) {
      pendingPrimaryIconPromise = null
    }
  }
}

const PUBLIC_HERO_SWEEP_CACHE_KEY = 'fieldr_public_hero_sweep_v1'

const DEFAULT_HERO_SWEEP = true

export function normalizeHeroSweep(raw: unknown): boolean {
  if (raw === false || raw === 'false' || raw === 0) return false
  if (raw === true || raw === 'true' || raw === 1) return true
  return DEFAULT_HERO_SWEEP
}

function readStoredHeroSweep(): { value: boolean; timestamp: number } | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const raw = window.localStorage.getItem(PUBLIC_HERO_SWEEP_CACHE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const obj = parsed as { value?: unknown; timestamp?: unknown }
    if (typeof obj.timestamp !== 'number' || !Number.isFinite(obj.timestamp)) return null
    return { value: normalizeHeroSweep(obj.value), timestamp: obj.timestamp }
  } catch {
    return null
  }
}

const initialStoredHeroSweep = readStoredHeroSweep()
let cachedHeroSweep: boolean = initialStoredHeroSweep?.value ?? DEFAULT_HERO_SWEEP
let cachedHeroSweepAt: number = initialStoredHeroSweep?.timestamp ?? 0
let pendingHeroSweepPromise: Promise<boolean> | null = null
const heroSweepListeners = new Set<() => void>()

function syncCachedHeroSweep(value: boolean, timestamp = Date.now()): void {
  const normalized = normalizeHeroSweep(value)
  const changed = cachedHeroSweep !== normalized
  cachedHeroSweep = normalized
  cachedHeroSweepAt = timestamp
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        PUBLIC_HERO_SWEEP_CACHE_KEY,
        JSON.stringify({ value: normalized, timestamp })
      )
    }
  } catch {
    // Ignore localStorage errors
  }
  if (publicCache.siteSettings.loaded) {
    publicCache.siteSettings = {
      loaded: true,
      value: { ...publicCache.siteSettings.value, hero_sweep: normalized }
    }
  }
  if (changed) {
    for (const listener of heroSweepListeners) listener()
  }
}

export function getHeroSweepSnapshot(): boolean {
  return cachedHeroSweep
}

export function subscribeHeroSweep(listener: () => void): () => void {
  heroSweepListeners.add(listener)
  void getHeroSweepSetting()
  return () => {
    heroSweepListeners.delete(listener)
  }
}

async function getHeroSweepSetting(force = false): Promise<boolean> {
  if (!force && cachedHeroSweepAt > 0 && Date.now() - cachedHeroSweepAt < HOME_CACHE_TTL_MS) {
    return cachedHeroSweep
  }
  if (!force && pendingHeroSweepPromise) return pendingHeroSweepPromise

  const run = async (): Promise<boolean> => {
    try {
      if (!supabase) return cachedHeroSweep
      const { data, error } = await supabase
        .from('site_settings')
        .select('key, value')
        .eq('key', 'hero_sweep')
        .limit(1)
        .maybeSingle()
      if (error) return cachedHeroSweep
      const resolved = normalizeHeroSweep(data?.value)
      syncCachedHeroSweep(resolved)
      return resolved
    } catch {
      return cachedHeroSweep
    }
  }

  const promise = run()
  pendingHeroSweepPromise = promise
  try {
    return await promise
  } finally {
    if (pendingHeroSweepPromise === promise) pendingHeroSweepPromise = null
  }
}

export const DEFAULT_HOME_LAYOUT: HomeLayoutVariant = 'classic'

export function normalizeHomeLayout(raw: unknown): HomeLayoutVariant {
  if (raw === 'loop' || raw === 'classic') {
    return raw
  }
  return DEFAULT_HOME_LAYOUT
}

function readStoredHomeLayout(): { value: HomeLayoutVariant; timestamp: number } | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const raw = window.localStorage.getItem(PUBLIC_HOME_LAYOUT_CACHE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const obj = parsed as { value?: unknown; timestamp?: unknown }
    if (typeof obj.timestamp !== 'number' || !Number.isFinite(obj.timestamp)) return null
    return {
      value: normalizeHomeLayout(obj.value),
      timestamp: obj.timestamp
    }
  } catch {
    return null
  }
}

function writeStoredHomeLayout(value: HomeLayoutVariant, timestamp: number): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    window.localStorage.setItem(
      PUBLIC_HOME_LAYOUT_CACHE_KEY,
      JSON.stringify({ value, timestamp })
    )
  } catch {
    // Ignore localStorage errors
  }
}

const initialStoredHomeLayout = readStoredHomeLayout()
let cachedHomeLayout: HomeLayoutVariant =
  initialStoredHomeLayout?.value ?? DEFAULT_HOME_LAYOUT
let cachedHomeLayoutAt: number = initialStoredHomeLayout?.timestamp ?? 0
let pendingHomeLayoutPromise: Promise<HomeLayoutVariant> | null = null
const homeLayoutListeners = new Set<() => void>()

function notifyHomeLayoutListeners(): void {
  for (const listener of homeLayoutListeners) {
    listener()
  }
}

function syncCachedHomeLayout(value: HomeLayoutVariant, timestamp = Date.now()): void {
  const normalized = normalizeHomeLayout(value)
  const changed = cachedHomeLayout !== normalized
  cachedHomeLayout = normalized
  cachedHomeLayoutAt = timestamp
  writeStoredHomeLayout(normalized, timestamp)
  if (publicCache.siteSettings.loaded) {
    publicCache.siteSettings = {
      loaded: true,
      value: { ...publicCache.siteSettings.value, home_layout: normalized }
    }
  }
  if (changed) {
    notifyHomeLayoutListeners()
  }
}

export function getHomeLayoutSnapshot(): HomeLayoutVariant {
  return cachedHomeLayout
}

export function subscribeHomeLayout(listener: () => void): () => void {
  homeLayoutListeners.add(listener)
  void getHomeLayoutSetting()
  return () => {
    homeLayoutListeners.delete(listener)
  }
}

export async function getHomeLayoutSetting(force = false): Promise<HomeLayoutVariant> {
  if (
    !force &&
    publicCache.siteSettings.loaded &&
    publicCache.siteSettings.value.home_layout !== undefined
  ) {
    const fromCache = normalizeHomeLayout(publicCache.siteSettings.value.home_layout)
    if (fromCache !== cachedHomeLayout) {
      syncCachedHomeLayout(fromCache)
    }
    return cachedHomeLayout
  }

  if (
    !force &&
    cachedHomeLayoutAt > 0 &&
    Date.now() - cachedHomeLayoutAt < HOME_CACHE_TTL_MS
  ) {
    return cachedHomeLayout
  }

  if (!force && pendingHomeLayoutPromise) {
    return pendingHomeLayoutPromise
  }

  const run = async (): Promise<HomeLayoutVariant> => {
    try {
      if (!supabase) return cachedHomeLayout

      const { data, error } = await supabase
        .from('site_settings')
        .select('key, value')
        .eq('key', 'home_layout')
        .limit(1)
        .maybeSingle()

      if (error) {
        return cachedHomeLayout
      }

      const resolved = normalizeHomeLayout(data?.value)
      syncCachedHomeLayout(resolved)
      return resolved
    } catch {
      return cachedHomeLayout
    }
  }

  const promise = run()
  pendingHomeLayoutPromise = promise
  try {
    return await promise
  } finally {
    if (pendingHomeLayoutPromise === promise) {
      pendingHomeLayoutPromise = null
    }
  }
}

interface PublicTickerCachePayload {
  items: string[]
  ticker_speed?: number
  timestamp?: number
}

export interface PublicHomeCachePayload {
  version: 1
  timestamp: number
  activeSeason: Season | null
  playerCounts: Record<SportSlug, number>
  sports: Sport[]
  tickerItems: string[]
  tickerSpeed: number
  homeLayout?: HomeLayoutVariant
}

export function sanitizeTickerTexts(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((entry) => {
      if (typeof entry === 'string') return entry.trim()
      if (
        entry &&
        typeof entry === 'object' &&
        'text' in entry &&
        typeof (entry as { text?: unknown }).text === 'string'
      ) {
        return (entry as { text: string }).text.trim()
      }
      return ''
    })
    .filter((t) => t.length > 0)
}

export function readCachedPublicTicker(): {
  items: string[] | null
  tickerSpeed: number | null
  timestamp: number | null
} {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { items: null, tickerSpeed: null, timestamp: null }
    }
    const raw = window.localStorage.getItem(PUBLIC_TICKER_CACHE_KEY)
    if (!raw) return { items: null, tickerSpeed: null, timestamp: null }
    const parsed: unknown = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      const clean = sanitizeTickerTexts(parsed)
      return { items: clean.length > 0 ? clean : null, tickerSpeed: null, timestamp: null }
    }
    if (parsed && typeof parsed === 'object') {
      const obj = parsed as { items?: unknown; ticker_speed?: unknown; timestamp?: unknown }
      const clean = sanitizeTickerTexts(obj.items)
      const rawSpeed = obj.ticker_speed
      const hasValidSpeed =
        rawSpeed !== undefined &&
        rawSpeed !== null &&
        rawSpeed !== '' &&
        typeof rawSpeed !== 'boolean' &&
        Number.isFinite(Number(rawSpeed)) &&
        Number(rawSpeed) >= 1 &&
        Number(rawSpeed) <= 10
      const ts =
        typeof obj.timestamp === 'number' && Number.isFinite(obj.timestamp)
          ? obj.timestamp
          : null
      return {
        items: clean.length > 0 ? clean : null,
        tickerSpeed: hasValidSpeed ? normalizeTickerSpeed(rawSpeed) : null,
        timestamp: ts
      }
    }
    return { items: null, tickerSpeed: null, timestamp: null }
  } catch {
    return { items: null, tickerSpeed: null, timestamp: null }
  }
}

export function writeCachedPublicTicker(items: string[], tickerSpeed?: unknown): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    const existing = readCachedPublicTicker()
    const resolvedSpeed =
      tickerSpeed !== undefined && tickerSpeed !== null
        ? normalizeTickerSpeed(tickerSpeed)
        : existing.tickerSpeed ?? DEFAULT_TICKER_SPEED
    const payload: PublicTickerCachePayload = {
      items,
      ticker_speed: resolvedSpeed,
      timestamp: Date.now()
    }
    window.localStorage.setItem(PUBLIC_TICKER_CACHE_KEY, JSON.stringify(payload))
  } catch {
    // Ignore localStorage errors
  }
}

function writeCachedTickerSpeed(tickerSpeed: unknown): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    const existing = readCachedPublicTicker()
    const normalized = normalizeTickerSpeed(tickerSpeed)
    const payload: PublicTickerCachePayload = {
      items: existing.items ?? [],
      ticker_speed: normalized,
      timestamp: Date.now()
    }
    window.localStorage.setItem(PUBLIC_TICKER_CACHE_KEY, JSON.stringify(payload))

    const homeCached = readCachedPublicHome()
    if (homeCached) {
      writeCachedPublicHome({
        ...homeCached,
        tickerSpeed: normalized,
        timestamp: 0
      })
    }
  } catch {
    // Ignore localStorage errors
  }
}

export function removeCachedPublicTicker(tickerSpeed?: unknown): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    const existing = readCachedPublicTicker()
    const speedToKeep =
      tickerSpeed !== undefined && tickerSpeed !== null
        ? normalizeTickerSpeed(tickerSpeed)
        : existing.tickerSpeed
    if (speedToKeep !== null) {
      window.localStorage.setItem(
        PUBLIC_TICKER_CACHE_KEY,
        JSON.stringify({ items: [], ticker_speed: speedToKeep, timestamp: Date.now() })
      )
    } else {
      window.localStorage.removeItem(PUBLIC_TICKER_CACHE_KEY)
    }
  } catch {
    // Ignore localStorage errors
  }
}

export function readCachedPublicHome(): PublicHomeCachePayload | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const raw = window.localStorage.getItem(PUBLIC_HOME_CACHE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null

    const obj = parsed as Partial<PublicHomeCachePayload>
    if (typeof obj.timestamp !== 'number' || !Number.isFinite(obj.timestamp)) {
      return null
    }

    let activeSeason: Season | null = null
    if (
      obj.activeSeason &&
      typeof obj.activeSeason === 'object' &&
      typeof obj.activeSeason.id === 'string' &&
      typeof obj.activeSeason.name === 'string'
    ) {
      activeSeason = {
        id: obj.activeSeason.id,
        name: obj.activeSeason.name,
        is_active: Boolean(obj.activeSeason.is_active),
        created_at:
          typeof obj.activeSeason.created_at === 'string'
            ? obj.activeSeason.created_at
            : ''
      }
    }

    const rawCounts = obj.playerCounts as Partial<Record<SportSlug, unknown>> | undefined
    const playerCounts: Record<SportSlug, number> = {
      cricket:
        rawCounts && typeof rawCounts.cricket === 'number' && Number.isFinite(rawCounts.cricket)
          ? Math.max(0, Math.floor(rawCounts.cricket))
          : 0,
      futsal:
        rawCounts && typeof rawCounts.futsal === 'number' && Number.isFinite(rawCounts.futsal)
          ? Math.max(0, Math.floor(rawCounts.futsal))
          : 0,
      volleyball:
        rawCounts &&
        typeof rawCounts.volleyball === 'number' &&
        Number.isFinite(rawCounts.volleyball)
          ? Math.max(0, Math.floor(rawCounts.volleyball))
          : 0
    }

    const sports: Sport[] = Array.isArray(obj.sports)
      ? obj.sports
          .filter(
            (s): s is Sport =>
              Boolean(
                s &&
                  typeof s === 'object' &&
                  typeof s.id === 'string' &&
                  typeof s.name === 'string' &&
                  Array.isArray(s.roles)
              )
          )
          .map((s) => ({
            id: s.id,
            name: s.name,
            roles: s.roles.filter((r): r is string => typeof r === 'string')
          }))
      : []

    const tickerItems = sanitizeTickerTexts(obj.tickerItems)
    const tickerSpeed = normalizeTickerSpeed(obj.tickerSpeed)
    const homeLayout =
      obj.homeLayout !== undefined ? normalizeHomeLayout(obj.homeLayout) : undefined

    return {
      version: 1,
      timestamp: obj.timestamp,
      activeSeason,
      playerCounts,
      sports,
      tickerItems,
      tickerSpeed,
      ...(homeLayout ? { homeLayout } : {})
    }
  } catch {
    return null
  }
}

export function writeCachedPublicHome(
  data: Omit<PublicHomeCachePayload, 'version' | 'timestamp'> & { timestamp?: number }
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    const payload: PublicHomeCachePayload = {
      version: 1,
      timestamp:
        typeof data.timestamp === 'number' && Number.isFinite(data.timestamp)
          ? data.timestamp
          : Date.now(),
      activeSeason: data.activeSeason
        ? {
            id: data.activeSeason.id,
            name: data.activeSeason.name,
            is_active: Boolean(data.activeSeason.is_active),
            created_at: data.activeSeason.created_at || ''
          }
        : null,
      playerCounts: {
        cricket: Math.max(0, Math.floor(data.playerCounts.cricket || 0)),
        futsal: Math.max(0, Math.floor(data.playerCounts.futsal || 0)),
        volleyball: Math.max(0, Math.floor(data.playerCounts.volleyball || 0))
      },
      sports: Array.isArray(data.sports)
        ? data.sports.map((s) => ({
            id: String(s.id),
            name: String(s.name),
            roles: Array.isArray(s.roles) ? s.roles.map(String) : []
          }))
        : [],
      tickerItems: sanitizeTickerTexts(data.tickerItems),
      tickerSpeed: normalizeTickerSpeed(data.tickerSpeed),
      ...(data.homeLayout !== undefined
        ? { homeLayout: normalizeHomeLayout(data.homeLayout) }
        : {})
    }
    window.localStorage.setItem(PUBLIC_HOME_CACHE_KEY, JSON.stringify(payload))
  } catch {
    // Ignore localStorage errors
  }
}

function invalidateCachedPublicHome(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    const existing = readCachedPublicHome()
    if (existing) {
      writeCachedPublicHome({
        ...existing,
        timestamp: 0
      })
    }
  } catch {
    // Ignore localStorage errors
  }
}

export function isHomeCacheFresh(cache: PublicHomeCachePayload | null): boolean {
  if (!cache || typeof cache.timestamp !== 'number' || cache.timestamp <= 0) {
    return false
  }
  return Date.now() - cache.timestamp < HOME_CACHE_TTL_MS
}

const siteService: SiteService = supabaseSiteService

export const getCarouselItems = (activeOnly?: boolean) =>
  siteService.getCarouselItems(activeOnly)
export const createCarouselItem = (
  text: string,
  sortOrder: number,
  seasonId?: string
) => siteService.createCarouselItem(text, sortOrder, seasonId)
export const updateCarouselItem = (id: string, updates: Partial<CarouselItem>) =>
  siteService.updateCarouselItem(id, updates)
export const deleteCarouselItem = (id: string) => siteService.deleteCarouselItem(id)

// Backward-compatible swapCarouselItems accepting items or IDs
export async function swapCarouselItems(
  item1OrId1: { id: string; sort_order: number } | string,
  item2OrId2: { id: string; sort_order: number } | string
): Promise<void> {
  const id1 = typeof item1OrId1 === 'string' ? item1OrId1 : item1OrId1.id
  const id2 = typeof item2OrId2 === 'string' ? item2OrId2 : item2OrId2.id
  return siteService.swapCarouselItems(id1, id2)
}

export const getSiteSettings = () => siteService.getSiteSettings()
export const updateSiteSetting = async (key: string, value: unknown) => {
  await siteService.updateSiteSetting(key, value)
  if (key === 'ticker_speed') {
    writeCachedTickerSpeed(value)
  } else if (key === 'primary_icon') {
    syncCachedPrimaryIcon(normalizePrimaryIcon(value))
  } else if (key === 'hero_sweep') {
    syncCachedHeroSweep(normalizeHeroSweep(value))
  } else if (key === 'home_layout') {
    syncCachedHomeLayout(normalizeHomeLayout(value))
    invalidateCachedPublicHome()
  } else if (key === 'roster_default_sort') {
    syncCachedRosterDefaultSort(normalizeRosterDefaultSort(value))
    publicCache.rosterPagedQueries.clear()
  }
}
export { FALLBACK_CAROUSEL_TEXTS }

