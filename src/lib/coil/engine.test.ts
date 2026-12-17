import { describe, expect, it } from 'vitest'
import {
  createSnake,
  createWorld,
  getLeaderboard,
  interpolateSnakes,
  killSnake,
  stepSnakeMovement,
  stepWorld
} from './engine'
import {
  ARENA_RADIUS,
  FIXED_DT,
  FOUNTAIN_RADIUS,
  INITIAL_SNAKE_LENGTH,
  MIN_BOOST_LENGTH,
  RESPAWN_DELAY_SEC,
  SEGMENT_SPACING
} from './types'

describe('coil game engine', () => {
  it('moves snake forward with limited turn rate so turning has weight', () => {
    const snake = createSnake('p1', 'Player', 0, false, {
      x: 0,
      z: 20,
      angle: 0
    })
    const startX = snake.x

    stepSnakeMovement(
      snake,
      { targetAngle: Math.PI / 2, turnDelta: 0, boosting: false },
      FIXED_DT
    )

    // Should advance in world space and turn partially toward PI/2, not snap immediately
    expect(snake.x).toBeGreaterThan(startX)
    expect(snake.angle).toBeGreaterThan(0)
    expect(snake.angle).toBeLessThan(Math.PI / 2)
    expect(snake.spine.length).toBeGreaterThanOrEqual(10)

    const segDist = Math.hypot(
      snake.spine[0].x - snake.spine[1].x,
      snake.spine[0].z - snake.spine[1].z
    )
    expect(segDist).toBeCloseTo(SEGMENT_SPACING, 2)
  })

  it('increases speed and slowly drains length while boosting', () => {
    const normal = createSnake('p1', 'Normal', 0, false, {
      x: 0,
      z: 20,
      angle: 0
    }, 24)
    const boosted = createSnake('p2', 'Boosted', 1, false, {
      x: 0,
      z: 20,
      angle: 0
    }, 24)

    for (let i = 0; i < 15; i += 1) {
      stepSnakeMovement(
        normal,
        { targetAngle: 0, turnDelta: 0, boosting: false },
        FIXED_DT
      )
      stepSnakeMovement(
        boosted,
        { targetAngle: 0, turnDelta: 0, boosting: true },
        FIXED_DT
      )
    }

    expect(boosted.x).toBeGreaterThan(normal.x)
    expect(boosted.length).toBeLessThan(24)
    expect(normal.length).toBe(24)
    expect(boosted.length).toBeGreaterThanOrEqual(MIN_BOOST_LENGTH)
  })

  it('grows snake when eating fruit', () => {
    const world = createWorld({ botCount: 0, seed: 42 })
    const player = world.snakes[0]
    player.x = 0
    player.z = 22
    player.angle = 0
    const beforeLength = player.length

    world.fruits.push({
      id: 9999,
      kind: 'plum',
      x: player.x + 0.35,
      z: player.z,
      value: 3.5,
      radius: 0.46,
      phase: 0,
      isDrop: false
    })

    stepWorld(world, { targetAngle: 0, turnDelta: 0, boosting: false }, FIXED_DT)
    expect(player.length).toBeGreaterThan(beforeLength)
    expect(world.fruits.some((f) => f.id === 9999)).toBe(false)
  })

  it('kills snake on courtyard wall or central fountain collision and drops fruit', () => {
    const worldWall = createWorld({ botCount: 0, seed: 10 })
    const pWall = worldWall.snakes[0]
    pWall.x = ARENA_RADIUS - 0.1
    pWall.z = 0
    pWall.angle = 0
    pWall.spawnShieldTimer = 0
    const fruitBefore = worldWall.fruits.length

    stepWorld(
      worldWall,
      { targetAngle: 0, turnDelta: 0, boosting: false },
      FIXED_DT
    )
    expect(pWall.alive).toBe(false)
    expect(pWall.deathReason).toContain('wall')
    expect(worldWall.fruits.length).toBeGreaterThan(fruitBefore)

    const worldFountain = createWorld({ botCount: 0, seed: 11 })
    const pFountain = worldFountain.snakes[0]
    pFountain.x = FOUNTAIN_RADIUS + 0.1
    pFountain.z = 0
    pFountain.angle = Math.PI
    pFountain.spawnShieldTimer = 0

    stepWorld(
      worldFountain,
      { targetAngle: Math.PI, turnDelta: 0, boosting: false },
      FIXED_DT
    )
    expect(pFountain.alive).toBe(false)
    expect(pFountain.deathReason).toContain('fountain')
  })

  it('kills snake hitting another snake body and respawns after 3 seconds with protection', () => {
    const world = createWorld({ botCount: 1, seed: 7 })
    const player = world.snakes[0]
    const bot = world.snakes[1]

    player.spawnShieldTimer = 0
    bot.spawnShieldTimer = 0
    player.x = 18
    player.z = 0
    player.angle = 0

    // Place bot body segment directly ahead of player
    bot.x = 20
    bot.z = 4
    bot.spine = [
      { x: 20, z: 4 },
      { x: 18.4, z: 0 },
      { x: 18.4, z: -0.58 }
    ]

    stepWorld(world, { targetAngle: 0, turnDelta: 0, boosting: false }, FIXED_DT)
    expect(player.alive).toBe(false)
    expect(player.respawnTimer).toBeCloseTo(RESPAWN_DELAY_SEC, 1)

    // Advance 3.1 seconds so respawn completes
    const ticks = Math.ceil((RESPAWN_DELAY_SEC + 0.1) / FIXED_DT)
    for (let i = 0; i < ticks; i += 1) {
      stepWorld(world, { targetAngle: null, turnDelta: 0, boosting: false }, FIXED_DT)
    }

    expect(player.alive).toBe(true)
    expect(player.spawnShieldTimer).toBeGreaterThan(0)
    expect(player.length).toBe(INITIAL_SNAKE_LENGTH)
  })

  it('orders leaderboard by length and interpolates render poses smoothly', () => {
    const world = createWorld({ botCount: 2, seed: 99 })
    world.snakes[0].length = 42
    world.snakes[1].length = 64
    world.snakes[2].length = 18
    killSnake(world, world.snakes[2], 'test')

    const lb = getLeaderboard(world)
    expect(lb[0].id).toBe(world.snakes[1].id)
    expect(lb[1].id).toBe(world.snakes[0].id)
    expect(lb[2].alive).toBe(false)

    const prev = world.snakes.map((s) => ({ ...s, spine: [...s.spine] }))
    world.snakes[0].x += 1
    const mid = interpolateSnakes(prev, world.snakes, 0.5)
    expect(mid[0].headX).toBeCloseTo(prev[0].x + 0.5, 4)
  })
})
