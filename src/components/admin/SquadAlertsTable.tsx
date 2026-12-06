import React, { useEffect, useMemo, useRef, useState } from 'react'
import type { Player, Team } from '../../types'
import { getAcademicYearLabel } from '../../lib/academicYears'
import { ADMIN_CARD, ADMIN_TABLE_SHELL } from './adminStyles'

interface SquadAlertsTableProps {
  players: Player[]
  teams: Team[]
  className?: string
}

interface SquadAlertRow {
  key: string
  team: Team
  academicYear: string
  count: number
  playerNames: string[]
}

const SQUAD_ALERT_THRESHOLD = 4
const FLASH_DURATION_MS = 1500

export const SquadAlertsTable: React.FC<SquadAlertsTableProps> = ({
  players,
  teams,
  className = ''
}) => {
  const alerts = useMemo<SquadAlertRow[]>(() => {
    const safePlayers = Array.isArray(players) ? players : []
    const safeTeams = Array.isArray(teams) ? teams : []
    if (safePlayers.length === 0 || safeTeams.length === 0) return []

    const teamById = new Map<string, Team>()
    for (const team of safeTeams) {
      teamById.set(team.id, team)
    }

    const grouped = new Map<string, { team: Team; academicYear: string; playerNames: string[] }>()
    for (const player of safePlayers) {
      if (player.status !== 'sold' || !player.team_id || !player.academic_year) continue
      const team = teamById.get(player.team_id)
      if (!team) continue

      const key = `${team.id}::${player.academic_year}`
      const existing = grouped.get(key)
      if (existing) {
        existing.playerNames.push(player.name)
      } else {
        grouped.set(key, {
          team,
          academicYear: player.academic_year,
          playerNames: [player.name]
        })
      }
    }

    const rows: SquadAlertRow[] = []
    for (const [key, group] of grouped.entries()) {
      if (group.playerNames.length >= SQUAD_ALERT_THRESHOLD) {
        rows.push({
          key,
          team: group.team,
          academicYear: group.academicYear,
          count: group.playerNames.length,
          playerNames: group.playerNames
        })
      }
    }

    rows.sort(
      (a, b) =>
        b.count - a.count ||
        a.team.name.localeCompare(b.team.name) ||
        a.academicYear.localeCompare(b.academicYear)
    )

    return rows
  }, [players, teams])

  // Track newly appearing alerts to flash their row briefly (1.5s), never flashing on initial mount
  const seenKeysRef = useRef<Set<string> | null>(null)
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())
  const [flashingKeys, setFlashingKeys] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    const currentKeys = new Set(alerts.map((a) => a.key))
    if (seenKeysRef.current === null) {
      seenKeysRef.current = currentKeys
      return
    }

    const newlyAdded: string[] = []
    for (const key of currentKeys) {
      if (!seenKeysRef.current.has(key)) {
        newlyAdded.push(key)
      }
    }

    seenKeysRef.current = currentKeys

    if (newlyAdded.length > 0) {
      setFlashingKeys((prev) => {
        const next = new Set(prev)
        for (const key of newlyAdded) next.add(key)
        return next
      })

      for (const key of newlyAdded) {
        const existingTimer = timersRef.current.get(key)
        if (existingTimer) clearTimeout(existingTimer)
        const timer = setTimeout(() => {
          timersRef.current.delete(key)
          setFlashingKeys((prev) => {
            if (!prev.has(key)) return prev
            const next = new Set(prev)
            next.delete(key)
            return next
          })
        }, FLASH_DURATION_MS)
        timersRef.current.set(key, timer)
      }
    }
  }, [alerts])

  useEffect(() => {
    const activeTimers = timersRef.current
    return () => {
      for (const timer of activeTimers.values()) {
        clearTimeout(timer)
      }
      activeTimers.clear()
    }
  }, [])

  return (
    <section
      aria-label="Squad Alerts"
      className={`${ADMIN_CARD} space-y-0! p-5! sm:p-6! flex flex-col gap-4 h-[300px] ${className}`}
    >
      <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-border shrink-0">
        <h2 className="font-syne font-extrabold text-lg sm:text-xl tracking-tight text-text truncate">
          Squad Alerts
        </h2>
        <span className="inline-flex items-center justify-center min-w-[28px] h-7 px-3 rounded-full bg-error/10 text-error text-xs font-mono font-semibold tabular-nums shrink-0">
          {alerts.length}
        </span>
      </div>

      <div className={`${ADMIN_TABLE_SHELL} flex-1 min-h-0 flex flex-col`}>
        {alerts.length === 0 ? (
          <div className="flex-1 min-h-0 flex items-center justify-center p-6 text-center text-sm text-muted">
            No team has 4 or more players from one academic year.
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto overscroll-contain thin-scrollbar">
            <table className="w-full text-left border-collapse text-xs sm:text-sm font-sans">
              <thead className="sticky top-0 z-10 bg-surface-2 border-b border-border text-muted uppercase tracking-wider text-[11px] font-mono">
                <tr>
                  <th className="py-3.5 px-4 font-normal whitespace-nowrap">Team</th>
                  <th className="py-3.5 px-4 font-normal whitespace-nowrap">Year</th>
                  <th className="py-3.5 px-4 font-normal text-right whitespace-nowrap">Count</th>
                  <th className="py-3.5 px-4 font-normal whitespace-nowrap">Players</th>
                  <th className="py-3.5 px-4 font-normal text-right whitespace-nowrap">
                    Purse left
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {alerts.map((alert) => {
                  const playersText = alert.playerNames.join(', ')
                  const isFlashing = flashingKeys.has(alert.key)

                  return (
                    <tr
                      key={alert.key}
                      className={`bg-error/8 hover:bg-error/12 transition-colors ${
                        isFlashing ? 'squad-alert-row-flash' : ''
                      }`}
                    >
                      <td className="relative py-3.5 px-4 align-top">
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-0 left-0 w-[3px] bg-error"
                        />
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-[140px] max-w-[260px]">
                          <span
                            title={alert.team.name}
                            className="font-medium text-error break-words leading-snug"
                            style={{ textWrap: 'balance' }}
                          >
                            {alert.team.name}
                          </span>
                          <span className="text-xs text-muted shrink-0">{alert.team.sport}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-error font-semibold whitespace-nowrap align-top">
                        {getAcademicYearLabel(alert.academicYear)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-error font-semibold whitespace-nowrap align-top">
                        {alert.count}
                      </td>
                      <td
                        className="py-3.5 px-4 text-xs text-muted min-w-[160px] max-w-[320px] break-words leading-snug align-top"
                        title={playersText}
                      >
                        {playersText}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-points whitespace-nowrap align-top">
                        {alert.team.current_purse.toLocaleString()} PTS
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
