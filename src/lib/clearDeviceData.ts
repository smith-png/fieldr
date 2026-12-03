/**
 * Removes the small items Fieldr keeps in this browser (theme choice, cached
 * pages, session notes). It does not touch the sign-in session, so nobody is
 * signed out by pressing it. Returns how many items were removed.
 */
export function clearFieldrDeviceData(): number {
  let removed = 0
  for (const store of ['localStorage', 'sessionStorage'] as const) {
    try {
      if (typeof window === 'undefined') continue
      const area = window[store]
      const keys: string[] = []
      for (let i = 0; i < area.length; i += 1) {
        const key = area.key(i)
        if (key && (key.startsWith('fieldr'))) keys.push(key)
      }
      for (const key of keys) {
        area.removeItem(key)
        removed += 1
      }
    } catch {
      // Storage can be blocked by the browser; nothing to clear then.
    }
  }
  return removed
}
