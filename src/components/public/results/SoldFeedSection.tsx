import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, CaretDown, FunnelSimple, Gavel } from '@phosphor-icons/react'
import { ResultLedgerRow } from '../ResultLedgerRow'
import {
  PUBLIC_BTN_PRIMARY,
  PUBLIC_BTN_SECONDARY,
  PUBLIC_FOLIO,
  PUBLIC_INPUT,
  PUBLIC_SECTION_HEADER,
  PUBLIC_SECTION_TITLE
} from '../publicStyles'
import { EmptyState } from '../../ui'
import { prefetchRoute } from '../../../lib/queryCache'
import type { PublicResultRow } from '../../../lib/resultsPoller'

export type ResultsStatusFilter = 'sold' | 'unsold' | 'available' | 'all'

const STATUS_OPTIONS: Array<{ value: ResultsStatusFilter; label: string }> = [
  { value: 'sold', label: 'Sold' },
  { value: 'unsold', label: 'Unsold' },
  { value: 'available', label: 'Remaining' },
  { value: 'all', label: 'All' }
]

interface SoldFeedSectionProps {
  feedTitle: string
  totalMatchingCount: number
  visibleRows: PublicResultRow[]
  selectedSport: string
  selectedTeam: string
  selectedStatus: ResultsStatusFilter
  availableSports: string[]
  availableTeams: Array<{ name: string; color: string | null }>
  hasActiveFilters: boolean
  showTeamsClosingBlock: boolean
  hasMore: boolean
  remainingToLoad: number
  noActivityYet: boolean
  sentinelRef: React.RefObject<HTMLDivElement | null>
  onUpdateFilters: (patch: {
    sport?: string
    team?: string
    status?: ResultsStatusFilter
  }) => void
  onClearFilters: () => void
  onLoadMore: () => void
}

export const SoldFeedSection: React.FC<SoldFeedSectionProps> = ({
  feedTitle,
  totalMatchingCount,
  visibleRows,
  selectedSport,
  selectedTeam,
  selectedStatus,
  availableSports,
  availableTeams,
  hasActiveFilters,
  showTeamsClosingBlock,
  hasMore,
  remainingToLoad,
  noActivityYet,
  sentinelRef,
  onUpdateFilters,
  onClearFilters,
  onLoadMore
}) => {
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)

  const activeFilterCount =
    (selectedSport !== 'all' ? 1 : 0) +
    (selectedTeam !== 'all' ? 1 : 0) +
    (selectedStatus !== 'sold' ? 1 : 0)

  const compactSelectClass = `${PUBLIC_INPUT} bg-surface`

  return (
    <section aria-label={feedTitle} className="space-y-6">
      {/* Section Header */}
      <div className={PUBLIC_SECTION_HEADER}>
        <div className="flex items-baseline gap-3">
          <span className={PUBLIC_FOLIO}>02</span>
          <h2 className={PUBLIC_SECTION_TITLE}>{feedTitle}</h2>
        </div>
        <span className="font-mono text-xs tabular-nums text-muted">
          {totalMatchingCount} {totalMatchingCount === 1 ? 'lot' : 'lots'}
        </span>
      </div>

      {/* Filters: compact single row on desktop, collapsible behind Filter button on mobile */}
      <div aria-label="Filter results" className="space-y-3">
        {/* Mobile toggle row */}
        <div className="flex items-center justify-between gap-3 sm:hidden">
          <button
            type="button"
            aria-expanded={mobileFiltersOpen}
            aria-controls="results-filter-controls"
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full bg-surface border border-border text-sm font-medium text-text hover:border-accent-bright/50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
          >
            <FunnelSimple size={16} weight="regular" aria-hidden="true" />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="font-mono text-xs tabular-nums text-accent-bright">
                ({activeFilterCount})
              </span>
            )}
            <CaretDown
              size={14}
              weight="regular"
              aria-hidden="true"
              className={`text-muted transition-transform duration-150 motion-reduce:transition-none ${
                mobileFiltersOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="min-h-[44px] px-2 text-xs font-medium text-muted hover:text-text underline underline-offset-4 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright rounded-lg"
            >
              Reset
            </button>
          )}
        </div>

        {/* Select controls (always visible on sm+, toggled inline on mobile) */}
        <div
          id="results-filter-controls"
          className={`${
            mobileFiltersOpen ? 'grid' : 'hidden'
          } sm:flex sm:items-end gap-3 grid-cols-1`}
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 min-w-0">
            <div className="space-y-1">
              <label
                htmlFor="results-filter-sport"
                className="block font-mono text-[11px] uppercase tracking-[0.12em] text-muted"
              >
                Sport
              </label>
              <select
                id="results-filter-sport"
                value={selectedSport}
                onChange={(e) => onUpdateFilters({ sport: e.target.value })}
                className={compactSelectClass}
              >
                <option value="all">All sports</option>
                {availableSports.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="results-filter-team"
                className="block font-mono text-[11px] uppercase tracking-[0.12em] text-muted"
              >
                Team
              </label>
              <select
                id="results-filter-team"
                value={selectedTeam}
                onChange={(e) => onUpdateFilters({ team: e.target.value })}
                disabled={availableTeams.length === 0}
                className={compactSelectClass}
              >
                <option value="all">All teams</option>
                {availableTeams.map((team) => (
                  <option key={team.name} value={team.name}>
                    {team.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="results-filter-status"
                className="block font-mono text-[11px] uppercase tracking-[0.12em] text-muted"
              >
                Status
              </label>
              <select
                id="results-filter-status"
                value={selectedStatus}
                onChange={(e) =>
                  onUpdateFilters({ status: e.target.value as ResultsStatusFilter })
                }
                className={compactSelectClass}
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="hidden sm:inline-flex items-center justify-center min-h-[44px] px-3 text-xs font-medium text-muted hover:text-text underline underline-offset-4 transition-colors shrink-0 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright rounded-lg"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Results List */}
      {totalMatchingCount === 0 ? (
        <EmptyState
          icon={Gavel}
          statusLabel={noActivityYet ? 'AWAITING LOT' : 'NO RECORDS'}
          title={noActivityYet ? 'Auction Has Not Begun' : 'No Matching Lots'}
          description={
            noActivityYet
              ? 'Results will appear here once the auction begins.'
              : 'No players match the selected filters.'
          }
          actionLabel={hasActiveFilters ? 'Reset filters' : undefined}
          onAction={hasActiveFilters ? onClearFilters : undefined}
        />
      ) : (
        <div>
          {/* Filtered views can grow long: keep them in a fixed-height box that scrolls on its own
              and loads more as you reach the bottom. The default view (latest 5) stays plain. */}
          <div
            data-feed-scroll={hasActiveFilters ? '' : undefined}
            tabIndex={hasActiveFilters ? 0 : undefined}
            aria-label={hasActiveFilters ? `${feedTitle} list` : undefined}
            className={
              hasActiveFilters
                ? 'max-h-[70vh] overflow-y-auto rounded-2xl pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright'
                : undefined
            }
          >
            <div className="flex flex-col gap-3 sm:gap-3.5">
              {visibleRows.map((row: PublicResultRow) => (
                <ResultLedgerRow
                  key={row.player_id}
                  row={row}
                  showSport={selectedSport === 'all'}
                />
              ))}
            </div>

            {/* Infinite scroll sentinel & accessible fallback (filtered views only) */}
            {hasMore && (
              <div
                ref={sentinelRef}
                className="pt-6 pb-1 flex items-center justify-center min-h-[48px]"
              >
                <button
                  type="button"
                  onClick={onLoadMore}
                  className={`${PUBLIC_BTN_SECONDARY} px-5 py-2 text-xs`}
                >
                  Load more ({remainingToLoad} remaining)
                </button>
              </div>
            )}
          </div>

          {/* Closing block in default view when more than 5 sales exist */}
          {showTeamsClosingBlock && (
            <div className="mt-6 bg-surface border border-border rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-sm text-muted leading-relaxed">
                Showing the latest 5 sales. Check the Teams page for every squad and full player
                details.
              </p>
              <Link
                to="/teams"
                onMouseEnter={() => prefetchRoute('/teams')}
                onFocus={() => prefetchRoute('/teams')}
                onTouchStart={() => prefetchRoute('/teams')}
                className={`${PUBLIC_BTN_PRIMARY} px-5 py-2.5 text-sm whitespace-nowrap shrink-0 self-start sm:self-auto`}
              >
                <span>View all teams</span>
                <ArrowUpRight size={16} weight="regular" aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
