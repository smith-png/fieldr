import React, { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ShareNetwork } from '@phosphor-icons/react'
import { HeaderBar } from '../../components/layout/HeaderBar'
import { LazyNavigationMenu } from '../../components/layout/LazyNavigationMenu'
import { CreditsSection } from '../../components/credits/CreditsSection'
import {
  PUBLIC_BACK_LINK,
  PUBLIC_BTN_PRIMARY,
  PUBLIC_KICKER,
  PUBLIC_MAIN_NARROW,
  PUBLIC_PAGE_SHELL
} from '../../components/public/publicStyles'
import { EmptyState, SkeletonText } from '../../components/ui'
import { MAX_CORE_PEOPLE } from '../../lib/creditsConfig'
import { getActiveSeason } from '../../lib/data/seasons'
import { publicCache } from '../../lib/publicCache'
import { prefetchRoute } from '../../lib/queryCache'
import type { CreditsShareSection } from '../../lib/shareCreditsImage'
import { useToast } from '../../lib/ToastContext'
import type { CreditPerson } from '../../types'

const SECTION_SHARE_PILL =
  'inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3.5 py-1.5 rounded-full bg-surface-2 border border-border text-xs font-medium text-muted hover:text-text hover:bg-surface hover:border-accent-bright/50 active:scale-[0.985] transition-[background-color,border-color,color,transform] duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright'

const SECTION_LABELS: Record<CreditsShareSection, string> = {
  all: 'Credits image',
  core: 'Core team image',
  organizers: 'Tournament Organizers image',
  contributors: 'Contributors image'
}

const SECTION_ARIA_LABELS: Record<Exclude<CreditsShareSection, 'all'>, string> = {
  core: 'Share Core team credits',
  organizers: 'Share Tournament Organizers credits',
  contributors: 'Share Contributors credits'
}

export const CreditsPage: React.FC = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [exportingSection, setExportingSection] = useState<CreditsShareSection | null>(null)
  const [seasonName, setSeasonName] = useState<string | null>(
    publicCache.activeSeason.value?.name ?? null
  )
  const { success, error: showError } = useToast()

  useEffect(() => {
    if (publicCache.activeSeason.loaded) return
    let mounted = true
    getActiveSeason()
      .then((season) => {
        publicCache.activeSeason = { loaded: true, value: season }
        if (mounted && season?.name) {
          setSeasonName(season.name)
        }
      })
      .catch(() => {
        // Season name is optional in the exported header
      })
    return () => {
      mounted = false
    }
  }, [])

  const handleExport = useCallback(
    async (people: CreditPerson[], section: CreditsShareSection = 'all') => {
      if (exportingSection !== null) return
      try {
        setExportingSection(section)
        const { shareCreditsImage } = await import('../../lib/shareCreditsImage')
        const outcome = await shareCreditsImage({
          people,
          maxCore: MAX_CORE_PEOPLE,
          section,
          seasonName
        })
        if (outcome.outcome === 'downloaded') {
          const base = SECTION_LABELS[section]
          const suffix =
            outcome.partCount && outcome.partCount > 1
              ? ` (${outcome.partCount} parts)`
              : ''
          success(`${base} downloaded${suffix}`)
        }
      } catch (err: unknown) {
        showError(err instanceof Error ? err.message : 'Unable to generate credits image')
      } finally {
        setExportingSection(null)
      }
    },
    [exportingSection, seasonName, success, showError]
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

        <header className="pb-8 mb-10">
          <span className={PUBLIC_KICKER}>{seasonName ?? 'The people behind Fieldr'}</span>
          <h1 className="font-syne font-semibold text-[clamp(2.75rem,12vw,5.75rem)] leading-[0.95] tracking-[-0.03em] text-text break-words">
            Credits
          </h1>
          <p className="mt-4 max-w-[46ch] text-[15px] font-light text-muted">
            Thank you to everyone who built, ran and showed up for this auction.
          </p>
        </header>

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
              onClick={() => void handleExport(people, 'all')}
              disabled={exportingSection !== null}
              className={`${PUBLIC_BTN_PRIMARY} px-5 py-2.5 text-xs sm:text-sm whitespace-nowrap shrink-0`}
            >
              <ShareNetwork size={15} weight="regular" aria-hidden="true" />
              <span>{exportingSection === 'all' ? 'Generating...' : 'Export as image'}</span>
            </button>
          )}
          renderSectionAction={(section, people) => (
            <button
              type="button"
              onClick={() => void handleExport(people, section)}
              disabled={exportingSection !== null}
              aria-label={SECTION_ARIA_LABELS[section]}
              className={SECTION_SHARE_PILL}
            >
              <ShareNetwork size={13} weight="regular" aria-hidden="true" />
              <span>{exportingSection === section ? 'Generating...' : 'Share'}</span>
            </button>
          )}
        />
      </main>
    </div>
  )
}
