import { formatPlayingRoles, formatPoints, getInitials } from './utils'
import {
  SHARE_FONT_MONO as FONT_MONO,
  SHARE_FONT_SANS as FONT_SANS,
  SHARE_FONT_SYNE as FONT_SYNE,
  canvasToPngBlob,
  drawFieldrTile,
  drawTrackedText,
  loadImageAnonymous,
  resolveShareColor,
  roundedRectPath,
  shareOrDownloadPng,
  truncateText,
  waitForShareFonts
} from './shareCanvasUtils'

interface ShareResultsTopBuy {
  name: string
  role: string
  role2?: string | null
  sport: string
  teamName: string | null
  teamColor: string | null
  price: number
  photoUrl?: string | null
}

interface ShareResultsTeamSpend {
  teamName: string
  teamColor: string | null
  totalSpend: number
  playerCount: number
}

export interface ShareResultsOptions {
  seasonName?: string | null
  totalSpent: number
  soldCount: number
  unsoldCount: number
  remainingCount: number
  averagePrice: number
  topBuys: ShareResultsTopBuy[]
  teamSpends: ShareResultsTeamSpend[]
}

export interface ShareResultsOutcome {
  outcome: 'shared' | 'downloaded' | 'cancelled' | 'empty'
  filename?: string
}

const CANVAS_WIDTH = 1080
const CANVAS_HEIGHT = 1350
const PAD_X = 76
const CONTENT_W = CANVAS_WIDTH - PAD_X * 2
const MAX_TEAMS_SHOWN = 6

export const COLORS = {
  bg: '#0B0D0B',
  surface: '#121513',
  surfaceFeatured: '#151B17',
  surface2: '#1C221E',
  text: '#F0F2EE',
  muted: '#9AA39C',
  mutedSubtle: '#737D76',
  border: 'rgba(240, 242, 238, 0.10)',
  innerBorder: 'rgba(240, 242, 238, 0.12)',
  green: '#28CD96',
  greenBorder: 'rgba(40, 205, 150, 0.28)',
  greenHairline: 'rgba(40, 205, 150, 0.18)',
  accentBright: '#047554',
  // Amber strictly reserved for point values only
  points: '#D49617'
} as const

function resolveColor(color?: string | null, fallback: string = COLORS.green): string {
  return resolveShareColor(color, fallback)
}

function buildFilename(seasonName?: string | null): string {
  const slug = (seasonName || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
  return `fieldr-${slug || 'auction'}-results.png`
}

async function waitForFonts(): Promise<void> {
  await waitForShareFonts([
    '800 54px "Syne"',
    '700 24px "Syne"',
    '400 18px "DM Sans"',
    '500 16px "DM Sans"',
    '600 16px "DM Sans"'
  ])
}

export function drawTopDotMatrixBand(ctx: CanvasRenderingContext2D, bandHeight: number): void {
  const spacing = 18
  const radius = 1.9
  const startY = 14
  const startX = 14

  ctx.save()
  for (let y = startY; y < bandHeight; y += spacing) {
    const t = Math.max(0, Math.min(1, y / bandHeight))
    const alpha = 0.14 * (1 - t * 0.85)
    ctx.fillStyle = `rgba(40, 205, 150, ${alpha.toFixed(3)})`
    for (let x = startX; x < CANVAS_WIDTH; x += spacing) {
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Subtle horizontal rule separating header band from body
  ctx.beginPath()
  ctx.moveTo(PAD_X, bandHeight)
  ctx.lineTo(PAD_X + CONTENT_W, bandHeight)
  ctx.strokeStyle = COLORS.greenHairline
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.restore()
}

export function drawCircularAvatarOrInitials(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  name: string,
  cx: number,
  cy: number,
  diameter: number,
  ringColor: string
): void {
  const radius = diameter / 2
  const x = cx - radius
  const y = cy - radius

  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.clip()

  ctx.fillStyle = COLORS.surface2
  ctx.fillRect(x, y, diameter, diameter)

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const imgRatio = img.naturalWidth / img.naturalHeight
    let sx = 0
    let sy = 0
    let sw = img.naturalWidth
    let sh = img.naturalHeight

    if (imgRatio > 1) {
      sw = img.naturalHeight
      sx = (img.naturalWidth - sw) / 2
    } else {
      sh = img.naturalWidth
      sy = (img.naturalHeight - sh) * 0.18
    }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, diameter, diameter)
  } else {
    const initials = getInitials(name) || '?'
    ctx.fillStyle = COLORS.muted
    ctx.font = `700 ${Math.round(diameter * 0.34)}px ${FONT_SYNE}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(initials, cx, cy + 1)
  }
  ctx.restore()

  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, radius - 0.5, 0, Math.PI * 2)
  ctx.strokeStyle = ringColor
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.restore()
}

export function fitSyneHeadlineSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxSize: number,
  minSize: number
): number {
  for (let size = maxSize; size >= minSize; size -= 2) {
    ctx.font = `800 ${size}px ${FONT_SYNE}`
    if (ctx.measureText(text).width <= maxWidth) {
      return size
    }
  }
  return minSize
}

async function renderResultsCanvas(
  options: ShareResultsOptions
): Promise<HTMLCanvasElement> {
  await waitForFonts()

  const topBuys = options.topBuys.slice(0, 3)
  const loadedPhotos = await Promise.all(
    topBuys.map((buy) => loadImageAnonymous(buy.photoUrl))
  )

  const canvas = document.createElement('canvas')
  canvas.width = CANVAS_WIDTH
  canvas.height = CANVAS_HEIGHT

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.')
  }

  // 1. Near-black Fieldr background
  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)

  // 2. Subtle green dot-matrix texture band across top
  const headerBandH = 204
  drawTopDotMatrixBand(ctx, headerBandH)

  // 3. Header typography over the dot-matrix band (margin >= 72px)
  const seasonLabel = options.seasonName?.trim()
  const headlineText = seasonLabel || 'Auction Results'
  const eyebrowText = seasonLabel ? 'AUCTION RESULTS' : 'LIVE AUCTION SUMMARY'

  ctx.save()
  ctx.fillStyle = COLORS.green
  ctx.font = `600 13px ${FONT_SANS}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  drawTrackedText(ctx, eyebrowText, PAD_X, 74, 3.2, CONTENT_W)

  const headlineSize = fitSyneHeadlineSize(ctx, headlineText, CONTENT_W, 52, 36)
  ctx.fillStyle = COLORS.text
  ctx.font = `800 ${headlineSize}px ${FONT_SYNE}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText(truncateText(ctx, headlineText, CONTENT_W), PAD_X, 108)
  ctx.restore()

  // 4. Level 1 Hero: TOTAL POINTS SPENT (largest visual element)
  let cursorY = headerBandH + 28
  const heroH = 136

  ctx.save()
  roundedRectPath(ctx, PAD_X, cursorY, CONTENT_W, heroH, 24)
  ctx.fillStyle = COLORS.surface
  ctx.fill()
  ctx.strokeStyle = COLORS.greenBorder
  ctx.lineWidth = 1.25
  ctx.stroke()

  ctx.fillStyle = COLORS.muted
  ctx.font = `600 13px ${FONT_SANS}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  drawTrackedText(ctx, 'TOTAL POINTS SPENT', PAD_X + 32, cursorY + 26, 2.8, CONTENT_W - 64)

  const totalSpentStr = formatPoints(options.totalSpent)
  let heroFontSize = 64
  while (heroFontSize > 42) {
    ctx.font = `700 ${heroFontSize}px ${FONT_MONO}`
    if (ctx.measureText(`${totalSpentStr} PTS`).width <= CONTENT_W - 64) break
    heroFontSize -= 4
  }

  ctx.fillStyle = COLORS.points
  ctx.font = `700 ${heroFontSize}px ${FONT_MONO}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'bottom'
  ctx.fillText(totalSpentStr, PAD_X + 32, cursorY + heroH - 22)

  const spentWidth = ctx.measureText(totalSpentStr).width
  ctx.fillStyle = COLORS.mutedSubtle
  ctx.font = `600 22px ${FONT_MONO}`
  ctx.fillText('PTS', PAD_X + 32 + spentWidth + 14, cursorY + heroH - 28)
  ctx.restore()

  cursorY += heroH + 24

  // 5. Level 2: Single row of 3 stat tiles (Sold, Avg price, Decided x / y)
  const tileGap = 20
  const tileCount = 3
  const tileW = (CONTENT_W - tileGap * (tileCount - 1)) / tileCount
  const tileH = 100

  const decidedCount = options.soldCount + options.unsoldCount
  const totalPool = decidedCount + options.remainingCount

  const summaryTiles: Array<{ label: string; value: string; color: string }> = [
    {
      label: 'SOLD',
      value: String(options.soldCount),
      color: COLORS.green
    },
    {
      label: 'AVG PRICE',
      value: formatPoints(Math.round(options.averagePrice)),
      color: COLORS.points
    },
    {
      label: 'DECIDED',
      value: `${decidedCount} / ${totalPool}`,
      color: COLORS.text
    }
  ]

  summaryTiles.forEach((tile, idx) => {
    const tx = PAD_X + idx * (tileW + tileGap)
    ctx.save()
    roundedRectPath(ctx, tx, cursorY, tileW, tileH, 20)
    ctx.fillStyle = COLORS.surface
    ctx.fill()
    ctx.strokeStyle = COLORS.border
    ctx.lineWidth = 1
    ctx.stroke()

    ctx.fillStyle = COLORS.mutedSubtle
    ctx.font = `600 12px ${FONT_SANS}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    drawTrackedText(ctx, tile.label, tx + 24, cursorY + 20, 2.4, tileW - 48)

    ctx.fillStyle = tile.color
    ctx.font = `700 32px ${FONT_MONO}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'bottom'
    ctx.fillText(truncateText(ctx, tile.value, tileW - 48), tx + 24, cursorY + tileH - 18)
    ctx.restore()
  })

  cursorY += tileH + 34

  // 6. Level 3A: Top 3 Buys (Rank 01 visually stronger than 02 & 03)
  if (topBuys.length > 0) {
    ctx.save()
    ctx.fillStyle = COLORS.muted
    ctx.font = `600 13px ${FONT_SANS}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    drawTrackedText(ctx, 'TOP BUYS', PAD_X, cursorY, 3.0)
    ctx.restore()
    cursorY += 28

    const buyGap = 14
    topBuys.forEach((buy, idx) => {
      const isFirst = idx === 0
      const rowH = isFirst ? 100 : 84
      const rowY = cursorY
      const teamColor = resolveColor(buy.teamColor, COLORS.green)

      ctx.save()
      roundedRectPath(ctx, PAD_X, rowY, CONTENT_W, rowH, 22)
      ctx.fillStyle = isFirst ? COLORS.surfaceFeatured : COLORS.surface
      ctx.fill()
      ctx.strokeStyle = isFirst ? COLORS.greenBorder : COLORS.border
      ctx.lineWidth = isFirst ? 1.5 : 1
      ctx.stroke()

      // Rank number
      ctx.fillStyle = isFirst ? COLORS.green : COLORS.mutedSubtle
      ctx.font = `700 ${isFirst ? 20 : 17}px ${FONT_MONO}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(`0${idx + 1}`, PAD_X + 34, rowY + rowH / 2)

      // Circular avatar with initials fallback
      const avatarSize = isFirst ? 66 : 54
      const avatarCenterX = PAD_X + 68 + avatarSize / 2
      const avatarCenterY = rowY + rowH / 2
      drawCircularAvatarOrInitials(
        ctx,
        loadedPhotos[idx],
        buy.name,
        avatarCenterX,
        avatarCenterY,
        avatarSize,
        isFirst ? COLORS.greenBorder : COLORS.innerBorder
      )

      // Right-aligned price (amber)
      const priceText = `${formatPoints(buy.price)} PTS`
      ctx.font = `700 ${isFirst ? 26 : 22}px ${FONT_MONO}`
      const priceW = ctx.measureText(priceText).width
      ctx.fillStyle = COLORS.points
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(priceText, PAD_X + CONTENT_W - 26, rowY + rowH / 2)

      // Name + team pill + role
      const textX = PAD_X + 68 + avatarSize + 20
      const maxTextW = Math.max(140, PAD_X + CONTENT_W - 26 - priceW - 24 - textX)

      ctx.fillStyle = COLORS.text
      ctx.font = `${isFirst ? 800 : 700} ${isFirst ? 24 : 20}px ${FONT_SYNE}`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      const nameY = isFirst ? rowY + 20 : rowY + 15
      ctx.fillText(truncateText(ctx, buy.name, maxTextW), textX, nameY)

      // Metadata row: team pill + muted role
      const metaY = isFirst ? rowY + 56 : rowY + 46
      let metaX = textX

      if (buy.teamName) {
        ctx.font = `500 14px ${FONT_SANS}`
        const pillMaxTextW = Math.max(60, maxTextW * 0.52)
        const teamLabel = truncateText(ctx, buy.teamName, pillMaxTextW)
        const teamTextW = ctx.measureText(teamLabel).width
        const pillH = 26
        const pillW = 12 + 8 + 8 + teamTextW + 12

        roundedRectPath(ctx, metaX, metaY, pillW, pillH, 13)
        ctx.fillStyle = COLORS.surface2
        ctx.fill()
        ctx.strokeStyle = COLORS.innerBorder
        ctx.lineWidth = 1
        ctx.stroke()

        ctx.beginPath()
        ctx.arc(metaX + 14, metaY + pillH / 2, 4.5, 0, Math.PI * 2)
        ctx.fillStyle = teamColor
        ctx.fill()

        ctx.fillStyle = COLORS.text
        ctx.font = `500 14px ${FONT_SANS}`
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(teamLabel, metaX + 25, metaY + pillH / 2 + 0.5)

        metaX += pillW + 12
      }

      const roleText = [formatPlayingRoles(buy.role, buy.role2), buy.sport]
        .filter(Boolean)
        .join(' · ')
      if (roleText && metaX < textX + maxTextW) {
        ctx.fillStyle = COLORS.muted
        ctx.font = `400 14px ${FONT_SANS}`
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(
          truncateText(ctx, roleText, textX + maxTextW - metaX),
          metaX,
          metaY + 13
        )
      }

      ctx.restore()
      cursorY += rowH + (idx < topBuys.length - 1 ? buyGap : 0)
    })

    cursorY += 32
  }

  // 7. Footer geometry (bottom margin >= 72px)
  const footerDividerY = CANVAS_HEIGHT - 122
  const footerMidY = CANVAS_HEIGHT - 86

  // 8. Level 3B: Spend per team (max 6 teams, aligned grid, thicker rounded bars)
  const availableForTeams = footerDividerY - 26 - cursorY
  if (options.teamSpends.length > 0 && availableForTeams >= 110) {
    ctx.save()
    ctx.fillStyle = COLORS.muted
    ctx.font = `600 13px ${FONT_SANS}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    drawTrackedText(ctx, 'SPEND PER TEAM', PAD_X, cursorY, 3.0)
    ctx.restore()

    const panelY = cursorY + 26
    const maxPanelH = footerDividerY - 26 - panelY

    const shownTeams = options.teamSpends.slice(0, MAX_TEAMS_SHOWN)
    const hiddenTeamsCount = Math.max(0, options.teamSpends.length - shownTeams.length)
    const maxSpend = Math.max(1, ...shownTeams.map((t) => t.totalSpend))

    const innerPadX = 28
    const innerPadY = 22
    const rowH = shownTeams.length <= 4 ? 40 : 35
    const extraLineH = hiddenTeamsCount > 0 ? 28 : 0
    const naturalPanelH = innerPadY * 2 + shownTeams.length * rowH + extraLineH
    const panelH = Math.min(maxPanelH, Math.max(92, naturalPanelH))

    ctx.save()
    roundedRectPath(ctx, PAD_X, panelY, CONTENT_W, panelH, 24)
    ctx.fillStyle = COLORS.surface
    ctx.fill()
    ctx.strokeStyle = COLORS.border
    ctx.lineWidth = 1
    ctx.stroke()

    const innerLeft = PAD_X + innerPadX
    const innerRight = PAD_X + CONTENT_W - innerPadX
    const innerW = CONTENT_W - innerPadX * 2

    // Aligned 3-column grid: Name (left) | Rounded Bar (middle) | Total Spend (right)
    const nameColW = 264
    const spendColW = 166
    const colGap = 20
    const barX = innerLeft + nameColW + colGap
    const barTrackW = Math.max(120, innerW - nameColW - spendColW - colGap * 2)
    const barH = 14

    const usableRowsH = panelH - innerPadY * 2 - extraLineH
    const slotH = usableRowsH / shownTeams.length

    shownTeams.forEach((team, idx) => {
      const teamColor = resolveColor(team.teamColor, COLORS.green)
      const rowMidY = panelY + innerPadY + idx * slotH + slotH / 2

      // Left column: colour dot + truncated team name
      ctx.beginPath()
      ctx.arc(innerLeft + 5, rowMidY, 5, 0, Math.PI * 2)
      ctx.fillStyle = teamColor
      ctx.fill()

      ctx.fillStyle = COLORS.text
      ctx.font = `600 16px ${FONT_SANS}`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(truncateText(ctx, team.teamName, nameColW - 18), innerLeft + 18, rowMidY + 0.5)

      // Middle column: thick rounded bar track + fill in team colour
      const barY = rowMidY - barH / 2
      roundedRectPath(ctx, barX, barY, barTrackW, barH, barH / 2)
      ctx.fillStyle = COLORS.surface2
      ctx.fill()

      const fillW = Math.max(barH, Math.round((team.totalSpend / maxSpend) * barTrackW))
      roundedRectPath(ctx, barX, barY, fillW, barH, barH / 2)
      ctx.fillStyle = teamColor
      ctx.fill()

      // Right column: right-aligned amber total
      const spendLabel = `${formatPoints(team.totalSpend)} PTS`
      ctx.fillStyle = COLORS.points
      ctx.font = `600 16px ${FONT_MONO}`
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(truncateText(ctx, spendLabel, spendColW), innerRight, rowMidY + 0.5)
    })

    if (hiddenTeamsCount > 0) {
      const moreY = panelY + panelH - innerPadY + 2
      ctx.fillStyle = COLORS.mutedSubtle
      ctx.font = `500 14px ${FONT_MONO}`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'bottom'
      ctx.fillText(
        `+${hiddenTeamsCount} more ${hiddenTeamsCount === 1 ? 'team' : 'teams'}`,
        innerLeft,
        moreY
      )
    }

    ctx.restore()
  }

  // 9. Footer: F tile, "Fieldr", "Draft. Bid. Win." on one line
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

export async function shareResultsImage(
  options: ShareResultsOptions
): Promise<ShareResultsOutcome> {
  if (options.soldCount <= 0) {
    return { outcome: 'empty' }
  }

  const canvas = await renderResultsCanvas(options)
  const blob = await canvasToPngBlob(canvas, 'Failed to export results image.')
  const filename = buildFilename(options.seasonName)
  const title = options.seasonName
    ? `${options.seasonName} Auction Results`
    : 'Fieldr Auction Results'

  return shareOrDownloadPng(blob, filename, title)
}
