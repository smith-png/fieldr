import React from 'react'

export interface SportProgressSummary {
  sport: string
  sold: number
  unsold: number
  remaining: number
  total: number
}

export interface ResultsOverviewSummary {
  sold: number
  unsold: number
  remaining: number
  total: number
  perSport: SportProgressSummary[]
}

interface ResultsOverviewCardProps {
  summary: ResultsOverviewSummary
}

export const ResultsOverviewCard: React.FC<ResultsOverviewCardProps> = ({ summary }) => {
  const decided = summary.sold + summary.unsold
  const overallSoldPct = summary.total > 0 ? (summary.sold / summary.total) * 100 : 0
  const overallUnsoldPct = summary.total > 0 ? (summary.unsold / summary.total) * 100 : 0
  const hasSports = summary.perSport.length > 0

  return (
    <div className="bg-surface border border-border rounded-2xl p-6 sm:p-8">
      <div
        className={
          hasSports
            ? 'grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start'
            : 'space-y-6'
        }
      >
        {/* Left: three primary counts */}
        <div
          className={
            hasSports
              ? 'lg:col-span-5 pb-7 lg:pb-0 border-b lg:border-b-0 lg:border-r border-border lg:pr-8'
              : ''
          }
        >
          <div className="grid grid-cols-3 gap-3 sm:gap-6">
            <div className="space-y-1.5 min-w-0">
              <span className="block font-mono text-[11px] uppercase tracking-[0.04em] min-[400px]:tracking-[0.14em] text-muted">
                Sold
              </span>
              <span
                className={`block font-mono font-bold text-2xl min-[400px]:text-3xl sm:text-4xl tabular-nums leading-none ${
                  summary.sold > 0 ? 'text-accent-bright' : 'text-text'
                }`}
              >
                {summary.sold}
              </span>
            </div>

            <div className="space-y-1.5 min-w-0">
              <span className="block font-mono text-[11px] uppercase tracking-[0.04em] min-[400px]:tracking-[0.14em] text-muted">
                Unsold
              </span>
              <span className="block font-mono font-bold text-2xl min-[400px]:text-3xl sm:text-4xl tabular-nums leading-none text-text">
                {summary.unsold}
              </span>
            </div>

            <div className="space-y-1.5 min-w-0">
              <span className="block font-mono text-[11px] uppercase tracking-[0.04em] min-[400px]:tracking-[0.14em] text-muted">
                Remaining
              </span>
              <span className="block font-mono font-bold text-2xl min-[400px]:text-3xl sm:text-4xl tabular-nums leading-none text-text">
                {summary.remaining}
              </span>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-border/70 space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-xs font-medium text-muted">Overall progress</span>
              <span className="font-mono text-xs tabular-nums text-muted">
                {decided} / {summary.total} decided
              </span>
            </div>

            <div
              role="progressbar"
              aria-label={`Overall auction progress: ${summary.sold} sold, ${summary.unsold} unsold, ${summary.remaining} remaining`}
              aria-valuenow={decided}
              aria-valuemin={0}
              aria-valuemax={summary.total}
              className="w-full h-2 rounded-full bg-surface-2 overflow-hidden flex"
            >
              {overallSoldPct > 0 && (
                <div
                  className="h-full bg-accent-bright transition-[width] duration-300 motion-reduce:transition-none"
                  style={{ width: `${overallSoldPct}%` }}
                />
              )}
              {overallUnsoldPct > 0 && (
                <div
                  className="h-full bg-muted/45 transition-[width] duration-300 motion-reduce:transition-none"
                  style={{ width: `${overallUnsoldPct}%` }}
                />
              )}
            </div>
          </div>
        </div>

        {/* Right: per-sport slim bars */}
        {hasSports && (
          <div className="lg:col-span-7 space-y-4">
            {summary.perSport.map((sp) => {
              const soldPct = sp.total > 0 ? (sp.sold / sp.total) * 100 : 0
              const unsoldPct = sp.total > 0 ? (sp.unsold / sp.total) * 100 : 0

              return (
                <div key={sp.sport} className="space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <span className="font-syne font-bold text-sm text-text">{sp.sport}</span>
                    <span className="font-mono text-xs tabular-nums text-muted">
                      {sp.sold} sold · {sp.unsold} unsold · {sp.remaining} left
                    </span>
                  </div>

                  <div
                    role="progressbar"
                    aria-label={`${sp.sport}: ${sp.sold} sold, ${sp.unsold} unsold, ${sp.remaining} remaining`}
                    aria-valuenow={sp.sold + sp.unsold}
                    aria-valuemin={0}
                    aria-valuemax={sp.total}
                    className="w-full h-1.5 rounded-full bg-surface-2 overflow-hidden flex"
                  >
                    {soldPct > 0 && (
                      <div
                        className="h-full bg-accent-bright transition-[width] duration-300 motion-reduce:transition-none"
                        style={{ width: `${soldPct}%` }}
                      />
                    )}
                    {unsoldPct > 0 && (
                      <div
                        className="h-full bg-muted/45 transition-[width] duration-300 motion-reduce:transition-none"
                        style={{ width: `${unsoldPct}%` }}
                      />
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
