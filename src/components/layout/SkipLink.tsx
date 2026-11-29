import React from 'react'

/**
 * Keyboard-only "Skip to content" link. Hidden until it receives focus.
 * Moves focus to the first <main> landmark on the page.
 */
export const SkipLink: React.FC = () => {
  const handleClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    const main = document.querySelector('main')
    if (!main) return
    event.preventDefault()
    if (!main.hasAttribute('tabindex')) {
      main.setAttribute('tabindex', '-1')
    }
    main.focus({ preventScroll: false })
    main.scrollIntoView({ block: 'start' })
  }

  return (
    <a
      href="#main-content"
      onClick={handleClick}
      className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-accent focus:text-on-accent focus:text-sm focus:font-medium focus:shadow-lg"
    >
      Skip to content
    </a>
  )
}
