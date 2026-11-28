export const HOLO_PULSATE_SETTING_KEY = 'holo_pulsate';

export interface HoloPulsateSettings {
  enabled: boolean;
  chargeDurationMs: number;
  holdDurationMs: number;
  releaseDurationMs: number;
  restDurationMs: number;
}

export const DEFAULT_HOLO_PULSATE: HoloPulsateSettings = {
  enabled: false,
  chargeDurationMs: 1600,
  holdDurationMs: 1000,
  releaseDurationMs: 2200,
  restDurationMs: 2000,
};

export const HOLO_PULSATE_RANGES = {
  chargeDurationMs: { min: 100, max: 10000 },
  holdDurationMs: { min: 100, max: 10000 },
  releaseDurationMs: { min: 100, max: 10000 },
  restDurationMs: { min: 100, max: 10000 },
} as const;

export type HoloPulsateDurationKey = keyof typeof HOLO_PULSATE_RANGES;

function clampInt(value: number, min: number, max: number): number {
  const rounded = Math.round(value);
  return rounded < min ? min : rounded > max ? max : rounded;
}

function readDuration(record: Record<string, unknown>, key: HoloPulsateDurationKey): number {
  const raw = record[key];
  const { min, max } = HOLO_PULSATE_RANGES[key];
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return clampInt(raw, min, max);
  }
  return DEFAULT_HOLO_PULSATE[key];
}

export function clampHoloPulsate(raw: unknown): HoloPulsateSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_HOLO_PULSATE };
  }

  const record = raw as Record<string, unknown>;
  const enabled =
    typeof record.enabled === 'boolean' ? record.enabled : DEFAULT_HOLO_PULSATE.enabled;

  return {
    enabled,
    chargeDurationMs: readDuration(record, 'chargeDurationMs'),
    holdDurationMs: readDuration(record, 'holdDurationMs'),
    releaseDurationMs: readDuration(record, 'releaseDurationMs'),
    restDurationMs: readDuration(record, 'restDurationMs'),
  };
}
