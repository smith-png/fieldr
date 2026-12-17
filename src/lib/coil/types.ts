export type FruitKind = 'apple' | 'orange' | 'plum' | 'cherry'

export interface Vec2 {
  x: number
  z: number
}

export interface SnakePalette {
  id: string
  name: string
  bodyHex: string
  bellyHex: string
  patternHex: string
  hudHex: string
}

export interface FruitItem {
  id: number
  kind: FruitKind
  x: number
  z: number
  value: number
  radius: number
  phase: number
  isDrop: boolean
}

export interface SnakeState {
  id: string
  name: string
  isBot: boolean
  colorIndex: number
  alive: boolean
  respawnTimer: number
  spawnShieldTimer: number
  x: number
  z: number
  angle: number
  targetAngle: number
  boosting: boolean
  length: number
  spine: Vec2[]
  kills: number
  deathReason: string | null
  aiDecisionTimer: number
  aiTargetAngle: number
}

export interface PlayerInput {
  targetAngle: number | null
  turnDelta: number
  boosting: boolean
}

export interface LeaderboardEntry {
  id: string
  name: string
  length: number
  colorIndex: number
  isLocal: boolean
  alive: boolean
}

export interface SnakeRenderPose {
  id: string
  name: string
  colorIndex: number
  alive: boolean
  shielded: boolean
  boosting: boolean
  length: number
  headX: number
  headZ: number
  angle: number
  radius: number
  spine: Vec2[]
}

export interface CoilWorldState {
  tick: number
  elapsed: number
  localPlayerId: string
  snakes: SnakeState[]
  fruits: FruitItem[]
  nextFruitId: number
  rngState: number
}

export const ARENA_RADIUS = 56
export const FOUNTAIN_RADIUS = 7.4
export const PATH_INNER_RADIUS = 10.6
export const PATH_OUTER_RADIUS = 47.5
export const FIXED_HZ = 30
export const FIXED_DT = 1 / FIXED_HZ

export const INITIAL_SNAKE_LENGTH = 16
export const MIN_BOOST_LENGTH = 12
export const MAX_SNAKE_LENGTH = 260
export const BASE_SPEED = 11.2
export const BOOST_SPEED = 19.8
export const BOOST_DRAIN_PER_SEC = 2.6
export const BASE_TURN_RATE = 3.7
export const SEGMENT_SPACING = 0.58
export const RESPAWN_DELAY_SEC = 3.0
export const SPAWN_SHIELD_SEC = 2.6
export const AMBIENT_FRUIT_COUNT = 92
export const MAX_FRUIT_COUNT = 180

export const SNAKE_PALETTES: readonly SnakePalette[] = [
  {
    id: 'terracotta',
    name: 'Terracotta',
    bodyHex: '#C85A3B',
    bellyHex: '#E9AE9A',
    patternHex: '#8E351D',
    hudHex: '#C85A3B'
  },
  {
    id: 'cobalt',
    name: 'Cobalt',
    bodyHex: '#2F5FA8',
    bellyHex: '#9BB9E5',
    patternHex: '#1B3D70',
    hudHex: '#3A6FC0'
  },
  {
    id: 'marigold',
    name: 'Marigold',
    bodyHex: '#D19118',
    bellyHex: '#F3D68D',
    patternHex: '#956108',
    hudHex: '#D19118'
  },
  {
    id: 'plum',
    name: 'Damson',
    bodyHex: '#7A3E7A',
    bellyHex: '#CCA2CC',
    patternHex: '#4E224E',
    hudHex: '#8E4B8E'
  },
  {
    id: 'ivory',
    name: 'Limestone',
    bodyHex: '#EAE4D3',
    bellyHex: '#FAF8F2',
    patternHex: '#B6AE96',
    hudHex: '#D8D0BA'
  },
  {
    id: 'slate',
    name: 'Slate',
    bodyHex: '#2F383D',
    bellyHex: '#8C979E',
    patternHex: '#181E21',
    hudHex: '#4D5B63'
  },
  {
    id: 'rose',
    name: 'Camellia',
    bodyHex: '#C94769',
    bellyHex: '#EFA4B8',
    patternHex: '#8F2944',
    hudHex: '#D45577'
  },
  {
    id: 'verdigris',
    name: 'Verdigris',
    bodyHex: '#1E7A70',
    bellyHex: '#8ECDC5',
    patternHex: '#114E47',
    hudHex: '#228B80'
  }
] as const

export const FRUIT_SPECS: Record<
  FruitKind,
  { value: number; radius: number; weight: number }
> = {
  apple: { value: 1.8, radius: 0.48, weight: 0.32 },
  orange: { value: 2.2, radius: 0.5, weight: 0.26 },
  plum: { value: 2.8, radius: 0.46, weight: 0.22 },
  cherry: { value: 1.4, radius: 0.4, weight: 0.2 }
}
