import { describe, expect, it } from 'vitest'
import { createWorld, stepWorld } from './engine'
import {
  MAX_ROOM_PLAYERS,
  RELAY_GLOBAL_EVENT_LIMIT,
  RelayEventBudget,
  SNAPSHOT_MAX_BYTES,
  buildCompactSnapshot,
  computeRelayRateHz,
  deserializeCompactSnapshot,
  evaluateRoomMembership,
  hasInputChanged,
  interpolateAndPredictSnapshot,
  quantizeInputPacket,
  restoreWorldFromSnapshot,
  selectHost,
  serializeSnapshotUnderBudget,
  syncWorldMembers,
  validateUsername,
  type RoomMember
} from './multiplayer'
import { BASE_SPEED, BOOST_SPEED, FIXED_DT } from './types'

function makeMember(
  sessionId: string,
  username: string,
  joinedAt: number,
  colorIndex = 0
): RoomMember {
  return {
    sessionId,
    username,
    usernameLower: username.toLowerCase(),
    joinedAt,
    colorIndex
  }
}

describe('coil multiplayer protocol & rules', () => {
  it('validates usernames (2 to 14 letters, numbers, underscores)', () => {
    expect(validateUsername('Alice_1').ok).toBe(true)
    expect(validateUsername('  bo  ')).toEqual({
      ok: true,
      username: 'bo',
      usernameLower: 'bo'
    })
    expect(validateUsername('a').ok).toBe(false)
    expect(validateUsername('FifteenCharName').ok).toBe(false)
    expect(validateUsername('bad-name').ok).toBe(false)
    expect(validateUsername('no spaces').ok).toBe(false)
  })

  it('selects earliest joined member as host and transfers on host departure', () => {
    const m1 = makeMember('s-b', 'Briar', 1000, 0)
    const m2 = makeMember('s-a', 'Aster', 1000, 1)
    const m3 = makeMember('s-c', 'Clover', 2000, 2)

    // Tie in joinedAt resolves deterministically by sessionId
    expect(selectHost([m1, m2, m3])?.sessionId).toBe('s-a')

    // Host leaves -> next earliest becomes host
    expect(selectHost([m1, m3])?.sessionId).toBe('s-b')

    // Next host leaves -> remaining player becomes host
    expect(selectHost([m3])?.sessionId).toBe('s-c')
  })

  it('rejects case-insensitive duplicate usernames and refuses a 9th player as full', () => {
    const existing: RoomMember[] = [
      makeMember('id-1', 'GardenFox', 100, 0),
      makeMember('id-2', 'Moss_2', 200, 1)
    ]

    const dup = evaluateRoomMembership(existing, 'id-3', 'gardenfox')
    expect(dup.status).toBe('duplicate')

    const fullMembers: RoomMember[] = Array.from({ length: MAX_ROOM_PLAYERS }, (_, i) =>
      makeMember(`p-${i}`, `Player_${i}`, 100 + i, i % 8)
    )
    const ninth = evaluateRoomMembership(fullMembers, 'p-9', 'Player_9'.toLowerCase())
    expect(ninth).toEqual({ status: 'full', error: 'Room is full' })

    const okJoin = evaluateRoomMembership(existing, 'id-3', 'fern')
    expect(okJoin.status).toBe('ok')
    if (okJoin.status === 'ok') {
      expect(okJoin.host?.sessionId).toBe('id-1')
      expect(okJoin.myColorIndex).not.toBe(0)
    }
  })

  it('enforces relay rate min(6, 20 / k) and stays strictly under 80 events/sec total', () => {
    for (let k = 1; k <= MAX_ROOM_PLAYERS - 1; k += 1) {
      const rateHz = computeRelayRateHz(k)
      expect(rateHz).toBeLessThanOrEqual(Math.min(6, 20 / k))
      expect(rateHz).toBeGreaterThan(0)

      // Both directions (state + input), each message counted as 1 send + 1 delivery = 2 events
      const totalEventsPerSec = 2 * k * rateHz * 2
      expect(totalEventsPerSec).toBeLessThan(RELAY_GLOBAL_EVENT_LIMIT)
    }

    const budget = new RelayEventBudget()
    let accepted = 0
    for (let i = 0; i < 60; i += 1) {
      if (budget.recordSend(1000 + i * 5, 2)) {
        accepted += 1
      }
    }
    // Each accepted message counts 2 events; window total must never reach 80
    expect(accepted * 2).toBeLessThan(RELAY_GLOBAL_EVENT_LIMIT)
    expect(budget.countInWindow(1300)).toBeLessThan(RELAY_GLOBAL_EVENT_LIMIT)

    // After 1 second passes, old events expire
    expect(budget.canSend(2500, 2)).toBe(true)
  })

  it('keeps compacted snapshots under 16 KB even with 8 large snakes and fruit', () => {
    const world = createWorld({ botCount: 7, seed: 123 })
    for (let i = 0; i < world.snakes.length; i += 1) {
      world.snakes[i].length = 180
      for (let t = 0; t < 35; t += 1) {
        stepWorld(world, { targetAngle: 0.2, turnDelta: 0, boosting: false }, FIXED_DT)
      }
    }

    const { json, bytes, snapshot } = serializeSnapshotUnderBudget(world)
    expect(bytes).toBeLessThan(SNAPSHOT_MAX_BYTES)
    const decoded = deserializeCompactSnapshot(json)
    expect(decoded).not.toBeNull()
    expect(decoded?.s.length).toBe(snapshot.s.length)
  })

  it('restores state on host failover without resetting scores and interpolates remote poses', () => {
    const m1 = makeMember('host-1', 'Alpha', 100, 0)
    const m2 = makeMember('host-2', 'Beta', 200, 1)
    const m3 = makeMember('peer-3', 'Gamma', 300, 2)

    const world = restoreWorldFromSnapshot(null, [m1, m2, m3], 'host-1')
    world.snakes[0].length = 95
    world.snakes[1].length = 72
    world.snakes[1].kills = 3
    world.snakes[2].length = 44

    const snap = buildCompactSnapshot(world)

    // host-1 disconnects; host-2 takes over from last snapshot
    const promotedWorld = restoreWorldFromSnapshot(snap, [m2, m3], 'host-2')
    expect(promotedWorld.snakes.length).toBe(2)
    expect(promotedWorld.snakes[0].id).toBe('host-2')
    expect(promotedWorld.snakes[0].length).toBeCloseTo(72, 1)
    expect(promotedWorld.snakes[0].kills).toBe(3)
    expect(promotedWorld.snakes[1].length).toBeCloseTo(44, 1)

    // Joining a 4th player preserves existing players' lengths
    const m4 = makeMember('peer-4', 'Delta', 400, 3)
    syncWorldMembers(promotedWorld, [m2, m3, m4], 'host-2')
    expect(promotedWorld.snakes.find((s) => s.id === 'host-2')?.length).toBeCloseTo(72, 1)
    expect(promotedWorld.snakes.find((s) => s.id === 'peer-4')).toBeDefined()

    // Interpolation + short prediction keeps remote pose advancing smoothly
    const poses = interpolateAndPredictSnapshot(
      snap,
      snap,
      1000,
      1050,
      1100,
      BASE_SPEED,
      BOOST_SPEED
    )
    expect(poses.length).toBe(3)
    expect(poses[1].headX).not.toBeNaN()
  })

  it('sends quantized input only when steering or boost changes', () => {
    const p1 = quantizeInputPacket(
      { targetAngle: 1.2345, turnDelta: 0, boosting: false },
      1
    )
    const p2 = quantizeInputPacket(
      { targetAngle: 1.2349, turnDelta: 0, boosting: false },
      2
    )
    const p3 = quantizeInputPacket(
      { targetAngle: 1.2349, turnDelta: 0, boosting: true },
      3
    )
    expect(hasInputChanged(null, p1)).toBe(true)
    expect(hasInputChanged(p1, p2)).toBe(false)
    expect(hasInputChanged(p2, p3)).toBe(true)
  })
})
