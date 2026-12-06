import { describe, expect, it } from 'vitest'
import type { CreditPerson } from '../types'
import {
  CREDITS_CANVAS_WIDTH,
  CREDITS_FONT_SPECS,
  CREDITS_MAX_HEIGHT,
  CREDITS_PALETTE,
  buildCreditsFilename,
  planCreditsPages,
  resolveCreditsYear,
  wrapTextLines
} from './shareCreditsLayout'

const makePerson = (
  id: string,
  kind: CreditPerson['kind'],
  name: string,
  role?: string
): CreditPerson => ({
  id,
  kind,
  name,
  role,
  sort_order: 0,
  created_at: ''
})

/** Deterministic font-size-aware text width estimator for Node tests. */
function fakeMeasureText(font: string, text: string): number {
  const match = font.match(/(\d+(?:\.\d+)?)px/)
  const size = match ? Number(match[1]) : 16
  return text.length * size * 0.56
}

describe('shareCreditsLayout', () => {
  it('uses light mode palette and excludes Syne ExtraBold (800)', () => {
    expect(CREDITS_PALETTE.paper).toBe('#F0F2EE')
    expect(CREDITS_PALETTE.ink).toBe('#0B0B0B')
    expect(CREDITS_PALETTE.sage).toBe('#395F3D')
    expect(CREDITS_FONT_SPECS.some((spec) => spec.startsWith('800 '))).toBe(false)
    expect(CREDITS_FONT_SPECS.some((spec) => spec.includes('600') && spec.includes('"Syne"'))).toBe(true)
    expect(CREDITS_FONT_SPECS.some((spec) => spec.includes('700') && spec.includes('"Syne"'))).toBe(true)
    expect(CREDITS_FONT_SPECS.some((spec) => spec.includes('400') && spec.includes('"DM Sans"'))).toBe(true)
    expect(CREDITS_FONT_SPECS.some((spec) => spec.includes('500') && spec.includes('"DM Sans"'))).toBe(true)
    expect(CREDITS_FONT_SPECS.some((spec) => spec.includes('600') && spec.includes('"DM Sans"'))).toBe(true)
  })

  it('builds single-part and multi-part filenames for all export modes', () => {
    expect(buildCreditsFilename('all')).toBe('fieldr-credits.png')
    expect(buildCreditsFilename('core')).toBe('fieldr-credits-core.png')
    expect(buildCreditsFilename('organizers')).toBe('fieldr-credits-organizers.png')
    expect(buildCreditsFilename('contributors')).toBe('fieldr-credits-contributors.png')

    expect(buildCreditsFilename('all', 1, 3)).toBe('fieldr-credits-part-1.png')
    expect(buildCreditsFilename('all', 2, 3)).toBe('fieldr-credits-part-2.png')
    expect(buildCreditsFilename('contributors', 2, 2)).toBe('fieldr-credits-contributors-part-2.png')
  })

  it('extracts year from season name or falls back to explicit/current year', () => {
    expect(resolveCreditsYear('Annual Sports 2026')).toBe('2026')
    expect(resolveCreditsYear('Spring Edition', 2027)).toBe('2027')
    expect(resolveCreditsYear(null, 2025)).toBe('2025')
  })

  it('wraps long names and roles without truncating', () => {
    const text = 'Dr. Chandrashekhar Venkataraman Deshmukh'
    const lines = wrapTextLines(text, 180, (s) => s.length * 10)
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.join(' ')).toBe(text)
    expect(lines.join(' ')).not.toContain('...')

    // Oversized single word breaks cleanly without dropping characters
    const longWord = 'Supercalifragilisticexpialidocious'
    const broken = wrapTextLines(longWord, 100, (s) => s.length * 10)
    expect(broken.length).toBeGreaterThan(1)
    expect(broken.join('')).toBe(longWord)
  })

  it('lays out full graphic as 1-col core, 2-col organizers, 3-col contributors and omits empty sections', () => {
    const people: CreditPerson[] = [
      makePerson('c1', 'core', 'Aarav Mehta', 'Platform Lead'),
      makePerson('c2', 'core', 'Diya Kulkarni', 'Design'),
      makePerson('o1', 'contributor', 'Rohan Deshmukh', 'Tournament Organizers'),
      makePerson('o2', 'core', 'Meera Joshi', 'Tournament Organizer'),
      makePerson('o3', 'contributor', 'Kabir Patil', 'Tournament Organizers'),
      makePerson('x1', 'contributor', 'Neha Sharma', 'Photography'),
      makePerson('x2', 'contributor', 'Siddharth Rao', 'Scoring'),
      makePerson('x3', 'contributor', 'Ananya Verma', 'Stage Management'),
      makePerson('x4', 'contributor', 'Pranav Nair', 'Audio & Lighting')
    ]

    const pages = planCreditsPages({
      people,
      section: 'all',
      seasonName: 'DRGMC Sports 2026',
      measureText: fakeMeasureText
    })

    expect(pages).toHaveLength(1)
    const page = pages[0]
    expect(page.width).toBe(CREDITS_CANVAS_WIDTH)
    expect(page.mainTitle).toBe('Credits')
    expect(page.year).toBe('2026')
    expect(page.sections.map((s) => s.key)).toEqual(['core', 'organizers', 'contributors'])
    expect(page.sections[0].typography.cols).toBe(1)
    expect(page.sections[0].rows).toHaveLength(2)
    expect(page.sections[1].typography.cols).toBe(2)
    expect(page.sections[1].rows).toHaveLength(2)
    expect(page.sections[2].typography.cols).toBe(3)
    expect(page.sections[2].rows).toHaveLength(2)
    expect(page.sections[2].typography.nameSize).toBeGreaterThanOrEqual(18)
    expect(page.sections[2].typography.roleSize).toBeGreaterThanOrEqual(14)

    // Omitting empty sections
    const coreOnlyPages = planCreditsPages({
      people: [makePerson('c1', 'core', 'Aarav Mehta', 'Lead')],
      section: 'all',
      measureText: fakeMeasureText
    })
    expect(coreOnlyPages[0].sections.map((s) => s.key)).toEqual(['core'])
  })

  it('uses section title as main heading and 2 columns for solo Contributors export', () => {
    const people: CreditPerson[] = [
      makePerson('c1', 'core', 'Aarav Mehta', 'Lead'),
      makePerson('x1', 'contributor', 'Neha Sharma', 'Event Photography & Editing'),
      makePerson('x2', 'contributor', 'Siddharth Rao', 'Live Scoring'),
      makePerson('x3', 'contributor', 'Ananya Verma', 'Stage & Backstage Coordination')
    ]

    const contribPages = planCreditsPages({
      people,
      section: 'contributors',
      seasonName: 'Season 2026',
      measureText: fakeMeasureText
    })

    expect(contribPages).toHaveLength(1)
    expect(contribPages[0].mainTitle).toBe('Contributors')
    expect(contribPages[0].sections).toHaveLength(1)
    expect(contribPages[0].sections[0].showTitle).toBe(false)
    expect(contribPages[0].sections[0].typography.cols).toBe(2)
    expect(contribPages[0].sections[0].rows).toHaveLength(2)

    // Empty solo section produces no pages
    const orgPages = planCreditsPages({
      people,
      section: 'organizers',
      measureText: fakeMeasureText
    })
    expect(orgPages).toHaveLength(0)
  })

  it('scales height with content and splits into numbered parts when exceeding 8000 px', () => {
    const small = Array.from({ length: 6 }, (_, i) =>
      makePerson(`p-${i}`, 'contributor', `Person ${i + 1}`, 'Volunteer')
    )
    const medium = Array.from({ length: 30 }, (_, i) =>
      makePerson(`p-${i}`, 'contributor', `Person ${i + 1}`, 'Volunteer')
    )

    const smallPages = planCreditsPages({ people: small, measureText: fakeMeasureText })
    const mediumPages = planCreditsPages({ people: medium, measureText: fakeMeasureText })
    expect(smallPages).toHaveLength(1)
    expect(mediumPages).toHaveLength(1)
    expect(mediumPages[0].height).toBeGreaterThan(smallPages[0].height)

    // Huge contributor list guaranteed to exceed 8000 px
    const huge: CreditPerson[] = [
      makePerson('c1', 'core', 'Aarav Mehta', 'Platform Lead'),
      ...Array.from({ length: 420 }, (_, i) =>
        makePerson(
          `x-${i}`,
          'contributor',
          `Contributor Member Number ${i + 1}`,
          'Volunteer & Ground Support Coordinator'
        )
      )
    ]

    const splitPages = planCreditsPages({
      people: huge,
      section: 'all',
      seasonName: 'DRGMC 2026',
      measureText: fakeMeasureText
    })

    expect(splitPages.length).toBeGreaterThan(1)
    expect(splitPages[0].isSlimHeader).toBe(false)
    for (let i = 0; i < splitPages.length; i++) {
      expect(splitPages[i].partIndex).toBe(i + 1)
      expect(splitPages[i].totalParts).toBe(splitPages.length)
      expect(splitPages[i].height).toBeLessThanOrEqual(CREDITS_MAX_HEIGHT)
      if (i > 0) {
        expect(splitPages[i].isSlimHeader).toBe(true)
      }
      // No section chunk should ever be empty (no orphaned headings)
      for (const sec of splitPages[i].sections) {
        expect(sec.rows.length).toBeGreaterThan(0)
      }
    }

    // Every single person appears exactly once across all parts
    const renderedIds = splitPages.flatMap((page) =>
      page.sections.flatMap((sec) =>
        sec.rows.flatMap((row) => row.cells.map((cell) => cell.person.id))
      )
    )
    expect(renderedIds).toHaveLength(huge.length)
    expect(new Set(renderedIds).size).toBe(huge.length)
  })
})
