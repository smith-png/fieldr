import React from 'react'
import {
  ArrowDown,
  ArrowUp,
  MagnifyingGlass,
  Plus,
  Trash,
  X
} from '@phosphor-icons/react'
import type { Player } from '../../../types'
import { formatAthleteCode } from '../../../lib/data'
import { getAcademicYearLabel } from '../../../lib/academicYears'
import { formatPlayingRoles } from '../../../lib/utils'
import {
  ADMIN_CARD,
  ADMIN_INPUT,
  ADMIN_PILL_BAR,
  ADMIN_PILL_BAR_OUTER,
  ADMIN_TABLE_SHELL
} from '../adminStyles'

export type QueueTab = 'queue' | 'unsold'

export interface QueueTableProps {
  selectedSportName: string
  queueTab: QueueTab
  queuedPlayersCount: number
  unsoldPlayersCount: number
  displayedQueuePlayers: Player[]
  matchingAddablePlayers: Player[]
  queuedPlayerIds: ReadonlySet<string>
  stagePlayerId: string | null
  isIdleState: boolean
  isPending: boolean
  addPlayerSearch: string
  bulkCodesInput: string
  bulkResultMessage: string | null
  unsoldSearch: string
  queueListRef: React.RefObject<HTMLDivElement | null>
  onQueueScroll: (e: React.UIEvent<HTMLDivElement>) => void
  onSelectTab: (tab: QueueTab) => void
  onAddPlayerSearchChange: (value: string) => void
  onBulkCodesInputChange: (value: string) => void
  onUnsoldSearchChange: (value: string) => void
  onAddSinglePlayer: (player: Player) => void
  onBulkAdd: (e: React.FormEvent) => void
  onBringToStage: (player: Player) => void
  onMovePlayer: (playerId: string, direction: 'up' | 'down', e: React.MouseEvent) => void
  onRemovePlayer: (playerId: string, e: React.MouseEvent) => void
  onRequestClearQueue: () => void
  className?: string
}

export const QueueTable: React.FC<QueueTableProps> = ({
  selectedSportName,
  queueTab,
  queuedPlayersCount,
  unsoldPlayersCount,
  displayedQueuePlayers,
  matchingAddablePlayers,
  queuedPlayerIds,
  stagePlayerId,
  isIdleState,
  isPending,
  addPlayerSearch,
  bulkCodesInput,
  bulkResultMessage,
  unsoldSearch,
  queueListRef,
  onQueueScroll,
  onSelectTab,
  onAddPlayerSearchChange,
  onBulkCodesInputChange,
  onUnsoldSearchChange,
  onAddSinglePlayer,
  onBulkAdd,
  onBringToStage,
  onMovePlayer,
  onRemovePlayer,
  onRequestClearQueue,
  className = ''
}) => {
  return (
    <aside
      aria-label="Auction Queue"
      className={`${ADMIN_CARD} space-y-0! p-5! sm:p-6! flex flex-col gap-4 h-[560px] md:h-[min(calc(100vh-5rem),860px)] overflow-hidden ${className}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-border shrink-0 md:pr-14 lg:pr-12">
        <h2
          title={`${selectedSportName} Queue`}
          className="font-syne font-extrabold text-lg sm:text-xl tracking-tight text-text truncate"
        >
          {selectedSportName} Queue
        </h2>

        {queueTab === 'queue' && queuedPlayersCount > 0 && (
          <button
            type="button"
            disabled={isPending}
            onClick={onRequestClearQueue}
            className="h-8 px-3 rounded-full bg-transparent border border-border text-xs font-medium text-muted hover:text-text hover:bg-surface-2 inline-flex items-center gap-1.5 shrink-0 transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer whitespace-nowrap"
          >
            <Trash size={13} />
            <span>Clear</span>
          </button>
        )}
      </div>

      {/* Tabs Switch (Logs ADMIN_PILL_BAR style) + Filter / Add Controls */}
      <div className="flex flex-col gap-3 pb-4 border-b border-border shrink-0">
        <div className={ADMIN_PILL_BAR_OUTER}>
          <div role="tablist" aria-label="Queue view" className={ADMIN_PILL_BAR}>
            <button
              type="button"
              role="tab"
              aria-selected={queueTab === 'queue'}
              onClick={() => onSelectTab('queue')}
              className={`min-h-[34px] px-3.5 py-1 rounded-full text-xs sm:text-sm font-sans whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright ${
                queueTab === 'queue'
                  ? 'bg-btn-bg text-btn-fg font-medium'
                  : 'text-muted hover:text-text font-normal'
              }`}
            >
              Queue ({queuedPlayersCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={queueTab === 'unsold'}
              onClick={() => onSelectTab('unsold')}
              className={`min-h-[34px] px-3.5 py-1 rounded-full text-xs sm:text-sm font-sans whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright ${
                queueTab === 'unsold'
                  ? 'bg-btn-bg text-btn-fg font-medium'
                  : 'text-muted hover:text-text font-normal'
              }`}
            >
              Unsold ({unsoldPlayersCount})
            </button>
          </div>
        </div>

        {queueTab === 'queue' ? (
          <div className="flex flex-col gap-2.5">
            {/* Search to Add Single Player (popover does not shift table height) */}
            <div className="relative">
              <MagnifyingGlass
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
              />
              <input
                type="text"
                value={addPlayerSearch}
                onChange={(e) => onAddPlayerSearchChange(e.target.value)}
                placeholder="Add player by name or code..."
                aria-label="Add player by name or code"
                disabled={isPending}
                className={`${ADMIN_INPUT} pl-9 pr-9`}
              />
              {addPlayerSearch && (
                <button
                  type="button"
                  onClick={() => onAddPlayerSearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full inline-flex items-center justify-center text-muted hover:text-text cursor-pointer"
                >
                  <X size={13} weight="bold" />
                </button>
              )}

              {addPlayerSearch.trim().length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-2xl bg-bg border border-border overflow-hidden divide-y divide-border max-h-52 overflow-y-auto overscroll-contain thin-scrollbar">
                  {matchingAddablePlayers.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-muted text-center">
                      No matching available or unsold players to add.
                    </div>
                  ) : (
                    matchingAddablePlayers.map((candidate) => {
                      const candidateCode = formatAthleteCode(
                        candidate.player_code || candidate.athlete_code
                      )
                      return (
                        <button
                          key={candidate.id}
                          type="button"
                          disabled={isPending}
                          onClick={() => onAddSinglePlayer(candidate)}
                          className="w-full min-h-[40px] px-3.5 py-2 text-left hover:bg-surface-2/70 flex items-center justify-between gap-2 disabled:opacity-50 cursor-pointer transition-colors"
                        >
                          <div className="min-w-0 flex-1 flex items-start gap-2">
                            <span className="font-mono text-xs text-muted shrink-0 tabular-nums mt-0.5">
                              #{candidateCode}
                            </span>
                            <span
                              title={candidate.name}
                              className="text-sm font-medium text-text break-words leading-snug"
                              style={{ textWrap: 'balance' }}
                            >
                              {candidate.name}
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs font-mono text-accent-bright shrink-0">
                            <Plus size={12} weight="bold" />
                            <span>Add</span>
                          </span>
                        </button>
                      )
                    })
                  )}
                </div>
              )}
            </div>

            {/* Bulk IDs Form */}
            <form onSubmit={onBulkAdd} className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={bulkCodesInput}
                  onChange={(e) => onBulkCodesInputChange(e.target.value)}
                  placeholder="Bulk IDs (0002, 0003)"
                  aria-label="Bulk player IDs"
                  disabled={isPending}
                  className={`${ADMIN_INPUT} font-mono text-xs sm:text-sm`}
                />
                <button
                  type="submit"
                  disabled={isPending || !bulkCodesInput.trim()}
                  className="min-h-[42px] px-4 rounded-full bg-surface-2 hover:bg-bg border border-border text-xs sm:text-sm font-medium text-text shrink-0 transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                >
                  Add
                </button>
              </div>
              {bulkResultMessage && (
                <div
                  title={bulkResultMessage}
                  className="text-[11px] font-mono text-muted truncate px-1"
                >
                  {bulkResultMessage}
                </div>
              )}
            </form>
          </div>
        ) : (
          <div className="relative">
            <MagnifyingGlass
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
            />
            <input
              type="text"
              value={unsoldSearch}
              onChange={(e) => onUnsoldSearchChange(e.target.value)}
              placeholder="Search unsold players..."
              aria-label="Search unsold players"
              className={`${ADMIN_INPUT} pl-9 pr-9`}
            />
            {unsoldSearch && (
              <button
                type="button"
                onClick={() => onUnsoldSearchChange('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full inline-flex items-center justify-center text-muted hover:text-text cursor-pointer"
              >
                <X size={13} weight="bold" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Table Shell (scrolls internally, preserving scroll position via queueListRef) */}
      <div className={`${ADMIN_TABLE_SHELL} flex-1 min-h-0 flex flex-col`}>
        {displayedQueuePlayers.length === 0 ? (
          <div
            ref={queueListRef}
            onScroll={onQueueScroll}
            className="flex-1 min-h-0 flex items-center justify-center p-6 text-center text-sm text-muted"
          >
            {queueTab === 'queue'
              ? 'Queue is empty. Add players above.'
              : unsoldPlayersCount === 0
              ? 'No unsold players.'
              : 'No matching unsold players.'}
          </div>
        ) : (
          <div
            ref={queueListRef}
            onScroll={onQueueScroll}
            className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain thin-scrollbar"
          >
            {queueTab === 'queue' ? (
              <table className="w-full table-fixed text-left border-collapse text-xs sm:text-sm font-sans">
                <colgroup>
                  <col className="w-[8%]" />
                  <col className="w-[38%]" />
                  <col className="w-[18%]" />
                  <col className="w-[20%]" />
                  <col className="w-[16%]" />
                </colgroup>
                <thead className="sticky top-0 z-10 bg-surface-2 border-b border-border text-muted uppercase tracking-wider text-[11px] font-mono">
                  <tr>
                    <th className="py-3.5 pl-2.5 pr-1 font-normal whitespace-nowrap">#</th>
                    <th className="py-3.5 px-1.5 font-normal whitespace-nowrap">Player</th>
                    <th className="py-3.5 px-1 font-normal whitespace-nowrap">Year</th>
                    <th className="py-3.5 px-1 font-normal whitespace-nowrap">Role</th>
                    <th className="py-3.5 pl-0.5 pr-2 font-normal text-right whitespace-nowrap">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {displayedQueuePlayers.map((player, index) => {
                    const code = formatAthleteCode(player.player_code || player.athlete_code)
                    const isOnStage = stagePlayerId === player.id && !isIdleState
                    const yearLabel = getAcademicYearLabel(player.academic_year)

                    return (
                      <tr
                        key={player.id}
                        onClick={() => {
                          if (!isPending && !isOnStage) {
                            onBringToStage(player)
                          }
                        }}
                        className={`transition-colors ${
                          isOnStage
                            ? 'bg-accent-bright/8'
                            : 'hover:bg-surface-2/50 cursor-pointer'
                        }`}
                      >
                        <td className="py-3 pl-2.5 pr-1 font-mono text-[11px] text-muted tabular-nums whitespace-nowrap align-top">
                          {index + 1}
                        </td>
                        <td className="py-3 px-1.5 min-w-0 align-top">
                          <div className="min-w-0">
                            <div
                              title={player.name}
                              className="font-medium text-xs sm:text-sm text-text break-words leading-snug"
                              style={{ textWrap: 'balance' }}
                            >
                              {player.name}
                            </div>
                            <div className="flex flex-wrap items-center gap-1 font-mono text-[10px] sm:text-[11px] text-muted tabular-nums mt-0.5">
                              <span>#{code}</span>
                              {isOnStage && (
                                <span className="text-accent-bright font-semibold uppercase">
                                  Stage
                                </span>
                              )}
                              {!isOnStage && player.status === 'unsold' && (
                                <span className="uppercase">Unsold</span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td
                          className="py-3 px-1 text-[11px] sm:text-xs text-muted break-words leading-snug align-top"
                          title={yearLabel}
                        >
                          {yearLabel}
                        </td>
                        {(() => {
                          const roleText = formatPlayingRoles(
                            player.playing_role,
                            player.playing_role_2
                          )
                          return (
                            <td
                              className="py-3 px-1 text-[11px] sm:text-xs text-muted leading-snug align-top max-w-0"
                              title={roleText}
                            >
                              <div className="truncate">{roleText}</div>
                            </td>
                          )
                        })()}
                        <td
                          className="py-3 pl-0.5 pr-2 text-right whitespace-nowrap align-top"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-0.5">
                            <button
                              type="button"
                              title="Move up"
                              aria-label={`Move ${player.name} up`}
                              disabled={isPending || index === 0}
                              onClick={(e) => onMovePlayer(player.id, 'up', e)}
                              className="w-5 h-6 rounded-md border border-border bg-bg inline-flex items-center justify-center text-muted hover:text-text hover:bg-surface-2 transition-colors disabled:opacity-35 disabled:pointer-events-none cursor-pointer shrink-0"
                            >
                              <ArrowUp size={11} weight="bold" />
                            </button>
                            <button
                              type="button"
                              title="Move down"
                              aria-label={`Move ${player.name} down`}
                              disabled={isPending || index === displayedQueuePlayers.length - 1}
                              onClick={(e) => onMovePlayer(player.id, 'down', e)}
                              className="w-5 h-6 rounded-md border border-border bg-bg inline-flex items-center justify-center text-muted hover:text-text hover:bg-surface-2 transition-colors disabled:opacity-35 disabled:pointer-events-none cursor-pointer shrink-0"
                            >
                              <ArrowDown size={11} weight="bold" />
                            </button>
                            <button
                              type="button"
                              title="Remove from queue"
                              aria-label={`Remove ${player.name} from queue`}
                              disabled={isPending}
                              onClick={(e) => onRemovePlayer(player.id, e)}
                              className="w-5 h-6 rounded-md border border-border bg-bg inline-flex items-center justify-center text-muted hover:text-error hover:border-error/40 hover:bg-error/10 transition-colors disabled:opacity-35 disabled:pointer-events-none cursor-pointer shrink-0"
                            >
                              <X size={11} weight="bold" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            ) : (
              <table className="w-full table-fixed text-left border-collapse text-xs sm:text-sm font-sans">
                <colgroup>
                  <col className="w-[45%]" />
                  <col className="w-[26%]" />
                  <col className="w-[29%]" />
                </colgroup>
                <thead className="sticky top-0 z-10 bg-surface-2 border-b border-border text-muted uppercase tracking-wider text-[11px] font-mono">
                  <tr>
                    <th className="py-3.5 pl-3 pr-1.5 font-normal whitespace-nowrap">Player</th>
                    <th className="py-3.5 px-1.5 font-normal whitespace-nowrap">Role / Year</th>
                    <th className="py-3.5 pl-1 pr-2.5 font-normal text-right whitespace-nowrap">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {displayedQueuePlayers.map((player) => {
                    const code = formatAthleteCode(player.player_code || player.athlete_code)
                    const isOnStage = stagePlayerId === player.id && !isIdleState
                    const isAlreadyQueued = queuedPlayerIds.has(player.id)
                    const yearLabel = getAcademicYearLabel(player.academic_year)

                    return (
                      <tr
                        key={player.id}
                        className={`transition-colors ${
                          isOnStage ? 'bg-accent-bright/8' : 'hover:bg-surface-2/50'
                        }`}
                      >
                        <td className="py-3 pl-3 pr-1.5 min-w-0 align-top">
                          <div className="min-w-0">
                            <div
                              title={player.name}
                              className="font-medium text-xs sm:text-sm text-text break-words leading-snug"
                              style={{ textWrap: 'balance' }}
                            >
                              {player.name}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[10px] sm:text-[11px] text-muted tabular-nums mt-0.5">
                              <span>#{code}</span>
                              <span className="text-points font-semibold">
                                {player.base_points.toLocaleString()} PTS
                              </span>
                              {isOnStage && (
                                <span className="text-accent-bright font-semibold uppercase">
                                  Stage
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-1.5 min-w-0 align-top">
                          {(() => {
                            const roleText = formatPlayingRoles(
                              player.playing_role,
                              player.playing_role_2
                            )
                            return (
                              <div
                                title={roleText}
                                className="text-[11px] sm:text-xs text-muted truncate leading-snug"
                              >
                                {roleText}
                              </div>
                            )
                          })()}
                          <div
                            title={yearLabel}
                            className="text-[10px] sm:text-[11px] font-mono text-muted/80 break-words leading-snug mt-0.5"
                          >
                            {yearLabel}
                          </div>
                        </td>
                        <td className="py-3 pl-1 pr-2.5 text-right align-top">
                          <div className="flex flex-col items-end gap-1.5">
                            <button
                              type="button"
                              title="Bring to stage"
                              aria-label={`Bring ${player.name} to stage`}
                              disabled={isPending || isOnStage}
                              onClick={() => onBringToStage(player)}
                              className="min-h-[26px] px-2 py-1 rounded-md border border-border bg-bg text-[10px] sm:text-[11px] font-medium text-text hover:bg-surface-2 hover:border-accent-bright/50 transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer whitespace-nowrap leading-none"
                            >
                              Bring to stage
                            </button>
                            <button
                              type="button"
                              title={isAlreadyQueued ? 'Already in queue' : 'Add to queue'}
                              aria-label={`Add ${player.name} to queue`}
                              disabled={isPending || isAlreadyQueued}
                              onClick={() => onAddSinglePlayer(player)}
                              className="min-h-[26px] px-2 py-1 rounded-md border border-border bg-bg text-[10px] sm:text-[11px] font-medium text-muted hover:text-text hover:bg-surface-2 transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer whitespace-nowrap leading-none"
                            >
                              Add to queue
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </aside>
  )
}
