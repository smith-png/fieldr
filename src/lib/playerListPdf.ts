import type { jsPDF } from 'jspdf'
import {
  PLAYER_LIST_PDF_COLUMNS,
  buildPlayerListPdfFilename,
  buildPlayerListPdfRows,
  computePlayerListStats,
  type PlayerListRow
} from './playerList'
import { formatPoints } from './utils'

export interface ExportPlayerListPdfOptions {
  rows: readonly PlayerListRow[]
  sport: string
  seasonName?: string
  exportDate?: Date
  skipSave?: boolean
}

export interface ExportPlayerListPdfResult {
  filename: string
  usedFallbackFont: boolean
}

const COLOR_BG: [number, number, number] = [244, 245, 241] // #F4F5F1
const COLOR_TEXT: [number, number, number] = [26, 26, 24] // #1A1A18
const COLOR_SECONDARY: [number, number, number] = [59, 59, 57] // #3B3B39
const COLOR_GREEN: [number, number, number] = [4, 117, 84] // #047554
const COLOR_HAIRLINE: [number, number, number] = [217, 218, 212] // #D9DAD4
const COLOR_CARD_BG: [number, number, number] = [255, 255, 255] // #FFFFFF
const COLOR_CARD_BORDER: [number, number, number] = [220, 220, 214] // #DCDCD6

const PT_TO_MM = 0.352778
const LINE_HAIRLINE = 0.5 * PT_TO_MM
const LINE_HEADER = 0.75 * PT_TO_MM
const LINE_CARD_TOP = 1.5 * PT_TO_MM

interface FontSpec {
  file: string
  family: string
  style: 'normal' | 'bold'
}

const PDF_FONTS: readonly FontSpec[] = [
  { file: 'Syne_600SemiBold.ttf', family: 'Syne', style: 'bold' },
  { file: 'Syne_500Medium.ttf', family: 'Syne', style: 'normal' },
  { file: 'DMSans_400Regular.ttf', family: 'DMSans', style: 'normal' },
  { file: 'DMSans_500Medium.ttf', family: 'DMSans', style: 'bold' },
  { file: 'DMMono_400Regular.ttf', family: 'DMMono', style: 'normal' }
]

let cachedFontData: Map<string, string> | null = null

export function resetPdfFontCache(): void {
  cachedFontData = null
}

function isValidFontBuffer(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 12) return false
  const view = new Uint8Array(buffer, 0, 4)
  // TrueType (00 01 00 00), OpenType CFF ('OTTO'), Apple TrueType ('true'), Collection ('ttcf')
  const isTtf = view[0] === 0x00 && view[1] === 0x01 && view[2] === 0x00 && view[3] === 0x00
  const tag = String.fromCharCode(view[0], view[1], view[2], view[3])
  return isTtf || tag === 'OTTO' || tag === 'true' || tag === 'ttcf'
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const chunkSize = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode(...slice)
  }
  return btoa(binary)
}

async function fetchPdfFonts(): Promise<Map<string, string>> {
  if (cachedFontData) return cachedFontData

  const entries = await Promise.all(
    PDF_FONTS.map(async (spec) => {
      const response = await fetch(`/fonts/${spec.file}`)
      if (!response.ok) {
        throw new Error(`Font fetch failed (${response.status}): ${spec.file}`)
      }
      const contentType = response.headers.get('content-type') ?? ''
      if (contentType.toLowerCase().includes('text/html')) {
        throw new Error(`Unexpected HTML response for font: ${spec.file}`)
      }
      const buffer = await response.arrayBuffer()
      if (!isValidFontBuffer(buffer)) {
        throw new Error(`Invalid font binary: ${spec.file}`)
      }
      return [spec.file, arrayBufferToBase64(buffer)] as const
    })
  )

  const map = new Map<string, string>(entries)
  cachedFontData = map
  return map
}

interface FontFamilies {
  heading: string
  body: string
  mono: string
}

async function registerPdfFonts(doc: jsPDF): Promise<{
  families: FontFamilies
  usedFallbackFont: boolean
}> {
  try {
    const fontMap = await fetchPdfFonts()
    for (const spec of PDF_FONTS) {
      const base64 = fontMap.get(spec.file)
      if (!base64) {
        throw new Error(`Missing font data: ${spec.file}`)
      }
      doc.addFileToVFS(spec.file, base64)
      doc.addFont(spec.file, spec.family, spec.style)
    }
    // Also map DMMono bold to the regular face so table header requests never drop to Helvetica
    doc.addFont('DMMono_400Regular.ttf', 'DMMono', 'bold')

    return {
      families: {
        heading: 'Syne',
        body: 'DMSans',
        mono: 'DMMono'
      },
      usedFallbackFont: false
    }
  } catch {
    return {
      families: {
        heading: 'helvetica',
        body: 'helvetica',
        mono: 'helvetica'
      },
      usedFallbackFont: true
    }
  }
}

function formatPdfDisplayDate(date: Date): string {
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  })
}

// Same futsal panel geometry as HeroBalls.tsx (40x40 viewBox)
const FUTSAL_BALL_PANELS =
  'M18.6 9.1L19.5 12.1L20.5 15.4L17.6 17.6L14.7 19.9L11.8 18.1L9.3 16.3L10.3 12.9L11.6 9.7L15.0 9.2ZM15.0 35.4L13.0 33.2L11.2 30.5L13.3 28.9L15.7 27.0L19.0 28.5L22.4 29.6L22.2 32.5L22.0 34.8L18.5 35.4ZM2.1 22.1L2.0 19.4L2.6 16.9L3.3 18.3L4.7 19.9L4.9 23.5L5.7 27.0L4.6 27.8L4.1 28.3L2.8 25.3ZM31.1 34.1L28.5 35.9L25.8 37.0L26.7 36.6L27.3 35.6L30.4 33.7L33.1 31.2L34.3 30.7L35.1 29.8L33.3 32.1ZM32.0 6.8L31.2 7.2L30.0 8.2L26.8 6.6L23.3 5.5L22.3 3.7L21.2 2.5L23.9 2.5L26.5 3.2L29.5 4.7ZM12.4 3.7L13.3 3.3L14.3 3.0L11.7 4.5L9.5 6.7L7.0 8.2L5.0 10.2L5.6 9.2L6.3 8.3L9.1 5.7ZM33.5 26.0L31.0 25.7L28.1 25.2L27.8 21.7L27.2 18.1L29.8 16.2L31.9 14.5L34.2 16.8L35.8 19.3L34.9 22.7ZM8.4 33.7L8.1 33.5L7.9 33.3L10.5 35.3L13.5 36.7L16.0 37.6L18.8 38.0L17.5 37.8L16.0 37.5L11.8 36.0ZM36.2 12.1L37.5 15.9L38.0 20.1L37.9 21.8L37.7 23.2L38.0 20.6L37.8 17.9L37.2 14.7L35.9 11.6L36.0 11.8Z'

const FUTSAL_BALL_SEAMS =
  'M14.7 19.9L15.1 23.5L15.7 27.0L13.3 28.9L11.2 30.5L8.2 29.0L5.7 27.0L4.9 23.5L4.7 19.9L6.7 18.1L9.3 16.3L11.8 18.1ZM14.7 19.9L15.1 23.5L15.7 27.0L19.0 28.5L22.4 29.6L25.3 27.6L28.1 25.2L27.8 21.7L27.2 18.1L23.9 16.7L20.5 15.4L17.6 17.6ZM9.3 16.3L6.7 18.1L4.7 19.9L3.3 18.3L2.6 16.9L3.4 13.4L5.0 10.2L7.0 8.2L9.5 6.7L10.4 7.9L11.6 9.7L10.3 12.9ZM18.6 9.1L21.0 7.1L23.3 5.5L22.3 3.7L21.2 2.5L17.7 2.4L14.3 3.0L11.7 4.5L9.5 6.7L10.4 7.9L11.6 9.7L15.0 9.2ZM18.6 9.1L21.0 7.1L23.3 5.5L26.8 6.6L30.0 8.2L31.2 11.1L31.9 14.5L29.8 16.2L27.2 18.1L23.9 16.7L20.5 15.4L19.5 12.1ZM11.2 30.5L8.2 29.0L5.7 27.0L4.6 27.8L4.1 28.3L5.8 31.0L7.9 33.3L10.5 35.3L13.5 36.7L14.1 36.4L15.0 35.4L13.0 33.2ZM22.0 34.8L24.7 35.6L27.3 35.6L30.4 33.7L33.1 31.2L33.5 28.8L33.5 26.0L31.0 25.7L28.1 25.2L25.3 27.6L22.4 29.6L22.2 32.5ZM22.0 34.8L24.7 35.6L27.3 35.6L26.7 36.6L25.8 37.0L22.4 37.8L18.8 38.0L16.0 37.6L13.5 36.7L14.1 36.4L15.0 35.4L18.5 35.4ZM2.1 22.1L2.1 21.5L2.0 20.8L2.3 16.8L3.5 12.7L4.9 10.2L6.3 8.3L5.6 9.2L5.0 10.2L3.4 13.4L2.6 16.9L2.0 19.4ZM2.1 22.1L2.1 21.5L2.0 20.8L2.4 23.9L3.7 27.6L5.9 31.2L8.4 33.7L8.1 33.5L7.9 33.3L5.8 31.0L4.1 28.3L2.8 25.3ZM33.1 31.2L33.5 28.8L33.5 26.0L34.9 22.7L35.8 19.3L37.2 18.6L37.8 17.9L38.0 20.6L37.7 23.2L36.7 26.7L35.1 29.8L34.3 30.7ZM21.2 2.5L17.7 2.4L14.3 3.0L13.3 3.3L12.4 3.7L14.8 2.8L17.6 2.2L21.8 2.1L25.5 2.9L26.1 3.0L26.5 3.2L23.9 2.5ZM30.0 8.2L31.2 11.1L31.9 14.5L34.2 16.8L35.8 19.3L37.2 18.6L37.8 17.9L37.2 14.7L35.9 11.6L34.2 9.0L32.0 6.8L31.2 7.2ZM26.5 3.2L26.1 3.0L25.5 2.9L28.5 4.1L31.6 6.2L34.3 9.1L36.2 12.1L36.0 11.8L35.9 11.6L34.2 9.0L32.0 6.8L29.5 4.7Z'

function drawPolygonPath(
  doc: jsPDF,
  pathData: string,
  originX: number,
  originY: number,
  scale: number,
  style: 'F' | 'S'
): void {
  const subpaths = pathData.split('Z')
  for (const sub of subpaths) {
    const trimmed = sub.trim()
    if (!trimmed) continue
    const nums = trimmed.match(/-?\d+(?:\.\d+)?/g)
    if (!nums || nums.length < 4) continue
    const points: Array<[number, number]> = []
    for (let i = 0; i + 1 < nums.length; i += 2) {
      points.push([
        originX + Number(nums[i]) * scale,
        originY + Number(nums[i + 1]) * scale
      ])
    }
    if (points.length < 2) continue
    const segments: number[][] = []
    for (let i = 1; i < points.length; i++) {
      segments.push([points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]])
    }
    doc.lines(segments, points[0][0], points[0][1], [1, 1], style, true)
  }
}

function drawQuadCurve(
  doc: jsPDF,
  x0: number,
  y0: number,
  qx: number,
  qy: number,
  x1: number,
  y1: number
): void {
  const c1x = x0 + (2 / 3) * (qx - x0)
  const c1y = y0 + (2 / 3) * (qy - y0)
  const c2x = x1 + (2 / 3) * (qx - x1)
  const c2y = y1 + (2 / 3) * (qy - y1)
  doc.lines(
    [[c1x - x0, c1y - y0, c2x - x0, c2y - y0, x1 - x0, y1 - y0]],
    x0,
    y0,
    [1, 1],
    'S',
    false
  )
}

function drawSportBallIcon(doc: jsPDF, sport: string, cx: number, cy: number, radius: number): void {
  const slug = sport.trim().toLowerCase()
  const originX = cx - radius
  const originY = cy - radius
  const scale = (radius * 2) / 40
  const mapX = (x: number) => originX + x * scale
  const mapY = (y: number) => originY + y * scale

  if (slug.includes('futsal') || slug.includes('football')) {
    doc.setFillColor(...COLOR_BG)
    doc.setDrawColor(...COLOR_GREEN)
    doc.setLineWidth(0.28)
    doc.circle(cx, cy, 18 * scale, 'F')

    doc.setFillColor(...COLOR_GREEN)
    drawPolygonPath(doc, FUTSAL_BALL_PANELS, originX, originY, scale, 'F')

    doc.setDrawColor(...COLOR_GREEN)
    doc.setLineWidth(0.16)
    drawPolygonPath(doc, FUTSAL_BALL_SEAMS, originX, originY, scale, 'S')

    doc.setDrawColor(...COLOR_GREEN)
    doc.setLineWidth(0.28)
    doc.circle(cx, cy, 17.6 * scale, 'S')
    return
  }

  if (slug.includes('cricket')) {
    doc.setFillColor(...COLOR_GREEN)
    doc.circle(cx, cy, 18 * scale, 'F')

    doc.setDrawColor(...COLOR_BG)
    doc.setLineWidth(0.25)
    doc.setLineDashPattern([0.55, 0.45], 0)
    drawQuadCurve(doc, mapX(8), mapY(11), mapX(20), mapY(20), mapX(8), mapY(29))
    drawQuadCurve(doc, mapX(32), mapY(11), mapX(20), mapY(20), mapX(32), mapY(29))
    doc.setLineDashPattern([], 0)
    return
  }

  if (slug.includes('volley')) {
    doc.setFillColor(...COLOR_BG)
    doc.setDrawColor(...COLOR_GREEN)
    doc.setLineWidth(0.28)
    doc.circle(cx, cy, 17.5 * scale, 'FD')

    doc.setLineWidth(0.24)
    drawQuadCurve(doc, mapX(3.5), mapY(17), mapX(20), mapY(8), mapX(36.5), mapY(14))
    drawQuadCurve(doc, mapX(4.5), mapY(27), mapX(20), mapY(20), mapX(35.5), mapY(28))
    drawQuadCurve(doc, mapX(20), mapY(3), mapX(12), mapY(20), mapX(22), mapY(37))
    return
  }

  // Default fallback: small green circle outline
  doc.setDrawColor(...COLOR_GREEN)
  doc.setLineWidth(0.32)
  doc.circle(cx, cy, radius * 0.88, 'S')
}

function paintPageBackground(doc: jsPDF, pageWidth: number, pageHeight: number): void {
  doc.setFillColor(...COLOR_BG)
  doc.rect(0, 0, pageWidth, pageHeight, 'F')
}

function drawRunningHeader(
  doc: jsPDF,
  families: FontFamilies,
  sport: string,
  marginX: number,
  pageWidth: number
): void {
  doc.setFont(families.mono, 'normal')
  doc.setFontSize(7.5)
  doc.setTextColor(...COLOR_SECONDARY)
  doc.setCharSpace(1.3)
  doc.text('PLAYER LIST', marginX, 13.8)
  doc.setCharSpace(0)

  const iconRadius = 2.7
  drawSportBallIcon(doc, sport, pageWidth - marginX - iconRadius, 12.6, iconRadius)

  doc.setDrawColor(...COLOR_HAIRLINE)
  doc.setLineWidth(LINE_HAIRLINE)
  doc.line(marginX, 17.5, pageWidth - marginX, 17.5)
}

function drawPageFooter(
  doc: jsPDF,
  families: FontFamilies,
  marginX: number,
  pageWidth: number,
  pageHeight: number,
  pageNumber: number,
  totalPages: number
): void {
  const footerRuleY = pageHeight - 13.5
  const footerTextY = pageHeight - 8.5

  doc.setDrawColor(...COLOR_HAIRLINE)
  doc.setLineWidth(LINE_HAIRLINE)
  doc.line(marginX, footerRuleY, pageWidth - marginX, footerRuleY)

  doc.setFont(families.body, 'normal')
  doc.setFontSize(8)
  doc.setTextColor(...COLOR_SECONDARY)
  doc.setCharSpace(0)
  doc.text('Fieldr - DRGMC Amravati', marginX, footerTextY)
  doc.text(`Page ${pageNumber} of ${totalPages}`, pageWidth - marginX, footerTextY, {
    align: 'right'
  })
}

export async function exportPlayerListPdf(
  options: ExportPlayerListPdfOptions
): Promise<ExportPlayerListPdfResult> {
  const { rows, sport, seasonName, exportDate = new Date(), skipSave = false } = options

  // Dynamically loaded only when Export PDF is triggered
  const [{ jsPDF: JsPDFCtor }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable')
  ])

  const doc = new JsPDFCtor({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  })

  const { families, usedFallbackFont } = await registerPdfFonts(doc)

  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const marginX = 14
  const contentWidth = pageWidth - marginX * 2

  // Paint page 1 background before drawing any content
  paintPageBackground(doc, pageWidth, pageHeight)

  // Page 1 title & subtitle below the top running hairline (y = 17.5)
  const cleanSport = sport.trim() || 'Sport'
  const resolvedSeason =
    seasonName?.trim() || rows.find((r) => r.season_name.trim())?.season_name.trim() || ''
  const formattedDate = formatPdfDisplayDate(exportDate)
  const subtitle = resolvedSeason
    ? `${resolvedSeason} - exported ${formattedDate}`
    : `Exported ${formattedDate}`

  doc.setFont(families.heading, 'bold')
  doc.setFontSize(22)
  doc.setTextColor(...COLOR_TEXT)
  doc.setCharSpace(0)
  doc.text(`${cleanSport} Player List`, marginX, 29)

  doc.setFont(families.body, 'normal')
  doc.setFontSize(9.5)
  doc.setTextColor(...COLOR_SECONDARY)
  doc.text(subtitle, marginX, 35.5)

  // Page 1 stat cards row
  const stats = computePlayerListStats(rows)
  const statCards: Array<{ caption: string; value: string }> = [
    { caption: 'PLAYERS', value: String(stats.total) },
    { caption: 'AVAILABLE', value: String(stats.available) },
    { caption: 'SOLD', value: String(stats.sold) }
  ]
  if (stats.showTotalSpent) {
    statCards.push({ caption: 'TOTAL SPENT', value: formatPoints(stats.totalSpent) })
  }

  const cardsTop = 41
  const cardHeight = 19
  const cardGap = 3.5
  const cardWidth = (contentWidth - cardGap * (statCards.length - 1)) / statCards.length

  statCards.forEach((card, idx) => {
    const x = marginX + idx * (cardWidth + cardGap)

    // White card with 0.5pt border #DCDCD6
    doc.setFillColor(...COLOR_CARD_BG)
    doc.setDrawColor(...COLOR_CARD_BORDER)
    doc.setLineWidth(LINE_HAIRLINE)
    doc.rect(x, cardsTop, cardWidth, cardHeight, 'FD')

    // 1.5pt #1A1A18 rule along the top edge
    doc.setDrawColor(...COLOR_TEXT)
    doc.setLineWidth(LINE_CARD_TOP)
    doc.line(x, cardsTop + LINE_CARD_TOP / 2, x + cardWidth, cardsTop + LINE_CARD_TOP / 2)

    // Syne SemiBold number
    doc.setFont(families.heading, 'bold')
    doc.setFontSize(14.5)
    doc.setTextColor(...COLOR_TEXT)
    doc.setCharSpace(0)
    doc.text(card.value, x + 3.5, cardsTop + 10.2)

    // DM Mono uppercase letter-spaced caption
    doc.setFont(families.mono, 'normal')
    doc.setFontSize(6.5)
    doc.setTextColor(...COLOR_SECONDARY)
    doc.setCharSpace(0.85)
    doc.text(card.caption, x + 3.5, cardsTop + 15.6)
    doc.setCharSpace(0)
  })

  const tableRows = buildPlayerListPdfRows(rows)

  autoTable(doc, {
    head: [[...PLAYER_LIST_PDF_COLUMNS]],
    body: tableRows,
    startY: cardsTop + cardHeight + 7,
    margin: { top: 22, right: marginX, bottom: 18, left: marginX },
    showHead: 'everyPage',
    theme: 'plain',
    styles: {
      font: families.body,
      fontStyle: 'normal',
      fontSize: 9,
      textColor: COLOR_TEXT,
      fillColor: false,
      minCellHeight: 7,
      cellPadding: { top: 2, right: 2.5, bottom: 2, left: 2.5 },
      overflow: 'linebreak',
      valign: 'middle',
      lineColor: COLOR_HAIRLINE,
      lineWidth: { bottom: LINE_HAIRLINE }
    },
    headStyles: {
      font: families.mono,
      fontStyle: 'normal',
      fontSize: 7,
      textColor: COLOR_SECONDARY,
      fillColor: COLOR_BG,
      minCellHeight: 6.5,
      cellPadding: { top: 2, right: 2.5, bottom: 2.2, left: 2.5 },
      lineColor: COLOR_TEXT,
      lineWidth: { bottom: LINE_HEADER }
    },
    columnStyles: {
      0: {
        cellWidth: 24,
        halign: 'left',
        font: families.mono,
        fontStyle: 'normal',
        fontSize: 8.5,
        textColor: COLOR_GREEN
      },
      1: {
        cellWidth: 28,
        halign: 'left',
        font: families.body,
        fontStyle: 'normal',
        fontSize: 8.5,
        textColor: COLOR_SECONDARY
      },
      2: {
        cellWidth: 72,
        halign: 'left',
        font: families.body,
        fontStyle: 'normal',
        fontSize: 9,
        textColor: COLOR_TEXT
      },
      3: {
        cellWidth: 30,
        halign: 'left',
        font: families.mono,
        fontStyle: 'normal',
        fontSize: 7.5,
        textColor: COLOR_SECONDARY
      },
      4: {
        cellWidth: 28,
        halign: 'right',
        font: families.body,
        fontStyle: 'bold',
        fontSize: 9,
        textColor: COLOR_TEXT
      }
    },
    willDrawPage(hookData) {
      if (hookData.pageNumber > 1) {
        paintPageBackground(doc, pageWidth, pageHeight)
      }
    },
    didParseCell(hookData) {
      if (hookData.section === 'head') {
        hookData.cell.styles.font = families.mono
        hookData.cell.styles.fontStyle = 'normal'
        hookData.cell.styles.fontSize = 7
        hookData.cell.styles.textColor = COLOR_SECONDARY
        if (hookData.column.index === 4) {
          hookData.cell.styles.halign = 'right'
        }
      }
      if (hookData.section === 'body' && hookData.column.index === 4) {
        const sourceRow = rows[hookData.row.index]
        if (!sourceRow || sourceRow.bid_price === null) {
          hookData.cell.styles.fontStyle = 'normal'
          hookData.cell.styles.textColor = COLOR_SECONDARY
        }
      }
    },
    willDrawCell(hookData) {
      if (hookData.section === 'head') {
        doc.setCharSpace(0.65)
      } else {
        doc.setCharSpace(0)
      }
    },
    didDrawCell() {
      doc.setCharSpace(0)
    }
  })

  // Draw running header and footer on every page with accurate Page X of Y
  const totalPages = doc.getNumberOfPages()
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page)
    drawRunningHeader(doc, families, cleanSport, marginX, pageWidth)
    drawPageFooter(doc, families, marginX, pageWidth, pageHeight, page, totalPages)
  }

  const filename = buildPlayerListPdfFilename(cleanSport, exportDate)
  if (!skipSave) {
    doc.save(filename)
  }
  return { filename, usedFallbackFont }
}
