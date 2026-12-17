import {
  ARENA_RADIUS,
  FOUNTAIN_RADIUS,
  INITIAL_SNAKE_LENGTH,
  MAX_FRUIT_COUNT,
  SNAKE_PALETTES,
  type CoilWorldState,
  type FruitItem,
  type FruitKind,
  type LeaderboardEntry,
  type PlayerInput,
  type SnakeRenderPose,
  type SnakeState,
  type Vec2
} from './types'
import {
  createSnake,
  createSpineFromHead,
  findSafeSpawn,
  snakeBodyRadius,
  targetSpineCount,
  wrapAngle
} from './engine'

export const MAX_ROOM_PLAYERS = 8
export const USERNAME_REGEX = /^[A-Za-z0-9_]{2,14}$/
export const DIRECT_SNAPSHOT_HZ = 20
export const DIRECT_TIMEOUT_MS = 5000
export const DIRECT_RETRY_MS = 20000
export const RELAY_GLOBAL_EVENT_LIMIT = 80
export const SNAPSHOT_MAX_BYTES = 16384

const FRUIT_KINDS: readonly FruitKind[] = ['apple', 'orange', 'plum', 'cherry']
const MAX_SNAPSHOT_SPINE_POINTS = 36
const MAX_SNAPSHOT_FRUITS = 110

export interface RoomMember {
  sessionId: string
  username: string
  usernameLower: string
  joinedAt: number
  colorIndex: number
}

export interface CompactSnakeState {
  i: string
  n: string
  c: number
  a: 0 | 1
  rt: number
  st: number
  x: number
  z: number
  g: number
  b: 0 | 1
  l: number
  k: number
  dr: string | null
  p: number[]
}

export type CompactFruitTuple = [
  id: number,
  kindCode: number,
  x: number,
  z: number,
  value: number,
  isDrop: 0 | 1
]

export interface CompactWorldSnapshot {
  v: 1
  t: number
  e: number
  r: number
  s: CompactSnakeState[]
  f: CompactFruitTuple[]
}

export interface CompactInputPacket {
  v: 1
  q: number
  a: number | null
  b: 0 | 1
}

export type TransportMode = 'direct' | 'relay'

export function validateUsername(
  raw: string
): { ok: true; username: string; usernameLower: string } | { ok: false; error: string } {
  const trimmed = raw.trim()
  if (!USERNAME_REGEX.test(trimmed)) {
    return {
      ok: false,
      error: 'Use 2 to 14 letters, numbers, or underscores.'
    }
  }
  return {
    ok: true,
    username: trimmed,
    usernameLower: trimmed.toLowerCase()
  }
}

export function compareMemberPriority(a: RoomMember, b: RoomMember): number {
  if (a.joinedAt !== b.joinedAt) {
    return a.joinedAt - b.joinedAt
  }
  if (a.sessionId < b.sessionId) return -1
  if (a.sessionId > b.sessionId) return 1
  return 0
}

export function sortRoomMembers(members: readonly RoomMember[]): RoomMember[] {
  return [...members].sort(compareMemberPriority)
}

export function selectHost(members: readonly RoomMember[]): RoomMember | null {
  if (members.length === 0) return null
  const sorted = sortRoomMembers(members)
  return sorted[0]
}

export function evaluateRoomMembership(
  rawMembers: readonly RoomMember[],
  mySessionId: string,
  myUsernameLower: string
):
  | { status: 'ok'; seated: RoomMember[]; host: RoomMember | null; myColorIndex: number }
  | { status: 'duplicate'; error: string }
  | { status: 'full'; error: string } {
  const sorted = sortRoomMembers(rawMembers)

  // Deduplicate case-insensitively by keeping the earliest session per username
  const byName = new Map<string, RoomMember>()
  for (const m of sorted) {
    const existing = byName.get(m.usernameLower)
    if (!existing) {
      byName.set(m.usernameLower, m)
    } else if (m.sessionId === mySessionId) {
      return {
        status: 'duplicate',
        error: 'That username is already active in the room.'
      }
    }
  }

  // Also check if an active member with my name exists even if I am not in rawMembers yet
  const existingForName = byName.get(myUsernameLower)
  if (existingForName && existingForName.sessionId !== mySessionId) {
    return {
      status: 'duplicate',
      error: 'That username is already active in the room.'
    }
  }

  const uniqueOrdered = sortRoomMembers(Array.from(byName.values()))
  const seated = uniqueOrdered.slice(0, MAX_ROOM_PLAYERS)

  const meInRaw = uniqueOrdered.some((m) => m.sessionId === mySessionId)
  const meSeatedIdx = seated.findIndex((m) => m.sessionId === mySessionId)
  if (meInRaw && meSeatedIdx === -1) {
    return { status: 'full', error: 'Room is full' }
  }
  if (!meInRaw && seated.length >= MAX_ROOM_PLAYERS) {
    return { status: 'full', error: 'Room is full' }
  }

  // Assign distinct colors deterministically by priority order
  const usedColors = new Set<number>()
  const assigned: RoomMember[] = seated.map((m) => {
    let idx = ((m.colorIndex % SNAKE_PALETTES.length) + SNAKE_PALETTES.length) % SNAKE_PALETTES.length
    if (usedColors.has(idx)) {
      for (let c = 0; c < SNAKE_PALETTES.length; c += 1) {
        if (!usedColors.has(c)) {
          idx = c
          break
        }
      }
    }
    usedColors.add(idx)
    return { ...m, colorIndex: idx }
  })

  const mine = assigned.find((m) => m.sessionId === mySessionId)
  const fallbackColor = usedColors.size % SNAKE_PALETTES.length
  return {
    status: 'ok',
    seated: assigned,
    host: assigned[0] ?? null,
    myColorIndex: mine ? mine.colorIndex : fallbackColor
  }
}

/**
 * Relay rate per direction (state or input) for k relayed players.
 * Requirement: at most min(6, 20 / k) times/sec, and total send+delivery
 * across all k players must remain strictly under 80 events/sec.
 * Using 19 / k guarantees 2 directions * 2 events/msg * k * (19/k) = 76 < 80.
 */
export function computeRelayRateHz(relayedPlayerCount: number): number {
  if (relayedPlayerCount <= 0) return 0
  return Math.min(6, 19 / relayedPlayerCount)
}

export function computeRelayIntervalMs(relayedPlayerCount: number): number {
  const hz = computeRelayRateHz(relayedPlayerCount)
  if (hz <= 0) return 1000
  return Math.ceil(1000 / hz)
}

/**
 * Sliding-window global event budget tracker (counts 1 send + 1 delivery = 2 events
 * per private-pair broadcast message) to guarantee total relay traffic stays < 80/s.
 */
export class RelayEventBudget {
  private timestamps: number[] = []
  private readonly maxEventsPerSec: number

  constructor(maxEventsPerSec = RELAY_GLOBAL_EVENT_LIMIT - 1) {
    this.maxEventsPerSec = Math.min(RELAY_GLOBAL_EVENT_LIMIT - 1, Math.max(2, maxEventsPerSec))
  }

  private prune(nowMs: number): void {
    const cutoff = nowMs - 1000
    while (this.timestamps.length > 0 && this.timestamps[0] <= cutoff) {
      this.timestamps.shift()
    }
  }

  countInWindow(nowMs: number): number {
    this.prune(nowMs)
    return this.timestamps.length
  }

  canSend(nowMs: number, eventsPerMessage = 2): boolean {
    this.prune(nowMs)
    return this.timestamps.length + eventsPerMessage <= this.maxEventsPerSec
  }

  recordSend(nowMs: number, eventsPerMessage = 2): boolean {
    if (!this.canSend(nowMs, eventsPerMessage)) return false
    for (let i = 0; i < eventsPerMessage; i += 1) {
      this.timestamps.push(nowMs)
    }
    return true
  }

  reset(): void {
    this.timestamps.length = 0
  }
}

export function quantizeInputPacket(input: PlayerInput, seq: number): CompactInputPacket {
  return {
    v: 1,
    q: seq,
    a: input.targetAngle === null ? null : Math.round(wrapAngle(input.targetAngle) * 100) / 100,
    b: input.boosting ? 1 : 0
  }
}

export function hasInputChanged(
  prev: CompactInputPacket | null,
  next: CompactInputPacket
): boolean {
  if (!prev) return true
  return prev.a !== next.a || prev.b !== next.b
}

function round1(v: number): number {
  return Math.round(v * 10) / 10
}

function round2(v: number): number {
  return Math.round(v * 100) / 100
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000
}

function downsampleSpine(spine: readonly Vec2[], maxPts: number): number[] {
  if (spine.length === 0) return []
  const out: number[] = []
  if (spine.length <= maxPts) {
    for (let i = 0; i < spine.length; i += 1) {
      out.push(round2(spine[i].x), round2(spine[i].z))
    }
    return out
  }

  for (let i = 0; i < maxPts; i += 1) {
    const idx = Math.round((i / (maxPts - 1)) * (spine.length - 1))
    out.push(round2(spine[idx].x), round2(spine[idx].z))
  }
  return out
}

function upsampleSpine(flat: readonly number[], desiredCount: number): Vec2[] {
  const raw: Vec2[] = []
  for (let i = 0; i + 1 < flat.length; i += 2) {
    raw.push({ x: flat[i], z: flat[i + 1] })
  }
  if (raw.length === 0) return []
  if (raw.length === 1 || desiredCount <= 1) return raw

  const result: Vec2[] = []
  for (let i = 0; i < desiredCount; i += 1) {
    const pos = (i / Math.max(1, desiredCount - 1)) * (raw.length - 1)
    const lo = Math.floor(pos)
    const hi = Math.min(raw.length - 1, lo + 1)
    const frac = pos - lo
    result.push({
      x: raw[lo].x + (raw[hi].x - raw[lo].x) * frac,
      z: raw[lo].z + (raw[hi].z - raw[lo].z) * frac
    })
  }
  return result
}

export function buildCompactSnapshot(
  world: CoilWorldState,
  maxFruits = MAX_SNAPSHOT_FRUITS
): CompactWorldSnapshot {
  const snakes: CompactSnakeState[] = world.snakes.slice(0, MAX_ROOM_PLAYERS).map((s) => ({
    i: s.id,
    n: s.name,
    c: s.colorIndex,
    a: s.alive ? 1 : 0,
    rt: round1(s.respawnTimer),
    st: round1(s.spawnShieldTimer),
    x: round2(s.x),
    z: round2(s.z),
    g: round3(s.angle),
    b: s.boosting ? 1 : 0,
    l: round1(s.length),
    k: s.kills,
    dr: s.deathReason,
    p: s.alive ? downsampleSpine(s.spine, MAX_SNAPSHOT_SPINE_POINTS) : []
  }))

  // Prioritize player-dropped fruits first, then evenly sample ambient fruits
  const drops: FruitItem[] = []
  const ambient: FruitItem[] = []
  for (let i = 0; i < world.fruits.length; i += 1) {
    const f = world.fruits[i]
    if (f.isDrop) drops.push(f)
    else ambient.push(f)
  }

  const chosen: FruitItem[] = []
  for (let i = 0; i < drops.length && chosen.length < maxFruits; i += 1) {
    chosen.push(drops[i])
  }
  const remaining = maxFruits - chosen.length
  if (remaining > 0 && ambient.length > 0) {
    const step = ambient.length > remaining ? ambient.length / remaining : 1
    for (let cursor = 0; cursor < ambient.length && chosen.length < maxFruits; cursor += step) {
      chosen.push(ambient[Math.floor(cursor)])
    }
  }

  const fruits: CompactFruitTuple[] = chosen.map((f) => [
    f.id,
    Math.max(0, FRUIT_KINDS.indexOf(f.kind)),
    round1(f.x),
    round1(f.z),
    round1(f.value),
    f.isDrop ? 1 : 0
  ])

  return {
    v: 1,
    t: world.tick,
    e: round2(world.elapsed),
    r: world.rngState >>> 0,
    s: snakes,
    f: fruits
  }
}

export function serializeSnapshotUnderBudget(world: CoilWorldState): {
  json: string
  snapshot: CompactWorldSnapshot
  bytes: number
} {
  let fruitCap = MAX_SNAPSHOT_FRUITS
  let snapshot = buildCompactSnapshot(world, fruitCap)
  let json = JSON.stringify(snapshot)

  while (json.length > SNAPSHOT_MAX_BYTES - 128 && fruitCap > 16) {
    fruitCap = Math.floor(fruitCap * 0.65)
    snapshot = buildCompactSnapshot(world, fruitCap)
    json = JSON.stringify(snapshot)
  }

  return { json, snapshot, bytes: json.length }
}

export function deserializeCompactSnapshot(raw: unknown): CompactWorldSnapshot | null {
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      return null
    }
  }
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Partial<CompactWorldSnapshot>
  if (obj.v !== 1 || typeof obj.t !== 'number' || !Array.isArray(obj.s) || !Array.isArray(obj.f)) {
    return null
  }
  return obj as CompactWorldSnapshot
}

export function restoreWorldFromSnapshot(
  snapshot: CompactWorldSnapshot | null,
  members: readonly RoomMember[],
  localPlayerId: string
): CoilWorldState {
  const world: CoilWorldState = {
    tick: snapshot?.t ?? 0,
    elapsed: snapshot?.e ?? 0,
    localPlayerId,
    snakes: [],
    fruits: [],
    nextFruitId: 1,
    rngState: (snapshot?.r ?? 20260417) >>> 0
  }

  const snapSnakeById = new Map<string, CompactSnakeState>()
  if (snapshot) {
    for (const s of snapshot.s) snapSnakeById.set(s.i, s)

    let maxFruitId = 0
    for (const tuple of snapshot.f) {
      const [id, kindCode, x, z, value, isDrop] = tuple
      const kind = FRUIT_KINDS[kindCode] ?? 'apple'
      if (id > maxFruitId) maxFruitId = id
      world.fruits.push({
        id,
        kind,
        x,
        z,
        value,
        radius: 0.46,
        phase: (id * 0.73) % (Math.PI * 2),
        isDrop: isDrop === 1
      })
    }
    world.nextFruitId = maxFruitId + 1
  }

  for (const m of members) {
    const prev = snapSnakeById.get(m.sessionId)
    if (prev) {
      const desiredCount = targetSpineCount(prev.l)
      const spine =
        prev.a === 1 && prev.p.length >= 4
          ? upsampleSpine(prev.p, desiredCount)
          : createSpineFromHead(prev.x, prev.z, prev.g, desiredCount)
      world.snakes.push({
        id: m.sessionId,
        name: m.username,
        isBot: false,
        colorIndex: m.colorIndex,
        alive: prev.a === 1,
        respawnTimer: prev.rt,
        spawnShieldTimer: prev.st,
        x: prev.x,
        z: prev.z,
        angle: prev.g,
        targetAngle: prev.g,
        boosting: prev.b === 1,
        length: prev.l,
        spine,
        kills: prev.k,
        deathReason: prev.dr,
        aiDecisionTimer: 0,
        aiTargetAngle: prev.g
      })
    } else {
      const spawn = findSafeSpawn(world, true)
      world.snakes.push(
        createSnake(
          m.sessionId,
          m.username,
          m.colorIndex,
          false,
          spawn,
          INITIAL_SNAKE_LENGTH
        )
      )
    }
  }

  // Ensure ambient courtyard fruit if starting fresh
  if (!snapshot) {
    let id = world.nextFruitId
    for (let i = 0; i < 84 && world.fruits.length < MAX_FRUIT_COUNT; i += 1) {
      const a = (i / 84) * Math.PI * 2 + (i % 5) * 0.37
      const r = FOUNTAIN_RADIUS + 3.2 + ((i * 29) % 100) / 100 * (ARENA_RADIUS - FOUNTAIN_RADIUS - 6.5)
      const kind = FRUIT_KINDS[i % FRUIT_KINDS.length]
      world.fruits.push({
        id: id++,
        kind,
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        value: kind === 'plum' ? 2.8 : kind === 'orange' ? 2.2 : kind === 'apple' ? 1.8 : 1.4,
        radius: 0.46,
        phase: (i * 0.91) % (Math.PI * 2),
        isDrop: false
      })
    }
    world.nextFruitId = id
  }

  return world
}

export function snapshotToFruitItems(snapshot: CompactWorldSnapshot): FruitItem[] {
  return snapshot.f.map((tuple) => {
    const [id, kindCode, x, z, value, isDrop] = tuple
    const kind = FRUIT_KINDS[kindCode] ?? 'apple'
    return {
      id,
      kind,
      x,
      z,
      value,
      radius: 0.46,
      phase: (id * 0.73) % (Math.PI * 2),
      isDrop: isDrop === 1
    }
  })
}

export function interpolateAndPredictSnapshot(
  prevSnap: CompactWorldSnapshot | null,
  currSnap: CompactWorldSnapshot,
  prevAtMs: number,
  currAtMs: number,
  nowMs: number,
  baseSpeed: number,
  boostSpeed: number
): SnakeRenderPose[] {
  const prevMap = new Map<string, CompactSnakeState>()
  if (prevSnap) {
    for (const s of prevSnap.s) prevMap.set(s.i, s)
  }

  const intervalMs = Math.max(30, Math.min(400, currAtMs - prevAtMs || 50))
  const elapsedSinceCurrMs = Math.max(0, nowMs - currAtMs)
  const rawAlpha = prevSnap ? Math.min(1, elapsedSinceCurrMs / intervalMs) : 1
  // Short bounded prediction (up to 140ms) beyond currAtMs so relay/jitter stays smooth
  const predictSec =
    elapsedSinceCurrMs > 0
      ? Math.min(0.14, elapsedSinceCurrMs / 1000)
      : 0

  const poses: SnakeRenderPose[] = []

  for (const curr of currSnap.s) {
    const prev = prevMap.get(curr.i)
    if (curr.a === 0) {
      poses.push({
        id: curr.i,
        name: curr.n,
        colorIndex: curr.c,
        alive: false,
        shielded: false,
        boosting: false,
        length: curr.l,
        headX: curr.x,
        headZ: curr.z,
        angle: curr.g,
        radius: snakeBodyRadius(curr.l),
        spine: []
      })
      continue
    }

    const desiredCount = Math.min(54, targetSpineCount(curr.l))
    const currSpine = upsampleSpine(curr.p, desiredCount)

    let headX = curr.x
    let headZ = curr.z
    let angle = curr.g
    let length = curr.l
    let spine = currSpine

    if (prev && prev.a === 1 && prevSnap && elapsedSinceCurrMs < intervalMs) {
      const prevSpine = upsampleSpine(prev.p, desiredCount)
      const angleDiff = wrapAngle(curr.g - prev.g)
      angle = wrapAngle(prev.g + angleDiff * rawAlpha)
      headX = prev.x + (curr.x - prev.x) * rawAlpha
      headZ = prev.z + (curr.z - prev.z) * rawAlpha
      length = prev.l + (curr.l - prev.l) * rawAlpha
      spine = currSpine.map((pt, idx) => {
        const pPt = prevSpine[Math.min(idx, prevSpine.length - 1)] ?? pt
        return {
          x: pPt.x + (pt.x - pPt.x) * rawAlpha,
          z: pPt.z + (pt.z - pPt.z) * rawAlpha
        }
      })
    } else if (predictSec > 0) {
      const speed = curr.b === 1 ? boostSpeed : baseSpeed
      const shiftX = Math.cos(curr.g) * speed * predictSec * 0.65
      const shiftZ = Math.sin(curr.g) * speed * predictSec * 0.65
      headX = curr.x + shiftX
      headZ = curr.z + shiftZ
      if (spine.length > 0) {
        spine = [{ x: headX, z: headZ }, ...spine.slice(0, spine.length - 1)]
      }
    }

    poses.push({
      id: curr.i,
      name: curr.n,
      colorIndex: curr.c,
      alive: true,
      shielded: curr.st > 0,
      boosting: curr.b === 1,
      length,
      headX,
      headZ,
      angle,
      radius: snakeBodyRadius(length),
      spine
    })
  }

  return poses
}

export function syncWorldMembers(
  world: CoilWorldState,
  members: readonly RoomMember[],
  localPlayerId: string
): void {
  world.localPlayerId = localPlayerId

  const byId = new Map<string, SnakeState>()
  for (const s of world.snakes) {
    byId.set(s.id, s)
  }

  const nextSnakes: SnakeState[] = []
  for (const m of members) {
    const existing = byId.get(m.sessionId)
    if (existing) {
      existing.name = m.username
      existing.colorIndex = m.colorIndex
      existing.isBot = false
      nextSnakes.push(existing)
    } else {
      const spawn = findSafeSpawn(world, true)
      nextSnakes.push(
        createSnake(
          m.sessionId,
          m.username,
          m.colorIndex,
          false,
          spawn,
          INITIAL_SNAKE_LENGTH
        )
      )
    }
  }

  world.snakes = nextSnakes
}

export function buildLeaderboardFromSnapshot(
  snapshot: CompactWorldSnapshot,
  localPlayerId: string
): LeaderboardEntry[] {
  return [...snapshot.s]
    .sort((a, b) => {
      if (a.a !== b.a) return b.a - a.a
      return b.l - a.l
    })
    .map((s) => ({
      id: s.i,
      name: s.n,
      length: Math.round(s.l),
      colorIndex: s.c,
      isLocal: s.i === localPlayerId,
      alive: s.a === 1
    }))
}

export function extractLocalHudFromSnapshot(
  snapshot: CompactWorldSnapshot,
  localPlayerId: string,
  elapsedSinceSnapSec: number
): {
  localLength: number
  localAlive: boolean
  localShielded: boolean
  respawnTimer: number
  deathReason: string | null
  boosting: boolean
} {
  const local = snapshot.s.find((s) => s.i === localPlayerId)
  if (!local) {
    return {
      localLength: INITIAL_SNAKE_LENGTH,
      localAlive: false,
      localShielded: false,
      respawnTimer: 0,
      deathReason: null,
      boosting: false
    }
  }

  const alive = local.a === 1
  const respawnTimer = alive
    ? 0
    : Math.max(0, local.rt - Math.max(0, elapsedSinceSnapSec))

  return {
    localLength: local.l,
    localAlive: alive,
    localShielded: alive && local.st > 0,
    respawnTimer,
    deathReason: local.dr,
    boosting: local.b === 1
  }
}

