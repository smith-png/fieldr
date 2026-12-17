import {
  Cloud,
  Crown,
  Lightning,
  ShieldCheck,
  SignOut,
  WifiHigh
} from '@phosphor-icons/react'
import type { TransportMode } from '../../lib/coil/multiplayer'
import {
  MIN_BOOST_LENGTH,
  RESPAWN_DELAY_SEC,
  SNAKE_PALETTES,
  type FruitItem,
  type LeaderboardEntry,
  type SnakeRenderPose
} from '../../lib/coil/types'
import { CoilMinimap } from './CoilMinimap'

export interface DragIndicator {
  originX: number
  originY: number
  currentX: number
  currentY: number
}

interface CoilHudProps {
  leaderboard: readonly LeaderboardEntry[]
  poses: readonly SnakeRenderPose[]
  fruits: readonly FruitItem[]
  localPlayerId: string
  localLength: number
  localAlive: boolean
  localShielded: boolean
  respawnTimer: number
  deathReason: string | null
  boosting: boolean
  dragIndicator: DragIndicator | null
  connectionBadge?: TransportMode | null
  playerCount?: number
  onLeave?: () => void
  onBoostStart: () => void
  onBoostEnd: () => void
}

export function CoilHud({
  leaderboard,
  poses,
  fruits,
  localPlayerId,
  localLength,
  localAlive,
  localShielded,
  respawnTimer,
  deathReason,
  boosting,
  dragIndicator,
  connectionBadge = null,
  playerCount,
  onLeave,
  onBoostStart,
  onBoostEnd
}: CoilHudProps) {
  const canBoost = localAlive && localLength > MIN_BOOST_LENGTH
  const topRows = leaderboard.slice(0, 8)
  const localRank = leaderboard.findIndex((entry) => entry.isLocal) + 1
  const respawnProgress = Math.max(
    0,
    Math.min(1, 1 - respawnTimer / RESPAWN_DELAY_SEC)
  )

  return (
    <div className="pointer-events-none absolute inset-0 z-10 select-none text-[#F7F5EE]">
      {/* Drag steering reticle */}
      {dragIndicator && localAlive && (
        <div
          aria-hidden="true"
          className="fixed left-0 top-0 pointer-events-none"
          style={{
            transform: `translate3d(${dragIndicator.originX - 34}px, ${dragIndicator.originY - 34}px, 0)`
          }}
        >
          <div className="h-[68px] w-[68px] rounded-full border border-[#F7F5EE]/35 bg-[#161B15]/25" />
          <div
            className="absolute left-1/2 top-1/2 h-4 w-4 -ml-2 -mt-2 rounded-full bg-[#F7F5EE]/85 shadow"
            style={{
              transform: `translate3d(${Math.max(-24, Math.min(24, dragIndicator.currentX - dragIndicator.originX))}px, ${Math.max(-24, Math.min(24, dragIndicator.currentY - dragIndicator.originY))}px, 0)`
            }}
          />
        </div>
      )}

      {/* Top HUD bar */}
      <div
        className="flex items-start justify-between gap-3 px-3 sm:px-5"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
      >
        {/* Top-left: Leaderboard */}
        <aside
          aria-label="Leaderboard"
          className="pointer-events-auto w-[184px] sm:w-[220px] rounded-xl bg-[#161B15]/86 border border-[#EAE4D3]/15 px-3 py-2.5 shadow-lg"
        >
          <div className="mb-1.5 flex items-center justify-between border-b border-[#EAE4D3]/12 pb-1.5">
            <h1 className="font-syne text-sm font-semibold tracking-tight text-[#F7F5EE]">
              Coil
            </h1>
            <span className="text-[11px] text-[#C8CEBF] tabular-nums">
              {localRank > 0 ? `#${localRank}` : '-'} · {Math.round(localLength)}
            </span>
          </div>

          <ol className="space-y-1 text-xs">
            {topRows.map((entry, idx) => {
              const pal = SNAKE_PALETTES[entry.colorIndex % SNAKE_PALETTES.length]
              return (
                <li
                  key={entry.id}
                  className={[
                    'flex items-center justify-between gap-2 rounded px-1.5 py-0.5',
                    entry.isLocal
                      ? 'bg-[#EAE4D3]/14 text-[#FFFFFF] font-medium'
                      : 'text-[#D6DBD0]'
                  ].join(' ')}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="w-3.5 shrink-0 text-[11px] text-[#9BA394] tabular-nums">
                      {idx === 0 ? (
                        <Crown
                          size={12}
                          weight="fill"
                          className="text-[#E0AE42]"
                          aria-label="Leader"
                        />
                      ) : (
                        idx + 1
                      )}
                    </span>
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-sm border border-white/20"
                      style={{ backgroundColor: pal.hudHex }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{entry.name}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-[#EAE4D3]">
                    {entry.length}
                  </span>
                </li>
              )
            })}
          </ol>

          {(connectionBadge !== null || onLeave) && (
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#EAE4D3]/12 pt-2">
              {connectionBadge !== null ? (
                <span
                  className="inline-flex items-center gap-1 rounded-md border border-[#EAE4D3]/16 bg-[#20271E] px-2 py-0.5 text-[11px] font-medium text-[#DCE2D4]"
                  title={
                    connectionBadge === 'direct'
                      ? 'Connected over peer data channel'
                      : 'Relayed through cloud channel'
                  }
                >
                  {connectionBadge === 'direct' ? (
                    <WifiHigh size={12} weight="bold" className="text-[#8FC682]" />
                  ) : (
                    <Cloud size={12} weight="bold" className="text-[#E0AE42]" />
                  )}
                  <span>{connectionBadge === 'direct' ? 'Direct' : 'Cloud relay'}</span>
                  {typeof playerCount === 'number' && (
                    <span className="text-[#9BA394] tabular-nums">
                      · {playerCount}/8
                    </span>
                  )}
                </span>
              ) : (
                <span className="text-[11px] text-[#9BA394]">Solo</span>
              )}

              {onLeave && (
                <button
                  type="button"
                  onClick={onLeave}
                  onPointerDown={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 rounded-md border border-[#EAE4D3]/16 bg-[#20271E] px-2 py-0.5 text-[11px] text-[#D6DBD0] hover:bg-[#2B3328] hover:text-[#FFFFFF]"
                  aria-label="Leave room"
                >
                  <SignOut size={12} weight="bold" />
                  <span>Leave</span>
                </button>
              )}
            </div>
          )}
        </aside>

        {/* Top-center: Brief spawn protection notice */}
        {localAlive && localShielded && (
          <div className="hidden sm:flex items-center gap-1.5 rounded-lg bg-[#161B15]/88 border border-[#EAE4D3]/18 px-3 py-1.5 text-xs font-medium text-[#EAE4D3] shadow">
            <ShieldCheck size={15} weight="bold" className="text-[#8FC682]" />
            <span>Spawn protection active</span>
          </div>
        )}

        {/* Top-right: Minimap & mobile shield */}
        <div className="flex flex-col items-end gap-1.5">
          <CoilMinimap
            poses={poses}
            fruits={fruits}
            localPlayerId={localPlayerId}
          />
          {localAlive && localShielded && (
            <div className="flex sm:hidden items-center gap-1 rounded-lg bg-[#161B15]/88 border border-[#EAE4D3]/18 px-2 py-1 text-[11px] text-[#EAE4D3]">
              <ShieldCheck size={13} weight="bold" className="text-[#8FC682]" />
              <span>Protected</span>
            </div>
          )}
        </div>
      </div>

      {/* Respawn card when eliminated */}
      {!localAlive && (
        <div className="pointer-events-auto absolute inset-x-4 top-1/2 -translate-y-1/2 mx-auto max-w-xs rounded-2xl bg-[#161B15]/92 border border-[#EAE4D3]/20 p-5 text-center shadow-2xl">
          <h2 className="font-syne text-lg font-semibold text-[#F7F5EE]">
            Out in the courtyard
          </h2>
          <p className="mt-1 text-sm text-[#C8CEBF]">
            {deathReason ?? 'Returned to the garden'}
          </p>
          <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#EAE4D3]/15">
            <div
              className="h-full bg-[#8FC682] transition-[width] duration-75 ease-linear"
              style={{ width: `${Math.round(respawnProgress * 100)}%` }}
            />
          </div>
          <p className="mt-2.5 text-xs text-[#A9B0A1] tabular-nums">
            Respawning in {Math.max(0.1, respawnTimer).toFixed(1)}s
          </p>
        </div>
      )}

      {/* Bottom controls & hints */}
      <div
        className="absolute inset-x-0 bottom-0 flex items-end justify-between px-4 sm:px-6"
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
      >
        <div className="rounded-lg bg-[#161B15]/78 border border-[#EAE4D3]/12 px-3 py-1.5 text-xs text-[#D6DBD0]">
          <span className="hidden sm:inline">
            Drag or arrow keys to steer · Hold Space to boost
          </span>
          <span className="sm:hidden">Drag anywhere to steer</span>
        </div>

        <button
          type="button"
          disabled={!canBoost}
          onPointerDown={(e) => {
            e.stopPropagation()
            if (canBoost) onBoostStart()
          }}
          onPointerUp={(e) => {
            e.stopPropagation()
            onBoostEnd()
          }}
          onPointerCancel={onBoostEnd}
          onPointerLeave={onBoostEnd}
          aria-pressed={boosting}
          aria-label="Boost speed"
          className={[
            'pointer-events-auto flex h-16 w-16 flex-col items-center justify-center gap-0.5 rounded-full border transition-transform touch-none',
            'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A5CF8E]',
            !canBoost
              ? 'border-[#EAE4D3]/15 bg-[#161B15]/55 text-[#9BA394] opacity-50 cursor-not-allowed'
              : boosting
                ? 'scale-95 border-[#E2BA64] bg-[#C88B0F] text-[#141714] shadow-lg'
                : 'border-[#EAE4D3]/28 bg-[#161B15]/88 text-[#F7F5EE] active:scale-95 shadow-lg'
          ].join(' ')}
        >
          <Lightning size={20} weight={boosting ? 'fill' : 'bold'} />
          <span className="text-[11px] font-medium leading-none">Boost</span>
        </button>
      </div>
    </div>
  )
}
