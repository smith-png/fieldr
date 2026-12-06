import { describe, expect, it } from 'vitest'
import { computeFittedFontSize } from './FitText'

/** Simulates 2-line wrapped height & single-word width check for a name inside a box. */
function fitsInBox(
  text: string,
  sizePx: number,
  boxWidthPx: number,
  maxLines: number,
  charWidthRatio = 0.62
): boolean {
  const words = text.trim().split(/\s+/).filter(Boolean)
  let lines = 1
  let lineWidth = 0
  const spaceWidth = sizePx * 0.28

  for (const word of words) {
    const wordWidth = word.length * sizePx * charWidthRatio
    if (wordWidth > boxWidthPx) return false
    if (lineWidth === 0) {
      lineWidth = wordWidth
    } else if (lineWidth + spaceWidth + wordWidth <= boxWidthPx) {
      lineWidth += spaceWidth + wordWidth
    } else {
      lines += 1
      lineWidth = wordWidth
    }
  }
  return lines <= maxLines
}

describe('FitText computeFittedFontSize', () => {
  it('keeps base font size when short name already fits in 2 lines', () => {
    const size = computeFittedFontSize({
      baseFontPx: 60,
      minFontPx: 26,
      stepPx: 2,
      fitsAtSize: (px) => fitsInBox('Aarav Mehta', px, 640, 2)
    })
    expect(size).toBe(60)
  })

  it('steps down font size for long player name on projector sold card until it fits 2 lines', () => {
    const longPlayer = 'Muhammad Abdul Rahman Siddiqui'
    const size = computeFittedFontSize({
      baseFontPx: 72,
      minFontPx: 26,
      stepPx: 2,
      fitsAtSize: (px) => fitsInBox(longPlayer, px, 640, 2)
    })
    expect(size).toBeLessThan(72)
    expect(size).toBeGreaterThanOrEqual(26)
    expect(fitsInBox(longPlayer, size, 640, 2)).toBe(true)
  })

  it('steps down font size for long team name in expanded sold card box without clipping', () => {
    const longTeam = 'Rajendra Gode Warriors Amravati'
    const size = computeFittedFontSize({
      baseFontPx: 30,
      minFontPx: 18,
      stepPx: 2,
      fitsAtSize: (px) => fitsInBox(longTeam, px, 380, 2)
    })
    expect(size).toBeLessThanOrEqual(30)
    expect(size).toBeGreaterThanOrEqual(18)
    expect(fitsInBox(longTeam, size, 380, 2)).toBe(true)
  })

  it('scales cleanly on narrow phone-width admin stage container and respects minFontPx floor', () => {
    const longPlayer = 'Muhammad Abdul Rahman Siddiqui'
    const size = computeFittedFontSize({
      baseFontPx: 28,
      minFontPx: 18,
      stepPx: 1,
      fitsAtSize: (px) => fitsInBox(longPlayer, px, 150, 2)
    })
    expect(size).toBe(18)
  })
})
