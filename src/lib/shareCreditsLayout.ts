import type { CreditPerson } from '../types'
import { MAX_CORE_PEOPLE } from './creditsConfig'
import { groupCredits } from './creditsGroups'
import { SHARE_FONT_SANS as FONT_SANS, SHARE_FONT_SYNE as FONT_SYNE } from './shareCanvasUtils'

export type CreditsShareSection = 'all' | 'core' | 'organizers' | 'contributors'
export type CreditsGroupKey = 'core' | 'organizers' | 'contributors'

export const CREDITS_CANVAS_WIDTH = 1080
export const CREDITS_MAX_HEIGHT = 8000
export const CREDITS_PAD_X = 88
export const CREDITS_CONTENT_W = CREDITS_CANVAS_WIDTH - CREDITS_PAD_X * 2

export const CREDITS_PALETTE = {
  paper: '#F0F2EE',
  ink: '#0B0B0B',
  muted: '#5A6158',
  sage: '#395F3D',
  hairline: 'rgba(57, 95, 61, 0.28)',
  hairlineStrong: 'rgba(57, 95, 61, 0.42)'
} as const

/** Exact font weights drawn on the light credits graphic (no Syne ExtraBold). */
export const CREDITS_FONT_SPECS = [
  '600 56px "Syne"',
  '600 30px "Syne"',
  '700 22px "Syne"',
  '400 18px "DM Sans"',
  '500 24px "DM Sans"',
  '600 13px "DM Sans"'
] as const

export const SECTION_TITLES: Record<CreditsGroupKey, string> = {
  core: 'Core team',
  organizers: 'Tournament Organizers',
  contributors: 'Contributors'
}

export const LAYOUT_METRICS = {
  topPad: 76,
  wordmarkSize: 22,
  wordmarkLineH: 26,
  wordmarkGap: 14,
  kickerSize: 13,
  kickerLineH: 18,
  kickerGap: 18,
  mainTitleMaxSize: 56,
  mainTitleMinSize: 38,
  partBadgeSize: 12,
  partBadgeLineH: 16,
  partBadgeTopGap: 18,
  headerRuleTopGap: 40,
  headerRuleBottomGap: 52,

  slimTopPad: 50,
  slimRowH: 28,
  slimRuleTopGap: 24,
  slimRuleBottomGap: 44,

  sectionLabelSize: 12,
  sectionLabelLineH: 16,
  sectionTitleSize: 30,
  sectionTitleLineH: 36,
  sectionLabelToTitleGap: 8,
  sectionHeaderBottomGap: 36,
  continuedHeaderBottomGap: 28,

  dividerTopGap: 48,
  dividerBottomGap: 48,
  dividerLineH: 1,

  footerTopGap: 56,
  footerRuleBottomGap: 28,
  footerRowH: 26,
  footerBottomPad: 56
} as const

export type MeasureTextFn = (font: string, text: string) => number

export interface SectionTypography {
  cols: 1 | 2 | 3
  colGap: number
  colWidth: number
  nameSize: number
  nameLineH: number
  roleSize: number
  roleLineH: number
  nameRoleGap: number
  rowGap: number
}

export interface MeasuredPersonCell {
  person: CreditPerson
  nameLines: string[]
  roleLines: string[]
  height: number
}

export interface MeasuredRow {
  cells: MeasuredPersonCell[]
  height: number
}

export interface PlannedSectionChunk {
  key: CreditsGroupKey
  title: string
  /** Small uppercase sage label above the section heading (or continuation label). */
  kicker: string | null
  /** Show the Syne 600 section heading (true on full graphic first chunk, false on solo or continuation). */
  showTitle: boolean
  continued: boolean
  typography: SectionTypography
  rows: MeasuredRow[]
  headerHeight: number
  rowsHeight: number
  totalHeight: number
}

export interface CreditsPagePlan {
  width: number
  height: number
  partIndex: number
  totalParts: number
  isSlimHeader: boolean
  headerHeight: number
  mainTitle: string
  mainTitleSize: number
  headerKickerLines: string[]
  seasonName: string | null
  year: string
  sections: PlannedSectionChunk[]
  footerHeight: number
}

export interface PlanCreditsInput {
  people: CreditPerson[]
  maxCore?: number
  section?: CreditsShareSection
  seasonName?: string | null
  year?: number | string
  measureText: MeasureTextFn
  maxHeight?: number
}

export function creditsFont(
  family: 'syne' | 'sans',
  weight: 400 | 500 | 600 | 700,
  size: number
): string {
  const stack = family === 'syne' ? FONT_SYNE : FONT_SANS
  return `${weight} ${size}px ${stack}`
}

export function measureTrackedWidth(
  text: string,
  tracking: number,
  measureChar: (ch: string) => number
): number {
  if (!text) return 0
  let total = 0
  for (let i = 0; i < text.length; i++) {
    total += measureChar(text[i])
    if (i < text.length - 1) total += tracking
  }
  return total
}

export function wrapTextLines(
  text: string,
  maxWidth: number,
  measureWidth: (s: string) => number
): string[] {
  const normalized = text.trim().replace(/\s+/g, ' ')
  if (!normalized) return []
  if (maxWidth <= 0) return [normalized]

  const words = normalized.split(' ')
  const lines: string[] = []
  let current = ''

  const pushOversizedWord = (word: string): void => {
    let chunk = ''
    for (let i = 0; i < word.length; i++) {
      const next = chunk + word[i]
      if (chunk && measureWidth(next) > maxWidth) {
        lines.push(chunk)
        chunk = word[i]
      } else {
        chunk = next
      }
    }
    if (chunk) current = chunk
  }

  for (const word of words) {
    if (!current) {
      if (measureWidth(word) <= maxWidth) {
        current = word
      } else {
        pushOversizedWord(word)
      }
      continue
    }

    const candidate = `${current} ${word}`
    if (measureWidth(candidate) <= maxWidth) {
      current = candidate
    } else {
      lines.push(current)
      current = ''
      if (measureWidth(word) <= maxWidth) {
        current = word
      } else {
        pushOversizedWord(word)
      }
    }
  }

  if (current) lines.push(current)
  return lines
}

export function resolveCreditsYear(
  seasonName?: string | null,
  explicitYear?: number | string
): string {
  if (explicitYear !== undefined && explicitYear !== null && String(explicitYear).trim()) {
    return String(explicitYear).trim()
  }
  const match = seasonName?.match(/\b(20\d{2})\b/)
  if (match) return match[1]
  return String(new Date().getFullYear())
}

export function buildCreditsFilename(
  section: CreditsShareSection,
  partIndex = 1,
  totalParts = 1
): string {
  const base =
    section === 'all' ? 'fieldr-credits' : `fieldr-credits-${section}`
  if (totalParts > 1) {
    return `${base}-part-${partIndex}.png`
  }
  return `${base}.png`
}

function getSectionTypography(
  key: CreditsGroupKey,
  isSolo: boolean,
  people: CreditPerson[],
  measureText: MeasureTextFn
): SectionTypography {
  if (key === 'core') {
    return {
      cols: 1,
      colGap: 0,
      colWidth: 720,
      nameSize: 30,
      nameLineH: 38,
      roleSize: 18,
      roleLineH: 26,
      nameRoleGap: 6,
      rowGap: 34
    }
  }

  if (key === 'organizers' || (key === 'contributors' && isSolo)) {
    const colGap = 56
    return {
      cols: 2,
      colGap,
      colWidth: (CREDITS_CONTENT_W - colGap) / 2,
      nameSize: 24,
      nameLineH: 31,
      roleSize: 16,
      roleLineH: 23,
      nameRoleGap: 5,
      rowGap: 30
    }
  }

  // Full graphic Contributors: 3 per row, gently scaled within a sensible minimum so names and roles fit cleanly.
  const colGap = 32
  const colWidth = (CREDITS_CONTENT_W - colGap * 2) / 3
  const candidates: Array<{ nameSize: number; roleSize: number }> = [
    { nameSize: 20, roleSize: 15 },
    { nameSize: 19, roleSize: 14.5 },
    { nameSize: 18, roleSize: 14 }
  ]

  let chosen = candidates[candidates.length - 1]
  for (const candidate of candidates) {
    const nameFont = creditsFont('sans', 500, candidate.nameSize)
    const roleFont = creditsFont('sans', 400, candidate.roleSize)
    let hasHardWordBreak = false
    let multilineNames = 0

    for (const person of people) {
      const nameWords = person.name.trim().split(/\s+/).filter(Boolean)
      for (const word of nameWords) {
        if (measureText(nameFont, word) > colWidth) {
          hasHardWordBreak = true
          break
        }
      }
      if (hasHardWordBreak) break

      const nameLines = wrapTextLines(person.name, colWidth, (s) => measureText(nameFont, s))
      if (nameLines.length > 2) {
        multilineNames += 2
      } else if (nameLines.length > 1) {
        multilineNames += 1
      }

      const role = person.role?.trim()
      if (role) {
        const roleWords = role.split(/\s+/).filter(Boolean)
        for (const word of roleWords) {
          if (measureText(roleFont, word) > colWidth) {
            hasHardWordBreak = true
            break
          }
        }
        if (hasHardWordBreak) break
      }
    }

    const wrapRatio = people.length > 0 ? multilineNames / people.length : 0
    if (!hasHardWordBreak && wrapRatio <= 0.35) {
      chosen = candidate
      break
    }
  }

  return {
    cols: 3,
    colGap,
    colWidth,
    nameSize: chosen.nameSize,
    nameLineH: Math.round(chosen.nameSize * 1.32),
    roleSize: chosen.roleSize,
    roleLineH: Math.round(chosen.roleSize * 1.4),
    nameRoleGap: 4,
    rowGap: 26
  }
}

function measureSectionRows(
  people: CreditPerson[],
  typography: SectionTypography,
  measureText: MeasureTextFn
): MeasuredRow[] {
  const nameFont = creditsFont('sans', 500, typography.nameSize)
  const roleFont = creditsFont('sans', 400, typography.roleSize)
  const measureName = (s: string) => measureText(nameFont, s)
  const measureRole = (s: string) => measureText(roleFont, s)

  const rows: MeasuredRow[] = []
  for (let i = 0; i < people.length; i += typography.cols) {
    const slice = people.slice(i, i + typography.cols)
    const cells: MeasuredPersonCell[] = slice.map((person) => {
      const nameLines = wrapTextLines(person.name, typography.colWidth, measureName)
      const roleText = person.role?.trim() ?? ''
      const roleLines = roleText
        ? wrapTextLines(roleText, typography.colWidth, measureRole)
        : []

      const nameH = Math.max(1, nameLines.length) * typography.nameLineH
      const roleH =
        roleLines.length > 0
          ? typography.nameRoleGap + roleLines.length * typography.roleLineH
          : 0

      return {
        person,
        nameLines: nameLines.length > 0 ? nameLines : [person.name.trim() || '—'],
        roleLines,
        height: nameH + roleH
      }
    })

    const rowHeight = cells.reduce((max, c) => Math.max(max, c.height), 0)
    rows.push({ cells, height: rowHeight })
  }
  return rows
}

function computeSectionHeaderHeight(showTitle: boolean, kicker: string | null, continued: boolean): number {
  if (!showTitle && !kicker) return 0
  if (continued) {
    return LAYOUT_METRICS.sectionLabelLineH + LAYOUT_METRICS.continuedHeaderBottomGap
  }
  let h = 0
  if (kicker) {
    h += LAYOUT_METRICS.sectionLabelLineH
    if (showTitle) h += LAYOUT_METRICS.sectionLabelToTitleGap
  }
  if (showTitle) {
    h += LAYOUT_METRICS.sectionTitleLineH
  }
  h += LAYOUT_METRICS.sectionHeaderBottomGap
  return h
}

function sumRowsHeight(rows: MeasuredRow[], rowGap: number): number {
  if (rows.length === 0) return 0
  return rows.reduce((sum, r) => sum + r.height, 0) + (rows.length - 1) * rowGap
}

function fitTitleSize(title: string, measureText: MeasureTextFn): number {
  let size: number = LAYOUT_METRICS.mainTitleMaxSize
  while (size > LAYOUT_METRICS.mainTitleMinSize) {
    const w = measureText(creditsFont('syne', 600, size), title)
    if (w <= CREDITS_CONTENT_W) return size
    size -= 2
  }
  return LAYOUT_METRICS.mainTitleMinSize
}

function computeMainHeaderHeight(
  titleSize: number,
  kickerLines: string[],
  includePartBadge: boolean
): number {
  const m = LAYOUT_METRICS
  const titleLineH = Math.round(titleSize * 1.15)
  let h = m.topPad + m.wordmarkLineH
  if (kickerLines.length > 0) {
    h += m.wordmarkGap + kickerLines.length * m.kickerLineH + m.kickerGap
  } else {
    h += m.kickerGap + 4
  }
  h += titleLineH
  if (includePartBadge) {
    h += m.partBadgeTopGap + m.partBadgeLineH
  }
  h += m.headerRuleTopGap + m.dividerLineH + m.headerRuleBottomGap
  return h
}

function computeSlimHeaderHeight(): number {
  const m = LAYOUT_METRICS
  return m.slimTopPad + m.slimRowH + m.slimRuleTopGap + m.dividerLineH + m.slimRuleBottomGap
}

function computeFooterHeight(): number {
  const m = LAYOUT_METRICS
  return m.footerTopGap + m.dividerLineH + m.footerRuleBottomGap + m.footerRowH + m.footerBottomPad
}

interface PreparedSection {
  key: CreditsGroupKey
  title: string
  kicker: string | null
  showTitle: boolean
  typography: SectionTypography
  rows: MeasuredRow[]
}

export function planCreditsPages(input: PlanCreditsInput): CreditsPagePlan[] {
  const sectionMode: CreditsShareSection = input.section ?? 'all'
  const isSolo = sectionMode !== 'all'
  const maxHeight = input.maxHeight ?? CREDITS_MAX_HEIGHT
  const groups = groupCredits(input.people)
  const core = groups.core.slice(0, input.maxCore ?? MAX_CORE_PEOPLE)
  const organizers = groups.organizers
  const contributors = groups.contributors

  const requestedKeys: CreditsGroupKey[] = isSolo
    ? [sectionMode]
    : ['core', 'organizers', 'contributors']

  const peopleByKey: Record<CreditsGroupKey, CreditPerson[]> = {
    core,
    organizers,
    contributors
  }

  const nonEmptyKeys = requestedKeys.filter((k) => peopleByKey[k].length > 0)
  if (nonEmptyKeys.length === 0) return []

  const seasonClean = input.seasonName?.trim() || null
  const year = resolveCreditsYear(seasonClean, input.year)
  const mainTitle = isSolo ? SECTION_TITLES[sectionMode] : 'Credits'
  const mainTitleSize = fitTitleSize(mainTitle, input.measureText)

  const rawKicker = isSolo
    ? seasonClean
      ? `${seasonClean} · Credits`
      : 'Credits'
    : seasonClean ?? ''
  const kickerFont = creditsFont('sans', 600, LAYOUT_METRICS.kickerSize)
  const kickerTracking = LAYOUT_METRICS.kickerSize * 0.14
  const headerKickerLines = rawKicker
    ? wrapTextLines(rawKicker.toUpperCase(), CREDITS_CONTENT_W, (s) =>
        measureTrackedWidth(s, kickerTracking, (ch) => input.measureText(kickerFont, ch))
      )
    : []

  const preparedSections: PreparedSection[] = nonEmptyKeys.map((key, idx) => {
    const sectionPeople = peopleByKey[key]
    const typography = getSectionTypography(key, isSolo, sectionPeople, input.measureText)
    const rows = measureSectionRows(sectionPeople, typography, input.measureText)
    const countLabel = sectionPeople.length === 1 ? '1 PERSON' : `${sectionPeople.length} PEOPLE`
    const ordinal = String(idx + 1).padStart(2, '0')
    return {
      key,
      title: SECTION_TITLES[key],
      kicker: isSolo ? null : `${ordinal} · ${countLabel}`,
      showTitle: !isSolo,
      typography,
      rows
    }
  })

  const dividerH =
    LAYOUT_METRICS.dividerTopGap + LAYOUT_METRICS.dividerLineH + LAYOUT_METRICS.dividerBottomGap
  const footerH = computeFooterHeight()
  const singlePageHeaderH = computeMainHeaderHeight(mainTitleSize, headerKickerLines, false)

  // Check if everything fits comfortably on one page under the safety cap.
  const fullChunks: PlannedSectionChunk[] = preparedSections.map((sec) => {
    const headerHeight = computeSectionHeaderHeight(sec.showTitle, sec.kicker, false)
    const rowsHeight = sumRowsHeight(sec.rows, sec.typography.rowGap)
    return {
      key: sec.key,
      title: sec.title,
      kicker: sec.kicker,
      showTitle: sec.showTitle,
      continued: false,
      typography: sec.typography,
      rows: sec.rows,
      headerHeight,
      rowsHeight,
      totalHeight: headerHeight + rowsHeight
    }
  })

  const singleBodyH =
    fullChunks.reduce((sum, c) => sum + c.totalHeight, 0) +
    Math.max(0, fullChunks.length - 1) * dividerH
  const singleTotalH = Math.ceil(singlePageHeaderH + singleBodyH + footerH)

  if (singleTotalH <= maxHeight) {
    return [
      {
        width: CREDITS_CANVAS_WIDTH,
        height: singleTotalH,
        partIndex: 1,
        totalParts: 1,
        isSlimHeader: false,
        headerHeight: singlePageHeaderH,
        mainTitle,
        mainTitleSize,
        headerKickerLines,
        seasonName: seasonClean,
        year,
        sections: fullChunks,
        footerHeight: footerH
      }
    ]
  }

  // Paginate cleanly at section or row boundaries so no part exceeds maxHeight.
  const part1HeaderH = computeMainHeaderHeight(mainTitleSize, headerKickerLines, true)
  const slimHeaderH = computeSlimHeaderHeight()

  interface WorkingPage {
    isSlimHeader: boolean
    headerHeight: number
    budget: number
    usedBodyH: number
    sections: PlannedSectionChunk[]
  }

  const pages: WorkingPage[] = []

  const openNewPage = (): WorkingPage => {
    const isSlim = pages.length > 0
    const headerHeight = isSlim ? slimHeaderH : part1HeaderH
    const page: WorkingPage = {
      isSlimHeader: isSlim,
      headerHeight,
      budget: Math.max(200, maxHeight - headerHeight - footerH),
      usedBodyH: 0,
      sections: []
    }
    pages.push(page)
    return page
  }

  let currentPage = openNewPage()

  for (const sec of preparedSections) {
    let rowIdx = 0
    let isContinuation = false

    while (rowIdx < sec.rows.length) {
      const continuedKicker = isSolo
        ? 'CONTINUED'
        : `${sec.title.toUpperCase()} · CONTINUED`
      const chunkKicker = isContinuation ? continuedKicker : sec.kicker
      const chunkShowTitle = isContinuation ? false : sec.showTitle
      const chunkHeaderH = computeSectionHeaderHeight(chunkShowTitle, chunkKicker, isContinuation)
      const needsDivider = currentPage.sections.length > 0
      const leadDividerH = needsDivider ? dividerH : 0
      const firstRowH = sec.rows[rowIdx].height

      // Never orphan a section heading at the bottom of a page.
      if (
        currentPage.sections.length > 0 &&
        currentPage.usedBodyH + leadDividerH + chunkHeaderH + firstRowH > currentPage.budget
      ) {
        currentPage = openNewPage()
        continue
      }

      const chunkRows: MeasuredRow[] = []
      let chunkRowsH = 0
      const prefixH = currentPage.usedBodyH + (currentPage.sections.length > 0 ? dividerH : 0) + chunkHeaderH

      while (rowIdx < sec.rows.length) {
        const nextRow = sec.rows[rowIdx]
        const addH = (chunkRows.length > 0 ? sec.typography.rowGap : 0) + nextRow.height
        if (chunkRows.length > 0 && prefixH + chunkRowsH + addH > currentPage.budget) {
          break
        }
        chunkRows.push(nextRow)
        chunkRowsH += addH
        rowIdx += 1
      }

      const chunkTotalH = chunkHeaderH + chunkRowsH
      const appliedDividerH = currentPage.sections.length > 0 ? dividerH : 0
      currentPage.sections.push({
        key: sec.key,
        title: sec.title,
        kicker: chunkKicker,
        showTitle: chunkShowTitle,
        continued: isContinuation,
        typography: sec.typography,
        rows: chunkRows,
        headerHeight: chunkHeaderH,
        rowsHeight: chunkRowsH,
        totalHeight: chunkTotalH
      })
      currentPage.usedBodyH += appliedDividerH + chunkTotalH

      if (rowIdx < sec.rows.length) {
        isContinuation = true
        currentPage = openNewPage()
      }
    }
  }

  const totalParts = pages.length
  return pages.map((page, index) => ({
    width: CREDITS_CANVAS_WIDTH,
    height: Math.ceil(page.headerHeight + page.usedBodyH + footerH),
    partIndex: index + 1,
    totalParts,
    isSlimHeader: page.isSlimHeader,
    headerHeight: page.headerHeight,
    mainTitle,
    mainTitleSize,
    headerKickerLines,
    seasonName: seasonClean,
    year,
    sections: page.sections,
    footerHeight: footerH
  }))
}
