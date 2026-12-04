import type { CreditPerson } from '../types'
import { groupCredits } from './creditsGroups'
import {
  COLORS,
  drawCircularAvatarOrInitials,
  drawTopDotMatrixBand,
  fitSyneHeadlineSize
} from './shareResultsImage'
import {
  SHARE_FONT_SANS as FONT_SANS,
  SHARE_FONT_SYNE as FONT_SYNE,
  canvasToPngBlob,
  drawFieldrTile,
  drawTrackedText,
  loadImageAnonymous,
  roundedRectPath,
  shareOrDownloadPng,
  truncateText,
  waitForShareFonts
} from './shareCanvasUtils'

export interface ShareCreditsOptions {
  people: CreditPerson[]
  /** Maximum number of main people drawn as large cards. Extra ones fall back to the list below. */
  maxCore?: number
}

export interface ShareCreditsOutcome {
  outcome: 'shared' | 'downloaded' | 'cancelled' | 'empty'
  filename?: string
}

const CANVAS_WIDTH = 1080
const PAD_X = 76
const CONTENT_W = CANVAS_WIDTH - PAD_X * 2
const HEADER_BAND_H = 204
const COLS = 3
const GAP = 20
const CARD_W = (CONTENT_W - GAP * (COLS - 1)) / COLS
const CORE_CARD_H = 236
const LIST_CARD_H = 80
const LIST_GAP = 14
const SECTION_LABEL_H = 34
const FOOTER_H = 122
const MAX_CANVAS_HEIGHT = 7600
const FILENAME = 'fieldr-credits.png'

function chunk<T>(items: T[], size: number): T[][] {
  const rows: T[][] = []
  for (let i = 0; i < items.length; i += size) rows.push(items.slice(i, i + size))
  return rows
}

/** x position of the n-th card in a row of `count` cards, with short rows centred. */
function cardX(index: number, count: number): number {
  const rowW = count * CARD_W + (count - 1) * GAP
  return PAD_X + (CONTENT_W - rowW) / 2 + index * (CARD_W + GAP)
}

async function renderCreditsCanvas(options: ShareCreditsOptions): Promise<HTMLCanvasElement> {
  await waitForShareFonts([
    '800 54px "Syne"',
    '700 24px "Syne"',
    '400 18px "DM Sans"',
    '500 16px "DM Sans"',
    '600 16px "DM Sans"'
  ])

  const groups = groupCredits(options.people)
  const core = groups.core.slice(0, options.maxCore ?? 12)

  const coreRows = chunk(core, COLS)
  const coreBlockH =
    coreRows.length > 0 ? coreRows.length * CORE_CARD_H + (coreRows.length - 1) * GAP : 0

  const baseH =
    HEADER_BAND_H + 36 + coreBlockH + (coreBlockH > 0 ? 40 : 0) + FOOTER_H + 40

  // Organizers are always shown in full. Contributors are capped so the image stays a safe size.
  const organizerRows = chunk(groups.organizers, COLS)
  const organizerBlockH =
    organizerRows.length > 0
      ? SECTION_LABEL_H +
        organizerRows.length * LIST_CARD_H +
        (organizerRows.length - 1) * LIST_GAP +
        40
      : 0
  const listBudget = MAX_CANVAS_HEIGHT - baseH - organizerBlockH - SECTION_LABEL_H - 30
  const maxListRows = Math.max(1, Math.floor((listBudget + LIST_GAP) / (LIST_CARD_H + LIST_GAP)))
  const maxListPeople = maxListRows * COLS
  const shownContributors =
    groups.contributors.length > maxListPeople
      ? groups.contributors.slice(0, maxListPeople - 1)
      : groups.contributors
  const hiddenContributors = groups.contributors.length - shownContributors.length
  const listRows = chunk(shownContributors, COLS)
  const listBlockH =
    listRows.length > 0
      ? SECTION_LABEL_H +
        listRows.length * LIST_CARD_H +
        (listRows.length - 1) * LIST_GAP +
        (hiddenContributors > 0 ? 40 : 0)
      : 0

  const canvasH = Math.round(baseH + organizerBlockH + listBlockH)

  const photoTargets = [...core, ...groups.organizers, ...shownContributors]
  const photos = await Promise.all(photoTargets.map((p) => loadImageAnonymous(p.photo_url)))
  const photoById = new Map<string, HTMLImageElement | null>()
  photoTargets.forEach((p, i) => photoById.set(p.id, photos[i]))

  const canvas = document.createElement('canvas')
  canvas.width = CANVAS_WIDTH
  canvas.height = canvasH
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context is unavailable.')

  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, CANVAS_WIDTH, canvasH)
  drawTopDotMatrixBand(ctx, HEADER_BAND_H)

  // Header
  ctx.save()
  ctx.fillStyle = COLORS.green
  ctx.font = `600 13px ${FONT_SANS}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  drawTrackedText(ctx, 'CREDITS', PAD_X, 74, 3.2, CONTENT_W)

  const headline = 'The people behind Fieldr'
  const size = fitSyneHeadlineSize(ctx, headline, CONTENT_W, 52, 34)
  ctx.fillStyle = COLORS.text
  ctx.font = `800 ${size}px ${FONT_SYNE}`
  ctx.fillText(truncateText(ctx, headline, CONTENT_W), PAD_X, 108)
  ctx.restore()

  let cursorY = HEADER_BAND_H + 36

  // Core team
  coreRows.forEach((row, rowIdx) => {
    const y = cursorY + rowIdx * (CORE_CARD_H + GAP)
    row.forEach((person, i) => {
      const x = cardX(i, row.length)
      const cx = x + CARD_W / 2

      ctx.save()
      roundedRectPath(ctx, x, y, CARD_W, CORE_CARD_H, 26)
      ctx.fillStyle = COLORS.surface
      ctx.fill()
      ctx.strokeStyle = COLORS.border
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.restore()

      drawCircularAvatarOrInitials(
        ctx,
        photoById.get(person.id) ?? null,
        person.name,
        cx,
        y + 30 + 52,
        104,
        COLORS.greenBorder
      )

      ctx.save()
      ctx.fillStyle = COLORS.text
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      const nameMaxW = CARD_W - 40
      let nameSize = 22
      while (nameSize > 15) {
        ctx.font = `700 ${nameSize}px ${FONT_SYNE}`
        if (ctx.measureText(person.name.trim()).width <= nameMaxW) break
        nameSize -= 1
      }
      ctx.font = `700 ${nameSize}px ${FONT_SYNE}`
      ctx.fillText(truncateText(ctx, person.name, nameMaxW), cx, y + 150)

      const role = person.role?.trim()
      if (role) {
        ctx.font = `500 14px ${FONT_SANS}`
        const label = truncateText(ctx, role, CARD_W - 64)
        const pillW = ctx.measureText(label).width + 28
        const pillH = 28
        const pillX = cx - pillW / 2
        const pillY = y + 188
        roundedRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2)
        ctx.fillStyle = 'rgba(40, 205, 150, 0.10)'
        ctx.fill()
        ctx.strokeStyle = COLORS.greenBorder
        ctx.lineWidth = 1
        ctx.stroke()
        ctx.fillStyle = COLORS.green
        ctx.textBaseline = 'middle'
        ctx.fillText(label, cx, pillY + pillH / 2 + 0.5)
      }
      ctx.restore()
    })
  })

  cursorY += coreBlockH + (coreBlockH > 0 ? 40 : 0)

  const drawList = (label: string, rows: CreditPerson[][], hiddenCount: number): void => {
    ctx.save()
    ctx.fillStyle = COLORS.muted
    ctx.font = `600 13px ${FONT_SANS}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    drawTrackedText(ctx, label, PAD_X, cursorY, 3.0)
    ctx.restore()
    cursorY += SECTION_LABEL_H

    rows.forEach((row, rowIdx) => {
      const y = cursorY + rowIdx * (LIST_CARD_H + LIST_GAP)
      row.forEach((person, i) => {
        const x = cardX(i, row.length)

        ctx.save()
        roundedRectPath(ctx, x, y, CARD_W, LIST_CARD_H, 20)
        ctx.fillStyle = COLORS.surface
        ctx.fill()
        ctx.strokeStyle = COLORS.border
        ctx.lineWidth = 1
        ctx.stroke()
        ctx.restore()

        const avatar = 46
        drawCircularAvatarOrInitials(
          ctx,
          photoById.get(person.id) ?? null,
          person.name,
          x + 18 + avatar / 2,
          y + LIST_CARD_H / 2,
          avatar,
          COLORS.innerBorder
        )

        const textX = x + 18 + avatar + 14
        const textW = CARD_W - (textX - x) - 14
        const role = person.role?.trim()

        ctx.save()
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = COLORS.text
        ctx.font = `700 16px ${FONT_SYNE}`
        ctx.fillText(
          truncateText(ctx, person.name, textW),
          textX,
          y + (role ? LIST_CARD_H / 2 - 11 : LIST_CARD_H / 2)
        )
        if (role) {
          ctx.fillStyle = COLORS.muted
          ctx.font = `400 13px ${FONT_SANS}`
          ctx.fillText(truncateText(ctx, role, textW), textX, y + LIST_CARD_H / 2 + 12)
        }
        ctx.restore()
      })
    })

    cursorY += rows.length * LIST_CARD_H + (rows.length - 1) * LIST_GAP

    if (hiddenCount > 0) {
      ctx.save()
      ctx.fillStyle = COLORS.mutedSubtle
      ctx.font = `500 14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillText(
        `+${hiddenCount} more ${hiddenCount === 1 ? 'person' : 'people'}`,
        PAD_X,
        cursorY + 18
      )
      ctx.restore()
    }
  }

  if (organizerRows.length > 0) {
    drawList('TOURNAMENT ORGANIZERS', organizerRows, 0)
    cursorY += 40
  }
  if (listRows.length > 0) {
    drawList('CONTRIBUTORS', listRows, hiddenContributors)
  }

  // Footer (same as the results card)
  const footerDividerY = canvasH - FOOTER_H
  const footerMidY = canvasH - 86

  ctx.save()
  ctx.beginPath()
  ctx.moveTo(PAD_X, footerDividerY)
  ctx.lineTo(PAD_X + CONTENT_W, footerDividerY)
  ctx.strokeStyle = COLORS.border
  ctx.lineWidth = 1
  ctx.stroke()

  const tileSize = 28
  drawFieldrTile(ctx, PAD_X, footerMidY - tileSize / 2, tileSize)

  ctx.fillStyle = COLORS.text
  ctx.font = `800 22px ${FONT_SYNE}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const brandX = PAD_X + tileSize + 12
  ctx.fillText('Fieldr', brandX, footerMidY + 1)
  const brandW = ctx.measureText('Fieldr').width

  const dotX = brandX + brandW + 16
  ctx.beginPath()
  ctx.arc(dotX, footerMidY, 2.5, 0, Math.PI * 2)
  ctx.fillStyle = COLORS.green
  ctx.fill()

  ctx.fillStyle = COLORS.muted
  ctx.font = `500 17px ${FONT_SANS}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  drawTrackedText(ctx, 'Draft. Bid. Win.', dotX + 16, footerMidY + 0.5, 0.6)
  ctx.restore()

  return canvas
}

export async function shareCreditsImage(
  options: ShareCreditsOptions
): Promise<ShareCreditsOutcome> {
  if (options.people.length === 0) return { outcome: 'empty' }

  const canvas = await renderCreditsCanvas(options)
  const blob = await canvasToPngBlob(canvas, 'Failed to export credits image.')
  return shareOrDownloadPng(blob, FILENAME, 'Fieldr Credits')
}
