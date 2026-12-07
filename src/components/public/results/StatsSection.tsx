import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShareNetwork } from '@phosphor-icons/react'
import {
  PUBLIC_BTN_PRIMARY,
  PUBLIC_FOLIO,
  PUBLIC_SECTION_TITLE
} from '../publicStyles'
import { formatAthleteCode } from '../../../lib/data/client'
import { prefetchRoute } from '../../../lib/queryCache'
import type { PublicResultRow } from '../../../lib/resultsPoller'
import { formatPlayingRoles, formatPoints, getInitials, getValidTeamColor } from '../../../lib/utils'
import type { SportProgressSummary } from './ResultsOverviewCard'

export interface ResultsAuctionStats {
  soldCount: number
  totalSpent: number
  averagePrice: number
  highestBuyPrice: number
  mostExpensive: PublicResultRow[]
  biggestPremium: Array<{
    row: PublicResultRow
    price: number
    base: number
    premium: number
    multiplier: number | null
  }>
  avgBySport: Array<{ sport: string; avgPrice: number; count: number }>
  maxSportAvg: number
  avgByRole: Array<{ role: string; avgPrice: number; count: number }>
  maxRoleAvg: number
  spendPerTeam: Array<{
    teamName: string
    teamColor: string | null
    totalSpend: number
    playerCount: number
  }>
  maxTeamSpend: number
  soldVsUnsoldBySport: SportProgressSummary[]
}

interface StatsSectionProps {
  auctionStats: ResultsAuctionStats
  isSharingResults: boolean
  onShareResults: () => void
}

const CompactAvatar: React.FC<{ src: string | null; name: string }> = ({ src, name }) => {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [src])

  if (!src || failed) {
    return (
      <div
        aria-hidden="true"
        className="w-10 h-10 rounded-xl bg-surface-2 border border-border flex items-center justify-center shrink-0 font-mono text-xs font-bold text-muted select-none"
      >
        {getInitials(name) || '?'}
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={name}
      width={40}
      height={40}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-10 h-10 rounded-xl object-cover object-top bg-surface-2 border border-border shrink-0"
    />
  )
}

const CARD_SHELL = 'bg-surface border border-border rounded-2xl p-6 flex flex-col gap-5 min-w-0'

export const StatsSection: React.FC<StatsSectionProps> = ({
  auctionStats,
  isSharingResults,
  onShareResults
}) => {
  return (
    <section aria-label="Auction stats" className="space-y-8">
      {/* Section Header */}
      <div className="pub-rule flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-baseline gap-3">
            <span className={PUBLIC_FOLIO}>03</span>
            <h2 className="font-syne font-extrabold text-2xl sm:text-3xl tracking-tight text-text">
              Auction stats
            </h2>
          </div>
          <p className="text-xs text-muted">
            Live season analytics across{' '}
            <span className="font-mono tabular-nums">{auctionStats.soldCount}</span>{' '}
            {auctionStats.soldCount === 1 ? 'completed sale' : 'completed sales'}.
          </p>
        </div>

        <button
          type="button"
          onClick={onShareResults}
          disabled={isSharingResults}
          className={`${PUBLIC_BTN_PRIMARY} px-5 py-2.5 text-xs sm:text-sm whitespace-nowrap shrink-0 self-start sm:self-auto`}
        >
          <ShareNetwork size={15} weight="regular" aria-hidden="true" />
          <span>{isSharingResults ? 'Generating...' : 'Share results'}</span>
        </button>
      </div>

      {/* Hero Metric Block */}
      <div className="bg-surface border border-border rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted block">
            Total points spent
          </span>
          <div className="font-mono font-bold text-4xl sm:text-5xl tabular-nums text-points tracking-tight leading-none">
            {formatPoints(auctionStats.totalSpent)}
          </div>
        </div>

        <div className="grid grid-cols-3 divide-x divide-border pt-5 lg:pt-0 border-t lg:border-t-0 border-border">
          <div className="pr-2.5 min-[400px]:pr-4 sm:pr-7 space-y-1 min-w-0">
            <span className="font-mono text-[11px] uppercase tracking-[0.04em] min-[400px]:tracking-[0.12em] text-muted block">
              Sales
            </span>
            <span className="font-mono font-semibold text-base min-[400px]:text-lg sm:text-xl tabular-nums text-text block truncate">
              {auctionStats.soldCount}
            </span>
          </div>
          <div className="px-2.5 min-[400px]:px-4 sm:px-7 space-y-1 min-w-0">
            <span className="font-mono text-[11px] uppercase tracking-[0.04em] min-[400px]:tracking-[0.12em] text-muted block">
              Avg price
            </span>
            <span className="font-mono font-semibold text-base min-[400px]:text-lg sm:text-xl tabular-nums text-points block truncate">
              {formatPoints(Math.round(auctionStats.averagePrice))}
            </span>
          </div>
          <div className="pl-2.5 min-[400px]:pl-4 sm:pl-7 space-y-1 min-w-0">
            <span className="font-mono text-[11px] uppercase tracking-[0.04em] min-[400px]:tracking-[0.12em] text-muted block">
              Top buy
            </span>
            <span className="font-mono font-semibold text-base min-[400px]:text-lg sm:text-xl tabular-nums text-points block truncate">
              {formatPoints(auctionStats.highestBuyPrice)}
            </span>
          </div>
        </div>
      </div>

      {/* 5 Analytics Blocks in 2-Column Desktop Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* 1. Most expensive buys (top 5) */}
        <div className={CARD_SHELL}>
          <div className="space-y-1">
            <h3 className={PUBLIC_SECTION_TITLE}>Most expensive buys</h3>
            <p className="text-xs text-muted">Highest winning bids recorded this season.</p>
          </div>

          <div className="divide-y divide-border/80">
            {auctionStats.mostExpensive.slice(0, 5).map((row, idx) => {
              const code = formatAthleteCode(row.athlete_code)
              const profilePath = `/players/${code}`
              const validColor = getValidTeamColor(row.team_color)
              const roleText = formatPlayingRoles(row.playing_role, row.playing_role_2)

              return (
                <Link
                  key={row.player_id}
                  to={profilePath}
                  onMouseEnter={() => prefetchRoute(profilePath)}
                  onFocus={() => prefetchRoute(profilePath)}
                  className="group py-2.5 px-2 -mx-2 rounded-xl flex items-center justify-between gap-3 hover:bg-surface-2/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="font-mono text-xs tabular-nums text-muted w-5 shrink-0">
                      0{idx + 1}
                    </span>
                    <CompactAvatar src={row.photo_thumb_url} name={row.name} />
                    <div className="min-w-0 flex-1">
                      <div className="font-syne font-bold text-sm text-text group-hover:text-accent-bright transition-colors truncate">
                        {row.name}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-muted mt-0.5 min-w-0">
                        {row.team_name && (
                          <span className="inline-flex items-center gap-1.5 text-text/85 min-w-0 truncate">
                            <span
                              aria-hidden="true"
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{
                                backgroundColor: validColor || 'var(--accent-bright)'
                              }}
                            />
                            <span className="truncate">{row.team_name}</span>
                          </span>
                        )}
                        {row.team_name && roleText && (
                          <span aria-hidden="true" className="text-muted/50 shrink-0">
                            ·
                          </span>
                        )}
                        {roleText && (
                          <span title={roleText} className="truncate">
                            {roleText}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <span className="font-mono font-semibold text-sm tabular-nums text-points shrink-0">
                    {formatPoints(row.sale_price)}
                  </span>
                </Link>
              )
            })}
          </div>
        </div>

        {/* 2. Spend per team */}
        <div className={CARD_SHELL}>
          <div className="flex items-baseline justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <h3 className={PUBLIC_SECTION_TITLE}>Spend per team</h3>
              <p className="text-xs text-muted">Total points committed by each franchise.</p>
            </div>
            <span className="font-mono text-xs tabular-nums text-muted shrink-0">
              {auctionStats.spendPerTeam.length}{' '}
              {auctionStats.spendPerTeam.length === 1 ? 'team' : 'teams'}
            </span>
          </div>

          {auctionStats.spendPerTeam.length === 0 ? (
            <p className="text-xs text-muted py-4">No team spend recorded yet.</p>
          ) : (
            <div className="space-y-3.5 max-h-[300px] overflow-y-auto pr-1">
              {auctionStats.spendPerTeam.map((team) => {
                const barColor = getValidTeamColor(team.teamColor) || 'var(--accent-bright)'
                const pct = Math.max(
                  4,
                  Math.round((team.totalSpend / auctionStats.maxTeamSpend) * 100)
                )

                return (
                  <div key={team.teamName} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3 text-xs">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-medium text-text truncate">{team.teamName}</span>
                        <span className="font-mono text-[11px] text-muted tabular-nums shrink-0">
                          ({team.playerCount})
                        </span>
                      </div>
                      <span className="font-mono font-semibold tabular-nums text-points shrink-0">
                        {formatPoints(team.totalSpend)}
                      </span>
                    </div>

                    <div
                      role="img"
                      aria-label={`${team.teamName}: ${formatPoints(team.totalSpend)} points across ${team.playerCount} players`}
                      className="w-full h-2 rounded-full bg-surface-2 overflow-hidden"
                    >
                      <div
                        className="h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none"
                        style={{ width: `${pct}%`, backgroundColor: barColor }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* 3. Biggest premium over base (top 3) */}
        <div className={CARD_SHELL}>
          <div className="space-y-1">
            <h3 className={PUBLIC_SECTION_TITLE}>Biggest premium over base</h3>
            <p className="text-xs text-muted">Top 3 jumps above opening base points.</p>
          </div>

          {auctionStats.biggestPremium.length === 0 ? (
            <p className="text-xs text-muted py-4">All sales so far closed at base points.</p>
          ) : (
            <div className="divide-y divide-border/80">
              {auctionStats.biggestPremium.slice(0, 3).map((item, idx) => {
                const code = formatAthleteCode(item.row.athlete_code)
                const profilePath = `/players/${code}`
                const validColor = getValidTeamColor(item.row.team_color)

                return (
                  <Link
                    key={item.row.player_id}
                    to={profilePath}
                    onMouseEnter={() => prefetchRoute(profilePath)}
                    onFocus={() => prefetchRoute(profilePath)}
                    className="group py-3 px-2 -mx-2 rounded-xl flex items-center justify-between gap-3 hover:bg-surface-2/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="font-mono text-xs tabular-nums text-muted w-5 shrink-0">
                        0{idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-syne font-bold text-sm text-text group-hover:text-accent-bright transition-colors truncate">
                          {item.row.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted mt-0.5">
                          {item.row.team_name && (
                            <span className="inline-flex items-center gap-1.5 text-text/85 max-w-full">
                              <span
                                aria-hidden="true"
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{
                                  backgroundColor: validColor || 'var(--accent-bright)'
                                }}
                              />
                              <span className="truncate">{item.row.team_name}</span>
                            </span>
                          )}
                          {item.row.team_name && (
                            <span aria-hidden="true" className="text-muted/50">
                              ·
                            </span>
                          )}
                          <span className="font-mono text-[11px] tabular-nums">
                            {formatPoints(item.base)} to {formatPoints(item.price)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono font-semibold text-sm tabular-nums text-points">
                        +{formatPoints(item.premium)}
                      </div>
                      {item.multiplier !== null && (
                        <div className="font-mono text-[11px] tabular-nums text-muted">
                          {item.multiplier.toFixed(1)}x base
                        </div>
                      )}
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </div>

        {/* 4. Sold vs unsold by sport */}
        <div className={CARD_SHELL}>
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <h3 className={PUBLIC_SECTION_TITLE}>Sold vs unsold by sport</h3>
              <p className="text-xs text-muted">Clearance split across decided lots per sport.</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono text-muted shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="w-2 h-2 rounded-full bg-accent-bright" />
                Sold
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="w-2 h-2 rounded-full bg-muted/45" />
                Unsold
              </span>
            </div>
          </div>

          <div className="space-y-4">
            {auctionStats.soldVsUnsoldBySport.map((sp) => {
              const decided = sp.sold + sp.unsold
              const soldWidth = decided > 0 ? (sp.sold / decided) * 100 : 0
              const unsoldWidth = decided > 0 ? (sp.unsold / decided) * 100 : 0
              const soldRate = decided > 0 ? Math.round((sp.sold / decided) * 100) : 0

              return (
                <div key={sp.sport} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-medium text-text">{sp.sport}</span>
                    <div className="flex items-center gap-2 font-mono tabular-nums text-muted">
                      <span className="text-accent-bright font-medium">{sp.sold} sold</span>
                      <span aria-hidden="true">·</span>
                      <span>{sp.unsold} unsold</span>
                      {decided > 0 && <span className="text-[11px]">({soldRate}%)</span>}
                    </div>
                  </div>

                  <div
                    role="img"
                    aria-label={`${sp.sport}: ${sp.sold} sold, ${sp.unsold} unsold`}
                    className="w-full h-2 rounded-full bg-surface-2 overflow-hidden flex"
                  >
                    {soldWidth > 0 && (
                      <div
                        className="h-full bg-accent-bright transition-[width] duration-300 motion-reduce:transition-none"
                        style={{ width: `${soldWidth}%` }}
                      />
                    )}
                    {unsoldWidth > 0 && (
                      <div
                        className="h-full bg-muted/45 transition-[width] duration-300 motion-reduce:transition-none"
                        style={{ width: `${unsoldWidth}%` }}
                      />
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* 5. Average price by sport and role (spans full 2 columns on desktop) */}
        <div className={`${CARD_SHELL} lg:col-span-2`}>
          <div className="space-y-1">
            <h3 className={PUBLIC_SECTION_TITLE}>Average price by sport and role</h3>
            <p className="text-xs text-muted">
              Mean hammer price across sports and playing roles.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
            {/* By sport */}
            <div className="space-y-3">
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted block">
                By sport
              </span>
              <div className="space-y-3">
                {auctionStats.avgBySport.map((item) => {
                  const pct = Math.max(
                    4,
                    Math.round((item.avgPrice / auctionStats.maxSportAvg) * 100)
                  )
                  return (
                    <div key={item.sport} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="text-text font-medium truncate">
                          {item.sport}{' '}
                          <span className="font-mono text-[11px] text-muted tabular-nums">
                            ({item.count})
                          </span>
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-points shrink-0">
                          {formatPoints(Math.round(item.avgPrice))}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-surface-2 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-accent transition-[width] duration-300 motion-reduce:transition-none"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* By role */}
            <div className="space-y-3">
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted block">
                By role
              </span>
              <div className="space-y-3 max-h-[260px] overflow-y-auto pr-1">
                {auctionStats.avgByRole.map((item) => {
                  const pct = Math.max(
                    4,
                    Math.round((item.avgPrice / auctionStats.maxRoleAvg) * 100)
                  )
                  return (
                    <div key={item.role} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="text-text font-medium truncate">
                          {item.role}{' '}
                          <span className="font-mono text-[11px] text-muted tabular-nums">
                            ({item.count})
                          </span>
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-points shrink-0">
                          {formatPoints(Math.round(item.avgPrice))}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-surface-2 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-accent-bright transition-[width] duration-300 motion-reduce:transition-none"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
