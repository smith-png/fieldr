export const SPLASH_SCREEN_SETTING_KEY = 'splash_screen_enabled'
export const SPLASH_SESSION_STORAGE_KEY = 'fieldr_logo_splash_seen'

export function parseSplashScreenEnabled(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const enabled = (raw as { enabled?: unknown }).enabled
    if (typeof enabled === 'boolean') return enabled
  }
  return true
}
