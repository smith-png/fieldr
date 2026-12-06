import React from 'react'
import type { AuctionBid, Player, Team } from '../../../types'
import { ADMIN_CARD, ADMIN_COUNT_PILL, ADMIN_TABLE_SHELL } from '../adminStyles'

export interface BidHistoryTableProps {
  stagePlayer: Player | null
  playerBids: AuctionBid[]
  teams: Team[]
  className?: string
}

export const BidHistoryTable: React.FC<BidHistoryTableProps> = ({
  stagePlayer,
  playerBids,
  teams,
  className = ''
}) => {
  return (
    <section
      aria-label="Bid History"
      className={`${ADMIN_CARD} space-y-0! p-5! sm:p-6! flex flex-col gap-4 h-[300px] ${className}`}
    >
      <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-border shrink-0">
        <h2
          title={stagePlayer ? `Bid History · ${stagePlayer.name}` : 'Bid History'}
          className="font-syne font-extrabold text-lg sm:text-xl tracking-tight text-text truncate"
        >
          Bid History
        </h2>
        <span className={ADMIN_COUNT_PILL}>{playerBids.length}</span>
      </div>

      <div className={`${ADMIN_TABLE_SHELL} flex-1 min-h-0 flex flex-col`}>
        {!stagePlayer ? (
          <div className="flex-1 min-h-0 flex items-center justify-center p-6 text-center text-sm text-muted">
            Bring a player to stage to view live bid history.
          </div>
        ) : playerBids.length === 0 ? (
          <div className="flex-1 min-h-0 flex items-center justify-center p-6 text-center text-sm text-muted">
            No active bids recorded for {stagePlayer.name} yet.
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain thin-scrollbar">
            <table className="w-full table-fixed text-left border-collapse text-xs sm:text-sm font-sans">
              <colgroup>
                <col className="w-[28%]" />
                <col className="w-[44%]" />
                <col className="w-[28%]" />
              </colgroup>
              <thead className="sticky top-0 z-10 bg-surface-2 border-b border-border text-muted uppercase tracking-wider text-[11px] font-mono">
                <tr>
                  <th className="py-3.5 pl-3 pr-2 font-normal whitespace-nowrap">Time</th>
                  <th className="py-3.5 px-2 font-normal whitespace-nowrap">Team</th>
                  <th className="py-3.5 pl-2 pr-3 font-normal text-right whitespace-nowrap">Bid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {playerBids.map((bid, idx) => {
                  const bidTeam = teams.find((t) => t.id === bid.team_id)
                  const teamLabel = bidTeam?.name || 'Team'
                  const teamTooltip = bidTeam?.short_code
                    ? `${teamLabel} (${bidTeam.short_code})`
                    : teamLabel
                  return (
                    <tr
                      key={bid.id}
                      className="hover:bg-surface-2/50 transition-colors"
                    >
                      <td className="py-3.5 pl-3 pr-2 text-[11px] sm:text-xs font-mono text-muted tabular-nums whitespace-nowrap align-top">
                        {new Date(bid.created_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                          hour12: false
                        })}
                      </td>
                      <td className="py-3.5 px-2 min-w-0 align-top">
                        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 min-w-0">
                          <span
                            title={teamTooltip}
                            className="font-medium text-text break-words leading-snug"
                            style={{ textWrap: 'balance' }}
                          >
                            {teamLabel}
                          </span>
                          {idx === 0 && (
                            <span className="font-mono text-[10px] uppercase font-semibold text-accent-bright shrink-0">
                              Top
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 pl-2 pr-3 text-right text-[11px] sm:text-xs font-mono tabular-nums font-semibold text-points whitespace-nowrap align-top">
                        {bid.amount.toLocaleString()} PTS
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
