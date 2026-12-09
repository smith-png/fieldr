import { describe, expect, it } from 'vitest'
import {
  DEFAULT_HERO_HEADER_HEIGHT,
  HERO_DESKTOP_REF_SVH,
  HERO_DESKTOP_REF_WIDTH,
  HERO_PHONE_REF_SVH,
  HERO_PHONE_REF_WIDTH,
  MAX_HERO_SCALE,
  MIN_HERO_SCALE,
  computeHeroScale
} from './heroViewport'

describe('computeHeroScale', () => {
  it('returns 1 at the desktop/tablet reference viewport (1435 x 851)', () => {
    expect(computeHeroScale(HERO_DESKTOP_REF_WIDTH, HERO_DESKTOP_REF_SVH, false)).toBe(1)
  })

  it('returns 1 at the phone reference viewport (390 x 760)', () => {
    expect(computeHeroScale(HERO_PHONE_REF_WIDTH, HERO_PHONE_REF_SVH, true)).toBe(1)
  })

  it('scales proportionally with browser zoom on desktop/tablet', () => {
    const at100 = computeHeroScale(1280, 800, false)
    const at80 = computeHeroScale(1280 / 0.8, 800 / 0.8, false)
    const at67 = computeHeroScale(1280 / 0.67, 800 / 0.67, false)
    const at125 = computeHeroScale(1280 / 1.25, 800 / 1.25, false)

    // 1280x800 is width-limited so card width / viewport width stays constant across zoom levels
    expect(at100).toBeCloseTo(1280 / HERO_DESKTOP_REF_WIDTH, 3)
    expect(at80).toBeCloseTo((1280 / 0.8) / HERO_DESKTOP_REF_WIDTH, 3)
    expect(at67).toBeCloseTo((1280 / 0.67) / HERO_DESKTOP_REF_WIDTH, 3)
    expect(at125).toBeCloseTo((1280 / 1.25) / HERO_DESKTOP_REF_WIDTH, 3)
  })

  it('scales proportionally with browser zoom on portrait phones', () => {
    const at100 = computeHeroScale(390, 844, true)
    const at125 = computeHeroScale(390 / 1.25, 844 / 1.25, true)
    const at150 = computeHeroScale(390 / 1.5, 844 / 1.5, true)
    const at200 = computeHeroScale(390 / 2, 844 / 2, true)

    expect(at100).toBe(1)
    expect(at125).toBeCloseTo((390 / 1.25) / HERO_PHONE_REF_WIDTH, 3)
    expect(at150).toBeCloseTo((390 / 1.5) / HERO_PHONE_REF_WIDTH, 3)
    expect(at200).toBeCloseTo((390 / 2) / HERO_PHONE_REF_WIDTH, 3)
  })

  it('uses the smaller of width ratio and available-height ratio', () => {
    // Wide short screen -> height-limited
    const shortWide = computeHeroScale(1920, 600, false)
    const expectedShortWide = (600 - DEFAULT_HERO_HEADER_HEIGHT) / (HERO_DESKTOP_REF_SVH - DEFAULT_HERO_HEADER_HEIGHT)
    expect(shortWide).toBeCloseTo(expectedShortWide, 3)

    // Tall narrow tablet -> width-limited
    const tallNarrow = computeHeroScale(800, 1280, false)
    expect(tallNarrow).toBeCloseTo(800 / HERO_DESKTOP_REF_WIDTH, 3)
  })

  it('clamps to MIN_HERO_SCALE and MAX_HERO_SCALE at extreme viewports', () => {
    expect(computeHeroScale(240, 220, true)).toBe(MIN_HERO_SCALE)
    expect(computeHeroScale(640, 300, false)).toBe(MIN_HERO_SCALE)
    expect(computeHeroScale(4000, 2400, false)).toBe(MAX_HERO_SCALE)
    expect(computeHeroScale(1200, 2400, true)).toBe(MAX_HERO_SCALE)
  })

  it('accounts for taller headers caused by larger OS font sizes', () => {
    const normalOs = computeHeroScale(360, 592, true, 64)
    const largeOs = computeHeroScale(360, 592, true, 96)
    expect(largeOs).toBeLessThan(normalOs)
  })

  it('returns 1 for non-positive or non-finite inputs', () => {
    expect(computeHeroScale(0, 800, false)).toBe(1)
    expect(computeHeroScale(1400, 0, false)).toBe(1)
    expect(computeHeroScale(Number.NaN, 800, true)).toBe(1)
    expect(computeHeroScale(390, Number.POSITIVE_INFINITY, true)).toBe(1)
  })
})
