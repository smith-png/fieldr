export const MOTION_EASE = [0.22, 1, 0.36, 1] as const

export const MOTION_DURATION = {
  fast: 0.15,
  base: 0.25,
  slow: 0.4
} as const

export const MOTION_SPRING = {
  type: 'spring' as const,
  stiffness: 400,
  damping: 30
} as const
