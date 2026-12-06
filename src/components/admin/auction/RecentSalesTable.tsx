import React from 'react'
import { ArrowCounterClockwise } from '@phosphor-icons/react'
import type { AuctionSale, Player, Team } from '../../../types'
import { ADMIN_CARD, ADMIN_COUNT_PILL, ADMIN_TABLE_SHELL } from '../adminStyles'

export interface RecentSalesTableProps {
  recentSales: AuctionSale[]
  players: Player[]
  teams: Team[]
  isPending: boolean
  onRequestUndoLastSale: () => void
  className?: string
}

export const RecentSalesTable: React.FC<RecentSalesTableProps> = ({
  recentSales,
  players,
  teams,
  isPending,
  onRequestUndoLastSale,
  className = ''
}) => {
  return (
    <section
      aria-label="Recent Sales"
      className={`${ADMIN_CARD} space-y-0! p-5! sm:p-6! flex flex-col gap-4 h-[300px] ${className}`}
    >
      <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-border shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="font-syne font-extrabold text-lg sm:text-xl tracking-tight text-text truncate">
            Recent Sales
          </h2>
          <span className={ADMIN_COUNT_PILL}>{recentSales.length}</span>
        </div>

        {recentSales.length > 0 && (
          <button
            type="button"
            disabled={isPending}
            onClick={onRequestUndoLastSale}
            className="h-8 px-3 rounded-full bg-transparent border border-border text-xs font-medium text-text hover:bg-surface-2 inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
          >
            <ArrowCounterClockwise size={13} />
            <span>Undo last</span>
          </button>
        )}
      </div>

      <div className={`${ADMIN_TABLE_SHELL} flex-1 min-h-0 flex flex-col`}>
        {recentSales.length === 0 ? (
          <div className="flex-1 min-h-0 flex items-center justify-center p-6 text-center text-sm text-muted">
            No completed sales recorded in this season yet.
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain thin-scrollbar">
            <table className="w-full table-fixed text-left border-collapse text-xs sm:text-sm font-sans">
              <colgroup>
                <col className="w-[18%]" />
                <col className="w-[34%]" />
                <col className="w-[20%]" />
                <col className="w-[28%]" />
              </colgroup>
              <thead className="sticky top-0 z-10 bg-surface-2 border-b border-border text-muted uppercase tracking-wider text-[11px] font-mono">
                <tr>
                  <th className="py-3.5 pl-3 pr-1.5 font-normal whitespace-nowrap">Time</th>
                  <th className="py-3.5 px-1.5 font-normal whitespace-nowrap">Player</th>
                  <th className="py-3.5 px-1.5 font-normal whitespace-nowrap">Team</th>
                  <th className="py-3.5 pl-1.5 pr-3 font-normal text-right whitespace-nowrap">
                    Price
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recentSales.map((sale) => {
                  const soldPlayer = players.find((p) => p.id === sale.player_id)
                  const buyerTeam = teams.find((t) => t.id === sale.team_id)

                  return (
                    <tr
                      key={sale.id}
                      className="hover:bg-surface-2/50 transition-colors"
                    >
                      <td className="py-3.5 pl-3 pr-1.5 text-[11px] sm:text-xs font-mono text-muted tabular-nums whitespace-nowrap align-top">
                        {new Date(sale.created_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: false
                        })}
                      </td>
                      <td
                        className="py-3.5 px-1.5 font-medium text-text break-words leading-snug align-top"
                        style={{ textWrap: 'balance' }}
                        title={soldPlayer?.name || 'Athlete'}
                      >
                        {soldPlayer?.name || 'Athlete'}
                      </td>
                      <td
                        className="py-3.5 px-1.5 text-[11px] sm:text-xs font-mono text-muted break-words leading-snug align-top"
                        title={buyerTeam?.name || undefined}
                      >
                        {buyerTeam?.short_code || buyerTeam?.name || '—'}
                      </td>
                      <td className="py-3.5 pl-1.5 pr-3 text-right text-[11px] sm:text-xs font-mono tabular-nums font-semibold text-points whitespace-nowrap align-top">
                        {sale.price.toLocaleString()} PTS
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
