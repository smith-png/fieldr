export const PROJECTOR_IDLE_STYLE_KEY = 'projector_idle_style'

export type ProjectorIdleStyle = 'classic' | 'board'

export const SUMMARY_SECONDS_RANGE = {
  min: 4,
  max: 20,
  defaultValue: 7
} as const

export interface ProjectorIdleStyleSetting {
  style: ProjectorIdleStyle
  summarySeconds: number
  ticker: boolean
}

export const DEFAULT_PROJECTOR_IDLE_STYLE: ProjectorIdleStyleSetting = {
  style: 'classic',
  summarySeconds: SUMMARY_SECONDS_RANGE.defaultValue,
  ticker: false
}

export function clampSummarySeconds(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(num)) return SUMMARY_SECONDS_RANGE.defaultValue
  return Math.min(
    SUMMARY_SECONDS_RANGE.max,
    Math.max(SUMMARY_SECONDS_RANGE.min, Math.round(num))
  )
}

export function clampProjectorIdleStyle(raw: unknown): ProjectorIdleStyleSetting {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_PROJECTOR_IDLE_STYLE }
  }
  const obj = raw as { style?: unknown; summarySeconds?: unknown; ticker?: unknown }
  const style: ProjectorIdleStyle =
    obj.style === 'board' || obj.style === 'classic'
      ? obj.style
      : DEFAULT_PROJECTOR_IDLE_STYLE.style
  const summarySeconds =
    obj.summarySeconds === undefined || obj.summarySeconds === null || obj.summarySeconds === ''
      ? DEFAULT_PROJECTOR_IDLE_STYLE.summarySeconds
      : clampSummarySeconds(obj.summarySeconds)
  const ticker =
    typeof obj.ticker === 'boolean' ? obj.ticker : DEFAULT_PROJECTOR_IDLE_STYLE.ticker
  return { style, summarySeconds, ticker }
}
