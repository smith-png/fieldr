import { logError } from '../../lib/logger'
import React, { Suspense, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, TreeStructure } from '@phosphor-icons/react'
import { HeaderBar } from '../../components/layout/HeaderBar'
import { LazyNavigationMenu } from '../../components/layout/LazyNavigationMenu'
import FooterMark, { type FlameColor } from '../../components/layout/FooterMark'
import { MarkdownLite } from '../../components/common/MarkdownLite'
import {
  PUBLIC_BACK_LINK,
  PUBLIC_CARD,
  PUBLIC_MAIN_NARROW,
  PUBLIC_PAGE_SHELL,
  PUBLIC_PAGE_TITLE
} from '../../components/public/publicStyles'
import { SkeletonReveal, SkeletonText } from '../../components/ui'
import { clearFieldrDeviceData } from '../../lib/clearDeviceData'
import { lazyWithRetry } from '../../lib/lazyWithRetry'
import { fetchPageContent, readStoredPageContent } from '../../lib/pageContent'
import { DEFAULT_PRIVACY_BODY } from '../../lib/privacyDefaults'
import { hasDataChanged, publicCache } from '../../lib/publicCache'
import {
  isQueryFresh,
  prefetchRoute,
  shouldRevalidateQuery
} from '../../lib/queryCache'
import type { PageContentSetting } from '../../types'

// The full markdown renderer is large, so it loads after the page has painted.
// MarkdownLite shows the same text in the meantime.
const MarkdownContent = lazyWithRetry(() =>
  import('../../components/common/MarkdownContent').then((m) => ({
    default: m.MarkdownContent
  }))
)

interface ContentPageProps {
  pageKey: 'help_page' | 'about_page' | 'privacy_page'
  fallbackTitle: string
}

function getCachedPageContent(pageKey: 'help_page' | 'about_page' | 'privacy_page'): {
  hasCache: boolean
  value: PageContentSetting | null
} {
  if (publicCache.pageContent.has(pageKey)) {
    return {
      hasCache: true,
      value: publicCache.pageContent.get(pageKey) ?? null
    }
  }
  if (publicCache.siteSettings.loaded) {
    const val = (publicCache.siteSettings.value[pageKey] as PageContentSetting | undefined) ?? null
    if (val) {
      return {
        hasCache: true,
        value: val
      }
    }
  }
  const stored = readStoredPageContent(pageKey)
  if (stored) {
    return { hasCache: true, value: stored }
  }
  return { hasCache: false, value: null }
}

const FLAME_COLOR_ORDER: FlameColor[] = ['green', 'red', 'orange', 'blue']

export const ContentPage: React.FC<ContentPageProps> = ({ pageKey, fallbackTitle }) => {
  const initialCached = getCachedPageContent(pageKey)

  const [flameColor, setFlameColor] = useState<FlameColor>('green')
  const cycleFlameColor = () =>
    setFlameColor(
      (current) =>
        FLAME_COLOR_ORDER[
          (FLAME_COLOR_ORDER.indexOf(current) + 1) % FLAME_COLOR_ORDER.length
        ]
    )

  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [content, setContent] = useState<PageContentSetting | null>(initialCached.value)
  const [isLoading, setIsLoading] = useState<boolean>(!initialCached.hasCache)
  const [clearedCount, setClearedCount] = useState<number | null>(null)

  // The privacy page shows starter text until an admin saves their own.
  const bodyText =
    content?.body || (pageKey === 'privacy_page' ? DEFAULT_PRIVACY_BODY : '')

  useEffect(() => {
    let mounted = true
    const queryKey = `public:contentPage:${pageKey}`
    const cached = getCachedPageContent(pageKey)

    if (cached.hasCache) {
      setContent(cached.value)
      setIsLoading(false)
      if (isQueryFresh(queryKey) && !shouldRevalidateQuery(queryKey)) {
        return () => {
          mounted = false
        }
      }
    } else {
      setIsLoading(true)
    }

    async function loadData() {
      try {
        const nextPageVal = await fetchPageContent(pageKey)
        const prevPageVal = cached.value
        if (mounted && (!cached.hasCache || hasDataChanged(prevPageVal ?? null, nextPageVal))) {
          setContent(nextPageVal)
        }
      } catch (err) {
        logError(
          `Failed to load content page (${pageKey}):`,
          err instanceof Error ? err.message : err,
          err
        )
      } finally {
        if (mounted) setIsLoading(false)
      }
    }

    void loadData()
    return () => {
      mounted = false
    }
  }, [pageKey])

  return (
    <div className={PUBLIC_PAGE_SHELL}>
      <HeaderBar onOpenMenu={() => setIsMenuOpen(true)} />
      <LazyNavigationMenu
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
      />

      <main className={PUBLIC_MAIN_NARROW}>
        {pageKey === 'about_page' && (
          <div className="flex justify-center mb-4 md:mb-6" aria-hidden="true">
            <FooterMark size={112} flameColor={flameColor} onFlameTap={cycleFlameColor} />
          </div>
        )}

        <div className="mb-6">
          <Link
            to="/"
            onMouseEnter={() => prefetchRoute('/')}
            onFocus={() => prefetchRoute('/')}
            onTouchStart={() => prefetchRoute('/')}
            className={PUBLIC_BACK_LINK}
          >
            <ArrowLeft size={14} weight="regular" />
            <span>Return Home</span>
          </Link>
        </div>

        <div className={PUBLIC_CARD}>
          <div
            className={
              pageKey === 'about_page'
                ? 'pb-5 mb-6 border-b border-border flex flex-wrap items-center justify-between gap-3'
                : 'pb-5 mb-6 border-b border-border'
            }
          >
            <h1 className={`${PUBLIC_PAGE_TITLE} min-w-0`}>
              {content?.title || fallbackTitle}
            </h1>
            {pageKey === 'about_page' && (
              <Link
                to="/system-map"
                onMouseEnter={() => prefetchRoute('/system-map')}
                onFocus={() => prefetchRoute('/system-map')}
                onTouchStart={() => prefetchRoute('/system-map')}
                className={`${PUBLIC_BACK_LINK} glass-pill-surface whitespace-nowrap shrink-0 focus-visible:ring-offset-surface`}
              >
                <TreeStructure size={14} weight="regular" />
                <span>System map</span>
              </Link>
            )}
          </div>

          <SkeletonReveal
            isLoading={isLoading}
            skeleton={
              <div className="space-y-4 min-h-[70dvh]">
                <SkeletonText width="w-3/4" className="h-4" />
                <SkeletonText width="w-1/2" className="h-4" />
                <SkeletonText width="w-2/3" className="h-4" />
              </div>
            }
          >
            {bodyText ? (
              <Suspense fallback={<MarkdownLite content={bodyText} />}>
                <MarkdownContent content={bodyText} />
              </Suspense>
            ) : (
              <div className="py-8">
                <p className="text-lg text-muted font-syne font-semibold">
                  Coming soon
                </p>
              </div>
            )}
          </SkeletonReveal>
        </div>

        {pageKey === 'privacy_page' && !isLoading && (
          <div className="mt-6 rounded-2xl border border-border bg-surface p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-muted leading-relaxed">
              Remove the small items Fieldr has saved in this browser. You will not be signed out.
            </p>
            <button
              type="button"
              onClick={() => setClearedCount(clearFieldrDeviceData())}
              className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-full border border-border bg-bg text-sm font-medium text-text hover:border-accent-bright/60 active:scale-[0.985] transition-[border-color,transform] duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright cursor-pointer whitespace-nowrap"
            >
              Clear saved data on this device
            </button>
            <span role="status" className="sr-only">
              {clearedCount === null ? '' : 'Saved data cleared'}
            </span>
          </div>
        )}
        {pageKey === 'privacy_page' && clearedCount !== null && (
          <p className="mt-3 text-xs text-accent-bright" aria-hidden="true">
            Cleared {clearedCount} saved {clearedCount === 1 ? 'item' : 'items'}.
          </p>
        )}

      </main>
    </div>
  )
}
