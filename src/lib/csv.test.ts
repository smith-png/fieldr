import { describe, expect, it, vi } from 'vitest'
import { buildCsv, downloadCsv, sanitizeCsvValue } from './csv'

describe('sanitizeCsvValue', () => {
  it('wraps regular strings and numbers in quotes', () => {
    expect(sanitizeCsvValue('Aarav')).toBe('"Aarav"')
    expect(sanitizeCsvValue(250)).toBe('"250"')
    expect(sanitizeCsvValue(0)).toBe('"0"')
  })

  it('returns empty quoted string for null and undefined', () => {
    expect(sanitizeCsvValue(null)).toBe('""')
    expect(sanitizeCsvValue(undefined)).toBe('""')
  })

  it('doubles embedded quotes', () => {
    expect(sanitizeCsvValue('Rohan "The Wall" Shah')).toBe('"Rohan ""The Wall"" Shah"')
  })

  it('prefixes formula-triggering leading characters with an apostrophe', () => {
    expect(sanitizeCsvValue('=SUM(A1:A2)')).toBe('"\'=SUM(A1:A2)"')
    expect(sanitizeCsvValue('+1234')).toBe('"\'+1234"')
    expect(sanitizeCsvValue('-50')).toBe('"\'-50"')
    expect(sanitizeCsvValue('@handle')).toBe('"\'@handle"')
  })
})

describe('buildCsv', () => {
  it('prepends UTF-8 BOM and joins sanitized headers and rows', () => {
    const csv = buildCsv(
      ['Code', 'Name', 'Notes'],
      [
        ['0001', 'Aarav, Jr.', '=cmd'],
        ['0002', 'Meera', null]
      ]
    )
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toBe(
      '\uFEFF"Code","Name","Notes"\n"0001","Aarav, Jr.","\'=cmd"\n"0002","Meera",""'
    )
  })

  it('returns BOM and header row when rows are empty', () => {
    const csv = buildCsv(['Code', 'Name'], [])
    expect(csv).toBe('\uFEFF"Code","Name"')
  })
})

describe('downloadCsv', () => {
  it('creates an object URL, clicks a temporary anchor, and revokes the URL', () => {
    const click = vi.fn()
    const anchor = { href: '', download: '', click } as unknown as HTMLAnchorElement
    const appendChild = vi.fn()
    const removeChild = vi.fn()
    const createElement = vi.fn(() => anchor)
    const createObjectURL = vi.fn(() => 'blob:mock-url')
    const revokeObjectURL = vi.fn()

    vi.stubGlobal('document', {
      createElement,
      body: { appendChild, removeChild }
    })
    vi.spyOn(URL, 'createObjectURL').mockImplementation(createObjectURL)
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revokeObjectURL)

    try {
      downloadCsv('test.csv', '\uFEFF"A"\n"1"')
      expect(createObjectURL).toHaveBeenCalledTimes(1)
      expect(anchor.href).toBe('blob:mock-url')
      expect(anchor.download).toBe('test.csv')
      expect(appendChild).toHaveBeenCalledWith(anchor)
      expect(click).toHaveBeenCalledTimes(1)
      expect(removeChild).toHaveBeenCalledWith(anchor)
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url')
    } finally {
      vi.unstubAllGlobals()
      vi.restoreAllMocks()
    }
  })
})
