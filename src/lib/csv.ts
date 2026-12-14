export type CsvCellValue = string | number | null | undefined

export function sanitizeCsvValue(val: CsvCellValue): string {
  if (val === null || val === undefined) return '""'
  let str = String(val).replace(/"/g, '""')
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`
  }
  return `"${str}"`
}

export function buildCsv(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<CsvCellValue>>
): string {
  const headerLine = headers.map((header) => sanitizeCsvValue(header)).join(',')
  const rowLines = rows.map((row) => row.map((cell) => sanitizeCsvValue(cell)).join(','))
  return '\uFEFF' + [headerLine, ...rowLines].join('\n')
}

export function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
