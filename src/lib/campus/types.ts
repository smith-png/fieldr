export const WALK_SPEED = 2.5
export const RUN_SPEED = 6.0
export const GROUND_SIZE = 80
export const HALF_GROUND = GROUND_SIZE / 2
export const PLAYER_BOUNDARY = HALF_GROUND - 0.8
export const CHARACTER_HEIGHT = 1.7

export const CAMERA_DISTANCE = 6.0
export const CAMERA_HEIGHT = 3.0
export const CAMERA_FOV = 60

export type MovementMode = 'idle' | 'walk' | 'run'
export type CampusLoadState = 'loading' | 'ready' | 'error'

export interface MoveInput {
  x: number
  y: number
  magnitude: number
  sprint: boolean
}

export interface CampusTelemetry {
  mode: MovementMode
  speedMps: number
}
