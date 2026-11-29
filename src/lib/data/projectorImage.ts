import { AppError } from '../errors'
import { supabase } from './client'

export const LOCAL_PROJECTOR_IMAGE_MAX_BYTES = 100 * 1024 * 1024
export const LOCAL_PROJECTOR_IMAGE_MAX_PIXELS = 60_000_000
export const LOCAL_PROJECTOR_IMAGE_LARGE_FILE_BYTES = 25 * 1024 * 1024
export const CLOUD_PROJECTOR_IMAGE_MAX_BYTES = 5 * 1024 * 1024

export const LOCAL_PROJECTOR_IMAGE_ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif'
] as const

export const LOCAL_PROJECTOR_IMAGE_ACCEPT = LOCAL_PROJECTOR_IMAGE_ALLOWED_TYPES.join(',')

export interface ProjectorImagePayload {
  id: string
  dataUrl: string
  caption: string | null
  durationSec: number | null
  sentAt: string
}

export interface ProjectorImageDisplay {
  id: string
  src: string
  caption: string | null
  durationSec: number | null
  sentAt: string
  isPortrait?: boolean
}

export interface ProjectorImageLocalPayload {
  id: string
  blob: Blob
  caption: string | null
  durationSec: number | null
  sentAt: string
}

export interface ProjectorImageClearPayload {
  id: string
}

export interface SendProjectorImageAutoMeta {
  id?: string
  caption: string | null
  durationSec: number | null
  sentAt?: string
  compressForCloud: (file: File) => Promise<string>
  onRouteDetected?: (hasLocalProjector: boolean) => void
}

export interface SendProjectorImageAutoResult {
  id: string
  route: 'local' | 'cloud'
  fallbackFromLocal?: boolean
}

const CHANNEL_SUBSCRIBE_TIMEOUT_MS = 10_000
const LOCAL_PROBE_DEFAULT_TIMEOUT_MS = 500
const MAX_CAPTION_LENGTH = 80
const MAX_ID_LENGTH = 128
const MAX_SENT_AT_LENGTH = 64
const MAX_UNREVOKED_LOCAL_URLS = 4

const CHANNEL_OPTIONS = {
  config: {
    private: true,
    broadcast: {
      self: false,
      ack: true
    }
  }
} as const

function getChannelName(seasonId: string): string {
  return `projector_image_${seasonId}`
}

function getLocalChannelName(seasonId: string): string {
  return `fieldr-projector-image-${seasonId}`
}

function createBroadcastId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `img_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

export function isBroadcastChannelSupported(): boolean {
  return typeof BroadcastChannel !== 'undefined'
}

export function isAllowedLocalProjectorImageType(mimeType: string): boolean {
  const normalized = mimeType.trim().toLowerCase()
  return (LOCAL_PROJECTOR_IMAGE_ALLOWED_TYPES as readonly string[]).includes(normalized)
}

export function toProjectorImageDisplay(payload: ProjectorImagePayload): ProjectorImageDisplay {
  return {
    id: payload.id,
    src: payload.dataUrl,
    caption: payload.caption,
    durationSec: payload.durationSec,
    sentAt: payload.sentAt
  }
}

export function revokeProjectorImageUrl(src: string | null | undefined): void {
  if (typeof src === 'string' && src.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(src)
    } catch {
      // Ignore already-revoked or invalid object URLs
    }
  }
}

function normalizeCaption(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed ? trimmed.slice(0, MAX_CAPTION_LENGTH) : null
}

function normalizeDurationSec(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value
  }
  return null
}

function normalizeSentAt(value: unknown): string {
  if (typeof value === 'string' && value.length > 0 && value.length <= MAX_SENT_AT_LENGTH) {
    return value
  }
  return new Date().toISOString()
}

function normalizeId(value: unknown): string {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (trimmed.length > 0 && trimmed.length <= MAX_ID_LENGTH) {
      return trimmed
    }
  }
  return createBroadcastId()
}

async function ensureRealtimeAuth(client: NonNullable<typeof supabase>): Promise<void> {
  try {
    if (typeof client.realtime?.setAuth === 'function') {
      await client.realtime.setAuth()
    }
  } catch {
    // Allow subscribe to proceed and report any authorization error cleanly
  }
}

async function sendBroadcastEvent(
  seasonId: string,
  event: 'image_show' | 'image_clear',
  payload: ProjectorImagePayload | ProjectorImageClearPayload
): Promise<void> {
  if (!supabase) {
    throw new AppError('Supabase not configured')
  }
  if (!seasonId) {
    throw new AppError('No season selected')
  }

  const client = supabase
  await ensureRealtimeAuth(client)

  const channel = client.channel(getChannelName(seasonId), CHANNEL_OPTIONS)

  try {
    await new Promise<void>((resolve, reject) => {
      let settled = false
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true
          reject(new AppError('Timed out connecting to projector image channel'))
        }
      }, CHANNEL_SUBSCRIBE_TIMEOUT_MS)

      channel.subscribe((status, err) => {
        if (settled) return
        if (status === 'SUBSCRIBED') {
          settled = true
          clearTimeout(timer)
          resolve()
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          settled = true
          clearTimeout(timer)
          const detail = err instanceof Error && err.message ? `: ${err.message}` : ''
          reject(new AppError(`Failed to connect to projector channel (${status}${detail})`))
        }
      })
    })

    const sendResult = await channel.send({
      type: 'broadcast',
      event,
      payload
    })

    if (sendResult !== 'ok') {
      throw new AppError(`Projector broadcast failed (${sendResult})`)
    }
  } finally {
    await client.removeChannel(channel)
  }
}

export async function sendProjectorImage(
  seasonId: string,
  payload: ProjectorImagePayload
): Promise<void> {
  await sendBroadcastEvent(seasonId, 'image_show', payload)
}

export async function clearProjectorImage(
  seasonId: string,
  id?: string
): Promise<void> {
  const clearPayload: ProjectorImageClearPayload = {
    id: id && id.trim() ? id : createBroadcastId()
  }
  await sendBroadcastEvent(seasonId, 'image_clear', clearPayload)
}

export function subscribeProjectorImage(
  seasonId: string,
  onShow: (payload: ProjectorImagePayload) => void,
  onClear: (payload: ProjectorImageClearPayload) => void
): () => void {
  if (!supabase || !seasonId) {
    return () => {}
  }

  const client = supabase
  let isActive = true

  const channel = client
    .channel(getChannelName(seasonId), CHANNEL_OPTIONS)
    .on('broadcast', { event: 'image_show' }, (message) => {
      if (!isActive) return
      const raw = (message?.payload ?? null) as Partial<ProjectorImagePayload> | null
      if (!raw || typeof raw.dataUrl !== 'string' || !raw.dataUrl.startsWith('data:image/')) {
        return
      }

      onShow({
        id: normalizeId(raw.id),
        dataUrl: raw.dataUrl,
        caption: normalizeCaption(raw.caption),
        durationSec: normalizeDurationSec(raw.durationSec),
        sentAt: normalizeSentAt(raw.sentAt)
      })
    })
    .on('broadcast', { event: 'image_clear' }, (message) => {
      if (!isActive) return
      const raw = (message?.payload ?? null) as Partial<ProjectorImageClearPayload> | null
      const id = typeof raw?.id === 'string' ? raw.id : ''
      onClear({ id })
    })

  void (async () => {
    await ensureRealtimeAuth(client)
    if (!isActive) return
    channel.subscribe()
  })()

  return () => {
    isActive = false
    void client.removeChannel(channel)
  }
}

export async function probeLocalProjector(
  seasonId: string,
  timeoutMs = LOCAL_PROBE_DEFAULT_TIMEOUT_MS
): Promise<boolean> {
  if (!seasonId || !isBroadcastChannelSupported()) {
    return false
  }

  let channel: BroadcastChannel
  try {
    channel = new BroadcastChannel(getLocalChannelName(seasonId))
  } catch {
    return false
  }

  const requestId = createBroadcastId()
  const safeTimeoutMs = Math.max(50, Math.round(timeoutMs))

  return new Promise<boolean>((resolve) => {
    let settled = false

    const finish = (found: boolean) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      channel.onmessage = null
      try {
        channel.close()
      } catch {
        // Ignore close errors
      }
      resolve(found)
    }

    const timer = setTimeout(() => {
      finish(false)
    }, safeTimeoutMs)

    channel.onmessage = (event: MessageEvent) => {
      const data = event.data as Record<string, unknown> | null
      if (
        data &&
        typeof data === 'object' &&
        data.type === 'pong' &&
        typeof data.requestId === 'string' &&
        data.requestId === requestId
      ) {
        finish(true)
      }
    }

    try {
      channel.postMessage({ type: 'ping', requestId })
    } catch {
      finish(false)
    }
  })
}

export async function sendProjectorImageLocal(
  seasonId: string,
  payload: ProjectorImageLocalPayload
): Promise<void> {
  if (!seasonId) {
    throw new AppError('No season selected')
  }
  if (!isBroadcastChannelSupported()) {
    throw new AppError('Local projector channel is not available in this browser')
  }
  if (!(payload.blob instanceof Blob)) {
    throw new AppError('Invalid image data for local broadcast')
  }
  if (!isAllowedLocalProjectorImageType(payload.blob.type)) {
    throw new AppError(
      'Unsupported image format. Please choose a JPG, PNG, WebP, GIF, or AVIF image.'
    )
  }
  if (payload.blob.size <= 0 || payload.blob.size > LOCAL_PROJECTOR_IMAGE_MAX_BYTES) {
    throw new AppError('Image exceeds the 100 MB local broadcast limit.')
  }

  const channel = new BroadcastChannel(getLocalChannelName(seasonId))
  try {
    channel.postMessage({
      type: 'image_show',
      id: normalizeId(payload.id),
      blob: payload.blob,
      caption: normalizeCaption(payload.caption),
      durationSec: normalizeDurationSec(payload.durationSec),
      sentAt: normalizeSentAt(payload.sentAt)
    })
  } finally {
    try {
      channel.close()
    } catch {
      // Ignore close errors
    }
  }
}

export async function clearProjectorImageLocal(
  seasonId: string,
  id?: string
): Promise<void> {
  if (!seasonId || !isBroadcastChannelSupported()) {
    return
  }

  const channel = new BroadcastChannel(getLocalChannelName(seasonId))
  try {
    channel.postMessage({
      type: 'image_clear',
      id: id && id.trim() ? id.trim().slice(0, MAX_ID_LENGTH) : createBroadcastId()
    })
  } finally {
    try {
      channel.close()
    } catch {
      // Ignore close errors
    }
  }
}

export function subscribeProjectorImageLocal(
  seasonId: string,
  onShow: (display: ProjectorImageDisplay) => void,
  onClear: (payload: ProjectorImageClearPayload) => void
): () => void {
  if (!seasonId || !isBroadcastChannelSupported()) {
    return () => {}
  }

  let channel: BroadcastChannel
  try {
    channel = new BroadcastChannel(getLocalChannelName(seasonId))
  } catch {
    return () => {}
  }

  let isActive = true
  const ownedUrls: string[] = []

  const trackOwnedUrl = (url: string) => {
    ownedUrls.push(url)
    while (ownedUrls.length > MAX_UNREVOKED_LOCAL_URLS) {
      const oldest = ownedUrls.shift()
      if (oldest) {
        revokeProjectorImageUrl(oldest)
      }
    }
  }

  channel.onmessage = (event: MessageEvent) => {
    if (!isActive) return
    const data = event.data as Record<string, unknown> | null
    if (!data || typeof data !== 'object') return

    if (data.type === 'ping') {
      if (
        typeof data.requestId === 'string' &&
        data.requestId.length > 0 &&
        data.requestId.length <= MAX_ID_LENGTH
      ) {
        try {
          channel.postMessage({ type: 'pong', requestId: data.requestId })
        } catch {
          // Ignore reply error
        }
      }
      return
    }

    if (data.type === 'image_clear') {
      const id = typeof data.id === 'string' ? data.id.slice(0, MAX_ID_LENGTH) : ''
      onClear({ id })
      return
    }

    if (data.type === 'image_show') {
      const blob = data.blob
      if (!(blob instanceof Blob)) return
      if (!isAllowedLocalProjectorImageType(blob.type)) return
      if (blob.size <= 0 || blob.size > LOCAL_PROJECTOR_IMAGE_MAX_BYTES) return

      let src: string
      try {
        src = URL.createObjectURL(blob)
      } catch {
        return
      }

      trackOwnedUrl(src)

      onShow({
        id: normalizeId(data.id),
        src,
        caption: normalizeCaption(data.caption),
        durationSec: normalizeDurationSec(data.durationSec),
        sentAt: normalizeSentAt(data.sentAt)
      })
    }
  }

  return () => {
    isActive = false
    channel.onmessage = null
    try {
      channel.close()
    } catch {
      // Ignore close errors
    }
    while (ownedUrls.length > 0) {
      const url = ownedUrls.shift()
      if (url) {
        revokeProjectorImageUrl(url)
      }
    }
  }
}

export async function sendProjectorImageAuto(
  seasonId: string,
  file: File,
  meta: SendProjectorImageAutoMeta
): Promise<SendProjectorImageAutoResult> {
  if (!seasonId) {
    throw new AppError('No season selected')
  }

  const id = normalizeId(meta.id)
  const caption = normalizeCaption(meta.caption)
  const durationSec = normalizeDurationSec(meta.durationSec)
  const sentAt = normalizeSentAt(meta.sentAt)

  const hasLocalProjector = await probeLocalProjector(seasonId)
  meta.onRouteDetected?.(hasLocalProjector)

  if (hasLocalProjector) {
    try {
      await sendProjectorImageLocal(seasonId, {
        id,
        blob: file,
        caption,
        durationSec,
        sentAt
      })
      return { id, route: 'local' }
    } catch (localErr) {
      if (file.size <= CLOUD_PROJECTOR_IMAGE_MAX_BYTES) {
        const dataUrl = await meta.compressForCloud(file)
        await sendProjectorImage(seasonId, {
          id,
          dataUrl,
          caption,
          durationSec,
          sentAt
        })
        return { id, route: 'cloud', fallbackFromLocal: true }
      }
      throw localErr
    }
  }

  if (file.size > CLOUD_PROJECTOR_IMAGE_MAX_BYTES) {
    throw new AppError(
      'No local projector found. Files over 5 MB can only be sent to a projector window in this same browser.'
    )
  }

  const dataUrl = await meta.compressForCloud(file)
  await sendProjectorImage(seasonId, {
    id,
    dataUrl,
    caption,
    durationSec,
    sentAt
  })
  return { id, route: 'cloud' }
}

export async function clearProjectorImageAuto(
  seasonId: string,
  id?: string
): Promise<void> {
  if (!seasonId) {
    throw new AppError('No season selected')
  }

  const clearId = id && id.trim() ? id.trim().slice(0, MAX_ID_LENGTH) : createBroadcastId()
  const [localResult, cloudResult] = await Promise.allSettled([
    clearProjectorImageLocal(seasonId, clearId),
    clearProjectorImage(seasonId, clearId)
  ])

  if (cloudResult.status === 'rejected') {
    const hasLocalProjector =
      localResult.status === 'fulfilled' && (await probeLocalProjector(seasonId, 200))
    if (!hasLocalProjector) {
      throw cloudResult.reason
    }
  }
}
