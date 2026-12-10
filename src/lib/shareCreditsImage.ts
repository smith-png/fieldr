import type { CreditPerson } from '../types'
import {
  CREDITS_CONTENT_W,
  CREDITS_FONT_SPECS,
  CREDITS_PAD_X,
  CREDITS_PALETTE,
  LAYOUT_METRICS,
  SECTION_TITLES,
  buildCreditsFilename,
  creditsFont,
  measureTrackedWidth,
  planCreditsPages,
  type CreditsPagePlan,
  type CreditsShareSection,
  type PlannedSectionChunk
} from './shareCreditsLayout'
import {
  drawTrackedText,
  loadImageAnonymous,
  releaseCanvas,
  roundedRectPath,
  renderScaledCanvasToPngBlob,
  shareOrDownloadPng,
  triggerPngDownload,
  waitForShareFonts
} from './shareCanvasUtils'

export type { CreditsShareSection }

export interface ShareCreditsOptions {
  people: CreditPerson[]
  /** Maximum number of core people included. Matches CreditsSection default. */
  maxCore?: number
  /** Which section to export. Defaults to 'all' (full graphic). */
  section?: CreditsShareSection
  /** Active season name shown in the graphic header. */
  seasonName?: string | null
  /** Optional explicit year for the footer; defaults to year in seasonName or current year. */
  year?: number | string
}

export interface ShareCreditsOutcome {
  outcome: 'shared' | 'downloaded' | 'cancelled' | 'empty'
  filename?: string
  partCount?: number
  scale?: number
}

function drawCenteredTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  y: number,
  tracking: number
): void {
  if (!text) return
  const width = measureTrackedWidth(text, tracking, (ch) => ctx.measureText(ch).width)
  ctx.textAlign = 'left'
  drawTrackedText(ctx, text, centerX - width / 2, y, tracking)
}

function drawRightTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  rightX: number,
  y: number,
  tracking: number
): void {
  if (!text) return
  const width = measureTrackedWidth(text, tracking, (ch) => ctx.measureText(ch).width)
  ctx.textAlign = 'left'
  drawTrackedText(ctx, text, rightX - width, y, tracking)
}

function drawHairline(
  ctx: CanvasRenderingContext2D,
  y: number,
  strokeStyle: string = CREDITS_PALETTE.hairline
): void {
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(CREDITS_PAD_X, Math.round(y) + 0.5)
  ctx.lineTo(CREDITS_PAD_X + CREDITS_CONTENT_W, Math.round(y) + 0.5)
  ctx.strokeStyle = strokeStyle
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.restore()
}

function drawMainHeader(ctx: CanvasRenderingContext2D, page: CreditsPagePlan): void {
  const m = LAYOUT_METRICS
  const centerX = page.width / 2
  let y: number = m.topPad

  ctx.save()
  ctx.textBaseline = 'top'

  // Small "Fieldr" wordmark (Syne 700)
  ctx.fillStyle = CREDITS_PALETTE.ink
  ctx.font = creditsFont('syne', 700, m.wordmarkSize)
  ctx.textAlign = 'center'
  ctx.fillText('Fieldr', centerX, y)
  y += m.wordmarkLineH

  // Season name / kicker in uppercase sage (DM Sans 600, 0.14em tracking)
  if (page.headerKickerLines.length > 0) {
    y += m.wordmarkGap
    ctx.fillStyle = CREDITS_PALETTE.sage
    ctx.font = creditsFont('sans', 600, m.kickerSize)
    const tracking = m.kickerSize * 0.14
    for (const line of page.headerKickerLines) {
      drawCenteredTrackedText(ctx, line, centerX, y, tracking)
      y += m.kickerLineH
    }
    y += m.kickerGap
  } else {
    y += m.kickerGap + 4
  }

  // Main heading (Syne 600)
  ctx.fillStyle = CREDITS_PALETTE.ink
  ctx.font = creditsFont('syne', 600, page.mainTitleSize)
  ctx.textAlign = 'center'
  ctx.fillText(page.mainTitle, centerX, y)
  y += Math.round(page.mainTitleSize * 1.15)

  // Part indicator when split across multiple parts
  if (page.totalParts > 1) {
    y += m.partBadgeTopGap
    ctx.fillStyle = CREDITS_PALETTE.sage
    ctx.font = creditsFont('sans', 600, m.partBadgeSize)
    drawCenteredTrackedText(
      ctx,
      `PART ${page.partIndex} OF ${page.totalParts}`,
      centerX,
      y,
      m.partBadgeSize * 0.14
    )
    y += m.partBadgeLineH
  }

  ctx.restore()

  drawHairline(ctx, y + m.headerRuleTopGap, CREDITS_PALETTE.hairlineStrong)
}

function drawSlimHeader(ctx: CanvasRenderingContext2D, page: CreditsPagePlan): void {
  const m = LAYOUT_METRICS
  const midY = m.slimTopPad + m.slimRowH / 2

  ctx.save()
  ctx.textBaseline = 'middle'

  // Left: "Fieldr" (Syne 700) + sage dot + title (Syne 600)
  ctx.textAlign = 'left'
  ctx.fillStyle = CREDITS_PALETTE.ink
  ctx.font = creditsFont('syne', 700, 20)
  ctx.fillText('Fieldr', CREDITS_PAD_X, midY)
  const brandW = ctx.measureText('Fieldr').width

  const dotX = CREDITS_PAD_X + brandW + 14
  ctx.beginPath()
  ctx.arc(dotX, midY, 2.2, 0, Math.PI * 2)
  ctx.fillStyle = CREDITS_PALETTE.sage
  ctx.fill()

  const titleX = dotX + 14
  ctx.fillStyle = CREDITS_PALETTE.ink
  ctx.font = creditsFont('syne', 600, 20)
  ctx.fillText(page.mainTitle, titleX, midY)

  // Right: "PART X OF N" (DM Sans 600, uppercase, 0.14em tracking, sage)
  const partLabel = `PART ${page.partIndex} OF ${page.totalParts}`
  ctx.fillStyle = CREDITS_PALETTE.sage
  ctx.font = creditsFont('sans', 600, m.kickerSize)
  drawRightTrackedText(
    ctx,
    partLabel,
    CREDITS_PAD_X + CREDITS_CONTENT_W,
    midY,
    m.kickerSize * 0.14
  )

  ctx.restore()

  drawHairline(
    ctx,
    m.slimTopPad + m.slimRowH + m.slimRuleTopGap,
    CREDITS_PALETTE.hairlineStrong
  )
}

type PhotoMap = Map<string, HTMLImageElement>

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function drawCreditPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  name: string,
  x: number,
  y: number,
  typo: PlannedSectionChunk['typography']
): void {
  const w = typo.photoW
  const h = typo.photoH
  const radius = typo.photoRadius === 'circle' ? Math.min(w, h) / 2 : typo.photoRadius

  ctx.save()
  roundedRectPath(ctx, x, y, w, h, radius)
  ctx.clip()
  ctx.fillStyle = '#E4E8E0'
  ctx.fillRect(x, y, w, h)
  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight)
    const dw = img.naturalWidth * scale
    const dh = img.naturalHeight * scale
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
  } else {
    ctx.fillStyle = 'rgba(11, 11, 11, 0.16)'
    ctx.font = creditsFont('syne', 700, Math.round(Math.min(w, h) * 0.36))
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(getInitials(name), x + w / 2, y + h / 2)
  }
  ctx.restore()
}

function drawSectionChunk(
  ctx: CanvasRenderingContext2D,
  chunk: PlannedSectionChunk,
  startY: number,
  canvasWidth: number,
  photos: PhotoMap
): void {
  const m = LAYOUT_METRICS
  const centerX = canvasWidth / 2
  let y = startY

  ctx.save()
  ctx.textBaseline = 'top'

  if (chunk.kicker) {
    ctx.fillStyle = CREDITS_PALETTE.sage
    ctx.font = creditsFont('sans', 600, m.sectionLabelSize)
    drawCenteredTrackedText(
      ctx,
      chunk.kicker.toUpperCase(),
      centerX,
      y,
      m.sectionLabelSize * 0.14
    )
    y += m.sectionLabelLineH
    if (chunk.showTitle) {
      y += m.sectionLabelToTitleGap
    }
  }

  if (chunk.showTitle) {
    ctx.fillStyle = CREDITS_PALETTE.ink
    ctx.font = creditsFont('syne', 600, m.sectionTitleSize)
    ctx.textAlign = 'center'
    ctx.fillText(chunk.title, centerX, y)
  }

  y = startY + chunk.headerHeight

  const typo = chunk.typography
  const nameFont = creditsFont('syne', 600, typo.nameSize)
  const roleFont = creditsFont('sans', typo.rolePill ? 500 : 400, typo.roleSize)

  chunk.rows.forEach((row, rowIdx) => {
    const count = row.cells.length
    const rowWidth = count * typo.colWidth + (count - 1) * typo.colGap
    const rowStartX = CREDITS_PAD_X + (CREDITS_CONTENT_W - rowWidth) / 2

    row.cells.forEach((cell, colIdx) => {
      const cellX = rowStartX + colIdx * (typo.colWidth + typo.colGap)
      const cellCenterX = cellX + typo.colWidth / 2

      if (typo.card) {
        ctx.save()
        roundedRectPath(ctx, cellX + 0.5, y + 0.5, typo.colWidth - 1, row.height - 1, typo.cardRadius)
        ctx.fillStyle = '#FFFFFF'
        ctx.fill()
        ctx.strokeStyle = CREDITS_PALETTE.hairline
        ctx.lineWidth = 1
        ctx.stroke()
        ctx.restore()
      }

      const photoX = cellX + (typo.colWidth - typo.photoW) / 2
      const photoY = y + typo.cardPad
      drawCreditPhoto(
        ctx,
        photos.get(cell.person.photo_url?.trim() ?? '') ?? null,
        cell.person.name,
        photoX,
        photoY,
        typo
      )

      let textY = photoY + typo.photoH + typo.photoToName

      ctx.fillStyle = CREDITS_PALETTE.ink
      ctx.font = nameFont
      ctx.textAlign = 'center'
      for (const line of cell.nameLines) {
        ctx.fillText(line, cellCenterX, textY)
        textY += typo.nameLineH
      }

      if (cell.roleLines.length > 0) {
        textY += typo.nameToRole
        ctx.font = roleFont
        ctx.textAlign = 'center'
        if (typo.rolePill) {
          const widest = cell.roleLines.reduce((m, l) => Math.max(m, ctx.measureText(l).width), 0)
          const pillW = Math.min(typo.colWidth - typo.cardPad * 2, widest + 28)
          const pillH = cell.roleLines.length * typo.roleLineH + 12
          ctx.save()
          roundedRectPath(ctx, cellCenterX - pillW / 2, textY, pillW, pillH, Math.min(pillH / 2, 22))
          ctx.fillStyle = 'rgba(4, 117, 84, 0.10)'
          ctx.fill()
          ctx.strokeStyle = 'rgba(4, 117, 84, 0.35)'
          ctx.lineWidth = 1
          ctx.stroke()
          ctx.restore()
          ctx.fillStyle = '#047554'
          let lineY = textY + 6
          for (const line of cell.roleLines) {
            ctx.fillText(line, cellCenterX, lineY)
            lineY += typo.roleLineH
          }
        } else {
          ctx.fillStyle = CREDITS_PALETTE.muted
          for (const line of cell.roleLines) {
            ctx.fillText(line, cellCenterX, textY)
            textY += typo.roleLineH
          }
        }
      }
    })

    y += row.height
    if (rowIdx < chunk.rows.length - 1) {
      y += typo.rowGap
    }
  })

  ctx.restore()
}

function drawFooter(ctx: CanvasRenderingContext2D, page: CreditsPagePlan): void {
  const m = LAYOUT_METRICS
  const ruleY = page.height - page.footerHeight + m.footerTopGap
  drawHairline(ctx, ruleY, CREDITS_PALETTE.hairlineStrong)

  const midY = ruleY + m.dividerLineH + m.footerRuleBottomGap + m.footerRowH / 2
  const rightX = CREDITS_PAD_X + CREDITS_CONTENT_W

  ctx.save()
  ctx.textBaseline = 'middle'

  // Left: "Fieldr" wordmark (Syne 700)
  ctx.fillStyle = CREDITS_PALETTE.ink
  ctx.font = creditsFont('syne', 700, 20)
  ctx.textAlign = 'left'
  ctx.fillText('Fieldr', CREDITS_PAD_X, midY)

  // Right: "DRGMC Amravati" + sage dot + year (DM Sans 400 muted grey)
  ctx.font = creditsFont('sans', 400, 16)
  ctx.fillStyle = CREDITS_PALETTE.muted
  ctx.textAlign = 'right'
  const yearText = page.year
  const yearW = ctx.measureText(yearText).width
  ctx.fillText(yearText, rightX, midY)

  const dotX = rightX - yearW - 14
  ctx.beginPath()
  ctx.arc(dotX, midY, 2.2, 0, Math.PI * 2)
  ctx.fillStyle = CREDITS_PALETTE.sage
  ctx.fill()

  ctx.fillStyle = CREDITS_PALETTE.muted
  ctx.fillText('DRGMC Amravati', dotX - 14, midY)

  ctx.restore()
}

function drawCreditsPage(
  ctx: CanvasRenderingContext2D,
  page: CreditsPagePlan,
  photos: PhotoMap
): void {
  // Always light paper background — no gradients, no glow, no amber.
  // Extend by 1 logical px so rounded backing buffers at 2.5x / 1.5x have no unpainted edge.
  ctx.fillStyle = CREDITS_PALETTE.paper
  ctx.fillRect(0, 0, page.width + 1, page.height + 1)

  if (page.isSlimHeader) {
    drawSlimHeader(ctx, page)
  } else {
    drawMainHeader(ctx, page)
  }

  let cursorY = page.headerHeight
  const dividerH =
    LAYOUT_METRICS.dividerTopGap +
    LAYOUT_METRICS.dividerLineH +
    LAYOUT_METRICS.dividerBottomGap

  page.sections.forEach((chunk, index) => {
    if (index > 0) {
      drawHairline(ctx, cursorY + LAYOUT_METRICS.dividerTopGap, CREDITS_PALETTE.hairline)
      cursorY += dividerH
    }
    drawSectionChunk(ctx, chunk, cursorY, page.width, photos)
    cursorY += chunk.totalHeight
  })

  drawFooter(ctx, page)
}

function triggerSequentialDownloads(items: Array<{ blob: Blob; filename: string }>): Promise<void> {
  return new Promise((resolve) => {
    items.forEach(({ blob, filename }, index) => {
      window.setTimeout(() => {
        triggerPngDownload(blob, filename)
        if (index === items.length - 1) {
          resolve()
        }
      }, index * 180)
    })
  })
}

async function shareOrDownloadMultiPng(
  parts: Array<{ blob: Blob; filename: string }>,
  title: string,
  scale: number
): Promise<ShareCreditsOutcome> {
  if (parts.length === 1) {
    const result = await shareOrDownloadPng(parts[0].blob, parts[0].filename, title)
    return { ...result, partCount: 1, scale }
  }

  const canShareFiles =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    typeof File !== 'undefined'

  if (canShareFiles) {
    const files = parts.map((p) => new File([p.blob], p.filename, { type: 'image/png' }))
    let supported: boolean
    try {
      supported = navigator.canShare({ files })
    } catch {
      supported = false
    }

    if (supported) {
      try {
        await navigator.share({ files, title })
        return { outcome: 'shared', filename: parts[0].filename, partCount: parts.length, scale }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return {
            outcome: 'cancelled',
            filename: parts[0].filename,
            partCount: parts.length,
            scale
          }
        }
        // Fall through to sequential downloads if native share fails
      }
    }
  }

  await triggerSequentialDownloads(parts)
  return { outcome: 'downloaded', filename: parts[0].filename, partCount: parts.length, scale }
}

export async function shareCreditsImage(
  options: ShareCreditsOptions
): Promise<ShareCreditsOutcome> {
  if (options.people.length === 0) return { outcome: 'empty' }

  // Load every exact font weight before measuring text or drawing to canvas.
  await waitForShareFonts([...CREDITS_FONT_SPECS])

  const section: CreditsShareSection = options.section ?? 'all'
  let pages: CreditsPagePlan[]
  const measureCanvas = document.createElement('canvas')
  try {
    const measureCtx = measureCanvas.getContext('2d')
    if (!measureCtx) throw new Error('Canvas 2D context is unavailable.')

    const measureText = (font: string, text: string): number => {
      measureCtx.font = font
      return measureCtx.measureText(text).width
    }

    pages = planCreditsPages({
      people: options.people,
      maxCore: options.maxCore,
      section,
      seasonName: options.seasonName,
      year: options.year,
      measureText
    })
  } finally {
    releaseCanvas(measureCanvas)
  }

  if (pages.length === 0) return { outcome: 'empty' }

  // Load every photo shown in this export once, in parallel. Missing or blocked photos fall back to initials.
  const photoUrls = new Set<string>()
  for (const page of pages) {
    for (const sec of page.sections) {
      for (const row of sec.rows) {
        for (const cell of row.cells) {
          const url = cell.person.photo_url?.trim()
          if (url) photoUrls.add(url)
        }
      }
    }
  }
  const photos: PhotoMap = new Map()
  await Promise.all(
    Array.from(photoUrls).map(async (url) => {
      const img = await loadImageAnonymous(url)
      if (img) photos.set(url, img)
    })
  )

  const parts: Array<{ blob: Blob; filename: string }> = []
  let appliedScale = 3
  for (const page of pages) {
    const exported = await renderScaledCanvasToPngBlob(
      page.width,
      page.height,
      (ctx) => drawCreditsPage(ctx, page, photos),
      'Failed to export credits image.'
    )
    appliedScale = Math.min(appliedScale, exported.scale)
    const filename = buildCreditsFilename(section, page.partIndex, page.totalParts)
    parts.push({ blob: exported.blob, filename })
  }

  const title =
    section === 'all' ? 'Fieldr Credits' : `Fieldr Credits - ${SECTION_TITLES[section]}`
  return shareOrDownloadMultiPng(parts, title, appliedScale)
}
