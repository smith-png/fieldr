import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PublicPlayer } from '../../types'
import {
  CLOSED_STACK_EDGES,
  MAX_HAND_SIZE,
  getFanPose,
  getPhonePose,
  getRelativeFanOffset,
  getStackStartPose
} from './athleteDeckUtils'

function makePlayer(n: number, extra: Partial<PublicPlayer> = {}): PublicPlayer {
  return {
    id: `id-${n}`,
    player_code: `FLD-${String(n).padStart(4, '0')}`,
    athlete_code: n,
    name: `Player ${n}`,
    academic_year: '1st',
    sport: 'Cricket',
    playing_role: 'Batter',
    season_id: 's1',
    ...extra
  }
}

const makePlayers = (count: number) => Array.from({ length: count }, (_, i) => makePlayer(i + 1))

describe('getRelativeFanOffset', () => {
  it('returns 0 for zero or one card', () => {
    expect(getRelativeFanOffset(0, 0, 0)).toBe(0)
    expect(getRelativeFanOffset(0, 0, 1)).toBe(0)
    expect(getRelativeFanOffset(3, 7, 1)).toBe(0)
  })
  it('returns 0 for the active card', () => {
    expect(getRelativeFanOffset(2, 2, 5)).toBe(0)
  })
  it('wraps around the ends of the hand', () => {
    expect(getRelativeFanOffset(0, 4, 5)).toBe(1)
    expect(getRelativeFanOffset(4, 0, 5)).toBe(-1)
    expect(getRelativeFanOffset(1, 4, 5)).toBe(2)
    expect(getRelativeFanOffset(4, 1, 5)).toBe(-2)
  })
  it('handles an even number of cards', () => {
    expect(getRelativeFanOffset(2, 0, 4)).toBe(2)
    expect(getRelativeFanOffset(3, 0, 4)).toBe(-1)
  })
})

describe('getStackStartPose', () => {
  it('puts the top card at the origin', () => {
    expect(getStackStartPose(0)).toEqual({ x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 })
  })
  it('uses the stack edges for lower cards and clamps past the last edge', () => {
    expect(getStackStartPose(1)).toMatchObject({ x: CLOSED_STACK_EDGES[0].x, y: CLOSED_STACK_EDGES[0].y })
    expect(getStackStartPose(3)).toMatchObject({ x: CLOSED_STACK_EDGES[2].x, y: CLOSED_STACK_EDGES[2].y })
    expect(getStackStartPose(10)).toMatchObject({ x: CLOSED_STACK_EDGES[2].x, y: CLOSED_STACK_EDGES[2].y })
  })
})

describe('getFanPose', () => {
  it('centres the active card', () => {
    const pose = getFanPose(0, 60)
    expect(pose).toEqual({ x: 0, y: -14, rotate: 0, scale: 1, opacity: 1, zIndex: 30 })
  })
  it('mirrors left and right neighbours', () => {
    const right = getFanPose(1, 60)
    const left = getFanPose(-1, 60)
    expect(right.x).toBe(60)
    expect(left.x).toBe(-60)
    expect(right.rotate).toBe(7)
    expect(left.rotate).toBe(-7)
    expect(right.zIndex).toBe(left.zIndex)
    expect(right.scale).toBe(0.93)
  })
  it('shrinks and lowers cards further from the centre', () => {
    const far = getFanPose(2, 60)
    expect(far.scale).toBe(0.86)
    expect(far.y).toBe(30)
    expect(far.zIndex).toBe(14)
  })
  it('handles zero spacing', () => {
    expect(getFanPose(2, 0).x).toBe(0)
  })
})

describe('getPhonePose', () => {
  it('shows the resting top card', () => {
    expect(getPhonePose(0, 0)).toEqual({ x: 0, y: -6, rotate: 0, scale: 1, opacity: 1, zIndex: 30 })
  })
  it('flies the top card away in the dismiss direction', () => {
    expect(getPhonePose(0, 1)).toMatchObject({ x: 300, opacity: 0, rotate: 14 })
    expect(getPhonePose(0, -1)).toMatchObject({ x: -300, opacity: 0, rotate: -14 })
  })
  it('does not move lower cards when the top card is dismissed', () => {
    expect(getPhonePose(1, 1).opacity).toBe(0.94)
  })
  it('hides cards deeper than the third', () => {
    expect(getPhonePose(3, 0).opacity).toBe(0)
    expect(getPhonePose(10, 0).opacity).toBe(0)
  })
})

describe('hand selection', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  const load = () => import('./athleteDeckUtils')

  it('normalises the player code from athlete_code or player_code', async () => {
    const { getNormalizedCode } = await load()
    expect(getNormalizedCode(makePlayer(7))).toBe('0007')
    expect(getNormalizedCode(makePlayer(7, { athlete_code: undefined, player_code: 'FLD-0012' }))).toBe('0012')
  })

  it('starts with no session state', async () => {
    const { getDeckSessionState } = await load()
    expect(getDeckSessionState()).toEqual({ players: null, seasonId: null })
  })

  it('picks at most MAX_HAND_SIZE unique players', async () => {
    const { resolveHandForPageLoad } = await load()
    const hand = resolveHandForPageLoad(makePlayers(20), 's1')
    expect(hand).toHaveLength(MAX_HAND_SIZE)
    expect(new Set(hand.map((p) => p.id)).size).toBe(MAX_HAND_SIZE)
  })

  it('returns every player when there are fewer than MAX_HAND_SIZE', async () => {
    const { resolveHandForPageLoad } = await load()
    expect(resolveHandForPageLoad(makePlayers(3), 's1')).toHaveLength(3)
  })

  it('returns an empty hand for no players', async () => {
    const { resolveHandForPageLoad } = await load()
    expect(resolveHandForPageLoad([], 's1')).toEqual([])
  })

  it('ignores duplicate codes', async () => {
    const { resolveHandForPageLoad } = await load()
    const dupes = [makePlayer(1), makePlayer(1, { id: 'other' }), makePlayer(2)]
    expect(resolveHandForPageLoad(dupes, 's1')).toHaveLength(2)
  })

  it('keeps the same hand on a second call without reshuffling', async () => {
    const { resolveHandForPageLoad, getDeckSessionState } = await load()
    const players = makePlayers(20)
    const first = resolveHandForPageLoad(players, 's1')
    const second = resolveHandForPageLoad(players, 's1')
    expect(second.map((p) => p.id)).toEqual(first.map((p) => p.id))
    expect(getDeckSessionState().seasonId).toBe('s1')
  })

  it('drops chosen players that no longer exist', async () => {
    const { resolveHandForPageLoad } = await load()
    const players = makePlayers(20)
    const first = resolveHandForPageLoad(players, 's1')
    const removed = first[0].id
    const second = resolveHandForPageLoad(players.filter((p) => p.id !== removed), 's1')
    expect(second.map((p) => p.id)).not.toContain(removed)
    expect(second).toHaveLength(MAX_HAND_SIZE - 1)
  })

  it('reshuffle avoids excluded players when enough others exist', async () => {
    const { reshuffleHand, getNormalizedCode } = await load()
    const players = makePlayers(20)
    const exclude = players.slice(0, 5).map(getNormalizedCode)
    const hand = reshuffleHand(players, 's1', exclude)
    expect(hand).toHaveLength(MAX_HAND_SIZE)
    for (const p of hand) expect(exclude).not.toContain(getNormalizedCode(p))
  })

  it('reshuffle falls back to excluded players when there are too few others', async () => {
    const { reshuffleHand, getNormalizedCode } = await load()
    const players = makePlayers(6)
    const exclude = players.slice(0, 4).map(getNormalizedCode)
    const hand = reshuffleHand(players, 's1', exclude)
    expect(hand).toHaveLength(MAX_HAND_SIZE)
    expect(new Set(hand.map((p) => p.id)).size).toBe(MAX_HAND_SIZE)
  })

  it('reshuffle handles an empty player list and empty exclusions', async () => {
    const { reshuffleHand } = await load()
    expect(reshuffleHand([], 's1', [])).toEqual([])
    expect(reshuffleHand(makePlayers(2), 's1', ['', ''])).toHaveLength(2)
  })

  it('setDeckEmpty clears the hand and the season', async () => {
    const { resolveHandForPageLoad, setDeckEmpty, getDeckSessionState } = await load()
    resolveHandForPageLoad(makePlayers(10), 's1')
    setDeckEmpty()
    expect(getDeckSessionState()).toEqual({ players: [], seasonId: null })
    expect(resolveHandForPageLoad(makePlayers(10), 's1')).toEqual([])
  })
})
