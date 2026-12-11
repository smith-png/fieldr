export function focusElementById(elementId: string): void {
  window.requestAnimationFrame(() => {
    const el = document.getElementById(elementId)
    if (!el) return
    el.focus({ preventScroll: true })
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' })
  })
}
