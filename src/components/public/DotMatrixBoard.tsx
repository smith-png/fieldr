import React, { useEffect, useMemo, useRef, useState } from 'react'
import { motion, usePresence, useReducedMotion } from 'motion/react'
import type { PublicResultRow } from '../../lib/resultsPoller'
import { formatPoints } from '../../lib/utils'

const MESSAGE_HOLD_MS = 4000
const DISSOLVE_OUT_MS = 340
const STATIC_BURST_MS = 70
const DISSOLVE_IN_MS = 340
const TOTAL_DISSOLVE_MS = DISSOLVE_OUT_MS + STATIC_BURST_MS + DISSOLVE_IN_MS
const DIGIT_TICK_MS = 120
const SCAN_STEP_MS = 140
const POWER_ON_TEXT_DELAY_MS = 250
const EXIT_CRUMBLE_MS = 300
const EXIT_COLLAPSE_MS = 250
const REDUCED_FADE_MS = 200
const ROLL_START_HOLD_MS = 2000
const ROLL_END_HOLD_MS = 2500
const ROLL_MIN_DURATION_MS = 6000
const ROLL_WORDS_PER_SEC = 2.2
const REDUCED_PAGE_MIN_HOLD_MS = 4000
const ROLL_MAX_SUPERSAMPLED_HEIGHT = 12000

const RED = '#FF5A4F'
const RED_BOARD_OFF_DOT_ALPHA = 0.07
const PROJECTOR_GREEN = 'rgb(40, 205, 150)'

const BOARD_FONT_FAMILY = '"DM Sans", "Arial Black", system-ui, sans-serif'
const BOARD_HEADLINE_WEIGHT = 700 as const
const BOARD_LABEL_WEIGHT = 600 as const
const BOARD_COMPACT_WEIGHT = 500 as const
const COMPACT_MIN_CAP_DOTS = 8
const COMPACT_FLOOR_CAP_DOTS = 6
const COMPACT_CAP_ROWS_RATIO = 0.12
const BOARD_HEADLINE_SPACING = '0.06em'
const BOARD_LABEL_SPACING = '0.16em'

const RASTER_SUPERSAMPLE = 4
const RASTER_COVERAGE_THRESHOLD = 0.5
const PAGE_MIN_CAP_RATIO = 0.12

const PROJECTOR_TARGET_COLS = 200
const PROJECTOR_MIN_DOT_PX = 3
const FINE_MIN_DOT_PX = 1.6
const PROJECTOR_GAP_RATIO = 0.2
const PROJECTOR_MIN_CAP_DOTS = 14
const PROJECTOR_MAX_SINGLE_LINE_RATIO = 0.4
const PROJECTOR_MAX_MULTI_LINE_RATIO = 0.26
const PROJECTOR_LINE_GAP_RATIO = 0.35
const PROJECTOR_LABEL_CAP_RATIO = 0.12
const PROJECTOR_LABEL_GAP_RATIO = 0.6

const STRIP_TARGET_ROWS = 22
const STRIP_MIN_DOT_PX = 2
const STRIP_GAP_RATIO = 0.25
const STRIP_TARGET_CAP_RATIO = 0.6
const STRIP_MIN_CAP_RATIO = 0.44
const STRIP_LABEL_SCALE = 0.86
const STRIP_LABEL_GAP_RATIO = 1.6

const PHONE_PAGE_MAX_WIDTH_PX = 520
const PHONE_PAGE_TARGET_COLS = 120
const PHONE_PAGE_MIN_DOT_PX = 2.5
const PHONE_MAIN_MIN_CAP_DOTS = 14
const PHONE_MAIN_FLOOR_CAP_DOTS = 10
const PHONE_MAIN_MAX_SINGLE_RATIO = 0.4
const PHONE_MAIN_MAX_MULTI_RATIO = 0.26
const PHONE_DIGIT_WITH_LABEL_MAX_RATIO = 0.45
const PHONE_LABEL_MIN_CAP_DOTS = 9
const PHONE_LABEL_TARGET_RATIO = 0.12
const PHONE_LABEL_SPACING = '0.1em'
const PHONE_WEIGHT_600_THRESHOLD_CAP = 18
const PHONE_BLOCK_MAX_W_RATIO = 0.92
const PHONE_BLOCK_MAX_H_RATIO = 0.8
const PHONE_LINE_GAP_RATIO = 0.28
const COUNTER_CHECK_CHARS = new Set(['0', '6', '8', '9', 'O', 'D', 'B', 'G', 'S'])

type DotMatrixTone = 'amber' | 'green' | 'red'
type DotMatrixVariant = 'page' | 'projector'
type DotMatrixPalette = 'page' | 'projector'
type DotMatrixShape = '16:9' | 'wide' | 'strip'
type DotMatrixLongTextMode = 'pages' | 'roll'

export interface DotMatrixMessageInput {
  label?: string
  value?: string
  headline?: string
  secondary?: string
  tertiary?: string
  tone?: DotMatrixTone
  /** Smaller, lighter text that rolls vertically when it is longer than the board (projector variant). */
  compact?: boolean
}

interface DotMatrixBoardProps {
  seasonName?: string | null
  rows?: PublicResultRow[]
  isLoading?: boolean
  messages?: DotMatrixMessageInput[]
  holdMs?: number
  variant?: DotMatrixVariant
  palette?: DotMatrixPalette
  shape?: DotMatrixShape
  longTextMode?: DotMatrixLongTextMode
  loop?: boolean
  /** Smaller dots (projector variant) so more characters fit on narrow screens. */
  fineDots?: boolean
  /** Colour of the panel border and power-on glow. Defaults to green. */
  borderTone?: 'green' | 'red'
  ariaLabel?: string
}

type Tone = DotMatrixTone
type Grid = Uint8Array<ArrayBuffer>
type FontSpec = { family: string; weight: 500 | 600 | 700 }

const BOARD_MAIN_FONT: FontSpec = { family: BOARD_FONT_FAMILY, weight: BOARD_HEADLINE_WEIGHT }
const BOARD_LABEL_FONT: FontSpec = { family: BOARD_FONT_FAMILY, weight: BOARD_LABEL_WEIGHT }
const BOARD_COMPACT_FONT: FontSpec = { family: BOARD_FONT_FAMILY, weight: BOARD_COMPACT_WEIGHT }

const PAGE_TONE_COLORS: Record<Tone, string> = {
  amber: PROJECTOR_GREEN,
  green: PROJECTOR_GREEN,
  red: RED,
}

const PROJECTOR_TONE_COLORS: Record<Tone, string> = {
  amber: PROJECTOR_GREEN,
  green: PROJECTOR_GREEN,
  red: RED,
}

function getToneColor(palette: DotMatrixPalette, tone: Tone): string {
  return palette === 'projector' ? PROJECTOR_TONE_COLORS[tone] : PAGE_TONE_COLORS[tone]
}

interface BoardMessage {
  id: string
  sourceKey: string
  tone: Tone
  kind: 'headline' | 'metric' | 'player'
  label?: string
  primary: string
  secondary?: string
  tertiary?: string
  ariaText: string
  noTruncate?: boolean
  roll?: boolean
  compact?: boolean
  holdMs?: number
}

interface RollData {
  sourceKey: string
  mask: Grid
  cols: number
  viewRows: number
  maskRows: number
  maxScrollRow: number
  rollDurationMs: number
}

interface GridMetrics {
  width: number; height: number; dpr: number
  dot: number; gap: number; pitch: number; cols: number; rows: number
  offsetX: number; offsetY: number
  isPhonePage?: boolean
}

interface FittedLines {
  lines: string[]
  fontSize: number
  capHeight: number
  lineGap: number
  blockHeight: number
  truncated: boolean
}

function setLetterSpacing(ctx: CanvasRenderingContext2D, value: string): void {
  const ext = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  if ('letterSpacing' in ext) {
    ext.letterSpacing = value
  }
}

function configureFont(
  ctx: CanvasRenderingContext2D,
  font: FontSpec,
  fontSize: number,
  spacing: string
): void {
  ctx.font = `${font.weight} ${fontSize}px ${font.family}`
  setLetterSpacing(ctx, spacing)
}

function measureTextWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: FontSpec,
  fontSize: number,
  spacing: string
): number {
  if (!text) return 0
  configureFont(ctx, font, fontSize, spacing)
  const m = ctx.measureText(text)
  const ink = (m.actualBoundingBoxLeft ?? 0) + (m.actualBoundingBoxRight ?? 0)
  return Math.max(m.width, ink)
}

function measureCapRatio(ctx: CanvasRenderingContext2D, font: FontSpec): number {
  configureFont(ctx, font, 100, '0em')
  const m = ctx.measureText('H0')
  const h = (m.actualBoundingBoxAscent ?? 0) + (m.actualBoundingBoxDescent ?? 0)
  return h > 25 && h < 115 ? h / 100 : 0.72
}

function normalizeUpper(text: string): string {
  return text.replace(/[–—·]/g, '-').replace(/\s+/g, ' ').trim().toUpperCase()
}

function countWords(text: string): number {
  const clean = text.trim()
  if (!clean) return 0
  return clean.split(/\s+/).length
}

function computeReadingHoldMs(text: string): number {
  const words = countWords(text)
  return Math.max(REDUCED_PAGE_MIN_HOLD_MS, Math.round((words / ROLL_WORDS_PER_SEC) * 1000))
}

function computeRollDurationMs(text: string): number {
  const words = countWords(text)
  return Math.max(ROLL_MIN_DURATION_MS, Math.round((words / ROLL_WORDS_PER_SEC) * 1000))
}

function measureSupersampledWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: FontSpec,
  fontSizeDots: number,
  spacing: string
): number {
  if (!text) return 0
  return measureTextWidth(ctx, text, font, fontSizeDots * RASTER_SUPERSAMPLE, spacing) / RASTER_SUPERSAMPLE
}

function truncateSupersampledToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  font: FontSpec,
  fontSizeDots: number,
  spacing: string
): string {
  if (measureSupersampledWidth(ctx, text, font, fontSizeDots, spacing) <= maxW) return text
  let lo = 1
  let hi = text.length
  let best = '.'
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    const candidate = `${text.slice(0, mid).trimEnd()}.`
    if (measureSupersampledWidth(ctx, candidate, font, fontSizeDots, spacing) <= maxW) {
      best = candidate
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return best
}

// Optimal space-only word partition for 1, 2, or 3 lines minimizing widest line
function bestPartition(
  ctx: CanvasRenderingContext2D,
  words: string[],
  numLines: 1 | 2 | 3,
  font: FontSpec,
  spacing: string
): string[] | null {
  if (words.length < numLines) return null
  if (numLines === 1) return [words.join(' ')]

  const refSize = 32
  const wMeasure = (s: string) => measureSupersampledWidth(ctx, s, font, refSize, spacing)

  if (numLines === 2) {
    let best: string[] | null = null
    let bestMax = Infinity
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' ')
      const b = words.slice(i).join(' ')
      const mx = Math.max(wMeasure(a), wMeasure(b))
      if (mx < bestMax) { bestMax = mx; best = [a, b] }
    }
    return best
  }

  let best: string[] | null = null
  let bestMax = Infinity
  for (let i = 1; i < words.length - 1; i++) {
    const a = words.slice(0, i).join(' ')
    const wa = wMeasure(a)
    if (wa >= bestMax) continue
    for (let j = i + 1; j < words.length; j++) {
      const b = words.slice(i, j).join(' ')
      const c = words.slice(j).join(' ')
      const mx = Math.max(wa, wMeasure(b), wMeasure(c))
      if (mx < bestMax) { bestMax = mx; best = [a, b, c] }
    }
  }
  return best
}

function canFitWordsInLines(
  ctx: CanvasRenderingContext2D,
  words: string[],
  maxW: number,
  maxH: number,
  minFontSize: number,
  font: FontSpec,
  spacing: string,
  capRatio: number,
  maxLines: 1 | 2 | 3
): boolean {
  if (words.length === 0) return true
  let linesUsed = 1
  let currentLine = words[0]
  if (measureSupersampledWidth(ctx, currentLine, font, minFontSize, spacing) > maxW) {
    return false
  }
  for (let i = 1; i < words.length; i++) {
    const candidate = `${currentLine} ${words[i]}`
    if (measureSupersampledWidth(ctx, candidate, font, minFontSize, spacing) <= maxW) {
      currentLine = candidate
    } else {
      linesUsed += 1
      if (linesUsed > maxLines) return false
      currentLine = words[i]
      if (measureSupersampledWidth(ctx, currentLine, font, minFontSize, spacing) > maxW) {
        return false
      }
    }
  }
  const blockH = linesUsed * (minFontSize * capRatio) + (linesUsed - 1) * (minFontSize * 0.25)
  return blockH <= maxH + 0.05
}

// Split a long message into word-boundary pages so every page fits in <= 3 lines at >= minCapH
function paginateText(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxW: number,
  maxH: number,
  minCapH: number,
  font: FontSpec,
  spacing: string,
  capRatio: number,
  maxLines: 1 | 2 | 3 = 3
): string[] {
  const clean = normalizeUpper(rawText)
  if (!clean) return []
  const words = clean.split(' ')
  const minFontSize = Math.max(5.5, minCapH / capRatio)

  if (canFitWordsInLines(ctx, words, maxW, maxH, minFontSize, font, spacing, capRatio, maxLines)) {
    return [clean]
  }

  // Greedy word-boundary pagination: never splits a word and never drops any word
  const greedyPages: string[][] = []
  let idx = 0
  while (idx < words.length) {
    let end = idx + 1
    while (
      end < words.length &&
      canFitWordsInLines(ctx, words.slice(idx, end + 1), maxW, maxH, minFontSize, font, spacing, capRatio, maxLines)
    ) {
      end += 1
    }
    greedyPages.push(words.slice(idx, end))
    idx = end
  }

  if (greedyPages.length <= 1) {
    return [clean]
  }

  // Try balancing pages by character length when it preserves the same page count and every page fits
  const numPages = greedyPages.length
  const totalChars = words.reduce((sum, w) => sum + w.length + 1, 0)
  const targetChars = totalChars / numPages
  const balancedPages: string[][] = []
  let cursor = 0
  let balancedOk = true
  for (let p = 0; p < numPages; p++) {
    if (p === numPages - 1) {
      const slice = words.slice(cursor)
      if (
        slice.length === 0 ||
        (slice.length > 1 &&
          !canFitWordsInLines(ctx, slice, maxW, maxH, minFontSize, font, spacing, capRatio, maxLines))
      ) {
        balancedOk = false
        break
      }
      balancedPages.push(slice)
      break
    }

    const remainingPages = numPages - p - 1
    const maxEnd = words.length - remainingPages
    let bestEnd = cursor + 1
    let accChars = 0
    for (let e = cursor + 1; e <= maxEnd; e++) {
      const slice = words.slice(cursor, e)
      const fits =
        slice.length === 1 ||
        canFitWordsInLines(ctx, slice, maxW, maxH, minFontSize, font, spacing, capRatio, maxLines)
      if (!fits) break
      accChars += words[e - 1].length + 1
      bestEnd = e
      if (accChars >= targetChars) break
    }
    balancedPages.push(words.slice(cursor, bestEnd))
    cursor = bestEnd
  }

  const finalPages = balancedOk && balancedPages.length === numPages ? balancedPages : greedyPages
  return finalPages.map((pageWords) => pageWords.join(' '))
}

function fitLines(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxW: number,
  maxH: number,
  minCapH: number,
  font: FontSpec,
  spacing: string,
  capRatio: number,
  maxLineCount: 1 | 2 | 3 = 3,
  noTruncate = false
): FittedLines {
  const clean = normalizeUpper(rawText)
  if (!clean) return { lines: [], fontSize: 0, capHeight: 0, lineGap: 0, blockHeight: 0, truncated: false }

  const words = clean.split(' ')
  const minFontSize = Math.max(5.5, minCapH / capRatio)
  const refSize = 32

  let winner: FittedLines | null = null

  const lineOptions: Array<1 | 2 | 3> = maxLineCount === 1 ? [1] : maxLineCount === 2 ? [1, 2] : [1, 2, 3]
  for (const n of lineOptions) {
    const lines = bestPartition(ctx, words, n, font, spacing)
    if (!lines) continue

    const heightFactor = n * capRatio + (n - 1) * 0.25
    const maxByH = maxH / heightFactor
    if (!noTruncate && maxByH < minFontSize * 0.85) continue

    let maxRefW = 0
    for (const line of lines) {
      maxRefW = Math.max(maxRefW, measureSupersampledWidth(ctx, line, font, refSize, spacing))
    }
    if (maxRefW <= 0) continue

    const maxByW = maxW * (refSize / maxRefW)
    let size = Math.min(maxByH, maxByW)
    let fittedLines = lines
    let truncated = false

    // If a line is too wide even at minimum readable size, either scale down (when noTruncate) or shorten with trailing dot
    if (size < minFontSize && maxByH >= minFontSize && !noTruncate) {
      size = Math.min(maxByH, minFontSize)
      fittedLines = lines.map((line) => truncateSupersampledToWidth(ctx, line, maxW, font, size, spacing))
      truncated = fittedLines.some((line, idx) => line !== lines[idx])
    } else {
      for (let iter = 0; iter < 3; iter++) {
        let widest = 0
        for (const line of fittedLines) {
          widest = Math.max(widest, measureSupersampledWidth(ctx, line, font, size, spacing))
        }
        if (widest <= maxW) break
        size *= (maxW / widest) * 0.99
      }
      if (size < minFontSize && maxByH >= minFontSize && !noTruncate) {
        size = Math.min(maxByH, minFontSize)
        fittedLines = lines.map((line) => truncateSupersampledToWidth(ctx, line, maxW, font, size, spacing))
        truncated = fittedLines.some((line, idx) => line !== lines[idx])
      }
    }

    const capHeight = size * capRatio
    const lineGap = size * 0.25
    const blockHeight = n * capHeight + (n - 1) * lineGap
    const keptChars = fittedLines.reduce((sum, l) => sum + l.length, 0)
    const candidate: FittedLines = { lines: fittedLines, fontSize: size, capHeight, lineGap, blockHeight, truncated }

    // Prefer non-truncated layouts; among non-truncated pick largest font size (fewer lines on tie);
    // among truncated layouts prefer preserving more of the message across lines.
    const winnerChars = winner ? winner.lines.reduce((sum, l) => sum + l.length, 0) : 0
    if (
      !winner ||
      (!candidate.truncated && winner.truncated) ||
      (!candidate.truncated && !winner.truncated && candidate.fontSize > winner.fontSize + 0.25) ||
      (candidate.truncated && winner.truncated && (keptChars > winnerChars || (keptChars === winnerChars && candidate.fontSize > winner.fontSize + 0.25)))
    ) {
      winner = candidate
    }
  }

  if (winner) return winner

  const fallbackSize = Math.min(maxH / capRatio, minFontSize)
  const fallbackLine = noTruncate ? clean : truncateSupersampledToWidth(ctx, clean, maxW, font, fallbackSize, spacing)
  return {
    lines: [fallbackLine],
    fontSize: fallbackSize,
    capHeight: fallbackSize * capRatio,
    lineGap: fallbackSize * 0.25,
    blockHeight: fallbackSize * capRatio,
    truncated: fallbackLine !== clean,
  }
}

function getProjectorMaxLines(availH: number, minCapH: number): 1 | 2 | 3 {
  for (const n of [3, 2] as const) {
    const needed = minCapH * (n + (n - 1) * PROJECTOR_LINE_GAP_RATIO)
    if (needed <= availH + 0.05) return n
  }
  return 1
}

function canFitProjectorWordsInLines(
  ctx: CanvasRenderingContext2D,
  words: string[],
  maxW: number,
  maxH: number,
  minCapH: number,
  font: FontSpec,
  spacing: string,
  capRatio: number,
  maxLines: 1 | 2 | 3
): boolean {
  if (words.length === 0) return true
  const minFontSize = minCapH / capRatio
  let linesUsed = 1
  let currentLine = words[0]
  if (measureSupersampledWidth(ctx, currentLine, font, minFontSize, spacing) > maxW) {
    return false
  }
  for (let i = 1; i < words.length; i++) {
    const candidate = `${currentLine} ${words[i]}`
    if (measureSupersampledWidth(ctx, candidate, font, minFontSize, spacing) <= maxW) {
      currentLine = candidate
    } else {
      linesUsed += 1
      if (linesUsed > maxLines) return false
      currentLine = words[i]
      if (measureSupersampledWidth(ctx, currentLine, font, minFontSize, spacing) > maxW) {
        return false
      }
    }
  }
  const blockH = minCapH * (linesUsed + (linesUsed - 1) * PROJECTOR_LINE_GAP_RATIO)
  return blockH <= maxH + 0.05
}

// Split a long projector message at spaces only so every page fits at >= PROJECTOR_MIN_CAP_DOTS
function paginateProjectorText(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxW: number,
  maxH: number,
  minCapH: number,
  font: FontSpec,
  spacing: string,
  capRatio: number
): string[] {
  const clean = normalizeUpper(rawText)
  if (!clean) return []
  const words = clean.split(' ')
  const maxLines = getProjectorMaxLines(maxH, minCapH)

  if (
    words.length === 1 ||
    canFitProjectorWordsInLines(ctx, words, maxW, maxH, minCapH, font, spacing, capRatio, maxLines)
  ) {
    return [clean]
  }

  const greedyPages: string[][] = []
  let idx = 0
  while (idx < words.length) {
    let end = idx + 1
    while (
      end < words.length &&
      canFitProjectorWordsInLines(ctx, words.slice(idx, end + 1), maxW, maxH, minCapH, font, spacing, capRatio, maxLines)
    ) {
      end += 1
    }
    greedyPages.push(words.slice(idx, end))
    idx = end
  }

  if (greedyPages.length <= 1) return [clean]

  const numPages = greedyPages.length
  const totalChars = words.reduce((sum, w) => sum + w.length + 1, 0)
  const targetChars = totalChars / numPages
  const balancedPages: string[][] = []
  let cursor = 0
  let balancedOk = true
  for (let p = 0; p < numPages; p++) {
    if (p === numPages - 1) {
      const slice = words.slice(cursor)
      if (
        slice.length === 0 ||
        (slice.length > 1 &&
          !canFitProjectorWordsInLines(ctx, slice, maxW, maxH, minCapH, font, spacing, capRatio, maxLines))
      ) {
        balancedOk = false
        break
      }
      balancedPages.push(slice)
      break
    }

    const remainingPages = numPages - p - 1
    const maxEnd = words.length - remainingPages
    let bestEnd = cursor + 1
    let accChars = 0
    for (let e = cursor + 1; e <= maxEnd; e++) {
      const slice = words.slice(cursor, e)
      const fits =
        slice.length === 1 ||
        canFitProjectorWordsInLines(ctx, slice, maxW, maxH, minCapH, font, spacing, capRatio, maxLines)
      if (!fits) break
      accChars += words[e - 1].length + 1
      bestEnd = e
      if (accChars >= targetChars) break
    }
    balancedPages.push(words.slice(cursor, bestEnd))
    cursor = bestEnd
  }

  const finalPages = balancedOk && balancedPages.length === numPages ? balancedPages : greedyPages
  return finalPages.map((pageWords) => pageWords.join(' '))
}

function fitProjectorLines(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxW: number,
  maxH: number,
  rows: number,
  minCapH: number,
  font: FontSpec,
  spacing: string,
  capRatio: number,
  maxLineCount: 1 | 2 | 3 = 3
): FittedLines {
  const clean = normalizeUpper(rawText)
  if (!clean) return { lines: [], fontSize: 0, capHeight: 0, lineGap: 0, blockHeight: 0, truncated: false }

  const words = clean.split(' ')
  const refSize = 32
  const allowedLines = Math.min(maxLineCount, getProjectorMaxLines(maxH, minCapH)) as 1 | 2 | 3
  const lineOptions: Array<1 | 2 | 3> = allowedLines === 1 ? [1] : allowedLines === 2 ? [1, 2] : [1, 2, 3]

  let winner: FittedLines | null = null

  for (const n of lineOptions) {
    const lines = bestPartition(ctx, words, n, font, spacing)
    if (!lines) continue

    const maxCapByBlockH = maxH / (n + (n - 1) * PROJECTOR_LINE_GAP_RATIO)
    const maxCapByLineLimit = rows * (n === 1 ? PROJECTOR_MAX_SINGLE_LINE_RATIO : PROJECTOR_MAX_MULTI_LINE_RATIO)
    const maxCapH = Math.min(maxCapByBlockH, maxCapByLineLimit)
    if (n > 1 && maxCapH < minCapH - 0.05) continue

    let maxRefW = 0
    for (const line of lines) {
      maxRefW = Math.max(maxRefW, measureSupersampledWidth(ctx, line, font, refSize, spacing))
    }
    if (maxRefW <= 0) continue

    const maxFontByH = maxCapH / capRatio
    const maxFontByW = maxW * (refSize / maxRefW)
    let fontSize = Math.min(maxFontByH, maxFontByW)
    for (let iter = 0; iter < 3; iter++) {
      let widest = 0
      for (const line of lines) {
        widest = Math.max(widest, measureSupersampledWidth(ctx, line, font, fontSize, spacing))
      }
      if (widest <= maxW) break
      fontSize *= (maxW / widest) * 0.995
    }

    let fittedLines = lines
    let truncated = false
    const effectiveMinCap = Math.min(minCapH, maxCapH)
    if (fontSize * capRatio < effectiveMinCap) {
      fontSize = effectiveMinCap / capRatio
      fittedLines = lines.map((line) => truncateSupersampledToWidth(ctx, line, maxW, font, fontSize, spacing))
      truncated = fittedLines.some((line, idx) => line !== lines[idx])
    }

    const capHeight = fontSize * capRatio
    const lineGap = capHeight * PROJECTOR_LINE_GAP_RATIO
    const blockHeight = n * capHeight + (n - 1) * lineGap
    const keptChars = fittedLines.reduce((sum, l) => sum + l.length, 0)
    const candidate: FittedLines = { lines: fittedLines, fontSize, capHeight, lineGap, blockHeight, truncated }

    const winnerChars = winner ? winner.lines.reduce((sum, l) => sum + l.length, 0) : 0
    if (
      !winner ||
      (!candidate.truncated && winner.truncated) ||
      (!candidate.truncated && !winner.truncated && candidate.capHeight > winner.capHeight + 0.15) ||
      (candidate.truncated &&
        winner.truncated &&
        (keptChars > winnerChars || (keptChars === winnerChars && candidate.capHeight > winner.capHeight + 0.15)))
    ) {
      winner = candidate
    }
  }

  if (winner) return winner

  const fallbackCapH = Math.min(minCapH, maxH, rows * PROJECTOR_MAX_SINGLE_LINE_RATIO)
  const fallbackSize = fallbackCapH / capRatio
  const fallbackLine = truncateSupersampledToWidth(ctx, clean, maxW, font, fallbackSize, spacing)
  return {
    lines: [fallbackLine],
    fontSize: fallbackSize,
    capHeight: fallbackCapH,
    lineGap: fallbackCapH * PROJECTOR_LINE_GAP_RATIO,
    blockHeight: fallbackCapH,
    truncated: fallbackLine !== clean,
  }
}

function drawSupersampledCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  font: FontSpec,
  fontSize: number,
  spacing: string
): void {
  configureFont(ctx, font, fontSize, spacing)
  ctx.textBaseline = 'alphabetic'
  const ref = ctx.measureText('H')
  const hAscent = ref.actualBoundingBoxAscent > 0 ? ref.actualBoundingBoxAscent : fontSize * 0.72
  const m = ctx.measureText(text)
  const inkLeft = m.actualBoundingBoxLeft ?? 0
  const inkRight = m.actualBoundingBoxRight ?? 0
  const offsetX = inkLeft > 0 || inkRight > 0 ? (inkLeft - inkRight) / 2 : 0
  ctx.fillText(text, cx + offsetX, cy + hAscent / 2)
}

function drawSupersampledLeftText(
  ctx: CanvasRenderingContext2D,
  text: string,
  leftX: number,
  cy: number,
  font: FontSpec,
  fontSize: number,
  spacing: string
): void {
  configureFont(ctx, font, fontSize, spacing)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const ref = ctx.measureText('H')
  const hAscent = ref.actualBoundingBoxAscent > 0 ? ref.actualBoundingBoxAscent : fontSize * 0.72
  ctx.fillText(text, leftX, cy + hAscent / 2)
}

// Downsample 4x4 supersampled pixels by average coverage; light dot when coverage >= 0.5
function downsampleSupersampledGrid(
  ctx: CanvasRenderingContext2D,
  cols: number,
  rows: number
): Grid {
  const ssW = cols * RASTER_SUPERSAMPLE
  const ssH = rows * RASTER_SUPERSAMPLE
  const grid: Grid = new Uint8Array(cols * rows)
  const pixels = ctx.getImageData(0, 0, ssW, ssH).data
  const ssStride = ssW * 4
  const thresholdSum = Math.round(255 * RASTER_SUPERSAMPLE * RASTER_SUPERSAMPLE * RASTER_COVERAGE_THRESHOLD)
  for (let r = 0; r < rows; r++) {
    const baseY = r * RASTER_SUPERSAMPLE
    const gridRow = r * cols
    for (let c = 0; c < cols; c++) {
      const baseX = c * RASTER_SUPERSAMPLE * 4
      let sum = 0
      for (let sy = 0; sy < RASTER_SUPERSAMPLE; sy++) {
        const off = (baseY + sy) * ssStride + baseX
        sum += pixels[off] + pixels[off + 4] + pixels[off + 8] + pixels[off + 12]
      }
      if (sum >= thresholdSum) grid[gridRow + c] = 1
    }
  }
  return grid
}

function rasterizeProjectorMessage(
  message: BoardMessage,
  cols: number,
  rows: number,
  offCanvas: HTMLCanvasElement
): Grid {
  const ssW = cols * RASTER_SUPERSAMPLE
  const ssH = rows * RASTER_SUPERSAMPLE
  if (offCanvas.width !== ssW) offCanvas.width = ssW
  if (offCanvas.height !== ssH) offCanvas.height = ssH
  const rctx = offCanvas.getContext('2d', { willReadFrequently: true })
  if (!rctx) return new Uint8Array(cols * rows)

  rctx.imageSmoothingEnabled = true
  rctx.fillStyle = '#000000'
  rctx.fillRect(0, 0, ssW, ssH)
  rctx.fillStyle = '#FFFFFF'
  rctx.textAlign = 'center'

  const maxW = cols * 0.9
  const maxH = rows * 0.8
  const mainCapRatio = measureCapRatio(rctx, BOARD_MAIN_FONT)
  const labelCapRatio = measureCapRatio(rctx, BOARD_LABEL_FONT)
  const cx = cols / 2

  // Label sizing: 12% of grid height, gap = 0.6 of label cap height before value
  const labelText = message.label ? normalizeUpper(message.label) : ''
  let labelCapH = labelText ? rows * PROJECTOR_LABEL_CAP_RATIO : 0
  let labelSize = labelCapH / labelCapRatio
  let fittedLabel = labelText
  if (labelText) {
    const lw = measureSupersampledWidth(rctx, labelText, BOARD_LABEL_FONT, labelSize, BOARD_LABEL_SPACING)
    if (lw > maxW) {
      labelSize *= maxW / lw
      labelCapH = labelSize * labelCapRatio
    }
    const minLabelCap = Math.min(rows * PROJECTOR_LABEL_CAP_RATIO, 8)
    if (labelCapH < minLabelCap) {
      labelCapH = minLabelCap
      labelSize = labelCapH / labelCapRatio
      fittedLabel = truncateSupersampledToWidth(
        rctx,
        labelText,
        maxW,
        BOARD_LABEL_FONT,
        labelSize,
        BOARD_LABEL_SPACING
      )
    }
  }
  const labelGap = labelText ? labelCapH * PROJECTOR_LABEL_GAP_RATIO : 0
  const labelSpace = labelText ? labelCapH + labelGap : 0

  // Optional bottom info (team and price on TOP BUY / LAST SOLD)
  let subLines: string[] = []
  let subFontSize = 0
  let subCapH = 0
  let subLineGap = 0
  let subBlockH = 0
  let subGap = 0
  if (message.kind === 'player' && (message.secondary || message.tertiary)) {
    const sec = message.secondary ? normalizeUpper(message.secondary) : ''
    const ter = message.tertiary ? normalizeUpper(message.tertiary) : ''
    const combined = sec && ter ? `${sec} - ${ter}` : sec || ter
    const targetSubCap = Math.min(rows * PROJECTOR_LABEL_CAP_RATIO, 14)
    const targetSubSize = targetSubCap / labelCapRatio
    const minSubCap = Math.min(targetSubCap, 9)

    if (sec && ter) {
      const combinedW = measureSupersampledWidth(
        rctx,
        combined,
        BOARD_LABEL_FONT,
        targetSubSize,
        BOARD_HEADLINE_SPACING
      )
      if (combinedW <= maxW) {
        subCapH = targetSubCap
        subFontSize = targetSubSize
        subLines = [combined]
        subBlockH = subCapH
      } else {
        const twoLineCap = Math.min(rows * 0.105, 12)
        const twoLineSize = twoLineCap / labelCapRatio
        const teamLine = truncateSupersampledToWidth(
          rctx,
          sec,
          maxW,
          BOARD_LABEL_FONT,
          twoLineSize,
          BOARD_HEADLINE_SPACING
        )
        const priceLine = truncateSupersampledToWidth(
          rctx,
          ter,
          maxW,
          BOARD_LABEL_FONT,
          twoLineSize,
          BOARD_HEADLINE_SPACING
        )
        subCapH = twoLineCap
        subFontSize = twoLineSize
        subLineGap = subCapH * PROJECTOR_LINE_GAP_RATIO
        subLines = [teamLine, priceLine]
        subBlockH = 2 * subCapH + subLineGap
      }
    } else if (combined) {
      let size = targetSubSize
      const w = measureSupersampledWidth(rctx, combined, BOARD_LABEL_FONT, size, BOARD_HEADLINE_SPACING)
      if (w > maxW) size *= maxW / w
      let line = combined
      if (size * labelCapRatio < minSubCap) {
        size = minSubCap / labelCapRatio
        line = truncateSupersampledToWidth(
          rctx,
          combined,
          maxW,
          BOARD_LABEL_FONT,
          size,
          BOARD_HEADLINE_SPACING
        )
      }
      subCapH = size * labelCapRatio
      subFontSize = size
      subLines = [line]
      subBlockH = subCapH
    }
    if (subLines.length > 0) subGap = subCapH * PROJECTOR_LABEL_GAP_RATIO
  }
  const subSpace = subLines.length > 0 ? subGap + subBlockH : 0

  const availMainH = Math.max(PROJECTOR_MIN_CAP_DOTS, maxH - labelSpace - subSpace)
  const mainMaxLines: 1 | 2 | 3 =
    message.kind === 'metric' ? 2 : message.kind === 'player' ? 2 : 3
  const mainFit = fitProjectorLines(
    rctx,
    message.primary,
    maxW,
    availMainH,
    rows,
    PROJECTOR_MIN_CAP_DOTS,
    BOARD_MAIN_FONT,
    BOARD_HEADLINE_SPACING,
    mainCapRatio,
    mainMaxLines
  )

  const totalH = labelSpace + mainFit.blockHeight + subSpace
  let cursorY = (rows - totalH) / 2

  if (labelText) {
    drawSupersampledCenteredText(
      rctx,
      fittedLabel,
      cx * RASTER_SUPERSAMPLE,
      (cursorY + labelCapH / 2) * RASTER_SUPERSAMPLE,
      BOARD_LABEL_FONT,
      labelSize * RASTER_SUPERSAMPLE,
      BOARD_LABEL_SPACING
    )
    cursorY += labelSpace
  }

  for (let i = 0; i < mainFit.lines.length; i++) {
    drawSupersampledCenteredText(
      rctx,
      mainFit.lines[i],
      cx * RASTER_SUPERSAMPLE,
      (cursorY + mainFit.capHeight / 2) * RASTER_SUPERSAMPLE,
      BOARD_MAIN_FONT,
      mainFit.fontSize * RASTER_SUPERSAMPLE,
      BOARD_HEADLINE_SPACING
    )
    cursorY += mainFit.capHeight + (i < mainFit.lines.length - 1 ? mainFit.lineGap : 0)
  }

  if (subLines.length > 0) {
    cursorY += subGap
    for (let i = 0; i < subLines.length; i++) {
      drawSupersampledCenteredText(
        rctx,
        subLines[i],
        cx * RASTER_SUPERSAMPLE,
        (cursorY + subCapH / 2) * RASTER_SUPERSAMPLE,
        BOARD_LABEL_FONT,
        subFontSize * RASTER_SUPERSAMPLE,
        BOARD_HEADLINE_SPACING
      )
      cursorY += subCapH + (i < subLines.length - 1 ? subLineGap : 0)
    }
  }

  return downsampleSupersampledGrid(rctx, cols, rows)
}

function wrapProjectorRollLines(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxW: number,
  fontSize: number,
  font: FontSpec,
  spacing: string
): string[] {
  const clean = normalizeUpper(rawText)
  if (!clean) return []
  const words = clean.split(' ')
  const lines: string[] = []
  let currentLine = ''

  const pushLongWord = (word: string) => {
    let remaining = word
    while (remaining.length > 0) {
      if (measureSupersampledWidth(ctx, remaining, font, fontSize, spacing) <= maxW) {
        currentLine = remaining
        return
      }
      let lo = 1
      let hi = remaining.length
      let best = 1
      while (lo <= hi) {
        const mid = (lo + hi) >> 1
        const chunk = remaining.slice(0, mid)
        if (measureSupersampledWidth(ctx, chunk, font, fontSize, spacing) <= maxW) {
          best = mid
          lo = mid + 1
        } else {
          hi = mid - 1
        }
      }
      lines.push(remaining.slice(0, best))
      remaining = remaining.slice(best)
    }
    currentLine = ''
  }

  for (const word of words) {
    if (!currentLine) {
      if (measureSupersampledWidth(ctx, word, font, fontSize, spacing) <= maxW) {
        currentLine = word
      } else {
        pushLongWord(word)
      }
    } else {
      const candidate = `${currentLine} ${word}`
      if (measureSupersampledWidth(ctx, candidate, font, fontSize, spacing) <= maxW) {
        currentLine = candidate
      } else {
        lines.push(currentLine)
        currentLine = ''
        if (measureSupersampledWidth(ctx, word, font, fontSize, spacing) <= maxW) {
          currentLine = word
        } else {
          pushLongWord(word)
        }
      }
    }
  }
  if (currentLine) lines.push(currentLine)
  return lines
}

function copyRollWindow(
  roll: RollData,
  scrollRow: number,
  cols: number,
  rows: number,
  target: Grid
): void {
  const safeRow = Math.max(0, Math.floor(scrollRow))
  const availableRows = Math.max(0, Math.min(rows, roll.maskRows - safeRow))
  if (availableRows > 0) {
    const start = safeRow * cols
    const end = start + availableRows * cols
    target.set(roll.mask.subarray(start, end), 0)
  }
  if (availableRows < rows) {
    target.fill(0, availableRows * cols)
  }
}

function rasterizeProjectorRoll(
  message: BoardMessage,
  cols: number,
  rows: number,
  offCanvas: HTMLCanvasElement
): { firstFrame: Grid; rollData: RollData | null } {
  const probeW = cols * RASTER_SUPERSAMPLE
  const probeH = rows * RASTER_SUPERSAMPLE
  if (offCanvas.width !== probeW) offCanvas.width = probeW
  if (offCanvas.height !== probeH) offCanvas.height = probeH
  const rctx = offCanvas.getContext('2d', { willReadFrequently: true })
  if (!rctx) {
    return { firstFrame: new Uint8Array(cols * rows), rollData: null }
  }

  const maxW = cols * 0.9
  const maxH = rows * 0.8
  const compact = Boolean(message.compact)
  const font = compact ? BOARD_COMPACT_FONT : BOARD_MAIN_FONT
  const minCapDots = compact ? COMPACT_MIN_CAP_DOTS : PROJECTOR_MIN_CAP_DOTS
  const mainCapRatio = measureCapRatio(rctx, font)
  const visibleLines = getProjectorMaxLines(maxH, minCapDots)
  const maxCapByBlockH = maxH / (visibleLines + (visibleLines - 1) * PROJECTOR_LINE_GAP_RATIO)
  const maxCapByLineLimit =
    rows * (visibleLines === 1 ? PROJECTOR_MAX_SINGLE_LINE_RATIO : PROJECTOR_MAX_MULTI_LINE_RATIO)
  const targetRollCapH = Math.min(
    maxCapByBlockH,
    maxCapByLineLimit,
    Math.max(minCapDots, rows * (compact ? COMPACT_CAP_ROWS_RATIO : 0.19))
  )
  let rollCapH = Math.max(Math.min(minCapDots, maxH), targetRollCapH)
  if (compact) {
    // Shrink the text just enough that the longest word fits the board without being split.
    const longestWord = normalizeUpper(message.primary)
      .split(' ')
      .reduce((longest, word) => (word.length > longest.length ? word : longest), '')
    if (longestWord) {
      const wordWidth = measureSupersampledWidth(
        rctx,
        longestWord,
        font,
        rollCapH / mainCapRatio,
        BOARD_HEADLINE_SPACING
      )
      if (wordWidth > maxW) rollCapH = Math.max(COMPACT_FLOOR_CAP_DOTS, rollCapH * (maxW / wordWidth))
    }
  }
  const rollFontSize = rollCapH / mainCapRatio

  const lines = wrapProjectorRollLines(
    rctx,
    message.primary,
    maxW,
    rollFontSize,
    font,
    BOARD_HEADLINE_SPACING
  )

  if (lines.length <= 1 && !compact) {
    return {
      firstFrame: rasterizeProjectorMessage(message, cols, rows, offCanvas),
      rollData: null
    }
  }

  const baseLineGap = rollCapH * PROJECTOR_LINE_GAP_RATIO
  const visibleBlockH = visibleLines * rollCapH + (visibleLines - 1) * baseLineGap
  const topMargin = Math.max(2, Math.floor((rows - visibleBlockH) / 2))
  const basePitch = Math.ceil(rollCapH + baseLineGap)
  const cleanEdgePitch = Math.ceil((rows - topMargin) / visibleLines)
  const maxSafePitch =
    visibleLines > 1
      ? Math.floor((rows - topMargin - Math.ceil(rollCapH) - 1) / (visibleLines - 1))
      : rows - topMargin
  const linePitch = Math.max(
    basePitch,
    Math.min(cleanEdgePitch, Math.max(basePitch, maxSafePitch))
  )

  // If all wrapped lines already fit statically on screen (e.g. a single broken long word), render centered without scrolling
  if (lines.length <= visibleLines) {
    const blockH = lines.length * rollCapH + (lines.length - 1) * baseLineGap
    const startY = (rows - blockH) / 2
    rctx.imageSmoothingEnabled = true
    rctx.fillStyle = '#000000'
    rctx.fillRect(0, 0, probeW, probeH)
    rctx.fillStyle = '#FFFFFF'
    rctx.textAlign = 'center'
    const cx = cols / 2
    for (let i = 0; i < lines.length; i++) {
      const cy = startY + i * (rollCapH + baseLineGap) + rollCapH / 2
      drawSupersampledCenteredText(
        rctx,
        lines[i],
        cx * RASTER_SUPERSAMPLE,
        cy * RASTER_SUPERSAMPLE,
        font,
        rollFontSize * RASTER_SUPERSAMPLE,
        BOARD_HEADLINE_SPACING
      )
    }
    return { firstFrame: downsampleSupersampledGrid(rctx, cols, rows), rollData: null }
  }

  const maxAllowedMaskRows = Math.max(rows, Math.floor(ROLL_MAX_SUPERSAMPLED_HEIGHT / RASTER_SUPERSAMPLE))
  const rawMaskRows = topMargin + (lines.length - 1) * linePitch + Math.ceil(rollCapH) + 4
  const maskRows = Math.max(rows, Math.min(rawMaskRows, maxAllowedMaskRows))
  const ssW = cols * RASTER_SUPERSAMPLE
  const ssH = maskRows * RASTER_SUPERSAMPLE
  if (offCanvas.width !== ssW) offCanvas.width = ssW
  if (offCanvas.height !== ssH) offCanvas.height = ssH

  rctx.imageSmoothingEnabled = true
  rctx.fillStyle = '#000000'
  rctx.fillRect(0, 0, ssW, ssH)
  rctx.fillStyle = '#FFFFFF'
  rctx.textAlign = 'center'

  const cx = cols / 2
  let lastRenderedLineIdx = 0
  for (let i = 0; i < lines.length; i++) {
    const lineTop = topMargin + i * linePitch
    if (lineTop + rollCapH > maskRows) break
    lastRenderedLineIdx = i
    drawSupersampledCenteredText(
      rctx,
      lines[i],
      cx * RASTER_SUPERSAMPLE,
      (lineTop + rollCapH / 2) * RASTER_SUPERSAMPLE,
      font,
      rollFontSize * RASTER_SUPERSAMPLE,
      BOARD_HEADLINE_SPACING
    )
  }

  const mask = downsampleSupersampledGrid(rctx, cols, maskRows)
  // Stop the roll when the last line is vertically centred on the board (not at the top margin).
  const lastLineCenter = topMargin + lastRenderedLineIdx * linePitch + rollCapH / 2
  const maxScrollRow = Math.max(0, Math.round(lastLineCenter - rows / 2))
  const rollData: RollData = {
    sourceKey: message.sourceKey,
    mask,
    cols,
    viewRows: rows,
    maskRows,
    maxScrollRow,
    rollDurationMs: computeRollDurationMs(message.primary)
  }
  const firstFrame: Grid = new Uint8Array(cols * rows)
  copyRollWindow(rollData, 0, cols, rows, firstFrame)
  return { firstFrame, rollData: maxScrollRow > 0 ? rollData : null }
}

function rasterizeStripMessage(
  message: BoardMessage,
  cols: number,
  rows: number,
  offCanvas: HTMLCanvasElement
): Grid {
  const ssW = cols * RASTER_SUPERSAMPLE
  const ssH = rows * RASTER_SUPERSAMPLE
  if (offCanvas.width !== ssW) offCanvas.width = ssW
  if (offCanvas.height !== ssH) offCanvas.height = ssH
  const rctx = offCanvas.getContext('2d', { willReadFrequently: true })
  if (!rctx) return new Uint8Array(cols * rows)

  rctx.imageSmoothingEnabled = true
  rctx.fillStyle = '#000000'
  rctx.fillRect(0, 0, ssW, ssH)
  rctx.fillStyle = '#FFFFFF'

  const maxW = cols * 0.94
  const mainCapRatio = measureCapRatio(rctx, BOARD_MAIN_FONT)
  const labelCapRatio = measureCapRatio(rctx, BOARD_LABEL_FONT)

  const labelText = message.label ? normalizeUpper(message.label) : ''
  const rawPrimary = normalizeUpper(message.primary)
  const rawSecondary = message.secondary ? normalizeUpper(message.secondary) : ''
  const rawTertiary = message.tertiary ? normalizeUpper(message.tertiary) : ''

  const targetCapH = Math.max(6, rows * STRIP_TARGET_CAP_RATIO)
  const minCapH = Math.min(targetCapH, Math.max(7, rows * STRIP_MIN_CAP_RATIO))

  const buildValueText = (p: string, s: string, t: string): string => {
    const parts = [p, s, t].filter(Boolean)
    return parts.join(' - ')
  }

  const measureStripTotal = (
    capH: number,
    lbl: string,
    val: string
  ): { totalW: number; labelW: number; valueW: number; gapW: number; labelSize: number; valueSize: number } => {
    const valueSize = capH / mainCapRatio
    const labelSize = (capH * STRIP_LABEL_SCALE) / labelCapRatio
    const labelW = lbl ? measureSupersampledWidth(rctx, lbl, BOARD_LABEL_FONT, labelSize, BOARD_LABEL_SPACING) : 0
    const valueW = val ? measureSupersampledWidth(rctx, val, BOARD_MAIN_FONT, valueSize, BOARD_HEADLINE_SPACING) : 0
    const gapW = lbl && val ? Math.max(6, capH * STRIP_LABEL_GAP_RATIO) : 0
    return { totalW: labelW + gapW + valueW, labelW, valueW, gapW, labelSize, valueSize }
  }

  let finalLabel = labelText
  let finalValue = buildValueText(rawPrimary, rawSecondary, rawTertiary)
  let capH = targetCapH

  let layout = measureStripTotal(capH, finalLabel, finalValue)
  if (layout.totalW > maxW && layout.totalW > 0) {
    capH = Math.max(minCapH, capH * (maxW / layout.totalW) * 0.995)
    layout = measureStripTotal(capH, finalLabel, finalValue)
    for (let iter = 0; iter < 2 && layout.totalW > maxW && capH > minCapH; iter++) {
      capH = Math.max(minCapH, capH * (maxW / layout.totalW) * 0.995)
      layout = measureStripTotal(capH, finalLabel, finalValue)
    }
  }

  // If still wider than maxW at minimum readable size, shorten names with trailing dot (no paging/wrapping/scrolling)
  if (layout.totalW > maxW) {
    capH = minCapH
    const valueSize = capH / mainCapRatio
    const labelSize = (capH * STRIP_LABEL_SCALE) / labelCapRatio
    const labelW = finalLabel
      ? measureSupersampledWidth(rctx, finalLabel, BOARD_LABEL_FONT, labelSize, BOARD_LABEL_SPACING)
      : 0
    const gapW = finalLabel && finalValue ? Math.max(6, capH * STRIP_LABEL_GAP_RATIO) : 0
    const valueBudget = Math.max(8, maxW - labelW - gapW)

    if (message.kind === 'player' && rawPrimary) {
      const sep = ' - '
      const sepW = measureSupersampledWidth(rctx, sep, BOARD_MAIN_FONT, valueSize, BOARD_HEADLINE_SPACING)
      const priceW = rawTertiary
        ? measureSupersampledWidth(rctx, rawTertiary, BOARD_MAIN_FONT, valueSize, BOARD_HEADLINE_SPACING)
        : 0

      if (rawSecondary && rawTertiary) {
        const nameBudget = valueBudget - priceW - sepW * 2
        if (nameBudget > 16) {
          const pW = measureSupersampledWidth(rctx, rawPrimary, BOARD_MAIN_FONT, valueSize, BOARD_HEADLINE_SPACING)
          const sW = measureSupersampledWidth(rctx, rawSecondary, BOARD_MAIN_FONT, valueSize, BOARD_HEADLINE_SPACING)
          const half = nameBudget / 2
          let pBudget = half
          let sBudget = half
          if (pW <= half) {
            pBudget = pW
            sBudget = Math.max(8, nameBudget - pW)
          } else if (sW <= half) {
            sBudget = sW
            pBudget = Math.max(8, nameBudget - sW)
          }
          const shortP = truncateSupersampledToWidth(rctx, rawPrimary, pBudget, BOARD_MAIN_FONT, valueSize, BOARD_HEADLINE_SPACING)
          const shortS = truncateSupersampledToWidth(rctx, rawSecondary, sBudget, BOARD_MAIN_FONT, valueSize, BOARD_HEADLINE_SPACING)
          finalValue = buildValueText(shortP, shortS, rawTertiary)
        } else {
          finalValue = truncateSupersampledToWidth(rctx, finalValue, valueBudget, BOARD_MAIN_FONT, valueSize, BOARD_HEADLINE_SPACING)
        }
      } else if (rawTertiary) {
        const nameBudget = valueBudget - priceW - sepW
        if (nameBudget > 10) {
          const shortP = truncateSupersampledToWidth(rctx, rawPrimary, nameBudget, BOARD_MAIN_FONT, valueSize, BOARD_HEADLINE_SPACING)
          finalValue = buildValueText(shortP, '', rawTertiary)
        } else {
          finalValue = truncateSupersampledToWidth(rctx, finalValue, valueBudget, BOARD_MAIN_FONT, valueSize, BOARD_HEADLINE_SPACING)
        }
      } else if (rawSecondary) {
        const nameBudget = valueBudget - sepW
        if (nameBudget > 16) {
          const pW = measureSupersampledWidth(rctx, rawPrimary, BOARD_MAIN_FONT, valueSize, BOARD_HEADLINE_SPACING)
          const sW = measureSupersampledWidth(rctx, rawSecondary, BOARD_MAIN_FONT, valueSize, BOARD_HEADLINE_SPACING)
          const half = nameBudget / 2
          let pBudget = half
          let sBudget = half
          if (pW <= half) {
            pBudget = pW
            sBudget = Math.max(8, nameBudget - pW)
          } else if (sW <= half) {
            sBudget = sW
            pBudget = Math.max(8, nameBudget - sW)
          }
          const shortP = truncateSupersampledToWidth(rctx, rawPrimary, pBudget, BOARD_MAIN_FONT, valueSize, BOARD_HEADLINE_SPACING)
          const shortS = truncateSupersampledToWidth(rctx, rawSecondary, sBudget, BOARD_MAIN_FONT, valueSize, BOARD_HEADLINE_SPACING)
          finalValue = buildValueText(shortP, shortS, '')
        } else {
          finalValue = truncateSupersampledToWidth(rctx, finalValue, valueBudget, BOARD_MAIN_FONT, valueSize, BOARD_HEADLINE_SPACING)
        }
      } else {
        finalValue = truncateSupersampledToWidth(rctx, rawPrimary, valueBudget, BOARD_MAIN_FONT, valueSize, BOARD_HEADLINE_SPACING)
      }
    } else if (finalValue) {
      finalValue = truncateSupersampledToWidth(rctx, finalValue, valueBudget, BOARD_MAIN_FONT, valueSize, BOARD_HEADLINE_SPACING)
    }

    layout = measureStripTotal(capH, finalLabel, finalValue)
    if (layout.totalW > maxW && finalLabel) {
      const remainingForLabel = Math.max(8, maxW - layout.valueW - layout.gapW)
      finalLabel = truncateSupersampledToWidth(
        rctx,
        finalLabel,
        remainingForLabel,
        BOARD_LABEL_FONT,
        layout.labelSize,
        BOARD_LABEL_SPACING
      )
      layout = measureStripTotal(capH, finalLabel, finalValue)
    }
  }

  const startX = Math.max(cols * 0.03, (cols - layout.totalW) / 2)
  const cy = rows / 2

  if (finalLabel) {
    drawSupersampledLeftText(
      rctx,
      finalLabel,
      startX * RASTER_SUPERSAMPLE,
      cy * RASTER_SUPERSAMPLE,
      BOARD_LABEL_FONT,
      layout.labelSize * RASTER_SUPERSAMPLE,
      BOARD_LABEL_SPACING
    )
  }

  if (finalValue) {
    const valueX = startX + (finalLabel ? layout.labelW + layout.gapW : 0)
    drawSupersampledLeftText(
      rctx,
      finalValue,
      valueX * RASTER_SUPERSAMPLE,
      cy * RASTER_SUPERSAMPLE,
      BOARD_MAIN_FONT,
      layout.valueSize * RASTER_SUPERSAMPLE,
      BOARD_HEADLINE_SPACING
    )
  }

  return downsampleSupersampledGrid(rctx, cols, rows)
}

function expandMessagesForGrid(
  rawMessages: BoardMessage[],
  cols: number,
  rows: number,
  variant: DotMatrixVariant,
  shape: DotMatrixShape,
  isCustom: boolean,
  longTextMode: DotMatrixLongTextMode,
  reducedMotion: boolean,
  offCanvas: HTMLCanvasElement
): BoardMessage[] {
  if (shape === 'strip') return rawMessages
  if (!isCustom && variant === 'page') return rawMessages
  if (rawMessages.length === 0) return rawMessages

  const ssW = cols * RASTER_SUPERSAMPLE
  const ssH = rows * RASTER_SUPERSAMPLE
  if (offCanvas.width !== ssW) offCanvas.width = ssW
  if (offCanvas.height !== ssH) offCanvas.height = ssH
  const rctx = offCanvas.getContext('2d', { willReadFrequently: true })
  if (!rctx) return rawMessages

  const maxW = cols * 0.9
  const maxH = rows * 0.8
  const mainCapRatio = measureCapRatio(rctx, BOARD_MAIN_FONT)
  const labelCapRatio = measureCapRatio(rctx, BOARD_LABEL_FONT)

  if (variant === 'projector') {
    const expanded: BoardMessage[] = []
    for (const msg of rawMessages) {
      if (msg.kind !== 'headline') {
        expanded.push(msg)
        continue
      }

      const labelText = msg.label ? normalizeUpper(msg.label) : ''
      let labelSpace = 0
      if (labelText) {
        let labelCapH = rows * PROJECTOR_LABEL_CAP_RATIO
        let labelSize = labelCapH / labelCapRatio
        const lw = measureSupersampledWidth(rctx, labelText, BOARD_LABEL_FONT, labelSize, BOARD_LABEL_SPACING)
        if (lw > maxW) {
          labelSize *= maxW / lw
          labelCapH = labelSize * labelCapRatio
        }
        labelSpace = labelCapH + labelCapH * PROJECTOR_LABEL_GAP_RATIO
      }

      const availMainH = Math.max(PROJECTOR_MIN_CAP_DOTS, maxH - labelSpace)

      if (longTextMode === 'roll' && !labelText && msg.compact && !reducedMotion) {
        expanded.push({ ...msg, roll: true })
        continue
      }

      if (longTextMode === 'roll' && !labelText) {
        const clean = normalizeUpper(msg.primary)
        const words = clean ? clean.split(' ') : []
        const maxLines = getProjectorMaxLines(availMainH, PROJECTOR_MIN_CAP_DOTS)
        const fitsSinglePage =
          words.length === 0 ||
          canFitProjectorWordsInLines(
            rctx,
            words,
            maxW,
            availMainH,
            PROJECTOR_MIN_CAP_DOTS,
            BOARD_MAIN_FONT,
            BOARD_HEADLINE_SPACING,
            mainCapRatio,
            maxLines
          )

        if (fitsSinglePage) {
          expanded.push(msg)
          continue
        }

        if (!reducedMotion) {
          expanded.push({
            ...msg,
            roll: true
          })
          continue
        }

        const pages = paginateProjectorText(
          rctx,
          msg.primary,
          maxW,
          availMainH,
          PROJECTOR_MIN_CAP_DOTS,
          BOARD_MAIN_FONT,
          BOARD_HEADLINE_SPACING,
          mainCapRatio
        )
        if (pages.length <= 1) {
          expanded.push(msg)
        } else {
          pages.forEach((pageText, pageIdx) => {
            expanded.push({
              ...msg,
              id: `${msg.id}::p${pageIdx}`,
              primary: pageText,
              ariaText: pageText,
              holdMs: computeReadingHoldMs(pageText)
            })
          })
        }
        continue
      }

      const pages = paginateProjectorText(
        rctx,
        msg.primary,
        maxW,
        availMainH,
        PROJECTOR_MIN_CAP_DOTS,
        BOARD_MAIN_FONT,
        BOARD_HEADLINE_SPACING,
        mainCapRatio
      )

      if (pages.length <= 1) {
        expanded.push(msg)
      } else {
        pages.forEach((pageText, pageIdx) => {
          expanded.push({
            ...msg,
            id: `${msg.id}::p${pageIdx}`,
            primary: pageText,
            ariaText: msg.label ? `${msg.label}: ${pageText}` : pageText,
          })
        })
      }
    }
    return expanded
  }

  const minCapH = rows * PAGE_MIN_CAP_RATIO
  const expanded: BoardMessage[] = []
  for (const msg of rawMessages) {
    if (msg.kind !== 'headline') {
      expanded.push(msg)
      continue
    }

    const labelText = msg.label ? normalizeUpper(msg.label) : ''
    let labelSpace = 0
    if (labelText) {
      let labelSize = (rows * 0.14) / labelCapRatio
      const lw = measureSupersampledWidth(rctx, labelText, BOARD_LABEL_FONT, labelSize, BOARD_LABEL_SPACING)
      if (lw > maxW) labelSize *= maxW / lw
      const labelCapH = labelSize * labelCapRatio
      labelSpace = labelCapH + labelCapH * 0.5
    }
    const availMainH = Math.max(minCapH, maxH - labelSpace)
    const pages = paginateText(rctx, msg.primary, maxW, availMainH, minCapH, BOARD_MAIN_FONT, BOARD_HEADLINE_SPACING, mainCapRatio, 3)

    if (pages.length <= 1) {
      expanded.push(msg)
    } else {
      pages.forEach((pageText, pageIdx) => {
        expanded.push({
          ...msg,
          id: `${msg.id}::p${pageIdx}`,
          primary: pageText,
          ariaText: msg.label ? `${msg.label}: ${pageText}` : pageText,
          noTruncate: true,
        })
      })
    }
  }
  return expanded
}

function isNumericDisplayValue(text: string): boolean {
  const clean = text.trim()
  return clean.length > 0 && /^[0-9,.\s+-]+$/.test(clean)
}

function largestOffComponentInBox(
  grid: Uint8Array,
  w: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): number {
  if (x1 < x0 || y1 < y0) return 0
  const visited = new Uint8Array(grid.length)
  const queue = new Int32Array(grid.length)
  let best = 0
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const idx = y * w + x
      if (grid[idx] !== 0 || visited[idx]) continue
      let head = 0
      let tail = 0
      queue[tail++] = idx
      visited[idx] = 1
      let count = 0
      while (head < tail) {
        const cur = queue[head++]
        count += 1
        const cx = cur % w
        const cy = (cur - cx) / w
        if (cx > x0) {
          const n = cur - 1
          if (grid[n] === 0 && !visited[n]) { visited[n] = 1; queue[tail++] = n }
        }
        if (cx < x1) {
          const n = cur + 1
          if (grid[n] === 0 && !visited[n]) { visited[n] = 1; queue[tail++] = n }
        }
        if (cy > y0) {
          const n = cur - w
          if (grid[n] === 0 && !visited[n]) { visited[n] = 1; queue[tail++] = n }
        }
        if (cy < y1) {
          const n = cur + w
          if (grid[n] === 0 && !visited[n]) { visited[n] = 1; queue[tail++] = n }
        }
      }
      if (count > best) best = count
    }
  }
  return best
}

function checkGlyphCounterOpen(
  ch: string,
  font: FontSpec,
  fontSizeDots: number,
  probeCanvas: HTMLCanvasElement
): boolean {
  const patchCols = Math.max(12, Math.min(64, Math.ceil(fontSizeDots * 1.5) + 6))
  const patchRows = Math.max(12, Math.min(64, Math.ceil(fontSizeDots * 1.5) + 6))
  const ssW = patchCols * RASTER_SUPERSAMPLE
  const ssH = patchRows * RASTER_SUPERSAMPLE
  if (probeCanvas.width !== ssW) probeCanvas.width = ssW
  if (probeCanvas.height !== ssH) probeCanvas.height = ssH
  const pctx = probeCanvas.getContext('2d', { willReadFrequently: true })
  if (!pctx) return true

  pctx.imageSmoothingEnabled = true
  pctx.fillStyle = '#000000'
  pctx.fillRect(0, 0, ssW, ssH)
  pctx.fillStyle = '#FFFFFF'
  pctx.textAlign = 'center'
  drawSupersampledCenteredText(
    pctx,
    ch,
    (patchCols / 2) * RASTER_SUPERSAMPLE,
    (patchRows / 2) * RASTER_SUPERSAMPLE,
    font,
    fontSizeDots * RASTER_SUPERSAMPLE,
    '0em'
  )

  const grid = downsampleSupersampledGrid(pctx, patchCols, patchRows)

  let minX = patchCols
  let maxX = -1
  let minY = patchRows
  let maxY = -1
  for (let y = 0; y < patchRows; y++) {
    const rowOff = y * patchCols
    for (let x = 0; x < patchCols; x++) {
      if (grid[rowOff + x]) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < minX || maxY < minY) return true

  const bw = maxX - minX + 1
  const bh = maxY - minY + 1
  if (bw < 3 || bh < 4) return false

  // Copy glyph into a 1-dot zero-padded buffer to separate enclosed holes from exterior background
  const pw = bw + 2
  const ph = bh + 2
  const padGrid = new Uint8Array(pw * ph)
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      padGrid[(y + 1) * pw + (x + 1)] = grid[(minY + y) * patchCols + (minX + x)]
    }
  }

  const exterior = new Uint8Array(pw * ph)
  const queue = new Int32Array(pw * ph)
  let head = 0
  let tail = 0
  exterior[0] = 1
  queue[tail++] = 0
  while (head < tail) {
    const cur = queue[head++]
    const cx = cur % pw
    const cy = (cur - cx) / pw
    if (cx > 0) {
      const n = cur - 1
      if (padGrid[n] === 0 && !exterior[n]) { exterior[n] = 1; queue[tail++] = n }
    }
    if (cx + 1 < pw) {
      const n = cur + 1
      if (padGrid[n] === 0 && !exterior[n]) { exterior[n] = 1; queue[tail++] = n }
    }
    if (cy > 0) {
      const n = cur - pw
      if (padGrid[n] === 0 && !exterior[n]) { exterior[n] = 1; queue[tail++] = n }
    }
    if (cy + 1 < ph) {
      const n = cur + pw
      if (padGrid[n] === 0 && !exterior[n]) { exterior[n] = 1; queue[tail++] = n }
    }
  }

  // Count enclosed hole components of >= 2 dots
  const visited = new Uint8Array(pw * ph)
  let bigHoles = 0
  for (let i = 0; i < padGrid.length; i++) {
    if (padGrid[i] !== 0 || exterior[i] || visited[i]) continue
    let qh = 0
    let qt = 0
    visited[i] = 1
    queue[qt++] = i
    let size = 0
    while (qh < qt) {
      const cur = queue[qh++]
      size += 1
      const cx = cur % pw
      const cy = (cur - cx) / pw
      if (cx > 0) {
        const n = cur - 1
        if (padGrid[n] === 0 && !exterior[n] && !visited[n]) { visited[n] = 1; queue[qt++] = n }
      }
      if (cx + 1 < pw) {
        const n = cur + 1
        if (padGrid[n] === 0 && !exterior[n] && !visited[n]) { visited[n] = 1; queue[qt++] = n }
      }
      if (cy > 0) {
        const n = cur - pw
        if (padGrid[n] === 0 && !exterior[n] && !visited[n]) { visited[n] = 1; queue[qt++] = n }
      }
      if (cy + 1 < ph) {
        const n = cur + pw
        if (padGrid[n] === 0 && !exterior[n] && !visited[n]) { visited[n] = 1; queue[qt++] = n }
      }
    }
    if (size >= 2) bigHoles += 1
  }

  if (ch === '8' || ch === 'B') {
    return bigHoles >= 2
  }
  if (ch === '0' || ch === '6' || ch === '9' || ch === 'O' || ch === 'D') {
    return bigHoles === 1
  }
  if (ch === 'G') {
    if (bigHoles > 0) return false
    const innerTop = minY + Math.max(2, Math.floor(bh * 0.18))
    const innerBot = maxY - Math.max(2, Math.floor(bh * 0.18))
    const bay = largestOffComponentInBox(grid, patchCols, minX + 1, innerTop, maxX - 1, innerBot)
    return bay >= 2
  }
  if (ch === 'S') {
    if (bigHoles > 0) return false
    const midY = minY + Math.floor(bh / 2)
    const innerTop = minY + Math.max(2, Math.floor(bh * 0.18))
    const innerBot = maxY - Math.max(2, Math.floor(bh * 0.18))
    const upperBay = largestOffComponentInBox(grid, patchCols, minX + 1, innerTop, maxX - 1, midY)
    const lowerBay = largestOffComponentInBox(grid, patchCols, minX + 1, midY, maxX - 1, innerBot)
    return upperBay >= 2 && lowerBay >= 2
  }
  return true
}

function checkLinesCountersOpen(
  lines: readonly string[],
  font: FontSpec,
  fontSizeDots: number,
  probeCanvas: HTMLCanvasElement
): boolean {
  const checked = new Set<string>()
  for (const line of lines) {
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (!COUNTER_CHECK_CHARS.has(ch) || checked.has(ch)) continue
      checked.add(ch)
      if (!checkGlyphCounterOpen(ch, font, fontSizeDots, probeCanvas)) {
        return false
      }
    }
  }
  return true
}

function fitPhonePageLines(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxW: number,
  maxH: number,
  rows: number,
  minCapH: number,
  singleLineMaxRatio: number,
  spacing: string,
  maxLineCount: 1 | 2 | 3,
  forceWeight600: boolean,
  noTruncate = false
): FittedLines & { font: FontSpec } {
  const clean = normalizeUpper(rawText)
  const fallbackFont = forceWeight600 || minCapH < PHONE_WEIGHT_600_THRESHOLD_CAP ? BOARD_LABEL_FONT : BOARD_MAIN_FONT
  if (!clean) {
    return { lines: [], fontSize: 0, capHeight: 0, lineGap: 0, blockHeight: 0, truncated: false, font: fallbackFont }
  }

  const words = clean.split(' ')
  const refSize = 32
  const lineOptions: Array<1 | 2 | 3> = maxLineCount === 1 ? [1] : maxLineCount === 2 ? [1, 2] : [1, 2, 3]
  const capRatio700 = measureCapRatio(ctx, BOARD_MAIN_FONT)
  const capRatio600 = measureCapRatio(ctx, BOARD_LABEL_FONT)

  let winner: (FittedLines & { font: FontSpec }) | null = null

  for (const n of lineOptions) {
    const maxCapByBlockH = maxH / (n + (n - 1) * PHONE_LINE_GAP_RATIO)
    const maxCapByLineLimit = rows * (n === 1 ? singleLineMaxRatio : PHONE_MAIN_MAX_MULTI_RATIO)
    const maxCapH = Math.min(maxCapByBlockH, maxCapByLineLimit)
    if (n > 1 && maxCapH < minCapH - 0.05) continue

    const prelimFont = forceWeight600 || maxCapH < PHONE_WEIGHT_600_THRESHOLD_CAP ? BOARD_LABEL_FONT : BOARD_MAIN_FONT
    const lines = bestPartition(ctx, words, n, prelimFont, spacing)
    if (!lines) continue

    const solveForFont = (font: FontSpec, capRatio: number): FittedLines & { font: FontSpec } => {
      let maxRefW = 0
      for (const line of lines) {
        maxRefW = Math.max(maxRefW, measureSupersampledWidth(ctx, line, font, refSize, spacing))
      }
      const maxFontByH = maxCapH / capRatio
      const maxFontByW = maxRefW > 0 ? maxW * (refSize / maxRefW) : maxFontByH
      let fontSize = Math.min(maxFontByH, maxFontByW)
      for (let iter = 0; iter < 3; iter++) {
        let widest = 0
        for (const line of lines) {
          widest = Math.max(widest, measureSupersampledWidth(ctx, line, font, fontSize, spacing))
        }
        if (widest <= maxW) break
        fontSize *= (maxW / widest) * 0.995
      }

      let fittedLines = lines
      let truncated = false
      const effectiveMinCap = Math.min(minCapH, maxCapH)
      if (!noTruncate && fontSize * capRatio < effectiveMinCap) {
        fontSize = effectiveMinCap / capRatio
        fittedLines = lines.map((line) => truncateSupersampledToWidth(ctx, line, maxW, font, fontSize, spacing))
        truncated = fittedLines.some((line, idx) => line !== lines[idx])
      }

      const capHeight = fontSize * capRatio
      const lineGap = capHeight * PHONE_LINE_GAP_RATIO
      const blockHeight = n * capHeight + (n - 1) * lineGap
      return { lines: fittedLines, fontSize, capHeight, lineGap, blockHeight, truncated, font }
    }

    let candidate = solveForFont(prelimFont, prelimFont.weight === 600 ? capRatio600 : capRatio700)
    // Switch to DM Sans 600 whenever chosen cap height falls below 18 dots
    if (!forceWeight600 && candidate.font.weight === 700 && candidate.capHeight < PHONE_WEIGHT_600_THRESHOLD_CAP) {
      candidate = solveForFont(BOARD_LABEL_FONT, capRatio600)
    }

    const winnerChars = winner ? winner.lines.reduce((sum, l) => sum + l.length, 0) : 0
    const keptChars = candidate.lines.reduce((sum, l) => sum + l.length, 0)
    if (
      !winner ||
      (!candidate.truncated && winner.truncated) ||
      (!candidate.truncated && !winner.truncated && candidate.capHeight > winner.capHeight + 0.15) ||
      (candidate.truncated &&
        winner.truncated &&
        (keptChars > winnerChars || (keptChars === winnerChars && candidate.capHeight > winner.capHeight + 0.15)))
    ) {
      winner = candidate
    }
  }

  if (winner) return winner

  const fallbackCapH = Math.min(minCapH, maxH, rows * singleLineMaxRatio)
  const font = forceWeight600 || fallbackCapH < PHONE_WEIGHT_600_THRESHOLD_CAP ? BOARD_LABEL_FONT : BOARD_MAIN_FONT
  const capRatio = font.weight === 600 ? capRatio600 : capRatio700
  const fallbackSize = fallbackCapH / capRatio
  const fallbackLine = noTruncate
    ? clean
    : truncateSupersampledToWidth(ctx, clean, maxW, font, fallbackSize, spacing)
  return {
    lines: [fallbackLine],
    fontSize: fallbackSize,
    capHeight: fallbackCapH,
    lineGap: fallbackCapH * PHONE_LINE_GAP_RATIO,
    blockHeight: fallbackCapH,
    truncated: fallbackLine !== clean,
    font,
  }
}

function rasterizePhonePageMessage(
  message: BoardMessage,
  cols: number,
  rows: number,
  offCanvas: HTMLCanvasElement,
  probeCanvas: HTMLCanvasElement
): Grid {
  const ssW = cols * RASTER_SUPERSAMPLE
  const ssH = rows * RASTER_SUPERSAMPLE
  if (offCanvas.width !== ssW) offCanvas.width = ssW
  if (offCanvas.height !== ssH) offCanvas.height = ssH
  const rctx = offCanvas.getContext('2d', { willReadFrequently: true })
  if (!rctx) return new Uint8Array(cols * rows)

  rctx.imageSmoothingEnabled = true
  rctx.fillStyle = '#000000'
  rctx.fillRect(0, 0, ssW, ssH)
  rctx.fillStyle = '#FFFFFF'
  rctx.textAlign = 'center'

  const maxW = cols * PHONE_BLOCK_MAX_W_RATIO
  const maxH = rows * PHONE_BLOCK_MAX_H_RATIO
  const labelCapRatio = measureCapRatio(rctx, BOARD_LABEL_FONT)
  const cx = cols / 2

  // Label: minimum 9 dots, target 12% of grid height, letter spacing 0.1em
  const labelText = message.label ? normalizeUpper(message.label) : ''
  let labelCapH = labelText ? Math.max(PHONE_LABEL_MIN_CAP_DOTS, rows * PHONE_LABEL_TARGET_RATIO) : 0
  let labelSize = labelCapH / labelCapRatio
  let fittedLabel = labelText
  if (labelText) {
    const lw = measureSupersampledWidth(rctx, labelText, BOARD_LABEL_FONT, labelSize, PHONE_LABEL_SPACING)
    if (lw > maxW) {
      labelSize *= maxW / lw
      labelCapH = labelSize * labelCapRatio
    }
    if (labelCapH < PHONE_LABEL_MIN_CAP_DOTS) {
      labelCapH = PHONE_LABEL_MIN_CAP_DOTS
      labelSize = labelCapH / labelCapRatio
      fittedLabel = truncateSupersampledToWidth(
        rctx,
        labelText,
        maxW,
        BOARD_LABEL_FONT,
        labelSize,
        PHONE_LABEL_SPACING
      )
    }
  }

  // Optional bottom info (team and price on LAST SOLD / TOP BUY)
  let subLines: string[] = []
  let subFontSize = 0
  let subCapH = 0
  let subLineGap = 0
  let subBlockH = 0
  let subGap = 0
  if (message.kind === 'player' && (message.secondary || message.tertiary)) {
    const sec = message.secondary ? normalizeUpper(message.secondary) : ''
    const ter = message.tertiary ? normalizeUpper(message.tertiary) : ''
    const combined = sec && ter ? `${sec} - ${ter}` : sec || ter
    const targetSubCap = Math.max(PHONE_LABEL_MIN_CAP_DOTS, rows * 0.115)
    const targetSubSize = targetSubCap / labelCapRatio

    if (sec && ter) {
      const combinedW = measureSupersampledWidth(rctx, combined, BOARD_LABEL_FONT, targetSubSize, BOARD_HEADLINE_SPACING)
      if (combinedW <= maxW) {
        subCapH = targetSubCap
        subFontSize = targetSubSize
        subLines = [combined]
        subBlockH = subCapH
      } else {
        const twoLineCap = PHONE_LABEL_MIN_CAP_DOTS
        const twoLineSize = twoLineCap / labelCapRatio
        const teamLine = truncateSupersampledToWidth(rctx, sec, maxW, BOARD_LABEL_FONT, twoLineSize, BOARD_HEADLINE_SPACING)
        const priceLine = truncateSupersampledToWidth(rctx, ter, maxW, BOARD_LABEL_FONT, twoLineSize, BOARD_HEADLINE_SPACING)
        subCapH = twoLineCap
        subFontSize = twoLineSize
        subLineGap = subCapH * 0.25
        subLines = [teamLine, priceLine]
        subBlockH = 2 * subCapH + subLineGap
      }
    } else if (combined) {
      let size = targetSubSize
      const w = measureSupersampledWidth(rctx, combined, BOARD_LABEL_FONT, size, BOARD_HEADLINE_SPACING)
      if (w > maxW) size *= maxW / w
      let line = combined
      if (size * labelCapRatio < PHONE_LABEL_MIN_CAP_DOTS) {
        size = PHONE_LABEL_MIN_CAP_DOTS / labelCapRatio
        line = truncateSupersampledToWidth(rctx, combined, maxW, BOARD_LABEL_FONT, size, BOARD_HEADLINE_SPACING)
      }
      subCapH = size * labelCapRatio
      subFontSize = size
      subLines = [line]
      subBlockH = subCapH
    }
    if (subLines.length > 0) subGap = subCapH * (subLines.length >= 2 ? 0.36 : 0.48)
  }
  const effectiveLabelGap = labelText ? labelCapH * (subLines.length >= 2 ? 0.38 : 0.5) : 0
  const effectiveLabelSpace = labelText ? labelCapH + effectiveLabelGap : 0
  const subSpace = subLines.length > 0 ? subGap + subBlockH : 0

  const availMainH = Math.max(PHONE_MAIN_MIN_CAP_DOTS, maxH - effectiveLabelSpace - subSpace)
  const digitsWithLabel = Boolean(labelText) && isNumericDisplayValue(message.primary)
  const singleLineMaxRatio = digitsWithLabel ? PHONE_DIGIT_WITH_LABEL_MAX_RATIO : PHONE_MAIN_MAX_SINGLE_RATIO
  const mainMaxLines: 1 | 2 | 3 = digitsWithLabel ? 1 : 3
  const noTruncateMain = digitsWithLabel || Boolean(message.noTruncate)
  let mainSpacing = BOARD_HEADLINE_SPACING
  let mainMinCap = PHONE_MAIN_MIN_CAP_DOTS

  let mainFit = fitPhonePageLines(
    rctx,
    message.primary,
    maxW,
    availMainH,
    rows,
    mainMinCap,
    singleLineMaxRatio,
    mainSpacing,
    mainMaxLines,
    false,
    noTruncateMain
  )

  // On narrow screens a long word can be too wide at the normal minimum letter height.
  // Rather than cutting letters off (AUCTION -> AUCTIO.), let the text go a little smaller first.
  if (mainFit.truncated && !noTruncateMain && availMainH > PHONE_MAIN_FLOOR_CAP_DOTS) {
    const relaxedFit = fitPhonePageLines(
      rctx,
      message.primary,
      maxW,
      availMainH,
      rows,
      PHONE_MAIN_FLOOR_CAP_DOTS,
      singleLineMaxRatio,
      mainSpacing,
      mainMaxLines,
      false,
      noTruncateMain
    )
    const keptChars = (fit: { lines: string[] }) => fit.lines.reduce((sum, l) => sum + l.length, 0)
    if (!relaxedFit.truncated || keptChars(relaxedFit) > keptChars(mainFit)) {
      mainFit = relaxedFit
      mainMinCap = PHONE_MAIN_FLOOR_CAP_DOTS
    }
  }

  // Verify holes of >= 2 dots stay open in 0, 6, 8, 9, O, D, B, G, S.
  // If any is closed, retry once at weight 600, then at a 1-dot larger cap height if it still fails.
  if (mainFit.lines.length > 0 && !checkLinesCountersOpen(mainFit.lines, mainFit.font, mainFit.fontSize, probeCanvas)) {
    if (mainFit.font.weight !== 600) {
      mainFit = fitPhonePageLines(
        rctx,
        message.primary,
        maxW,
        availMainH,
        rows,
        mainMinCap,
        singleLineMaxRatio,
        mainSpacing,
        mainMaxLines,
        true,
        noTruncateMain
      )
    }
    if (!checkLinesCountersOpen(mainFit.lines, mainFit.font, mainFit.fontSize, probeCanvas)) {
      const bumpedMinCap = Math.min(availMainH, mainFit.capHeight + 1)
      let bumpedSpacing = mainSpacing
      let bumpedFit = fitPhonePageLines(
        rctx,
        message.primary,
        maxW,
        availMainH,
        rows,
        bumpedMinCap,
        singleLineMaxRatio,
        bumpedSpacing,
        mainMaxLines,
        true,
        noTruncateMain
      )
      if ((bumpedFit.truncated && !mainFit.truncated) || bumpedFit.capHeight < mainFit.capHeight + 0.5) {
        const tightFit = fitPhonePageLines(
          rctx,
          message.primary,
          maxW,
          availMainH,
          rows,
          bumpedMinCap,
          singleLineMaxRatio,
          '0.02em',
          mainMaxLines,
          true,
          noTruncateMain
        )
        if ((!tightFit.truncated || mainFit.truncated) && tightFit.capHeight > mainFit.capHeight + 0.25) {
          bumpedFit = tightFit
          bumpedSpacing = '0.02em'
        }
      }
      if ((!bumpedFit.truncated || mainFit.truncated) && bumpedFit.capHeight > mainFit.capHeight + 0.1) {
        mainFit = bumpedFit
        mainSpacing = bumpedSpacing
      }
    }
  }

  // Re-ensure offCanvas is sized and clean after probe checks
  if (offCanvas.width !== ssW) offCanvas.width = ssW
  if (offCanvas.height !== ssH) offCanvas.height = ssH
  rctx.imageSmoothingEnabled = true
  rctx.fillStyle = '#000000'
  rctx.fillRect(0, 0, ssW, ssH)
  rctx.fillStyle = '#FFFFFF'
  rctx.textAlign = 'center'

  const totalH = effectiveLabelSpace + mainFit.blockHeight + subSpace
  let cursorY = (rows - totalH) / 2

  if (labelText) {
    drawSupersampledCenteredText(
      rctx,
      fittedLabel,
      cx * RASTER_SUPERSAMPLE,
      (cursorY + labelCapH / 2) * RASTER_SUPERSAMPLE,
      BOARD_LABEL_FONT,
      labelSize * RASTER_SUPERSAMPLE,
      PHONE_LABEL_SPACING
    )
    cursorY += effectiveLabelSpace
  }

  for (let i = 0; i < mainFit.lines.length; i++) {
    drawSupersampledCenteredText(
      rctx,
      mainFit.lines[i],
      cx * RASTER_SUPERSAMPLE,
      (cursorY + mainFit.capHeight / 2) * RASTER_SUPERSAMPLE,
      mainFit.font,
      mainFit.fontSize * RASTER_SUPERSAMPLE,
      mainSpacing
    )
    cursorY += mainFit.capHeight + (i < mainFit.lines.length - 1 ? mainFit.lineGap : 0)
  }

  if (subLines.length > 0) {
    cursorY += subGap
    for (let i = 0; i < subLines.length; i++) {
      drawSupersampledCenteredText(
        rctx,
        subLines[i],
        cx * RASTER_SUPERSAMPLE,
        (cursorY + subCapH / 2) * RASTER_SUPERSAMPLE,
        BOARD_LABEL_FONT,
        subFontSize * RASTER_SUPERSAMPLE,
        BOARD_HEADLINE_SPACING
      )
      cursorY += subCapH + (i < subLines.length - 1 ? subLineGap : 0)
    }
  }

  return downsampleSupersampledGrid(rctx, cols, rows)
}

function rasterizeMessage(
  message: BoardMessage,
  cols: number,
  rows: number,
  variant: DotMatrixVariant,
  shape: DotMatrixShape,
  isPhonePage: boolean,
  offCanvas: HTMLCanvasElement,
  probeCanvas?: HTMLCanvasElement
): Grid {
  if (shape === 'strip') {
    return rasterizeStripMessage(message, cols, rows, offCanvas)
  }
  if (variant === 'projector') {
    return rasterizeProjectorMessage(message, cols, rows, offCanvas)
  }
  if (isPhonePage) {
    return rasterizePhonePageMessage(message, cols, rows, offCanvas, probeCanvas ?? offCanvas)
  }

  const ssW = cols * RASTER_SUPERSAMPLE
  const ssH = rows * RASTER_SUPERSAMPLE
  if (offCanvas.width !== ssW) offCanvas.width = ssW
  if (offCanvas.height !== ssH) offCanvas.height = ssH
  const rctx = offCanvas.getContext('2d', { willReadFrequently: true })
  if (!rctx) return new Uint8Array(cols * rows)

  rctx.imageSmoothingEnabled = true
  rctx.fillStyle = '#000000'
  rctx.fillRect(0, 0, ssW, ssH)
  rctx.fillStyle = '#FFFFFF'
  rctx.textAlign = 'center'

  const maxW = cols * 0.9
  const maxH = rows * 0.8
  const minCapH = rows * PAGE_MIN_CAP_RATIO
  const mainCapRatio = measureCapRatio(rctx, BOARD_MAIN_FONT)
  const labelCapRatio = measureCapRatio(rctx, BOARD_LABEL_FONT)
  const cx = cols / 2

  // Label sizing: ~14% of grid height, gap = 0.5 of label size to value
  const labelText = message.label ? normalizeUpper(message.label) : ''
  let labelSize = labelText ? (rows * 0.14) / labelCapRatio : 0
  let fittedLabel = labelText
  if (labelText) {
    const lw = measureSupersampledWidth(rctx, labelText, BOARD_LABEL_FONT, labelSize, BOARD_LABEL_SPACING)
    if (lw > maxW) labelSize *= maxW / lw
    const minLabelSize = Math.max(5, (rows * 0.10) / labelCapRatio)
    if (labelSize < minLabelSize) {
      labelSize = minLabelSize
      fittedLabel = truncateSupersampledToWidth(rctx, labelText, maxW, BOARD_LABEL_FONT, labelSize, BOARD_LABEL_SPACING)
    }
  }
  const labelCapH = labelSize * labelCapRatio
  const labelGap = labelText ? labelCapH * 0.5 : 0

  // Optional bottom info (team / price on LAST SOLD & TOP BUY)
  let subFit: FittedLines | null = null
  let subGap = 0
  const hasSub = message.kind === 'player' && Boolean(message.secondary || message.tertiary)
  if (hasSub) {
    const combined =
      message.secondary && message.tertiary
        ? `${normalizeUpper(message.secondary)} - ${normalizeUpper(message.tertiary)}`
        : normalizeUpper(message.secondary ?? message.tertiary ?? '')
    const targetSubCap = rows * 0.12
    const targetSubSize = targetSubCap / labelCapRatio
    if (message.secondary && message.tertiary) {
      const oneLineW = measureSupersampledWidth(rctx, combined, BOARD_LABEL_FONT, targetSubSize, BOARD_HEADLINE_SPACING)
      if (oneLineW <= maxW) {
        subFit = fitLines(rctx, combined, maxW, targetSubCap * 1.1, rows * 0.10, BOARD_LABEL_FONT, BOARD_HEADLINE_SPACING, labelCapRatio, 1)
      } else {
        const subCap = rows * 0.105
        const subSize = subCap / labelCapRatio
        const teamLine = truncateSupersampledToWidth(rctx, normalizeUpper(message.secondary), maxW, BOARD_LABEL_FONT, subSize, BOARD_HEADLINE_SPACING)
        const priceLine = truncateSupersampledToWidth(rctx, normalizeUpper(message.tertiary), maxW, BOARD_LABEL_FONT, subSize, BOARD_HEADLINE_SPACING)
        const lg = subSize * 0.25
        subFit = { lines: [teamLine, priceLine], fontSize: subSize, capHeight: subCap, lineGap: lg, blockHeight: 2 * subCap + lg, truncated: false }
      }
    } else if (combined) {
      subFit = fitLines(rctx, combined, maxW, targetSubCap * 1.25, rows * 0.11, BOARD_LABEL_FONT, BOARD_HEADLINE_SPACING, labelCapRatio, 1)
    }
    if (subFit && subFit.lines.length > 0) subGap = subFit.capHeight * 0.5
  }

  const rawAvailMainH = Math.max(
    minCapH,
    maxH - (labelText ? labelCapH + labelGap : 0) - (subFit ? subFit.blockHeight + subGap : 0)
  )
  // Cap metric value height at 50% of grid height when a label is shown
  const availMainH = labelText && message.kind === 'metric' ? Math.min(rawAvailMainH, rows * 0.5) : rawAvailMainH
  const mainMaxLines: 1 | 2 | 3 = message.kind === 'metric' ? 1 : 3
  const effectiveMinCapH = message.kind === 'metric' ? Math.min(minCapH, 4.2) : minCapH
  const mainFit = fitLines(
    rctx,
    message.primary,
    maxW,
    availMainH,
    effectiveMinCapH,
    BOARD_MAIN_FONT,
    BOARD_HEADLINE_SPACING,
    mainCapRatio,
    mainMaxLines,
    Boolean(message.noTruncate)
  )

  const totalH =
    (labelText ? labelCapH + labelGap : 0) +
    mainFit.blockHeight +
    (subFit && subFit.lines.length > 0 ? subGap + subFit.blockHeight : 0)

  let cursorY = (rows - totalH) / 2

  if (labelText) {
    drawSupersampledCenteredText(
      rctx,
      fittedLabel,
      cx * RASTER_SUPERSAMPLE,
      (cursorY + labelCapH / 2) * RASTER_SUPERSAMPLE,
      BOARD_LABEL_FONT,
      labelSize * RASTER_SUPERSAMPLE,
      BOARD_LABEL_SPACING
    )
    cursorY += labelCapH + labelGap
  }

  for (let i = 0; i < mainFit.lines.length; i++) {
    drawSupersampledCenteredText(
      rctx,
      mainFit.lines[i],
      cx * RASTER_SUPERSAMPLE,
      (cursorY + mainFit.capHeight / 2) * RASTER_SUPERSAMPLE,
      BOARD_MAIN_FONT,
      mainFit.fontSize * RASTER_SUPERSAMPLE,
      BOARD_HEADLINE_SPACING
    )
    cursorY += mainFit.capHeight + (i < mainFit.lines.length - 1 ? mainFit.lineGap : 0)
  }

  if (subFit && subFit.lines.length > 0) {
    cursorY += subGap
    for (let i = 0; i < subFit.lines.length; i++) {
      drawSupersampledCenteredText(
        rctx,
        subFit.lines[i],
        cx * RASTER_SUPERSAMPLE,
        (cursorY + subFit.capHeight / 2) * RASTER_SUPERSAMPLE,
        BOARD_LABEL_FONT,
        subFit.fontSize * RASTER_SUPERSAMPLE,
        BOARD_HEADLINE_SPACING
      )
      cursorY += subFit.capHeight + (i < subFit.lines.length - 1 ? subFit.lineGap : 0)
    }
  }

  return downsampleSupersampledGrid(rctx, cols, rows)
}

function buildCustomMessages(inputs: DotMatrixMessageInput[]): BoardMessage[] {
  const result: BoardMessage[] = []
  inputs.forEach((item, idx) => {
    const tone: Tone = item.tone === 'green' || item.tone === 'red' ? item.tone : 'amber'
    const label = (item.label ?? '').trim()
    const value = (item.value ?? '').trim()
    const headline = (item.headline ?? '').trim()
    const secondary = (item.secondary ?? '').trim()
    const tertiary = (item.tertiary ?? '').trim()

    if (headline && (secondary || tertiary)) {
      const sourceKey = `player|${tone}|${label}|${headline}|${secondary}|${tertiary}`
      const subParts = [secondary, tertiary].filter(Boolean).join(', ')
      result.push({
        id: `custom-${idx}`,
        sourceKey,
        tone,
        kind: 'player',
        label: label || undefined,
        primary: headline,
        secondary: secondary || undefined,
        tertiary: tertiary || undefined,
        ariaText: `${label ? `${label}: ` : ''}${headline}${subParts ? `, ${subParts}` : ''}`,
      })
      return
    }

    if (label && value) {
      const sourceKey = `metric|${tone}|${label}|${value}`
      result.push({
        id: `custom-${idx}`,
        sourceKey,
        tone,
        kind: 'metric',
        label,
        primary: value,
        ariaText: `${label}: ${value}`,
        noTruncate: true,
      })
      return
    }

    const primary = headline || value || label
    if (!primary) return
    const effectiveLabel = headline && label ? label : undefined
    const compact = item.compact === true
    const sourceKey = `headline|${tone}|${effectiveLabel ?? ''}|${primary}${compact ? '|compact' : ''}`
    result.push({
      id: `custom-${idx}`,
      sourceKey,
      tone,
      kind: 'headline',
      label: effectiveLabel,
      primary,
      ariaText: effectiveLabel ? `${effectiveLabel}: ${primary}` : primary,
      noTruncate: true,
      compact: compact || undefined,
    })
  })
  return result
}

function buildMessages(
  seasonName: string | null,
  rows: PublicResultRow[]
): { messages: BoardMessage[]; latestSaleKey: string | null } {
  const messages: BoardMessage[] = []
  const season = (seasonName ?? '').trim()
  if (season) {
    messages.push({
      id: 'season',
      sourceKey: `headline|green||${season}`,
      tone: 'green',
      kind: 'headline',
      primary: season,
      ariaText: season,
    })
  }

  let soldCount = 0
  let totalSpent = 0
  let remainingCount = 0
  let unsoldCount = 0
  let lastSoldTs = -1
  let topPrice = 0
  let lastSold: PublicResultRow | null = null
  let topBuy: PublicResultRow | null = null

  for (const row of rows) {
    if (row.status === 'sold') {
      soldCount += 1
      const price = row.sale_price ?? 0
      totalSpent += price
      const ts = row.sold_at ? Date.parse(row.sold_at) : 0
      const safeTs = Number.isFinite(ts) ? ts : 0
      if (!lastSold || safeTs > lastSoldTs || (safeTs === lastSoldTs && row.athlete_code > lastSold.athlete_code)) {
        lastSold = row
        lastSoldTs = safeTs
      }
      if (price > topPrice) {
        topBuy = row
        topPrice = price
      }
    } else if (row.status === 'unsold') {
      unsoldCount += 1
    } else {
      remainingCount += 1
    }
  }

  if (soldCount > 0) {
    messages.push({
      id: 'total-sold',
      sourceKey: `metric|green|TOTAL SOLD|${soldCount}`,
      tone: 'green',
      kind: 'metric',
      label: 'TOTAL SOLD',
      primary: String(soldCount),
      ariaText: `Total sold: ${soldCount}`,
    })
  }
  if (remainingCount > 0) {
    messages.push({
      id: 'remaining',
      sourceKey: `metric|green|REMAINING|${remainingCount}`,
      tone: 'green',
      kind: 'metric',
      label: 'REMAINING',
      primary: String(remainingCount),
      ariaText: `Remaining players: ${remainingCount}`,
    })
  }
  if (totalSpent > 0) {
    const spent = formatPoints(totalSpent)
    messages.push({
      id: 'total-spent',
      sourceKey: `metric|green|TOTAL SPENT|${spent}`,
      tone: 'green',
      kind: 'metric',
      label: 'TOTAL SPENT',
      primary: spent,
      ariaText: `Total spent: ${spent}`,
    })
  }
  if (lastSold) {
    const price = lastSold.sale_price != null ? formatPoints(lastSold.sale_price) : undefined
    const team = (lastSold.team_name ?? '').trim() || undefined
    messages.push({
      id: 'last-sold',
      sourceKey: `player|green|LAST SOLD|${lastSold.name}|${team ?? ''}|${price ?? ''}`,
      tone: 'green',
      kind: 'player',
      label: 'LAST SOLD',
      primary: lastSold.name,
      secondary: team,
      tertiary: price,
      ariaText: `Last sold: ${lastSold.name}${team ? `, ${team}` : ''}${price ? `, ${price}` : ''}`,
    })
  }
  const isTopBuySameAsLastSold = Boolean(lastSold && topBuy && topBuy.player_id === lastSold.player_id)
  if (topBuy && topPrice > 0 && !isTopBuySameAsLastSold) {
    const price = formatPoints(topPrice)
    messages.push({
      id: 'top-buy',
      sourceKey: `player|green|TOP BUY|${topBuy.name}|${price}`,
      tone: 'green',
      kind: 'player',
      label: 'TOP BUY',
      primary: topBuy.name,
      secondary: price,
      ariaText: `Top buy: ${topBuy.name}, ${price}`,
    })
  }
  if (unsoldCount > 0) {
    messages.push({
      id: 'unsold',
      sourceKey: `metric|red|UNSOLD|${unsoldCount}`,
      tone: 'red',
      kind: 'metric',
      label: 'UNSOLD',
      primary: String(unsoldCount),
      ariaText: `Unsold players: ${unsoldCount}`,
    })
  }
  return {
    messages,
    latestSaleKey: lastSold ? `${lastSold.player_id}:${lastSold.sold_at ?? ''}:${lastSold.sale_price ?? ''}` : null,
  }
}

function computeGridMetrics(
  width: number,
  height: number,
  variant: DotMatrixVariant = 'page',
  shape: DotMatrixShape = '16:9',
  fineDots = false
): GridMetrics {
  const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2)
  if (shape === 'strip') {
    const pad = Math.min(8, Math.max(4, Math.round(height * 0.08)))
    const innerW = Math.max(40, width - pad * 2)
    const innerH = Math.max(16, height - pad * 2)
    const minDotDev = Math.max(2, Math.ceil(STRIP_MIN_DOT_PX * dpr))
    const rawPitch = innerH / STRIP_TARGET_ROWS
    const rawDot = Math.min(rawPitch - 1 / dpr, rawPitch / (1 + STRIP_GAP_RATIO))
    const dotFloor = Math.max(minDotDev, Math.floor(rawDot * dpr))
    const dotCeil = Math.max(minDotDev, Math.ceil(rawDot * dpr))

    let bestDotDev = dotFloor
    let bestGapDev = Math.max(1, Math.round(dotFloor * STRIP_GAP_RATIO))
    let bestErr = Infinity
    for (const candDotDev of dotFloor === dotCeil ? [dotFloor] : [dotFloor, dotCeil]) {
      const candGapDev = Math.max(1, Math.round(candDotDev * STRIP_GAP_RATIO))
      const candPitch = (candDotDev + candGapDev) / dpr
      const candRows = Math.max(8, Math.floor((innerH + candGapDev / dpr) / candPitch))
      const err = Math.abs(candRows - STRIP_TARGET_ROWS)
      if (err < bestErr) {
        bestErr = err
        bestDotDev = candDotDev
        bestGapDev = candGapDev
      }
    }

    const pitchDev = bestDotDev + bestGapDev
    const dot = bestDotDev / dpr
    const gap = bestGapDev / dpr
    const pitch = pitchDev / dpr
    const cols = Math.max(24, Math.floor((innerW + gap) / pitch))
    const rows = Math.max(8, Math.floor((innerH + gap) / pitch))
    const offsetX = Math.floor((width * dpr - (cols * pitchDev - bestGapDev)) / 2) / dpr
    const offsetY = Math.floor((height * dpr - (rows * pitchDev - bestGapDev)) / 2) / dpr
    return { width, height, dpr, dot, gap, pitch, cols, rows, offsetX, offsetY }
  }
  if (variant === 'projector') {
    const pad = Math.min(12, Math.max(6, Math.round(Math.min(width, height) * 0.015)))
    const innerW = Math.max(40, width - pad * 2)
    const innerH = Math.max(20, height - pad * 2)
    const minDotDev = Math.ceil((fineDots ? FINE_MIN_DOT_PX : PROJECTOR_MIN_DOT_PX) * dpr)
    const rawPitch = innerW / PROJECTOR_TARGET_COLS
    const rawDot = Math.min(rawPitch - 1 / dpr, rawPitch / (1 + PROJECTOR_GAP_RATIO))
    const dotFloor = Math.max(minDotDev, Math.floor(rawDot * dpr))
    const dotCeil = Math.max(minDotDev, Math.ceil(rawDot * dpr))

    let bestDotDev = dotFloor
    let bestGapDev = Math.max(1, Math.ceil(dotFloor * PROJECTOR_GAP_RATIO))
    let bestErr = Infinity
    for (const candDotDev of dotFloor === dotCeil ? [dotFloor] : [dotFloor, dotCeil]) {
      const candGapDev = Math.max(1, Math.ceil(candDotDev * PROJECTOR_GAP_RATIO))
      const candPitch = (candDotDev + candGapDev) / dpr
      const candCols = Math.max(24, Math.floor((innerW + candGapDev / dpr) / candPitch))
      const err = Math.abs(candCols - PROJECTOR_TARGET_COLS)
      if (err < bestErr) {
        bestErr = err
        bestDotDev = candDotDev
        bestGapDev = candGapDev
      }
    }

    const pitchDev = bestDotDev + bestGapDev
    const dot = bestDotDev / dpr
    const gap = bestGapDev / dpr
    const pitch = pitchDev / dpr
    const cols = Math.max(24, Math.floor((innerW + gap) / pitch))
    const rows = Math.max(18, Math.floor((innerH + gap) / pitch))
    const offsetX = Math.floor((width * dpr - (cols * pitchDev - bestGapDev)) / 2) / dpr
    const offsetY = Math.floor((height * dpr - (rows * pitchDev - bestGapDev)) / 2) / dpr
    return { width, height, dpr, dot, gap, pitch, cols, rows, offsetX, offsetY }
  }
  if (variant === 'page' && width <= PHONE_PAGE_MAX_WIDTH_PX) {
    const pad = 4
    const innerW = Math.max(40, width - pad * 2)
    const innerH = Math.max(40, height - pad * 2)
    const gapDev = 1
    const minDotDev = Math.max(2, Math.ceil(PHONE_PAGE_MIN_DOT_PX * dpr))
    const rawPitchDev = (innerW * dpr + gapDev) / PHONE_PAGE_TARGET_COLS
    const rawDotDev = rawPitchDev - gapDev
    const dotFloor = Math.max(minDotDev, Math.floor(rawDotDev))
    const dotCeil = Math.max(minDotDev, Math.ceil(rawDotDev))

    let bestDotDev = dotFloor
    let bestErr = Infinity
    for (const candDotDev of dotFloor === dotCeil ? [dotFloor] : [dotFloor, dotCeil]) {
      const candPitchDev = candDotDev + gapDev
      const candCols = Math.max(24, Math.floor((innerW * dpr + gapDev) / candPitchDev))
      const err = Math.abs(candCols - PHONE_PAGE_TARGET_COLS)
      if (err < bestErr) {
        bestErr = err
        bestDotDev = candDotDev
      }
    }

    const pitchDev = bestDotDev + gapDev
    const dot = bestDotDev / dpr
    const gap = gapDev / dpr
    const pitch = pitchDev / dpr
    const cols = Math.max(24, Math.floor((innerW * dpr + gapDev) / pitchDev))
    const rows = Math.max(18, Math.floor((innerH * dpr + gapDev) / pitchDev))
    const offsetX = Math.floor((width * dpr - (cols * pitchDev - gapDev)) / 2) / dpr
    const offsetY = Math.floor((height * dpr - (rows * pitchDev - gapDev)) / 2) / dpr
    return { width, height, dpr, dot, gap, pitch, cols, rows, offsetX, offsetY, isPhonePage: true }
  }
  const dot = width < 460 ? 4 : width < 640 ? 5 : 6
  const gap = 1
  const pitch = dot + gap
  const pad = width < 640 ? 10 : 14
  const cols = Math.max(24, Math.floor((width - pad * 2 + gap) / pitch))
  const rows = Math.max(18, Math.floor((height - pad * 2 + gap) / pitch))
  return {
    width, height, dpr, dot, gap, pitch, cols, rows,
    offsetX: Math.floor((width - (cols * pitch - gap)) / 2),
    offsetY: Math.floor((height - (rows * pitch - gap)) / 2),
  }
}

const DotMatrixBoard: React.FC<DotMatrixBoardProps> = ({
  seasonName = null,
  rows = [],
  isLoading = false,
  messages: customMessagesProp,
  holdMs = MESSAGE_HOLD_MS,
  variant = 'page',
  palette = 'page',
  shape = '16:9',
  longTextMode = 'pages',
  loop = true,
  fineDots = false,
  borderTone = 'green',
  ariaLabel,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const engineRef = useRef<{
    onDataUpdate: () => void
    onConfigChange: () => void
    startExitCrumble: () => void
  } | null>(null)

  const [liveText, setLiveText] = useState('')
  const [isPresent, safeToRemove] = usePresence()
  const safeToRemoveRef = useRef(safeToRemove)
  safeToRemoveRef.current = safeToRemove
  const prefersReducedMotion = Boolean(useReducedMotion())
  const powerAnimation = variant === 'projector'
  const [exitPhase, setExitPhase] = useState<'none' | 'crumble' | 'collapse'>('none')

  const isCustomMessages = customMessagesProp !== undefined
  const safeHoldMs = Math.max(500, Number.isFinite(holdMs) ? holdMs : MESSAGE_HOLD_MS)

  const { rawMessages, latestSaleKey } = useMemo(() => {
    if (customMessagesProp !== undefined) {
      return { rawMessages: buildCustomMessages(customMessagesProp), latestSaleKey: null }
    }
    const built = buildMessages(seasonName, rows)
    return { rawMessages: built.messages, latestSaleKey: built.latestSaleKey }
  }, [customMessagesProp, seasonName, rows])

  const stateRef = useRef({
    redBoard: borderTone === 'red',
    rawMessages: [] as BoardMessage[],
    displayMessages: [] as BoardMessage[],
    isCustomMessages,
    isLoading,
    holdMs: safeHoldMs,
    variant,
    palette,
    shape,
    fineDots,
    longTextMode,
    loop,
    powerAnimation,
    exiting: false,
    fontsReady: false,
    currentIdx: 0,
    currentId: '',
    currentSourceKey: '',
    currentKind: 'headline' as BoardMessage['kind'],
    currentLabel: '' as string,
    currentPrimary: '',
    pendingJumpId: null as string | null,
    prevSaleKey: null as string | null,
    hasHydratedSales: false,
    mode: (powerAnimation ? 'blank' : 'scanning') as
      | 'blank'
      | 'scanning'
      | 'hold'
      | 'roll'
      | 'dissolve'
      | 'tick'
      | 'exit-crumble',
    phaseStartMs: 0,
    holdRemainingMs: safeHoldMs,
    rollData: null as RollData | null,
    rollStage: 'none' as 'none' | 'hold-start' | 'scrolling' | 'hold-end',
    rollRow: 0,
    rollElapsedMs: 0,
    rollStageStartMs: 0,
    lastScanMs: 0,
    lastStaticMs: 0,
    fromGrid: new Uint8Array(0) as Grid,
    toGrid: new Uint8Array(0) as Grid,
    frameBuf: new Uint8Array(0) as Grid,
    scanGrid: new Uint8Array(0) as Grid,
    staticGrid: new Uint8Array(0) as Grid,
    delayOut: new Float32Array(0),
    delayIn: new Float32Array(0),
    fromTone: (borderTone === 'red' ? 'red' : palette === 'projector' ? 'green' : 'amber') as Tone,
    toTone: (borderTone === 'red' ? 'red' : palette === 'projector' ? 'green' : 'amber') as Tone,
    metrics: null as GridMetrics | null,
    bgCanvas: null as HTMLCanvasElement | null,
    bgKey: '',
    rasterCanvas: null as HTMLCanvasElement | null,
    probeCanvas: null as HTMLCanvasElement | null,
    visible: true,
    inView: true,
    reducedMotion: prefersReducedMotion,
    rafId: null as number | null,
    holdTimer: null as number | null,
    powerOnTimer: null as number | null,
    interruptedMidTransition: false,
  })

  useEffect(() => {
    const st = stateRef.current
    const visualChanged =
      st.variant !== variant ||
      st.palette !== palette ||
      st.shape !== shape ||
      st.longTextMode !== longTextMode ||
      (st.reducedMotion !== prefersReducedMotion && longTextMode === 'roll')
    st.holdMs = safeHoldMs
    st.variant = variant
    st.palette = palette
    st.shape = shape
    st.fineDots = fineDots
    st.longTextMode = longTextMode
    st.loop = loop
    st.powerAnimation = powerAnimation
    st.reducedMotion = prefersReducedMotion
    if (visualChanged) {
      engineRef.current?.onConfigChange()
    }
  }, [safeHoldMs, variant, palette, shape, fineDots, longTextMode, loop, powerAnimation, prefersReducedMotion])

  useEffect(() => {
    const st = stateRef.current
    st.rawMessages = rawMessages
    st.isCustomMessages = isCustomMessages
    st.isLoading = isLoading
    if (!isCustomMessages && !isLoading) {
      if (!st.hasHydratedSales) {
        st.hasHydratedSales = true
        st.prevSaleKey = latestSaleKey
      } else if (latestSaleKey && latestSaleKey !== st.prevSaleKey) {
        st.prevSaleKey = latestSaleKey
        st.pendingJumpId = 'last-sold'
      }
    }
    engineRef.current?.onDataUpdate()
  }, [isCustomMessages, isLoading, latestSaleKey, rawMessages])

  // Coordinate AnimatePresence exit: 300ms stipple crumble -> 250ms panel collapse & fade (or 200ms plain fade under reduced motion)
  useEffect(() => {
    if (!powerAnimation) {
      if (!isPresent) safeToRemoveRef.current?.()
      return
    }
    if (isPresent) {
      stateRef.current.exiting = false
      setExitPhase('none')
      return
    }

    stateRef.current.exiting = true

    if (prefersReducedMotion) {
      setExitPhase('collapse')
      const timer = window.setTimeout(() => {
        safeToRemoveRef.current?.()
      }, REDUCED_FADE_MS + 10)
      return () => window.clearTimeout(timer)
    }

    setExitPhase('crumble')
    engineRef.current?.startExitCrumble()

    const collapseTimer = window.setTimeout(() => {
      setExitPhase('collapse')
    }, EXIT_CRUMBLE_MS)

    const removeTimer = window.setTimeout(() => {
      safeToRemoveRef.current?.()
    }, EXIT_CRUMBLE_MS + EXIT_COLLAPSE_MS + 20)

    return () => {
      window.clearTimeout(collapseTimer)
      window.clearTimeout(removeTimer)
    }
  }, [isPresent, powerAnimation, prefersReducedMotion])

  useEffect(() => {
    const container = containerRef.current
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!container || !canvas || !ctx) return

    let cancelled = false
    const mountedAtMs = performance.now()
    const st = stateRef.current
    if (!st.rasterCanvas) st.rasterCanvas = document.createElement('canvas')
    if (!st.probeCanvas) st.probeCanvas = document.createElement('canvas')
    const rasterCanvas = st.rasterCanvas
    const probeCanvas = st.probeCanvas
    const motionQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
    st.reducedMotion = Boolean(motionQuery?.matches)
    st.visible = document.visibilityState !== 'hidden'

    const clearHold = () => {
      if (st.holdTimer !== null) {
        window.clearTimeout(st.holdTimer)
        st.holdTimer = null
      }
    }
    const clearPowerOnTimer = () => {
      if (st.powerOnTimer !== null) {
        window.clearTimeout(st.powerOnTimer)
        st.powerOnTimer = null
      }
    }
    const stopRaf = () => {
      if (st.rafId !== null) {
        window.cancelAnimationFrame(st.rafId)
        st.rafId = null
      }
    }
    const ensureBuffers = (n: number) => {
      if (st.delayOut.length === n) return
      st.delayOut = new Float32Array(n)
      st.delayIn = new Float32Array(n)
      st.staticGrid = new Uint8Array(n)
      st.scanGrid = new Uint8Array(n)
      st.frameBuf = new Uint8Array(n)
    }
    const populateSparse = (target: Grid, density: number) => {
      target.fill(0)
      for (let i = Math.max(4, Math.floor(target.length * density)); i > 0; i--) {
        target[Math.floor(Math.random() * target.length)] = 1
      }
    }

    const rebuildDisplayMessages = () => {
      const m = st.metrics
      if (!m || !st.fontsReady) {
        st.displayMessages = st.rawMessages
        return
      }
      st.displayMessages = expandMessagesForGrid(
        st.rawMessages,
        m.cols,
        m.rows,
        st.variant,
        st.shape,
        st.isCustomMessages,
        st.longTextMode,
        st.reducedMotion,
        rasterCanvas
      )
    }

    const getCurrentHoldMs = (): number => {
      return st.displayMessages[st.currentIdx]?.holdMs ?? st.holdMs
    }

    const buildMessageTarget = (
      msg: BoardMessage,
      m: GridMetrics
    ): { grid: Grid; rollData: RollData | null } => {
      if (msg.roll && !st.reducedMotion && st.variant === 'projector' && st.shape !== 'strip') {
        if (
          st.rollData &&
          st.rollData.sourceKey === msg.sourceKey &&
          st.rollData.cols === m.cols &&
          st.rollData.viewRows === m.rows
        ) {
          const firstFrame: Grid = new Uint8Array(m.cols * m.rows)
          copyRollWindow(st.rollData, 0, m.cols, m.rows, firstFrame)
          return { grid: firstFrame, rollData: st.rollData }
        }
        const built = rasterizeProjectorRoll(msg, m.cols, m.rows, rasterCanvas)
        return { grid: built.firstFrame, rollData: built.rollData }
      }
      return {
        grid: rasterizeMessage(
          msg,
          m.cols,
          m.rows,
          st.variant,
          st.shape,
          Boolean(m.isPhonePage),
          rasterCanvas,
          probeCanvas
        ),
        rollData: null
      }
    }

    const drawGrid = (lit: Grid, tone: Tone) => {
      const m = st.metrics
      if (!m) return
      // A red board stays red in every frame, including the blank grid before the text arrives
      const color = st.redBoard ? RED : getToneColor(st.palette, tone)
      if (st.palette === 'projector') {
        const dotDev = Math.max(1, Math.round(m.dot * m.dpr))
        const pitchDev = Math.max(1, Math.round(m.pitch * m.dpr))
        const oxDev = Math.round(m.offsetX * m.dpr)
        const oyDev = Math.round(m.offsetY * m.dpr)
        const key = `proj:${m.width}x${m.height}:${m.dpr}:${m.cols}x${m.rows}:${dotDev}:${pitchDev}:${oxDev}:${oyDev}`
        if (!st.bgCanvas || st.bgKey !== key) {
          const off = st.bgCanvas ?? document.createElement('canvas')
          off.width = Math.max(1, Math.round(m.width * m.dpr))
          off.height = Math.max(1, Math.round(m.height * m.dpr))
          const octx = off.getContext('2d')
          if (octx) {
            octx.setTransform(1, 0, 0, 1, 0, 0)
            octx.globalAlpha = 1
            octx.fillStyle = '#0B100D'
            octx.fillRect(0, 0, off.width, off.height)
            octx.fillStyle = PROJECTOR_GREEN
            octx.globalAlpha = 0.05
            for (let r = 0; r < m.rows; r++) {
              const y = oyDev + r * pitchDev
              for (let c = 0; c < m.cols; c++) {
                octx.fillRect(oxDev + c * pitchDev, y, dotDev, dotDev)
              }
            }
            st.bgCanvas = off
            st.bgKey = key
          }
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalAlpha = 1
        if (st.bgCanvas) {
          ctx.drawImage(st.bgCanvas, 0, 0)
        } else {
          ctx.fillStyle = '#0B100D'
          ctx.fillRect(0, 0, canvas.width, canvas.height)
        }
        // Flat, non-neon crisp dots at integer device pixels with no glow pass
        ctx.fillStyle = color
        for (let r = 0; r < m.rows; r++) {
          const y = oyDev + r * pitchDev
          const rowOff = r * m.cols
          for (let c = 0; c < m.cols; c++) {
            if (lit[rowOff + c]) ctx.fillRect(oxDev + c * pitchDev, y, dotDev, dotDev)
          }
        }
        return
      }

      if (m.isPhonePage) {
        const dotDev = Math.max(2, Math.round(m.dot * m.dpr))
        const pitchDev = Math.max(3, Math.round(m.pitch * m.dpr))
        const oxDev = Math.round(m.offsetX * m.dpr)
        const oyDev = Math.round(m.offsetY * m.dpr)
        const key = `phone:${m.width}x${m.height}:${m.dpr}:${m.cols}x${m.rows}:${dotDev}:${pitchDev}:${oxDev}:${oyDev}:${color}`
        if (!st.bgCanvas || st.bgKey !== key) {
          const off = st.bgCanvas ?? document.createElement('canvas')
          off.width = Math.max(1, Math.round(m.width * m.dpr))
          off.height = Math.max(1, Math.round(m.height * m.dpr))
          const octx = off.getContext('2d')
          if (octx) {
            octx.setTransform(1, 0, 0, 1, 0, 0)
            octx.clearRect(0, 0, off.width, off.height)
            octx.fillStyle = color
            octx.globalAlpha = 0.05
            for (let r = 0; r < m.rows; r++) {
              const y = oyDev + r * pitchDev
              for (let c = 0; c < m.cols; c++) {
                octx.fillRect(oxDev + c * pitchDev, y, dotDev, dotDev)
              }
            }
            st.bgCanvas = off
            st.bgKey = key
          }
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        if (st.bgCanvas) {
          ctx.globalAlpha = 1
          ctx.drawImage(st.bgCanvas, 0, 0)
        }
        ctx.fillStyle = color
        for (const pass of [0, 1] as const) {
          ctx.globalAlpha = pass === 0 ? 0.14 : 1
          const pad = pass === 0 ? -1 : 0
          const size = dotDev + (pass === 0 ? 2 : 0)
          for (let r = 0; r < m.rows; r++) {
            const y = oyDev + r * pitchDev + pad
            const rowOff = r * m.cols
            for (let c = 0; c < m.cols; c++) {
              if (lit[rowOff + c]) ctx.fillRect(oxDev + c * pitchDev + pad, y, size, size)
            }
          }
        }
        return
      }

      const key = `${m.width}x${m.height}:${m.dpr}:${m.cols}x${m.rows}:${m.dot}:${m.gap}:${color}`
      if (!st.bgCanvas || st.bgKey !== key) {
        const off = st.bgCanvas ?? document.createElement('canvas')
        off.width = Math.max(1, Math.round(m.width * m.dpr))
        off.height = Math.max(1, Math.round(m.height * m.dpr))
        const octx = off.getContext('2d')
        if (octx) {
          octx.setTransform(m.dpr, 0, 0, m.dpr, 0, 0)
          octx.clearRect(0, 0, m.width, m.height)
          octx.fillStyle = color
          octx.globalAlpha = st.redBoard ? RED_BOARD_OFF_DOT_ALPHA : 0.05
          for (let r = 0; r < m.rows; r++) {
            const y = m.offsetY + r * m.pitch
            for (let c = 0; c < m.cols; c++) octx.fillRect(m.offsetX + c * m.pitch, y, m.dot, m.dot)
          }
          st.bgCanvas = off
          st.bgKey = key
        }
      }
      ctx.setTransform(m.dpr, 0, 0, m.dpr, 0, 0)
      ctx.clearRect(0, 0, m.width, m.height)
      if (st.bgCanvas) {
        ctx.globalAlpha = 1
        ctx.drawImage(st.bgCanvas, 0, 0, m.width, m.height)
      }
      ctx.fillStyle = color
      // Page palette: subtle 2px glow halo + crisp flat lit dots without shadowBlur overhead
      for (const pass of [0, 1] as const) {
        ctx.globalAlpha = pass === 0 ? 0.14 : 1
        const pad = pass === 0 ? -1 : 0
        const size = m.dot + (pass === 0 ? 2 : 0)
        for (let r = 0; r < m.rows; r++) {
          const y = m.offsetY + r * m.pitch + pad
          const rowOff = r * m.cols
          for (let c = 0; c < m.cols; c++) {
            if (lit[rowOff + c]) ctx.fillRect(m.offsetX + c * m.pitch + pad, y, size, size)
          }
        }
      }
    }

    const scheduleHold = (ms: number) => {
      clearHold()
      if (st.exiting || !st.visible || !st.inView || st.displayMessages.length <= 1) return
      if (!st.loop && st.currentIdx >= st.displayMessages.length - 1) return
      st.holdRemainingMs = ms
      st.phaseStartMs = performance.now()
      st.holdTimer = window.setTimeout(() => {
        st.holdTimer = null
        advanceToNext()
      }, Math.max(50, ms))
    }

    const startRollEndHold = (alreadyElapsedMs = 0) => {
      clearHold()
      stopRaf()
      if (st.exiting || !st.rollData) return
      st.mode = 'roll'
      st.rollStage = 'hold-end'
      st.rollElapsedMs = Math.max(0, alreadyElapsedMs)
      if (!st.visible || !st.inView) {
        st.rollStageStartMs = 0
        return
      }
      st.rollStageStartMs = performance.now()
      const remaining = Math.max(50, ROLL_END_HOLD_MS - st.rollElapsedMs)
      st.holdTimer = window.setTimeout(() => {
        st.holdTimer = null
        if (st.exiting || st.mode !== 'roll' || !st.rollData) return
        if (st.displayMessages.length > 1) {
          advanceToNext()
        } else if (st.loop && st.displayMessages.length === 1) {
          startTransitionTo(0, 'dissolve')
        }
      }, remaining)
    }

    const startRollScrolling = (alreadyElapsedMs = 0) => {
      clearHold()
      if (st.exiting || !st.rollData) return
      st.mode = 'roll'
      st.rollStage = 'scrolling'
      st.rollElapsedMs = Math.max(0, alreadyElapsedMs)
      if (!st.visible || !st.inView) {
        st.rollStageStartMs = 0
        return
      }
      st.rollStageStartMs = performance.now()
      startRaf()
    }

    const startRollStartHold = (alreadyElapsedMs = 0) => {
      clearHold()
      stopRaf()
      if (st.exiting || !st.rollData) return
      st.mode = 'roll'
      st.rollStage = 'hold-start'
      st.rollRow = 0
      st.rollElapsedMs = Math.max(0, alreadyElapsedMs)
      if (!st.visible || !st.inView) {
        st.rollStageStartMs = 0
        return
      }
      st.rollStageStartMs = performance.now()
      const remaining = Math.max(50, ROLL_START_HOLD_MS - st.rollElapsedMs)
      st.holdTimer = window.setTimeout(() => {
        st.holdTimer = null
        if (st.exiting || st.mode !== 'roll' || !st.rollData) return
        startRollScrolling(0)
      }, remaining)
    }

    const startTransitionTo = (nextIdx: number, kind: 'dissolve' | 'tick', startAtIn = false) => {
      if (st.exiting) return
      const m = st.metrics
      const nextMsg = st.displayMessages[nextIdx]
      if (!m || !nextMsg || !st.fontsReady) return
      const { grid: nextGrid, rollData: nextRollData } = buildMessageTarget(nextMsg, m)
      st.currentIdx = nextIdx
      st.currentId = nextMsg.id
      st.currentSourceKey = nextMsg.sourceKey
      st.currentKind = nextMsg.kind
      st.currentLabel = nextMsg.label ?? ''
      st.currentPrimary = nextMsg.primary
      st.interruptedMidTransition = false
      setLiveText(nextMsg.ariaText)
      if (st.reducedMotion) {
        stopRaf()
        clearHold()
        ensureBuffers(m.cols * m.rows)
        st.rollData = null
        st.rollStage = 'none'
        st.rollRow = 0
        st.rollElapsedMs = 0
        st.toGrid = nextGrid
        st.frameBuf.set(nextGrid)
        st.toTone = nextMsg.tone
        st.mode = 'hold'
        drawGrid(st.toGrid, st.toTone)
        scheduleHold(nextMsg.holdMs ?? st.holdMs)
        return
      }
      clearHold()
      ensureBuffers(m.cols * m.rows)
      st.fromGrid =
        (st.mode === 'dissolve' || st.mode === 'roll') && st.frameBuf.length === nextGrid.length
          ? new Uint8Array(st.frameBuf)
          : st.toGrid.length === nextGrid.length
            ? new Uint8Array(st.toGrid)
            : new Uint8Array(nextGrid.length)
      st.fromTone = st.toTone
      st.toGrid = nextGrid
      st.toTone = nextMsg.tone
      st.rollData = nextRollData
      st.rollStage = 'none'
      st.rollRow = 0
      st.rollElapsedMs = 0
      for (let r = 0; r < m.rows; r++) {
        for (let c = 0; c < m.cols; c++) {
          const i = r * m.cols + c
          st.delayOut[i] = Math.random() * DISSOLVE_OUT_MS
          st.delayIn[i] =
            kind === 'tick'
              ? Math.random() * DIGIT_TICK_MS
              : ((r + c) & 1) === 0
                ? Math.random() * (DISSOLVE_IN_MS * 0.58)
                : DISSOLVE_IN_MS * 0.42 + Math.random() * (DISSOLVE_IN_MS * 0.58)
        }
      }
      st.mode = kind
      st.lastStaticMs = 0
      st.phaseStartMs = startAtIn ? performance.now() - (DISSOLVE_OUT_MS + STATIC_BURST_MS) : performance.now()
      startRaf()
    }

    const advanceToNext = () => {
      if (st.exiting || st.isLoading || st.displayMessages.length <= 1 || !st.fontsReady) return
      if (!st.loop && st.currentIdx >= st.displayMessages.length - 1) return
      let nextIdx = (st.currentIdx + 1) % st.displayMessages.length
      if (st.pendingJumpId) {
        const jumpIdx = st.displayMessages.findIndex((msg) => msg.id === st.pendingJumpId)
        st.pendingJumpId = null
        if (jumpIdx !== -1) nextIdx = jumpIdx
      }
      startTransitionTo(nextIdx, 'dissolve')
    }

    const renderFrame = (now: number) => {
      st.rafId = null
      if (!st.visible || !st.inView || !st.metrics) return
      const total = st.metrics.cols * st.metrics.rows
      ensureBuffers(total)
      if (st.mode === 'blank') {
        st.frameBuf.fill(0)
        drawGrid(st.frameBuf, st.palette === 'projector' ? 'green' : 'amber')
        return
      }
      if (st.mode === 'scanning') {
        if (now - st.lastScanMs >= SCAN_STEP_MS || st.lastScanMs === 0) {
          st.lastScanMs = now
          populateSparse(st.scanGrid, 0.022)
          drawGrid(st.scanGrid, st.palette === 'projector' ? 'green' : 'amber')
        }
        if (!st.reducedMotion) st.rafId = window.requestAnimationFrame(renderFrame)
        return
      }
      const elapsed = now - st.phaseStartMs
      const frame = st.frameBuf
      if (st.mode === 'exit-crumble') {
        if (elapsed >= EXIT_CRUMBLE_MS) {
          frame.fill(0)
          drawGrid(frame, st.fromTone)
          return
        }
        frame.fill(0)
        const inDust = elapsed >= EXIT_CRUMBLE_MS * 0.45 && elapsed <= EXIT_CRUMBLE_MS * 0.92
        if (inDust && now - st.lastStaticMs >= 42) {
          st.lastStaticMs = now
          populateSparse(st.staticGrid, 0.018)
        }
        for (let i = 0; i < total; i++) {
          if ((st.fromGrid[i] && elapsed < st.delayOut[i]) || (inDust && st.staticGrid[i])) {
            frame[i] = 1
          }
        }
        drawGrid(frame, st.fromTone)
        st.rafId = window.requestAnimationFrame(renderFrame)
        return
      }
      if (st.mode === 'tick') {
        if (elapsed >= DIGIT_TICK_MS) {
          st.mode = 'hold'
          st.interruptedMidTransition = false
          for (let i = 0; i < total; i++) frame[i] = st.toGrid[i] ? 1 : 0
          drawGrid(frame, st.toTone)
          scheduleHold(Math.max(1200, st.holdRemainingMs))
          return
        }
        for (let i = 0; i < total; i++) {
          frame[i] =
            st.fromGrid[i] === st.toGrid[i]
              ? st.toGrid[i]
              : elapsed >= st.delayIn[i]
                ? st.toGrid[i]
                : Math.random() < 0.45
                  ? 1
                  : 0
        }
        drawGrid(frame, st.toTone)
        st.rafId = window.requestAnimationFrame(renderFrame)
        return
      }
      if (st.mode === 'roll') {
        const roll = st.rollData
        if (!roll || st.rollStage !== 'scrolling') return
        const totalElapsed = st.rollElapsedMs + Math.max(0, now - st.rollStageStartMs)
        const progress = Math.min(1, totalElapsed / Math.max(1, roll.rollDurationMs))
        const nextRow =
          progress >= 1
            ? roll.maxScrollRow
            : Math.min(roll.maxScrollRow, Math.floor(progress * roll.maxScrollRow + 1e-6))
        if (nextRow !== st.rollRow) {
          st.rollRow = nextRow
          copyRollWindow(roll, nextRow, st.metrics.cols, st.metrics.rows, frame)
          drawGrid(frame, st.toTone)
        }
        if (progress >= 1) {
          startRollEndHold(0)
          return
        }
        st.rafId = window.requestAnimationFrame(renderFrame)
        return
      }
      if (st.mode === 'dissolve') {
        if (elapsed >= TOTAL_DISSOLVE_MS) {
          st.interruptedMidTransition = false
          // Final explicit snap: set every dot strictly to target mask (0 or 1)
          for (let i = 0; i < total; i++) frame[i] = st.toGrid[i] ? 1 : 0
          drawGrid(frame, st.toTone)
          if (st.rollData && !st.reducedMotion) {
            startRollStartHold(0)
            return
          }
          st.mode = 'hold'
          scheduleHold(getCurrentHoldMs())
          return
        }
        frame.fill(0)
        const inStatic = elapsed >= DISSOLVE_OUT_MS - 60 && elapsed <= DISSOLVE_OUT_MS + STATIC_BURST_MS + 40
        if (inStatic && now - st.lastStaticMs >= 42) {
          st.lastStaticMs = now
          populateSparse(st.staticGrid, 0.032)
        }
        let tone: Tone = st.fromTone
        if (elapsed < DISSOLVE_OUT_MS) {
          for (let i = 0; i < total; i++) {
            if ((st.fromGrid[i] && elapsed < st.delayOut[i]) || (inStatic && st.staticGrid[i])) frame[i] = 1
          }
        } else if (elapsed < DISSOLVE_OUT_MS + STATIC_BURST_MS) {
          tone = st.toTone
          frame.set(st.staticGrid)
        } else {
          tone = st.toTone
          const inElapsed = elapsed - (DISSOLVE_OUT_MS + STATIC_BURST_MS)
          for (let i = 0; i < total; i++) {
            if ((st.toGrid[i] && inElapsed >= st.delayIn[i]) || (inStatic && st.staticGrid[i])) frame[i] = 1
          }
        }
        drawGrid(frame, tone)
        st.rafId = window.requestAnimationFrame(renderFrame)
      }
    }

    const startRaf = () => {
      if (st.rafId === null && st.visible && st.inView) {
        st.rafId = window.requestAnimationFrame(renderFrame)
      }
    }

    const snapToCurrentTarget = (rebuildMask: boolean) => {
      stopRaf()
      clearHold()
      st.interruptedMidTransition = false
      const m = st.metrics
      if (!m) return
      const total = m.cols * m.rows
      ensureBuffers(total)
      if (rebuildMask && st.fontsReady && !st.isLoading && st.displayMessages.length > 0) {
        const idx = Math.min(st.currentIdx, st.displayMessages.length - 1)
        const msg = st.displayMessages[idx]
        st.currentIdx = idx
        st.currentId = msg.id
        st.currentSourceKey = msg.sourceKey
        st.currentKind = msg.kind
        st.currentLabel = msg.label ?? ''
        st.currentPrimary = msg.primary
        const built = buildMessageTarget(msg, m)
        st.toGrid = built.grid
        st.rollData = built.rollData
        st.rollStage = 'none'
        st.rollRow = 0
        st.rollElapsedMs = 0
        st.toTone = msg.tone
        setLiveText(msg.ariaText)
      }
      if (st.toGrid.length === total) {
        for (let i = 0; i < total; i++) st.frameBuf[i] = st.toGrid[i] ? 1 : 0
        drawGrid(st.frameBuf, st.toTone)
        if (st.rollData && !st.reducedMotion) {
          startRollStartHold(0)
          return
        }
        st.mode = 'hold'
        if (st.visible && st.inView) {
          scheduleHold(getCurrentHoldMs())
        }
      }
    }

    const syncSizeAndDraw = () => {
      // Snapshot active roll progress before resizing so fullscreen/window resizes continue smoothly without jumping
      const now = performance.now()
      const prevMetrics = st.metrics
      const wasRolling = st.mode === 'roll' && st.rollData !== null
      const prevRollSourceKey = st.rollData?.sourceKey ?? ''
      const prevRollStage = st.rollStage
      const prevRollElapsed = wasRolling
        ? st.rollElapsedMs +
          (st.rollStageStartMs > 0 && st.visible && st.inView
            ? Math.max(0, now - st.rollStageStartMs)
            : 0)
        : 0
      const prevRollProgress =
        wasRolling && st.rollData && prevRollStage === 'scrolling'
          ? Math.min(1, prevRollElapsed / Math.max(1, st.rollData.rollDurationMs))
          : prevRollStage === 'hold-end'
            ? 1
            : 0

      // Prefer untransformed layout dimensions so scaleY power-on/off never triggers bogus resizes
      const rawW = container.clientWidth || container.getBoundingClientRect().width
      const rawH = container.clientHeight || container.getBoundingClientRect().height
      const wasInTransition = st.mode === 'dissolve' || st.mode === 'tick'
      if (rawW < 10 || rawH < 10) {
        if (!st.exiting) {
          stopRaf()
          clearHold()
        }
        if (wasInTransition) st.interruptedMidTransition = true
        return
      }

      const nextMetrics = computeGridMetrics(
        Math.round(rawW),
        Math.round(rawH),
        st.variant,
        st.shape,
        st.fineDots
      )

      // Skip redundant rebuild if an active roll already matches the exact grid dimensions and config
      if (
        wasRolling &&
        !st.exiting &&
        st.fontsReady &&
        prevMetrics &&
        prevMetrics.width === nextMetrics.width &&
        prevMetrics.height === nextMetrics.height &&
        prevMetrics.dpr === nextMetrics.dpr &&
        prevMetrics.cols === nextMetrics.cols &&
        prevMetrics.rows === nextMetrics.rows &&
        st.rollData &&
        st.rollData.cols === nextMetrics.cols &&
        st.rollData.viewRows === nextMetrics.rows &&
        !st.reducedMotion &&
        st.longTextMode === 'roll'
      ) {
        return
      }

      // Cancel any active dissolve/tick/roll frame loop before resizing and snapping to the rebuilt target mask
      if (!st.exiting) {
        stopRaf()
        clearHold()
        st.interruptedMidTransition = false
      }
      const m = nextMetrics
      st.metrics = m
      canvas.width = Math.round(m.width * m.dpr)
      canvas.height = Math.round(m.height * m.dpr)
      st.bgKey = ''
      const total = m.cols * m.rows
      ensureBuffers(total)
      rebuildDisplayMessages()

      if (st.exiting) {
        st.frameBuf.fill(0)
        drawGrid(st.frameBuf, st.fromTone)
        return
      }

      if (st.mode === 'blank' && st.powerAnimation && !st.reducedMotion) {
        st.frameBuf.fill(0)
        drawGrid(st.frameBuf, st.palette === 'projector' ? 'green' : 'amber')
        return
      }

      if (!st.fontsReady || st.isLoading || st.displayMessages.length === 0) {
        st.rollData = null
        st.rollStage = 'none'
        st.rollRow = 0
        st.rollElapsedMs = 0
        if (st.powerAnimation) {
          st.mode = 'blank'
          st.frameBuf.fill(0)
          drawGrid(st.frameBuf, st.palette === 'projector' ? 'green' : 'amber')
          return
        }
        st.mode = 'scanning'
        populateSparse(st.scanGrid, 0.022)
        drawGrid(st.scanGrid, st.palette === 'projector' ? 'green' : 'amber')
        if (!st.reducedMotion) startRaf()
        return
      }

      const idx = Math.min(st.currentIdx, st.displayMessages.length - 1)
      const msg = st.displayMessages[idx]
      st.currentIdx = idx
      st.currentId = msg.id
      st.currentSourceKey = msg.sourceKey
      st.currentKind = msg.kind
      st.currentLabel = msg.label ?? ''
      st.currentPrimary = msg.primary
      const built = buildMessageTarget(msg, m)
      st.toGrid = built.grid
      st.rollData = built.rollData
      st.toTone = msg.tone
      setLiveText(msg.ariaText)

      if (built.rollData && !st.reducedMotion) {
        const sameRollingMessage = wasRolling && prevRollSourceKey === msg.sourceKey
        if (sameRollingMessage && prevRollStage === 'scrolling') {
          const restoredRow = Math.min(
            built.rollData.maxScrollRow,
            Math.round(prevRollProgress * built.rollData.maxScrollRow)
          )
          st.rollRow = restoredRow
          copyRollWindow(built.rollData, restoredRow, m.cols, m.rows, st.frameBuf)
          drawGrid(st.frameBuf, st.toTone)
          startRollScrolling(prevRollProgress * built.rollData.rollDurationMs)
          return
        }
        if (sameRollingMessage && prevRollStage === 'hold-end') {
          st.rollRow = built.rollData.maxScrollRow
          copyRollWindow(built.rollData, st.rollRow, m.cols, m.rows, st.frameBuf)
          drawGrid(st.frameBuf, st.toTone)
          startRollEndHold(prevRollElapsed)
          return
        }
        if (sameRollingMessage && prevRollStage === 'hold-start') {
          st.rollRow = 0
          for (let i = 0; i < total; i++) st.frameBuf[i] = st.toGrid[i] ? 1 : 0
          drawGrid(st.frameBuf, st.toTone)
          startRollStartHold(prevRollElapsed)
          return
        }
        st.rollRow = 0
        for (let i = 0; i < total; i++) st.frameBuf[i] = st.toGrid[i] ? 1 : 0
        drawGrid(st.frameBuf, st.toTone)
        startRollStartHold(0)
        return
      }

      st.rollStage = 'none'
      st.rollRow = 0
      st.rollElapsedMs = 0
      for (let i = 0; i < total; i++) st.frameBuf[i] = st.toGrid[i] ? 1 : 0
      st.mode = 'hold'
      drawGrid(st.frameBuf, st.toTone)
      scheduleHold(msg.holdMs ?? st.holdMs)
    }

    engineRef.current = {
      onConfigChange: () => {
        syncSizeAndDraw()
      },
      startExitCrumble: () => {
        clearPowerOnTimer()
        clearHold()
        stopRaf()
        const m = st.metrics
        if (!m) return
        const total = m.cols * m.rows
        ensureBuffers(total)
        if (st.mode === 'blank') {
          st.frameBuf.fill(0)
          drawGrid(st.frameBuf, st.palette === 'projector' ? 'green' : 'amber')
          return
        }
        st.fromGrid =
          (st.mode === 'dissolve' || st.mode === 'roll') && st.frameBuf.length === total
            ? new Uint8Array(st.frameBuf)
            : st.toGrid.length === total
              ? new Uint8Array(st.toGrid)
              : new Uint8Array(total)
        st.fromTone = st.toTone
        st.rollData = null
        st.rollStage = 'none'
        for (let i = 0; i < total; i++) {
          st.delayOut[i] = Math.random() * EXIT_CRUMBLE_MS
        }
        st.mode = 'exit-crumble'
        st.lastStaticMs = 0
        st.phaseStartMs = performance.now()
        startRaf()
      },
      onDataUpdate: () => {
        if (st.exiting || !st.metrics || !st.fontsReady) return
        rebuildDisplayMessages()
        if (st.mode === 'blank') {
          if (st.powerOnTimer !== null) return
          if (!st.isLoading && st.displayMessages.length > 0) {
            startTransitionTo(0, 'dissolve', true)
          }
          return
        }
        if (st.isLoading || st.displayMessages.length === 0) {
          st.rollData = null
          st.rollStage = 'none'
          st.rollRow = 0
          st.rollElapsedMs = 0
          if (st.powerAnimation) {
            clearHold()
            stopRaf()
            st.mode = 'blank'
            st.frameBuf.fill(0)
            drawGrid(st.frameBuf, st.palette === 'projector' ? 'green' : 'amber')
            return
          }
          if (st.mode !== 'scanning') syncSizeAndDraw()
          return
        }
        if (st.mode === 'scanning') {
          startTransitionTo(0, 'dissolve', true)
          return
        }

        if (st.isCustomMessages) {
          // If the exact currently displayed message (including its full unpaginated sourceKey) still exists, stay on it smoothly
          const exactIdx = st.displayMessages.findIndex(
            (msg) => msg.sourceKey === st.currentSourceKey && msg.primary === st.currentPrimary
          )
          if (exactIdx !== -1) {
            const matched = st.displayMessages[exactIdx]
            st.currentIdx = exactIdx
            st.currentId = matched.id
            if (st.mode === 'hold') {
              if (st.displayMessages.length <= 1) {
                clearHold()
              } else if (st.holdTimer === null) {
                scheduleHold(matched.holdMs ?? st.holdMs)
              }
            }
            return
          }

          // If a currently shown metric kept the same label and changed value, tick the digits smoothly
          if (st.currentKind === 'metric' && st.currentLabel) {
            const metricIdx = st.displayMessages.findIndex(
              (msg) => msg.kind === 'metric' && (msg.label ?? '') === st.currentLabel
            )
            if (metricIdx !== -1) {
              st.currentIdx = metricIdx
              if (st.mode === 'hold') {
                startTransitionTo(metricIdx, 'tick')
              }
              return
            }
          }

          // Otherwise (new/edited/cleared broadcast or switched message set): dissolve within ~750ms and restart from page 1 / top
          startTransitionTo(0, 'dissolve')
          return
        }

        const sameIdx = st.displayMessages.findIndex((msg) => msg.id === st.currentId)
        if (sameIdx === -1) return
        const updated = st.displayMessages[sameIdx]
        st.currentIdx = sameIdx
        if (st.pendingJumpId === 'last-sold' && st.currentId === 'last-sold') {
          st.pendingJumpId = null
          startTransitionTo(sameIdx, 'dissolve')
        } else if (updated.kind === 'metric' && updated.primary !== st.currentPrimary && st.mode === 'hold') {
          startTransitionTo(sameIdx, 'tick')
        }
      },
    }

    const pauseAll = () => {
      stopRaf()
      if (st.mode === 'dissolve' || st.mode === 'tick') {
        st.interruptedMidTransition = true
      }
      if (st.mode === 'hold' && st.holdTimer !== null) {
        st.holdRemainingMs = Math.max(200, st.holdRemainingMs - (performance.now() - st.phaseStartMs))
      }
      if (st.mode === 'roll' && st.rollData && st.rollStageStartMs > 0) {
        st.rollElapsedMs += Math.max(0, performance.now() - st.rollStageStartMs)
        st.rollStageStartMs = 0
      }
      clearHold()
    }
    const resumeAll = () => {
      if (st.exiting || !st.visible || !st.inView) return
      if (st.interruptedMidTransition || st.mode === 'dissolve' || st.mode === 'tick') {
        // Rebuild target mask and snap cleanly so no dots remain in a half-dissolved state
        snapToCurrentTarget(true)
        return
      }
      if (st.mode === 'roll' && st.rollData) {
        if (st.rollStage === 'hold-start') {
          startRollStartHold(st.rollElapsedMs)
        } else if (st.rollStage === 'scrolling') {
          startRollScrolling(st.rollElapsedMs)
        } else if (st.rollStage === 'hold-end') {
          startRollEndHold(st.rollElapsedMs)
        }
        return
      }
      if (st.mode === 'hold') scheduleHold(st.holdRemainingMs)
      else if (st.mode === 'scanning' && st.reducedMotion) drawGrid(st.scanGrid, st.palette === 'projector' ? 'green' : 'amber')
      else if (st.mode !== 'blank') startRaf()
    }

    let resizeRaf: number | null = null
    const resizeObserver = new ResizeObserver(() => {
      if (resizeRaf !== null) window.cancelAnimationFrame(resizeRaf)
      resizeRaf = window.requestAnimationFrame(() => {
        resizeRaf = null
        syncSizeAndDraw()
      })
    })
    resizeObserver.observe(container)

    const onVisibility = () => {
      st.visible = document.visibilityState !== 'hidden'
      if (st.visible) resumeAll()
      else pauseAll()
    }
    document.addEventListener('visibilitychange', onVisibility)

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const hit = Boolean(entries[0]?.isIntersecting)
              if (hit !== st.inView) {
                st.inView = hit
                if (hit) resumeAll()
                else pauseAll()
              }
            },
            { threshold: 0.01 }
          )
        : null
    io?.observe(container)

    const onMotion = () => {
      st.reducedMotion = Boolean(motionQuery?.matches)
      if (st.longTextMode === 'roll') {
        syncSizeAndDraw()
        return
      }
      if (st.reducedMotion) {
        stopRaf()
        if (st.mode === 'dissolve' || st.mode === 'tick') {
          snapToCurrentTarget(false)
        }
      } else if (st.mode === 'scanning') {
        startRaf()
      }
    }
    motionQuery?.addEventListener?.('change', onMotion)

    syncSizeAndDraw()

    void (async () => {
      if (typeof document !== 'undefined' && document.fonts && typeof document.fonts.load === 'function') {
        try {
          await Promise.allSettled([
            document.fonts.load(`${BOARD_HEADLINE_WEIGHT} 32px ${BOARD_FONT_FAMILY}`),
            document.fonts.load(`${BOARD_LABEL_WEIGHT} 24px ${BOARD_FONT_FAMILY}`),
          ])
        } catch {
          // Fall back to Arial Black / system-ui bold
        }
      }
      if (cancelled || st.exiting) return
      st.fontsReady = true
      rebuildDisplayMessages()

      if (st.powerAnimation) {
        if (st.reducedMotion) {
          st.mode = 'hold'
          syncSizeAndDraw()
          return
        }
        const remaining = Math.max(0, POWER_ON_TEXT_DELAY_MS - (performance.now() - mountedAtMs))
        clearPowerOnTimer()
        st.powerOnTimer = window.setTimeout(() => {
          st.powerOnTimer = null
          if (cancelled || st.exiting) return
          rebuildDisplayMessages()
          if (!st.isLoading && st.displayMessages.length > 0) {
            startTransitionTo(0, 'dissolve', true)
          } else {
            syncSizeAndDraw()
          }
        }, remaining)
        return
      }

      if (!st.isLoading && st.displayMessages.length > 0 && st.mode === 'scanning') {
        startTransitionTo(0, 'dissolve', true)
      } else {
        syncSizeAndDraw()
      }
    })()

    return () => {
      cancelled = true
      engineRef.current = null
      clearPowerOnTimer()
      pauseAll()
      if (resizeRaf !== null) window.cancelAnimationFrame(resizeRaf)
      resizeObserver.disconnect()
      io?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      motionQuery?.removeEventListener?.('change', onMotion)
    }
  }, [])

  const isProjectorVariant = variant === 'projector'
  const isProjectorPalette = palette === 'projector'
  const isCollapsing = exitPhase === 'collapse'

  const { motionInitial, motionAnimate, motionTransition } = useMemo(() => {
    const rgb = borderTone === 'red' ? '255, 90, 79' : '40, 205, 150'
    const borderRest = `rgba(${rgb}, 0.55)`
    const borderFlash = borderTone === 'red' ? 'rgba(255, 170, 160, 0.95)' : 'rgba(135, 245, 205, 0.95)'
    const borderHot = `rgba(${rgb}, 1)`
    const flashGlowStart = `0 0 20px rgba(${rgb}, 0.7), inset 0 0 10px rgba(${rgb}, 0.35)`
    const flashGlowMid = `0 0 10px rgba(${rgb}, 0.3), inset 0 0 3px rgba(${rgb}, 0.12)`
    const flashGlowRest = '0 0 0px rgba(0, 0, 0, 0), inset 1px 1px 0 rgba(255, 255, 255, 0.06)'
    const collapseGlow = `0 0 10px rgba(${rgb}, 0.35), inset 0 0 0px rgba(0, 0, 0, 0)`

    return {
      motionInitial: prefersReducedMotion
        ? { opacity: 0 }
        : {
            scaleY: 0.004,
            opacity: 0.88,
            borderColor: borderHot,
            boxShadow: flashGlowStart,
          },
      motionAnimate: prefersReducedMotion
        ? { opacity: isPresent ? 1 : 0 }
        : isCollapsing
          ? {
              scaleY: 0.004,
              opacity: 0,
              borderColor: borderHot,
              boxShadow: collapseGlow,
            }
          : {
              scaleY: 1,
              opacity: 1,
              borderColor: [borderHot, borderFlash, borderRest],
              boxShadow: [flashGlowStart, flashGlowMid, flashGlowRest],
            },
      motionTransition: prefersReducedMotion
        ? { duration: REDUCED_FADE_MS / 1000, ease: 'easeOut' as const }
        : isCollapsing
          ? {
              scaleY: { duration: EXIT_COLLAPSE_MS / 1000, ease: [0.4, 0, 1, 1] as const },
              opacity: { duration: EXIT_COLLAPSE_MS / 1000, delay: 0.03, ease: 'easeIn' as const },
              borderColor: { duration: 0.14, ease: 'easeOut' as const },
              boxShadow: { duration: 0.18, ease: 'easeOut' as const },
            }
          : {
              scaleY: { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const },
              opacity: { duration: 0.18, ease: 'easeOut' as const },
              borderColor: { duration: 0.42, times: [0, 0.3, 1], ease: 'easeOut' as const },
              boxShadow: { duration: 0.42, times: [0, 0.3, 1], ease: 'easeOut' as const },
            },
    }
  }, [isCollapsing, isPresent, prefersReducedMotion, borderTone])

  const shapeClass = isProjectorVariant
    ? 'h-full'
    : shape === 'strip'
      ? 'aspect-[12/1] min-h-[44px]'
      : shape === 'wide'
        ? 'aspect-[21/9] min-h-[180px] sm:min-h-[220px]'
        : 'aspect-[4/3] sm:aspect-[16/9] min-h-[240px] sm:min-h-[320px]'

  const borderColorClass =
    borderTone === 'red' ? 'border-[rgba(255,90,79,0.55)]' : 'border-[rgba(40,205,150,0.55)]'
  const borderClass = isProjectorPalette
    ? `border-[1.5px] ${borderColorClass}`
    : `border-2 ${borderColorClass} shadow-[inset_1px_1px_0_color-mix(in_srgb,var(--on-media)_10%,transparent)]`

  const radiusClass =
    shape === 'strip' ? 'rounded-[12px]' : isProjectorVariant ? 'rounded-[16px]' : 'rounded-[14px]'
  const panelClassName = `relative w-full ${shapeClass} ${radiusClass} ${borderClass} ${borderTone === 'red' ? 'bg-[#160C0B]' : 'bg-[#0B100D]'} overflow-hidden`

  if (!powerAnimation) {
    return (
      <section aria-label={ariaLabel || 'Live auction display board'} className="w-full">
        <div ref={containerRef} className={panelClassName}>
          <canvas ref={canvasRef} aria-hidden="true" className="block w-full h-full" />
          <span className="sr-only" aria-live="polite" aria-atomic="true">
            {liveText}
          </span>
        </div>
      </section>
    )
  }

  return (
    <section aria-label={ariaLabel || 'Projector display board'} className="w-full h-full">
      <motion.div
        ref={containerRef}
        initial={motionInitial}
        animate={motionAnimate}
        transition={motionTransition}
        style={{ transformOrigin: 'center center' }}
        className={panelClassName}
      >
        <canvas ref={canvasRef} aria-hidden="true" className="block w-full h-full" />
        <span className="sr-only" aria-live="polite" aria-atomic="true">
          {liveText}
        </span>
      </motion.div>
    </section>
  )
}

export default DotMatrixBoard
