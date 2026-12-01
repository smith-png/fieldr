import React, { useEffect, useLayoutEffect } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * Resets the window scroll position whenever the page (pathname) or the URL hash changes.
 * Without this, BrowserRouter keeps the previous page's scroll offset, so following a footer
 * link opens the next page part-way down. Query-string and state changes are ignored.
 */
export const ScrollToTop: React.FC = () => {
  const { pathname, hash } = useLocation()

  // Take over from the browser's own restoration, which fires before lazy pages have rendered.
  useEffect(() => {
    try {
      if ('scrollRestoration' in window.history) {
        window.history.scrollRestoration = 'manual'
      }
    } catch {
      // Some embedded browsers block this; the scroll reset below still works.
    }
  }, [])

  useLayoutEffect(() => {
    if (hash) {
      let id = hash.slice(1)
      try {
        id = decodeURIComponent(id)
      } catch {
        // Keep the raw id if it is not valid URI encoding.
      }
      const target = id ? document.getElementById(id) : null
      if (target) {
        target.scrollIntoView()
        return
      }
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname, hash])

  return null
}
