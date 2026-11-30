import React, { Suspense, useEffect, useState } from 'react'
import { lazyWithRetry } from '../../lib/lazyWithRetry'
import type { NavigationMenu } from './NavigationMenu'

type LazyNavigationMenuProps = React.ComponentProps<typeof NavigationMenu>

const loadNavigationMenu = () =>
  import('./NavigationMenu').then((m) => ({
    default: m.NavigationMenu
  }))

const NavigationMenuLazy = lazyWithRetry(loadNavigationMenu)

export const LazyNavigationMenu: React.FC<LazyNavigationMenuProps> = (props) => {
  const [hasOpened, setHasOpened] = useState<boolean>(props.isOpen)

  useEffect(() => {
    if (props.isOpen) {
      setHasOpened(true)
    }
  }, [props.isOpen])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const prefetchMenu = () => {
      void loadNavigationMenu().catch(() => {})
    }
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      cancelIdleCallback?: (id: number) => void
    }
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(prefetchMenu, { timeout: 2000 })
      return () => {
        if (typeof win.cancelIdleCallback === 'function') {
          win.cancelIdleCallback(id)
        }
      }
    }
    const timer = window.setTimeout(prefetchMenu, 1200)
    return () => {
      window.clearTimeout(timer)
    }
  }, [])

  return (
    <Suspense fallback={null}>
      {(props.isOpen || hasOpened) && <NavigationMenuLazy {...props} />}
    </Suspense>
  )
}
