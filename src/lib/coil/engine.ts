import {
  AMBIENT_FRUIT_COUNT,
  ARENA_RADIUS,
  BASE_SPEED,
  BASE_TURN_RATE,
  BOOST_DRAIN_PER_SEC,
  BOOST_SPEED,
  FIXED_DT,
  FOUNTAIN_RADIUS,
  FRUIT_SPECS,
  INITIAL_SNAKE_LENGTH,
  MAX_FRUIT_COUNT,
  MAX_SNAKE_LENGTH,
  MIN_BOOST_LENGTH,
  RESPAWN_DELAY_SEC,
  SEGMENT_SPACING,
  SNAKE_PALETTES,
  SPAWN_SHIELD_SEC,
  type CoilWorldState,
  type FruitItem,
  type FruitKind,
  type LeaderboardEntry,
  type PlayerInput,
  type SnakeRenderPose,
  type SnakeState,
  type Vec2
} from './types'

const BOT_NAMES = [
  'Bramble',
  'Linden',
  'Sorrel',
  'Thistle',
  'Yarrow',
  'Clover',
  'Fennel'
]

export function nextRand(state: CoilWorldState): number {
  let t = (state.rngState += 0x6d2b79f5)
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export function wrapAngle(angle: number): number {
  let a = angle
  while (a > Math.PI) a -= Math.PI * 2
  while (a < -Math.PI) a += Math.PI * 2
  return a
}

export function snakeBodyRadius(length: number): number {
  const t = Math.min(1, Math.max(0, (length - INITIAL_SNAKE_LENGTH) / 140))
  return 0.48 + t * 0.34
}

export function targetSpineCount(length: number): number {
  return Math.max(10, Math.min(130, Math.round(8 + length * 0.65)))
}

export function pickFruitKind(r: number): FruitKind {
  if (r < 0.32) return 'apple'
  if (r < 0.58) return 'orange'
  if (r < 0.8) return 'plum'
  return 'cherry'
}

export function createSpineFromHead(
  x: number,
  z: number,
  angle: number,
  count: number
): Vec2[] {
  const backX = -Math.cos(angle)
  const backZ = -Math.sin(angle)
  const spine: Vec2[] = []
  for (let i = 0; i < count; i += 1) {
    spine.push({
      x: x + backX * i * SEGMENT_SPACING,
      z: z + backZ * i * SEGMENT_SPACING
    })
  }
  return spine
}

export function findSafeSpawn(
  state: CoilWorldState,
  avoidSnakes: boolean
): { x: number; z: number; angle: number } {
  const minR = FOUNTAIN_RADIUS + 6.5
  const maxR = ARENA_RADIUS - 7.5
  let best = { x: 0, z: minR + 8, angle: 0 }
  let bestClearance = -1

  const attempts = avoidSnakes ? 18 : 1
  for (let i = 0; i < attempts; i += 1) {
    const theta = nextRand(state) * Math.PI * 2
    const rad = minR + Math.sqrt(nextRand(state)) * (maxR - minR)
    const x = Math.cos(theta) * rad
    const z = Math.sin(theta) * rad
    const tangent = theta + (nextRand(state) > 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5)

    if (!avoidSnakes) {
      return { x, z, angle: wrapAngle(tangent) }
    }

    let minDistSq = Infinity
    for (const other of state.snakes) {
      if (!other.alive) continue
      for (let s = 0; s < other.spine.length; s += 3) {
        const pt = other.spine[s]
        const dx = pt.x - x
        const dz = pt.z - z
        const dSq = dx * dx + dz * dz
        if (dSq < minDistSq) minDistSq = dSq
      }
    }

    if (minDistSq > bestClearance) {
      bestClearance = minDistSq
      best = { x, z, angle: wrapAngle(tangent) }
    }
  }

  return best
}

function spawnFruitAt(
  state: CoilWorldState,
  kind: FruitKind,
  x: number,
  z: number,
  value: number,
  isDrop: boolean
): FruitItem {
  const spec = FRUIT_SPECS[kind]
  const item: FruitItem = {
    id: state.nextFruitId++,
    kind,
    x,
    z,
    value,
    radius: spec.radius,
    phase: nextRand(state) * Math.PI * 2,
    isDrop
  }
  state.fruits.push(item)
  return item
}

export function spawnAmbientFruit(state: CoilWorldState): FruitItem {
  const minR = FOUNTAIN_RADIUS + 2.2
  const maxR = ARENA_RADIUS - 2.6
  const theta = nextRand(state) * Math.PI * 2
  const rad = minR + Math.sqrt(nextRand(state)) * (maxR - minR)
  const kind = pickFruitKind(nextRand(state))
  return spawnFruitAt(
    state,
    kind,
    Math.cos(theta) * rad,
    Math.sin(theta) * rad,
    FRUIT_SPECS[kind].value,
    false
  )
}

export function createSnake(
  id: string,
  name: string,
  colorIndex: number,
  isBot: boolean,
  spawn: { x: number; z: number; angle: number },
  length = INITIAL_SNAKE_LENGTH
): SnakeState {
  const count = targetSpineCount(length)
  return {
    id,
    name,
    isBot,
    colorIndex: ((colorIndex % SNAKE_PALETTES.length) + SNAKE_PALETTES.length) % SNAKE_PALETTES.length,
    alive: true,
    respawnTimer: 0,
    spawnShieldTimer: SPAWN_SHIELD_SEC,
    x: spawn.x,
    z: spawn.z,
    angle: spawn.angle,
    targetAngle: spawn.angle,
    boosting: false,
    length,
    spine: createSpineFromHead(spawn.x, spawn.z, spawn.angle, count),
    kills: 0,
    deathReason: null,
    aiDecisionTimer: 0,
    aiTargetAngle: spawn.angle
  }
}

export interface CreateWorldOptions {
  seed?: number
  playerName?: string
  playerColorIndex?: number
  botCount?: number
}

export function createWorld(options: CreateWorldOptions = {}): CoilWorldState {
  const seed = options.seed ?? 20260417
  const playerName = (options.playerName ?? 'You').trim() || 'You'
  const playerColorIndex = options.playerColorIndex ?? 0
  const botCount = options.botCount ?? 6

  const state: CoilWorldState = {
    tick: 0,
    elapsed: 0,
    localPlayerId: 'local-player',
    snakes: [],
    fruits: [],
    nextFruitId: 1,
    rngState: seed >>> 0
  }

  const playerSpawn = { x: 0, z: 22, angle: 0 }
  state.snakes.push(
    createSnake(state.localPlayerId, playerName, playerColorIndex, false, playerSpawn)
  )

  let colorCursor = (playerColorIndex + 1) % SNAKE_PALETTES.length
  for (let i = 0; i < botCount; i += 1) {
    const angleRing = ((i + 0.5) / Math.max(1, botCount)) * Math.PI * 2
    const rad = 18 + (i % 3) * 9
    const spawn = {
      x: Math.cos(angleRing) * rad,
      z: Math.sin(angleRing) * rad,
      angle: wrapAngle(angleRing + Math.PI * 0.5)
    }
    const bot = createSnake(
      `bot-${i + 1}`,
      BOT_NAMES[i % BOT_NAMES.length],
      colorCursor,
      true,
      spawn,
      INITIAL_SNAKE_LENGTH + (i % 4) * 5
    )
    bot.spawnShieldTimer = 0
    state.snakes.push(bot)
    colorCursor = (colorCursor + 1) % SNAKE_PALETTES.length
    if (colorCursor === playerColorIndex) {
      colorCursor = (colorCursor + 1) % SNAKE_PALETTES.length
    }
  }

  for (let i = 0; i < AMBIENT_FRUIT_COUNT; i += 1) {
    spawnAmbientFruit(state)
  }

  return state
}

export function advanceSnakeSpine(snake: SnakeState): void {
  const newHead: Vec2 = { x: snake.x, z: snake.z }
  const desiredCount = targetSpineCount(snake.length)
  const oldPts = snake.spine

  if (oldPts.length === 0) {
    snake.spine = createSpineFromHead(snake.x, snake.z, snake.angle, desiredCount)
    return
  }

  // Build source polyline starting from the new head
  const source: Vec2[] = [newHead]
  const firstDist = Math.hypot(oldPts[0].x - newHead.x, oldPts[0].z - newHead.z)
  const startIdx = firstDist < 1e-4 ? 1 : 0
  for (let i = startIdx; i < oldPts.length; i += 1) {
    source.push(oldPts[i])
  }

  const resampled: Vec2[] = [newHead]
  let segIdx = 0
  let segStart = source[0]
  let segEnd = source[1] ?? source[0]
  let segLen = Math.hypot(segEnd.x - segStart.x, segEnd.z - segStart.z)
  let traveledOnSeg = 0

  for (let targetIdx = 1; targetIdx < desiredCount; targetIdx += 1) {
    let remaining = SEGMENT_SPACING
    while (segIdx < source.length - 1) {
      const avail = segLen - traveledOnSeg
      if (avail >= remaining && segLen > 1e-6) {
        traveledOnSeg += remaining
        const u = traveledOnSeg / segLen
        resampled.push({
          x: segStart.x + (segEnd.x - segStart.x) * u,
          z: segStart.z + (segEnd.z - segStart.z) * u
        })
        remaining = 0
        break
      }
      remaining -= avail
      segIdx += 1
      if (segIdx >= source.length - 1) break
      segStart = source[segIdx]
      segEnd = source[segIdx + 1]
      segLen = Math.hypot(segEnd.x - segStart.x, segEnd.z - segStart.z)
      traveledOnSeg = 0
    }

    if (remaining > 0) {
      const last = resampled[resampled.length - 1]
      const prev = resampled.length >= 2 ? resampled[resampled.length - 2] : {
        x: last.x + Math.cos(snake.angle),
        z: last.z + Math.sin(snake.angle)
      }
      const dx = last.x - prev.x
      const dz = last.z - prev.z
      const len = Math.hypot(dx, dz) || 1
      resampled.push({
        x: last.x + (dx / len) * SEGMENT_SPACING,
        z: last.z + (dz / len) * SEGMENT_SPACING
      })
    }
  }

  snake.spine = resampled
}

export function dropFruitFromSnake(state: CoilWorldState, snake: SnakeState): void {
  const dropBudget = Math.max(4, Math.floor(snake.length * 0.72))
  const step = Math.max(1, Math.floor(snake.spine.length / Math.min(26, Math.max(4, Math.floor(dropBudget / 2)))))
  const availableSlots = Math.max(0, MAX_FRUIT_COUNT - state.fruits.length)
  if (availableSlots === 0) return

  const positions: Vec2[] = []
  for (let i = 0; i < snake.spine.length && positions.length < availableSlots; i += step) {
    const p = snake.spine[i]
    const jitterAngle = nextRand(state) * Math.PI * 2
    const jitterDist = nextRand(state) * 0.55
    const fx = p.x + Math.cos(jitterAngle) * jitterDist
    const fz = p.z + Math.sin(jitterAngle) * jitterDist
    const r = Math.hypot(fx, fz)
    if (r > FOUNTAIN_RADIUS + 0.9 && r < ARENA_RADIUS - 1.1) {
      positions.push({ x: fx, z: fz })
    }
  }

  if (positions.length === 0) return
  const perFruitValue = Math.max(1.6, Math.min(5.0, dropBudget / positions.length))
  for (const pos of positions) {
    const kind = pickFruitKind(nextRand(state))
    spawnFruitAt(state, kind, pos.x, pos.z, perFruitValue, true)
  }
}

export function killSnake(
  state: CoilWorldState,
  snake: SnakeState,
  reason: string,
  killer?: SnakeState
): void {
  if (!snake.alive) return
  snake.alive = false
  snake.boosting = false
  snake.respawnTimer = RESPAWN_DELAY_SEC
  snake.deathReason = reason
  if (killer && killer.id !== snake.id) {
    killer.kills += 1
  }
  dropFruitFromSnake(state, snake)
}

function updateBotIntent(state: CoilWorldState, bot: SnakeState, dt: number): void {
  bot.aiDecisionTimer -= dt

  // Immediate hazard avoidance for courtyard wall and central fountain
  const distFromCenter = Math.hypot(bot.x, bot.z)
  const lookAhead = 7.5
  const aheadX = bot.x + Math.cos(bot.angle) * lookAhead
  const aheadZ = bot.z + Math.sin(bot.angle) * lookAhead
  const aheadDist = Math.hypot(aheadX, aheadZ)

  if (aheadDist > ARENA_RADIUS - 4.2 || distFromCenter > ARENA_RADIUS - 5.5) {
    bot.aiTargetAngle = Math.atan2(-bot.z, -bot.x)
    bot.boosting = false
    return
  }

  if (aheadDist < FOUNTAIN_RADIUS + 3.8 || distFromCenter < FOUNTAIN_RADIUS + 3.2) {
    const away = Math.atan2(bot.z, bot.x)
    bot.aiTargetAngle = wrapAngle(away + 0.55)
    bot.boosting = false
    return
  }

  // Avoid other snake bodies ahead
  for (const other of state.snakes) {
    if (!other.alive || other.id === bot.id) continue
    for (let i = 0; i < other.spine.length; i += 2) {
      const seg = other.spine[i]
      const dx = seg.x - aheadX
      const dz = seg.z - aheadZ
      if (dx * dx + dz * dz < 26) {
        const awayFromSeg = Math.atan2(bot.z - seg.z, bot.x - seg.x)
        bot.aiTargetAngle = awayFromSeg
        bot.boosting = bot.length > MIN_BOOST_LENGTH + 14 && dx * dx + dz * dz < 11
        return
      }
    }
  }

  if (bot.aiDecisionTimer <= 0) {
    bot.aiDecisionTimer = 0.35 + nextRand(state) * 0.55
    let bestFruit: FruitItem | null = null
    let bestScore = -Infinity
    for (let i = 0; i < state.fruits.length; i += 1) {
      const f = state.fruits[i]
      const dx = f.x - bot.x
      const dz = f.z - bot.z
      const d = Math.hypot(dx, dz)
      if (d > 26) continue
      const score = (f.isDrop ? f.value * 2.2 : f.value) - d * 0.22
      if (score > bestScore) {
        bestScore = score
        bestFruit = f
      }
    }
    if (bestFruit) {
      bot.aiTargetAngle = Math.atan2(bestFruit.z - bot.z, bestFruit.x - bot.x)
      bot.boosting =
        Boolean(bestFruit.isDrop) &&
        bot.length > MIN_BOOST_LENGTH + 10 &&
        nextRand(state) < 0.4
    } else {
      bot.aiTargetAngle = wrapAngle(bot.angle + (nextRand(state) - 0.5) * 1.1)
      bot.boosting = false
    }
  }
}

export function stepSnakeMovement(
  snake: SnakeState,
  input: PlayerInput | null,
  dt: number
): void {
  if (!snake.alive) return

  if (snake.spawnShieldTimer > 0) {
    snake.spawnShieldTimer = Math.max(0, snake.spawnShieldTimer - dt)
  }

  if (input) {
    if (input.targetAngle !== null) {
      snake.targetAngle = wrapAngle(input.targetAngle)
    } else if (input.turnDelta !== 0) {
      snake.targetAngle = wrapAngle(snake.angle + input.turnDelta * BASE_TURN_RATE * dt * 1.15)
    } else {
      snake.targetAngle = snake.angle
    }
    snake.boosting = input.boosting && snake.length > MIN_BOOST_LENGTH
  }

  // Limited turn rate gives steering physical weight
  const sizeWeight = Math.min(0.35, Math.max(0, (snake.length - INITIAL_SNAKE_LENGTH) / 360))
  const maxTurn = BASE_TURN_RATE * (1 - sizeWeight) * dt
  const diff = wrapAngle(snake.targetAngle - snake.angle)
  if (Math.abs(diff) <= maxTurn) {
    snake.angle = snake.targetAngle
  } else {
    snake.angle = wrapAngle(snake.angle + Math.sign(diff) * maxTurn)
  }

  const canBoost = snake.boosting && snake.length > MIN_BOOST_LENGTH
  if (canBoost) {
    snake.length = Math.max(MIN_BOOST_LENGTH, snake.length - BOOST_DRAIN_PER_SEC * dt)
    if (snake.length <= MIN_BOOST_LENGTH) {
      snake.boosting = false
    }
  }

  const speed = canBoost ? BOOST_SPEED : BASE_SPEED
  const stepDist = speed * dt
  snake.x += Math.cos(snake.angle) * stepDist
  snake.z += Math.sin(snake.angle) * stepDist

  advanceSnakeSpine(snake)
}

export function stepWorld(
  state: CoilWorldState,
  localInput: PlayerInput,
  dt = FIXED_DT,
  remoteInputs?: ReadonlyMap<string, PlayerInput>
): void {
  state.tick += 1
  state.elapsed += dt

  // 1. Update respawns and movement
  for (const snake of state.snakes) {
    if (!snake.alive) {
      snake.respawnTimer -= dt
      if (snake.respawnTimer <= 0) {
        const spawn = findSafeSpawn(state, true)
        snake.alive = true
        snake.respawnTimer = 0
        snake.spawnShieldTimer = SPAWN_SHIELD_SEC
        snake.x = spawn.x
        snake.z = spawn.z
        snake.angle = spawn.angle
        snake.targetAngle = spawn.angle
        snake.aiTargetAngle = spawn.angle
        snake.boosting = false
        snake.deathReason = null
        snake.length = INITIAL_SNAKE_LENGTH
        snake.spine = createSpineFromHead(
          spawn.x,
          spawn.z,
          spawn.angle,
          targetSpineCount(INITIAL_SNAKE_LENGTH)
        )
      }
      continue
    }

    if (snake.id === state.localPlayerId) {
      stepSnakeMovement(snake, localInput, dt)
    } else if (!snake.isBot) {
      const remoteInput = remoteInputs?.get(snake.id) ?? {
        targetAngle: null,
        turnDelta: 0,
        boosting: false
      }
      stepSnakeMovement(snake, remoteInput, dt)
    } else {
      updateBotIntent(state, snake, dt)
      snake.targetAngle = snake.aiTargetAngle
      stepSnakeMovement(snake, null, dt)
    }
  }

  // 2. Fruit consumption
  for (const snake of state.snakes) {
    if (!snake.alive) continue
    const headRadius = snakeBodyRadius(snake.length)
    for (let i = state.fruits.length - 1; i >= 0; i -= 1) {
      const fruit = state.fruits[i]
      const eatRadius = headRadius + fruit.radius + 0.52
      const dx = fruit.x - snake.x
      const dz = fruit.z - snake.z
      if (dx * dx + dz * dz <= eatRadius * eatRadius) {
        snake.length = Math.min(MAX_SNAKE_LENGTH, snake.length + fruit.value)
        state.fruits.splice(i, 1)
      }
    }
  }

  // Replenish ambient garden fruit up to baseline
  let ambientCount = 0
  for (const f of state.fruits) {
    if (!f.isDrop) ambientCount += 1
  }
  while (ambientCount < AMBIENT_FRUIT_COUNT && state.fruits.length < MAX_FRUIT_COUNT) {
    spawnAmbientFruit(state)
    ambientCount += 1
  }

  // 3. Obstacle & snake body collisions
  const pendingDeaths: Array<{ snake: SnakeState; reason: string; killer?: SnakeState }> = []

  for (const snake of state.snakes) {
    if (!snake.alive) continue
    const headRadius = snakeBodyRadius(snake.length)
    const centerDist = Math.hypot(snake.x, snake.z)

    // Wall and fountain always kill (even during brief spawn protection? Keep protected from snakes, push off obstacles or kill on wall/fountain)
    if (centerDist + headRadius >= ARENA_RADIUS) {
      pendingDeaths.push({ snake, reason: 'Struck the courtyard wall' })
      continue
    }
    if (centerDist - headRadius <= FOUNTAIN_RADIUS) {
      pendingDeaths.push({ snake, reason: 'Collided with the central fountain' })
      continue
    }

    if (snake.spawnShieldTimer > 0) continue

    for (const other of state.snakes) {
      if (!other.alive || other.id === snake.id) continue
      if (other.spawnShieldTimer > 0) continue

      const otherRadius = snakeBodyRadius(other.length)
      const hitDist = headRadius + otherRadius * 0.86
      const hitDistSq = hitDist * hitDist

      let hit = false
      for (let i = 0; i < other.spine.length; i += 1) {
        const pt = other.spine[i]
        const dx = pt.x - snake.x
        const dz = pt.z - snake.z
        if (dx * dx + dz * dz <= hitDistSq) {
          hit = true
          break
        }
      }

      if (hit) {
        pendingDeaths.push({
          snake,
          reason: `Crossed paths with ${other.name}`,
          killer: other
        })
        break
      }
    }
  }

  for (const death of pendingDeaths) {
    killSnake(state, death.snake, death.reason, death.killer)
  }
}

export function getLeaderboard(state: CoilWorldState): LeaderboardEntry[] {
  return [...state.snakes]
    .sort((a, b) => {
      if (a.alive !== b.alive) return a.alive ? -1 : 1
      return b.length - a.length
    })
    .map((s) => ({
      id: s.id,
      name: s.name,
      length: Math.round(s.length),
      colorIndex: s.colorIndex,
      isLocal: s.id === state.localPlayerId,
      alive: s.alive
    }))
}

export function interpolateSnakes(
  prevSnakes: readonly SnakeState[],
  currSnakes: readonly SnakeState[],
  alpha: number
): SnakeRenderPose[] {
  const prevMap = new Map<string, SnakeState>()
  for (const s of prevSnakes) prevMap.set(s.id, s)

  const t = Math.max(0, Math.min(1, alpha))
  const poses: SnakeRenderPose[] = []

  for (const curr of currSnakes) {
    const prev = prevMap.get(curr.id)
    if (!prev || !prev.alive || !curr.alive) {
      poses.push({
        id: curr.id,
        name: curr.name,
        colorIndex: curr.colorIndex,
        alive: curr.alive,
        shielded: curr.spawnShieldTimer > 0,
        boosting: curr.boosting,
        length: curr.length,
        headX: curr.x,
        headZ: curr.z,
        angle: curr.angle,
        radius: snakeBodyRadius(curr.length),
        spine: curr.spine
      })
      continue
    }

    const angleDiff = wrapAngle(curr.angle - prev.angle)
    const interpAngle = wrapAngle(prev.angle + angleDiff * t)
    const interpHeadX = prev.x + (curr.x - prev.x) * t
    const interpHeadZ = prev.z + (curr.z - prev.z) * t

    const spineLen = curr.spine.length
    const interpSpine: Vec2[] = new Array(spineLen)
    for (let i = 0; i < spineLen; i += 1) {
      const cPt = curr.spine[i]
      const pPt = prev.spine[Math.min(i, prev.spine.length - 1)] ?? cPt
      interpSpine[i] = {
        x: pPt.x + (cPt.x - pPt.x) * t,
        z: pPt.z + (cPt.z - pPt.z) * t
      }
    }

    const interpLength = prev.length + (curr.length - prev.length) * t
    poses.push({
      id: curr.id,
      name: curr.name,
      colorIndex: curr.colorIndex,
      alive: true,
      shielded: curr.spawnShieldTimer > 0,
      boosting: curr.boosting,
      length: interpLength,
      headX: interpHeadX,
      headZ: interpHeadZ,
      angle: interpAngle,
      radius: snakeBodyRadius(interpLength),
      spine: interpSpine
    })
  }

  return poses
}

export function cloneSnakesForInterpolation(snakes: readonly SnakeState[]): SnakeState[] {
  return snakes.map((s) => ({
    ...s,
    spine: s.spine.map((pt) => ({ x: pt.x, z: pt.z }))
  }))
}
