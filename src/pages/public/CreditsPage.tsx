import React, { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ShareNetwork } from '@phosphor-icons/react'
import { HeaderBar } from '../../components/layout/HeaderBar'
import { LazyNavigationMenu } from '../../components/layout/LazyNavigationMenu'
import { SiteFooter } from '../../components/layout/SiteFooter'
import { CreditsSection } from '../../components/credits/CreditsSection'
import {
  PUBLIC_BACK_LINK,
  PUBLIC_BTN_PRIMARY,
  PUBLIC_MAIN_NARROW,
  PUBLIC_PAGE_SHELL,
  PUBLIC_PAGE_TITLE
} from '../../components/public/publicStyles'
import { EmptyState, SkeletonText } from '../../components/ui'
import { MAX_CORE_PEOPLE } from '../../lib/creditsConfig'
import { prefetchRoute } from '../../lib/queryCache'
import { useToast } from '../../lib/ToastContext'
import type { CreditPerson } from '../../types'

export const CreditsPage: React.FC = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const { success, error: showError } = useToast()

  const handleExport = useCallback(
    async (people: CreditPerson[]) => {
      if (isExporting) return
      try {
        setIsExporting(true)
        const { shareCreditsImage } = await import('../../lib/shareCreditsImage')
        const outcome = await shareCreditsImage({ people, maxCore: MAX_CORE_PEOPLE })
        if (outcome.outcome === 'downloaded') {
          success('Credits image downloaded')
        }
      } catch (err: unknown) {
        showError(err instanceof Error ? err.message : 'Unable to generate credits image')
      } finally {
        setIsExporting(false)
      }
    },
    [isExporting, success, showError]
  )

  return (
    <div className={PUBLIC_PAGE_SHELL}>
      <HeaderBar onOpenMenu={() => setIsMenuOpen(true)} />
      <LazyNavigationMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />

      <main className={PUBLIC_MAIN_NARROW}>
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

        <div className="pb-5 mb-6 border-b border-border">
          <h1 className={PUBLIC_PAGE_TITLE}>Credits</h1>
          <p className="mt-2 text-sm text-muted">The people behind Fieldr.</p>
        </div>

        <CreditsSection
          showHeading={false}
          className=""
          loadingFallback={
            <div className="space-y-4 min-h-[50dvh]">
              <SkeletonText width="w-3/4" className="h-4" />
              <SkeletonText width="w-1/2" className="h-4" />
              <SkeletonText width="w-2/3" className="h-4" />
            </div>
          }
          emptyFallback={
            <EmptyState
              title="No credits yet"
              description="The team list has not been added."
            />
          }
          renderAction={(people) => (
            <button
              type="button"
              onClick={() => void handleExport(people)}
              disabled={isExporting}
              className={`${PUBLIC_BTN_PRIMARY} px-5 py-2.5 text-xs sm:text-sm whitespace-nowrap shrink-0`}
            >
              <ShareNetwork size={15} weight="regular" aria-hidden="true" />
              <span>{isExporting ? 'Generating...' : 'Export as image'}</span>
            </button>
          )}
        />
      </main>

      <SiteFooter />
    </div>
  )
}
