import {
  PLAYER_LIST_PDF_COLUMNS,
  buildPlayerListPdfFilename,
  buildPlayerListPdfRows,
  type PlayerListRow
} from './playerList'

export interface ExportPlayerListPdfOptions {
  rows: readonly PlayerListRow[]
  sport: string
  seasonName?: string
  exportDate?: Date
}

const COLOR_TEXT: [number, number, number] = [24, 24, 27]
const COLOR_MUTED: [number, number, number] = [82, 82, 91]
const COLOR_SAGE: [number, number, number] = [57, 95, 61]
const COLOR_SAGE_DEEP: [number, number, number] = [4, 117, 84]
const COLOR_AMBER: [number, number, number] = [200, 139, 15]
const COLOR_HEADER_BG: [number, number, number] = [243, 247, 244]
const COLOR_ZEBRA_BG: [number, number, number] = [246, 250, 247]
const COLOR_RULE: [number, number, number] = [212, 224, 215]
const COLOR_WHITE: [number, number, number] = [255, 255, 255]

function formatPdfDisplayDate(date: Date): string {
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  })
}

export async function exportPlayerListPdf(
  options: ExportPlayerListPdfOptions
): Promise<string> {
  const { rows, sport, seasonName, exportDate = new Date() } = options

  // Dynamically loaded only when Export PDF is triggered
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable')
  ])

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  })

  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const marginX = 14
  const contentWidth = pageWidth - marginX * 2

  const resolvedSeason =
    seasonName?.trim() || rows.find((r) => r.season_name.trim())?.season_name.trim() || ''
  const subtitle = resolvedSeason ? `${sport} - ${resolvedSeason}` : sport
  const dateLabel = `Exported ${formatPdfDisplayDate(exportDate)}`

  // Page 1 header card (rounded light sage block with thin sage border)
  const headerTop = 12
  const headerHeight = 28
  doc.setFillColor(...COLOR_HEADER_BG)
  doc.setDrawColor(...COLOR_RULE)
  doc.setLineWidth(0.35)
  doc.roundedRect(marginX, headerTop, contentWidth, headerHeight, 3.5, 3.5, 'FD')

  // Vector Fieldr tile (rounded square, deep sage fill, white bold F)
  const tileX = marginX + 5
  const tileY = headerTop + 5
  const tileSize = 9.5
  doc.setFillColor(...COLOR_SAGE_DEEP)
  doc.roundedRect(tileX, tileY, tileSize, tileSize, 2, 2, 'F')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.setTextColor(...COLOR_WHITE)
  doc.text('F', tileX + tileSize / 2, tileY + 6.9, { align: 'center' })

  // Wordmark next to tile
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12.5)
  doc.setTextColor(...COLOR_SAGE)
  doc.text('Fieldr', tileX + tileSize + 3, tileY + 6.4)

  // Export date and count on top-right of header card
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...COLOR_MUTED)
  doc.text(dateLabel, pageWidth - marginX - 5, tileY + 4.2, { align: 'right' })
  doc.text(
    `${rows.length} ${rows.length === 1 ? 'player' : 'players'}`,
    pageWidth - marginX - 5,
    tileY + 8.6,
    { align: 'right' }
  )

  // Title and subtitle inside lower half of header card
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.setTextColor(...COLOR_TEXT)
  doc.text('Player List', tileX, headerTop + 21.8)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...COLOR_MUTED)
  doc.text(subtitle, pageWidth - marginX - 5, headerTop + 21.8, { align: 'right' })

  // Thin sage accent rule below header
  doc.setDrawColor(...COLOR_SAGE)
  doc.setLineWidth(0.45)
  doc.line(marginX, headerTop + headerHeight + 3, pageWidth - marginX, headerTop + headerHeight + 3)

  const tableRows = buildPlayerListPdfRows(rows)

  autoTable(doc, {
    head: [[...PLAYER_LIST_PDF_COLUMNS]],
    body: tableRows,
    startY: headerTop + headerHeight + 7,
    margin: { top: 16, right: marginX, bottom: 20, left: marginX },
    showHead: 'everyPage',
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 9,
      textColor: COLOR_TEXT,
      cellPadding: { top: 2.8, right: 3, bottom: 2.8, left: 3 },
      overflow: 'linebreak',
      valign: 'middle',
      lineColor: COLOR_RULE,
      lineWidth: { bottom: 0.2 }
    },
    headStyles: {
      fillColor: COLOR_SAGE,
      textColor: COLOR_WHITE,
      fontStyle: 'bold',
      fontSize: 9,
      cellPadding: { top: 3.2, right: 3, bottom: 3.2, left: 3 },
      lineWidth: 0
    },
    alternateRowStyles: {
      fillColor: COLOR_ZEBRA_BG
    },
    columnStyles: {
      0: { cellWidth: 26, halign: 'left', fontStyle: 'bold' },
      1: { cellWidth: 28, halign: 'left' },
      2: { cellWidth: 68, halign: 'left' },
      3: { cellWidth: 30, halign: 'left' },
      4: { cellWidth: 30, halign: 'right' }
    },
    didParseCell(hookData) {
      if (hookData.section === 'head' && hookData.column.index === 4) {
        hookData.cell.styles.halign = 'right'
      }
      if (hookData.section === 'body' && hookData.column.index === 4) {
        const sourceRow = rows[hookData.row.index]
        if (sourceRow && sourceRow.bid_price !== null) {
          hookData.cell.styles.textColor = COLOR_AMBER
          hookData.cell.styles.fontStyle = 'bold'
        } else {
          hookData.cell.styles.textColor = COLOR_MUTED
        }
      }
    }
  })

  // Footer on every page with accurate Page X of Y
  const totalPages = doc.getNumberOfPages()
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page)
    const footerRuleY = pageHeight - 14
    const footerTextY = pageHeight - 9.5

    doc.setDrawColor(...COLOR_RULE)
    doc.setLineWidth(0.3)
    doc.line(marginX, footerRuleY, pageWidth - marginX, footerRuleY)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(...COLOR_MUTED)
    doc.text('Fieldr - DRGMC Amravati', marginX, footerTextY)
    doc.text(`Page ${page} of ${totalPages}`, pageWidth - marginX, footerTextY, {
      align: 'right'
    })
  }

  const filename = buildPlayerListPdfFilename(sport, exportDate)
  doc.save(filename)
  return filename
}
