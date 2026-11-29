import React, { useEffect, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { formatAthleteCode } from '../../lib/data/client'
import { prefetchRoute } from '../../lib/queryCache'
import type { PublicResultRow } from '../../lib/resultsPoller'
import { formatPoints, getInitials, getValidTeamColor } from '../../lib/utils'

function formatTimeAgo(iso: string | null, nowMs: number): string {
  if (!iso) return ''
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return ''
  const diffSeconds = Math.max(0, Math.floor((nowMs - ts) / 1000))
  if (diffSeconds < 10) return 'just now'
  if (diffSeconds < 60) return `${diffSeconds}s ago`
  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) return `${diffMinutes}m ago`
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  const diffDays = Math.floor(diffHours / 24)
  return `${diffDays}d ago`
}

// One shared 1s clock for every "sold X ago" label instead of one timer per card.
const soldTickListeners = new Set<() => void>()
let soldTickTimer: ReturnType<typeof setInterval> | null = null

function notifySoldTick(): void {
  soldTickListeners.forEach((listener) => listener())
}

function handleSoldTickVisibility(): void {
  if (document.visibilityState === 'hidden') {
    if (soldTickTimer !== null) {
      clearInterval(soldTickTimer)
      soldTickTimer = null
    }
  } else if (soldTickTimer === null && soldTickListeners.size > 0) {
    soldTickTimer = setInterval(notifySoldTick, 1000)
    notifySoldTick()
  }
}

function subscribeSoldTick(listener: () => void): () => void {
  soldTickListeners.add(listener)
  if (soldTickListeners.size === 1) {
    document.addEventListener('visibilitychange', handleSoldTickVisibility)
    if (document.visibilityState !== 'hidden') {
      soldTickTimer = setInterval(notifySoldTick, 1000)
    }
  }
  return () => {
    soldTickListeners.delete(listener)
    if (soldTickListeners.size === 0) {
      document.removeEventListener('visibilitychange', handleSoldTickVisibility)
      if (soldTickTimer !== null) {
        clearInterval(soldTickTimer)
        soldTickTimer = null
      }
    }
  }
}

const SoldTimeAgo: React.FC<{ soldAt: string | null }> = ({ soldAt }) => {
  const label = useSyncExternalStore(
    subscribeSoldTick,
    () => (soldAt ? formatTimeAgo(soldAt, Date.now()) : ''),
    () => ''
  )
  if (!label) return null
  return (
    <span className="block font-mono text-xs tabular-nums text-muted whitespace-nowrap">
      {label}
    </span>
  )
}

const CardThumbnail: React.FC<{
  src: string | null
  name: string
}> = ({ src, name }) => {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [src])

  if (!src || failed) {
    return (
      <div
        aria-hidden="true"
        className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-surface-2 border border-border flex items-center justify-center shrink-0 font-mono text-sm sm:text-base font-bold text-muted select-none"
      >
        {getInitials(name) || '?'}
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={name}
      width={64}
      height={64}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-cover object-top bg-surface-2 border border-border shrink-0"
    />
  )
}

const TeamStatusPill: React.FC<{ row: PublicResultRow }> = ({ row }) => {
  const validTeamColor = getValidTeamColor(row.team_color)

  if (row.status === 'sold') {
    if (!row.team_name) return null
    return (
      <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-2 border border-border text-xs font-medium text-text min-w-0 max-w-full">
        <span
          aria-hidden="true"
          className="w-2 h-2 rounded-full shrink-0"
          style={{
            backgroundColor: validTeamColor || 'var(--accent-bright)'
          }}
        />
        <span className="truncate">{row.team_name}</span>
      </span>
    )
  }

  if (row.status === 'unsold') {
    return (
      <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-2 border border-border font-mono text-xs text-muted shrink-0">
        <span aria-hidden="true" className="w-2 h-2 rounded-full shrink-0 bg-muted" />
        <span>Unsold</span>
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-2 border border-border font-mono text-xs text-muted shrink-0">
      <span aria-hidden="true" className="w-2 h-2 rounded-full shrink-0 bg-accent-bright" />
      <span>Remaining</span>
    </span>
  )
}

export interface ResultLedgerRowProps {
  row: PublicResultRow
  showSport: boolean
}

export const ResultLedgerRow: React.FC<ResultLedgerRowProps> = ({ row, showSport }) => {
  const code = formatAthleteCode(row.athlete_code)
  const profilePath = `/players/${code}`
  const isSold = row.status === 'sold'

  const metaParts: string[] = []
  if (row.playing_role) metaParts.push(row.playing_role)
  if (showSport && row.sport) metaParts.push(row.sport)
  const metaLine = metaParts.join(' · ')

  const hasStatusPill = !isSold || Boolean(row.team_name)
  const showMobileFooter = hasStatusPill || (isSold && Boolean(row.sold_at))

  return (
    <Link
      to={profilePath}
      onMouseEnter={() => prefetchRoute(profilePath)}
      onFocus={() => prefetchRoute(profilePath)}
      onTouchStart={() => prefetchRoute(profilePath)}
      className="group block bg-surface border border-border rounded-2xl p-4 sm:p-5 min-w-0 hover:border-accent-bright/45 hover:bg-surface-2/40 hover:-translate-y-0.5 transition-[border-color,background-color,transform] duration-150 motion-reduce:transition-none motion-reduce:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
    >
      <div className="flex items-center justify-between gap-3 sm:gap-5 min-w-0">
        {/* Left: thumbnail + 3-level player block */}
        <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
          <CardThumbnail src={row.photo_thumb_url} name={row.name} />

          <div className="min-w-0 flex-1 space-y-1">
            <div className="font-syne font-bold text-base sm:text-lg text-text group-hover:text-accent-bright transition-colors leading-tight truncate">
              {row.name}
            </div>

            {metaLine && (
              <div className="text-xs sm:text-sm text-muted leading-snug truncate">
                {metaLine}
              </div>
            )}

            <div>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-surface-2 border border-border/80 font-mono text-[11px] font-medium tracking-[0.08em] text-muted uppercase tabular-nums">
                #{code}
              </span>
            </div>
          </div>
        </div>

        {/* Middle (desktop): team or status pill */}
        <div className="hidden sm:flex items-center justify-end shrink-0 max-w-[190px] md:max-w-[220px] lg:max-w-[240px]">
          <TeamStatusPill row={row} />
        </div>

        {/* Right: prominent points + desktop timestamp */}
        <div className="text-right shrink-0 sm:min-w-[104px]">
          {isSold && row.sale_price !== null ? (
            <div className="font-mono font-bold text-base sm:text-lg tabular-nums text-points whitespace-nowrap">
              {formatPoints(row.sale_price)}
            </div>
          ) : (
            <div className="font-mono font-semibold text-xs sm:text-sm tabular-nums text-points whitespace-nowrap">
              Base {formatPoints(row.base_points)}
            </div>
          )}

          {isSold && (
            <div className="hidden sm:block mt-0.5">
              <SoldTimeAgo soldAt={row.sold_at} />
            </div>
          )}
        </div>
      </div>

      {/* Mobile bottom row: team/status pill + timestamp */}
      {showMobileFooter && (
        <div className="mt-3 pt-3 border-t border-border/70 flex items-center justify-between gap-3 sm:hidden">
          <div className="min-w-0 flex-1 flex items-center">
            <TeamStatusPill row={row} />
          </div>
          {isSold && (
            <div className="shrink-0">
              <SoldTimeAgo soldAt={row.sold_at} />
            </div>
          )}
        </div>
      )}
    </Link>
  )
}
