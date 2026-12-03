import React, { useEffect, useState } from 'react'
import { ArrowUp } from '@phosphor-icons/react'

interface BackToTopButtonProps {
  /** Scroll distance in pixels before the button appears. */
  threshold?: number
}

/** Floating button that appears after scrolling down a long page and returns to the top. */
export const BackToTopButton: React.FC<BackToTopButtonProps> = ({ threshold = 900 }) => {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const next = window.scrollY > threshold
      setVisible((prev) => (prev === next ? prev : next))
    }
    const onScroll = () => {
      if (frame) return
      frame = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [threshold])

  const handleClick = () => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' })
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label="Back to top"
      tabIndex={visible ? 0 : -1}
      aria-hidden={!visible}
      style={{ bottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}
      className={`fixed right-4 z-30 w-11 h-11 rounded-full bg-surface border border-border text-text flex items-center justify-center shadow-lg transition-[opacity,transform] duration-200 motion-reduce:transition-none cursor-pointer hover:border-accent-bright focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 pointer-events-none'
      }`}
    >
      <ArrowUp size={18} weight="bold" aria-hidden="true" />
    </button>
  )
}
