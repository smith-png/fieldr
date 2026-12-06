import { getValidTeamColor } from './utils'

export const SHARE_FONT_SYNE = '"Syne", -apple-system, BlinkMacSystemFont, sans-serif'
export const SHARE_FONT_SANS = '"DM Sans", -apple-system, BlinkMacSystemFont, sans-serif'
export const SHARE_FONT_MONO =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'

const IMAGE_TIMEOUT_MS = 8000
const FONT_LOAD_SAMPLE_TEXT = 'Fieldr Credits 0123456789'

export const EXPORT_SCALE_STEPS = [3, 2.5, 2, 1.5, 1] as const
export const MIN_PREFERRED_EXPORT_SCALE = 2
export const MAX_EXPORT_CANVAS_WIDTH = 4096
export const MAX_EXPORT_CANVAS_PIXELS = 24_000_000

export function resolveShareColor(
  color: string | null | undefined,
  fallback: string
): string {
  return getValidTeamColor(color) ?? fallback
}

export async function waitForShareFonts(fontSpecs: string[]): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return
  try {
    await document.fonts.ready
    await Promise.allSettled(
      fontSpecs.map((spec) => document.fonts.load(spec, FONT_LOAD_SAMPLE_TEXT))
    )
    await document.fonts.ready
  } catch {
    // Proceed with currently available fonts if Font Loading API rejects
  }
}

export function loadImageAnonymous(
  url?: string | null
): Promise<HTMLImageElement | null> {
  const clean = url?.trim()
  if (!clean) return Promise.resolve(null)

  return new Promise((resolve) => {
    let settled = false
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.referrerPolicy = 'no-referrer'

    const finish = (result: HTMLImageElement | null) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      img.onload = null
      img.onerror = null
      resolve(result)
    }

    const timer = window.setTimeout(() => finish(null), IMAGE_TIMEOUT_MS)

    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        if (typeof img.decode === 'function') {
          img
            .decode()
            .then(() => finish(img))
            .catch(() => finish(img))
        } else {
          finish(img)
        }
      } else {
        finish(null)
      }
    }

    img.onerror = () => finish(null)
    img.src = clean
  })
}

export function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

export function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  tracking: number,
  maxWidth?: number
): void {
  if (!text) return
  if (tracking === 0) {
    ctx.fillText(text, x, y, maxWidth)
    return
  }

  let cursorX = x
  const limitX = maxWidth !== undefined ? x + maxWidth : Infinity

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const chWidth = ctx.measureText(ch).width
    if (cursorX + chWidth > limitX) break
    ctx.fillText(ch, cursorX, y)
    cursorX += chWidth + tracking
  }
}

export function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  const clean = text.trim()
  if (!clean) return ''
  if (ctx.measureText(clean).width <= maxWidth) return clean

  const ellipsis = '...'
  const ellipsisW = ctx.measureText(ellipsis).width
  if (ellipsisW >= maxWidth) return ''

  let low = 0
  let high = clean.length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (ctx.measureText(clean.slice(0, mid)).width + ellipsisW <= maxWidth) {
      low = mid
    } else {
      high = mid - 1
    }
  }
  return clean.slice(0, Math.max(0, low)).trimEnd() + ellipsis
}

export function drawFieldrTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  includeHighlightBlob = false
): void {
  const r = Math.round(size * 0.22)

  ctx.save()
  roundedRectPath(ctx, x, y, size, size, r)
  ctx.clip()

  ctx.fillStyle = '#06241A'
  ctx.fillRect(x, y, size, size)

  const blob1 = ctx.createRadialGradient(
    x + size * 0.26,
    y + size * 0.34,
    0,
    x + size * 0.26,
    y + size * 0.34,
    size * 0.62
  )
  blob1.addColorStop(0, 'rgba(4, 117, 84, 0.95)')
  blob1.addColorStop(1, 'rgba(4, 117, 84, 0)')
  ctx.fillStyle = blob1
  ctx.fillRect(x, y, size, size)

  const blob2 = ctx.createRadialGradient(
    x + size * 0.78,
    y + size * 0.78,
    0,
    x + size * 0.78,
    y + size * 0.78,
    size * 0.6
  )
  blob2.addColorStop(0, 'rgba(57, 95, 61, 0.9)')
  blob2.addColorStop(1, 'rgba(57, 95, 61, 0)')
  ctx.fillStyle = blob2
  ctx.fillRect(x, y, size, size)

  const blob3 = ctx.createRadialGradient(
    x + size * 0.45,
    y + size * 0.2,
    0,
    x + size * 0.45,
    y + size * 0.2,
    size * 0.5
  )
  blob3.addColorStop(0, 'rgba(10, 154, 108, 0.55)')
  blob3.addColorStop(1, 'rgba(10, 154, 108, 0)')
  ctx.fillStyle = blob3
  ctx.fillRect(x, y, size, size)

  if (includeHighlightBlob) {
    const blob4 = ctx.createRadialGradient(
      x + size * 0.58,
      y + size * 0.68,
      0,
      x + size * 0.58,
      y + size * 0.68,
      size * 0.34
    )
    blob4.addColorStop(0, 'rgba(203, 209, 203, 0.35)')
    blob4.addColorStop(1, 'rgba(203, 209, 203, 0)')
    ctx.fillStyle = blob4
    ctx.fillRect(x, y, size, size)
  }

  roundedRectPath(ctx, x + 0.5, y + 0.5, size - 1, size - 1, r)
  ctx.strokeStyle = 'rgba(4, 24, 17, 0.75)'
  ctx.lineWidth = Math.max(1.5, size * 0.05)
  ctx.stroke()

  ctx.fillStyle = '#FFFFFF'
  ctx.font = `800 ${Math.round(size * 0.6)}px ${SHARE_FONT_SYNE}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('F', x + size / 2, y + size * 0.52)

  ctx.restore()
}

export function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0
  canvas.height = 0
}

/**
 * Returns the ordered candidate scales to attempt for a logical canvas size.
 * Starts at 3 and steps down to 2.5, then 2 if width * scale exceeds 4096 px or
 * total pixels exceed 24,000,000. Never starts below 2; falls back to 1.5 then 1
 * only if exporting at higher scales fails.
 */
export function getExportScaleCandidates(
  logicalWidth: number,
  logicalHeight: number,
  options?: {
    maxWidth?: number
    maxPixels?: number
  }
): number[] {
  const maxWidth = options?.maxWidth ?? MAX_EXPORT_CANVAS_WIDTH
  const maxPixels = options?.maxPixels ?? MAX_EXPORT_CANVAS_PIXELS

  const fits = (scale: number): boolean => {
    const pixelWidth = Math.round(logicalWidth * scale)
    const pixelHeight = Math.ceil(logicalHeight * scale)
    return pixelWidth <= maxWidth && pixelWidth * pixelHeight <= maxPixels
  }

  let startIndex = EXPORT_SCALE_STEPS.indexOf(MIN_PREFERRED_EXPORT_SCALE)
  for (let i = 0; i <= startIndex; i++) {
    if (fits(EXPORT_SCALE_STEPS[i])) {
      startIndex = i
      break
    }
  }

  return EXPORT_SCALE_STEPS.slice(startIndex)
}

export function canvasToPngBlob(
  canvas: HTMLCanvasElement,
  errorMessage: string
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob && blob.size > 0) {
        resolve(blob)
      } else {
        reject(new Error(errorMessage))
      }
    }, 'image/png')
  })
}

export interface ScaledPngExportResult {
  blob: Blob
  scale: number
  pixelWidth: number
  pixelHeight: number
}

export async function renderScaledCanvasToPngBlob(
  logicalWidth: number,
  logicalHeight: number,
  draw: (ctx: CanvasRenderingContext2D, scale: number) => void,
  errorMessage: string
): Promise<ScaledPngExportResult> {
  const candidates = getExportScaleCandidates(logicalWidth, logicalHeight)
  let lastError: unknown = null

  for (const scale of candidates) {
    const canvas = document.createElement('canvas')
    const pixelWidth = Math.max(1, Math.round(logicalWidth * scale))
    const pixelHeight = Math.max(1, Math.ceil(logicalHeight * scale))
    try {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        throw new Error('Canvas 2D context is unavailable.')
      }
      ctx.imageSmoothingEnabled = true
      if ('imageSmoothingQuality' in ctx) {
        ctx.imageSmoothingQuality = 'high'
      }
      ctx.scale(scale, scale)
      draw(ctx, scale)
      const blob = await canvasToPngBlob(canvas, errorMessage)
      return { blob, scale, pixelWidth, pixelHeight }
    } catch (err) {
      lastError = err
    } finally {
      releaseCanvas(canvas)
    }
  }

  if (lastError instanceof Error) {
    throw lastError
  }
  throw new Error(errorMessage)
}

export function triggerPngDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob)
  try {
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = filename
    link.rel = 'noopener'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  } finally {
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl)
    }, 5_000)
  }
}

export async function shareOrDownloadPng(
  blob: Blob,
  filename: string,
  title: string
): Promise<{ outcome: 'shared' | 'downloaded' | 'cancelled'; filename: string }> {
  const canShareFiles =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    typeof File !== 'undefined'

  if (canShareFiles) {
    const file = new File([blob], filename, { type: 'image/png' })
    let supported: boolean
    try {
      supported = navigator.canShare({ files: [file] })
    } catch {
      supported = false
    }

    if (supported) {
      try {
        await navigator.share({
          files: [file],
          title
        })
        return { outcome: 'shared', filename }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return { outcome: 'cancelled', filename }
        }
        // Fall through to PNG download if native share fails
      }
    }
  }

  triggerPngDownload(blob, filename)
  return { outcome: 'downloaded', filename }
}
