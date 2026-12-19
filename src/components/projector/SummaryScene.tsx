import React, { useMemo } from 'react'
import { usePublicResults, type PublicResultRow } from '../../lib/resultsPoller'
import { formatPoints } from '../../lib/utils'
import DotMatrixBoard, { type DotMatrixMessageInput } from '../public/DotMatrixBoard'
import { SUMMARY_SECONDS_RANGE } from './idleStyleSettings'

const SUMMARY_SPORTS = ['Cricket', 'Futsal', 'Volleyball'] as const
const MAX_TOP_TEAMS = 5

export interface SummarySceneProps {
  seasonName?: string | null
  secondsPerMessage?: number
  sport?: string | null
}

function appendCommonStats(
  messages: DotMatrixMessageInput[],
  stats: {
    soldCount: number
    unsoldCount: number
    remainingCount: number
    totalSpent: number
    topPrice: number
    topBuy: PublicResultRow | null
    lastSold: PublicResultRow | null
  }
) {
  const { soldCount, unsoldCount, remainingCount, totalSpent, topPrice, topBuy, lastSold } =
    stats

  // SOLD
  if (soldCount > 0) {
    messages.push({
      label: 'SOLD',
      value: String(soldCount),
      tone: 'green'
    })
  }

  // UNSOLD (red tone)
  if (unsoldCount > 0) {
    messages.push({
      label: 'UNSOLD',
      value: String(unsoldCount),
      tone: 'red'
    })
  }

  // REMAINING
  if (remainingCount > 0) {
    messages.push({
      label: 'REMAINING',
      value: String(remainingCount),
      tone: 'green'
    })
  }

  // TOTAL SPENT
  if (totalSpent > 0) {
    messages.push({
      label: 'TOTAL SPENT',
      value: formatPoints(totalSpent),
      tone: 'green'
    })
  }

  // TOP BUY (player name first line, then team and price)
  if (topBuy && topPrice > 0) {
    const team = (topBuy.team_name ?? '').trim() || undefined
    messages.push({
      label: 'TOP BUY',
      headline: topBuy.name,
      secondary: team,
      tertiary: formatPoints(topPrice),
      tone: 'green'
    })
  }

  // LAST SOLD (most recent by sold_at, same format)
  if (lastSold) {
    const team = (lastSold.team_name ?? '').trim() || undefined
    const price =
      typeof lastSold.sale_price === 'number' && Number.isFinite(lastSold.sale_price)
        ? formatPoints(lastSold.sale_price)
        : undefined
    messages.push({
      label: 'LAST SOLD',
      headline: lastSold.name,
      secondary: team,
      tertiary: price,
      tone: 'green'
    })
  }
}

function appendTopTeams(
  messages: DotMatrixMessageInput[],
  teamSpend: Map<string, number>
) {
  const topTeams = Array.from(teamSpend.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, MAX_TOP_TEAMS)

  for (const [teamName, spend] of topTeams) {
    messages.push({
      label: teamName,
      value: formatPoints(spend),
      tone: 'green'
    })
  }
}

export function buildSummaryMessages(
  seasonName: string | null | undefined,
  rows: PublicResultRow[],
  sport?: string | null
): DotMatrixMessageInput[] {
  const messages: DotMatrixMessageInput[] = []
  const headlineSeason = (seasonName ?? '').trim() || 'Annual Sports Tournament'
  const targetSport = (sport ?? '').trim()

  // 1. Headline: season name (always shown; sole message when no data is loaded in all-sports mode)
  messages.push({
    headline: headlineSeason,
    tone: 'green'
  })

  if (targetSport) {
    const targetLower = targetSport.toLowerCase()
    const filteredRows = Array.isArray(rows)
      ? rows.filter((row) => (row.sport || '').trim().toLowerCase() === targetLower)
      : []

    if (filteredRows.length === 0) {
      messages.push({
        label: targetSport.toUpperCase(),
        value: 'NO PLAYERS YET',
        tone: 'green'
      })
      return messages
    }

    messages.push({
      headline: `${targetSport.toUpperCase()} SUMMARY`,
      secondary: headlineSeason,
      tone: 'green'
    })

    let soldCount = 0
    let unsoldCount = 0
    let remainingCount = 0
    let totalSpent = 0
    let topPrice = 0
    let topBuy: PublicResultRow | null = null
    let lastSoldTs = -1
    let lastSold: PublicResultRow | null = null
    const teamSpend = new Map<string, number>()

    for (const row of filteredRows) {
      if (row.status === 'sold') {
        soldCount += 1
        const price =
          typeof row.sale_price === 'number' && Number.isFinite(row.sale_price)
            ? row.sale_price
            : 0
        totalSpent += price

        if (price > topPrice) {
          topPrice = price
          topBuy = row
        }

        const ts = row.sold_at ? Date.parse(row.sold_at) : 0
        const safeTs = Number.isFinite(ts) ? ts : 0
        if (
          !lastSold ||
          safeTs > lastSoldTs ||
          (safeTs === lastSoldTs && row.athlete_code > lastSold.athlete_code)
        ) {
          lastSold = row
          lastSoldTs = safeTs
        }

        const teamName = (row.team_name ?? '').trim()
        if (teamName && price > 0) {
          teamSpend.set(teamName, (teamSpend.get(teamName) ?? 0) + price)
        }
      } else if (row.status === 'unsold') {
        unsoldCount += 1
      } else {
        remainingCount += 1
      }
    }

    appendCommonStats(messages, {
      soldCount,
      unsoldCount,
      remainingCount,
      totalSpent,
      topPrice,
      topBuy,
      lastSold
    })

    messages.push({
      label: targetSport.toUpperCase(),
      value: `SOLD ${soldCount} / TOTAL ${filteredRows.length}`,
      tone: 'green'
    })

    appendTopTeams(messages, teamSpend)

    return messages
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    return messages
  }

  let soldCount = 0
  let unsoldCount = 0
  let remainingCount = 0
  let totalSpent = 0
  let topPrice = 0
  let topBuy: PublicResultRow | null = null
  let lastSoldTs = -1
  let lastSold: PublicResultRow | null = null

  const sportCounts = new Map<string, { sold: number; total: number }>()
  for (const s of SUMMARY_SPORTS) {
    sportCounts.set(s, { sold: 0, total: 0 })
  }

  const teamSpend = new Map<string, number>()

  for (const row of rows) {
    const sportTrimmed = (row.sport || '').trim()
    const matchedSport = SUMMARY_SPORTS.find(
      (s) => s.toLowerCase() === sportTrimmed.toLowerCase()
    )
    if (matchedSport) {
      const counts = sportCounts.get(matchedSport)
      if (counts) {
        counts.total += 1
        if (row.status === 'sold') counts.sold += 1
      }
    }

    if (row.status === 'sold') {
      soldCount += 1
      const price = typeof row.sale_price === 'number' && Number.isFinite(row.sale_price) ? row.sale_price : 0
      totalSpent += price

      if (price > topPrice) {
        topPrice = price
        topBuy = row
      }

      const ts = row.sold_at ? Date.parse(row.sold_at) : 0
      const safeTs = Number.isFinite(ts) ? ts : 0
      if (
        !lastSold ||
        safeTs > lastSoldTs ||
        (safeTs === lastSoldTs && row.athlete_code > lastSold.athlete_code)
      ) {
        lastSold = row
        lastSoldTs = safeTs
      }

      const teamName = (row.team_name ?? '').trim()
      if (teamName && price > 0) {
        teamSpend.set(teamName, (teamSpend.get(teamName) ?? 0) + price)
      }
    } else if (row.status === 'unsold') {
      unsoldCount += 1
    } else {
      remainingCount += 1
    }
  }

  appendCommonStats(messages, {
    soldCount,
    unsoldCount,
    remainingCount,
    totalSpent,
    topPrice,
    topBuy,
    lastSold
  })

  // 8. One message per sport (Cricket, Futsal, Volleyball)
  for (const s of SUMMARY_SPORTS) {
    const counts = sportCounts.get(s)
    if (counts && counts.total > 0) {
      messages.push({
        label: s.toUpperCase(),
        value: `SOLD ${counts.sold} / TOTAL ${counts.total}`,
        tone: 'green'
      })
    }
  }

  // 9. TOP TEAMS: up to 5 teams in descending total spend
  appendTopTeams(messages, teamSpend)

  return messages
}

export const SummaryScene: React.FC<SummarySceneProps> = ({
  seasonName,
  secondsPerMessage = SUMMARY_SECONDS_RANGE.defaultValue,
  sport
}) => {
  const results = usePublicResults()

  const displaySeasonName = (seasonName || results.seasonName || 'Annual Sports Tournament').trim()
  const activeSport = (sport ?? '').trim()
  const matchedSportRow = useMemo(() => {
    if (!activeSport) return null
    const lower = activeSport.toLowerCase()
    return results.rows.find((row) => (row.sport || '').trim().toLowerCase() === lower) ?? null
  }, [activeSport, results.rows])
  const displaySport = activeSport
    ? (matchedSportRow?.sport || '').trim() || activeSport
    : ''

  const messages = useMemo(
    () => buildSummaryMessages(displaySeasonName, results.rows, activeSport || null),
    [displaySeasonName, results.rows, activeSport]
  )

  const holdMs = Math.max(
    SUMMARY_SECONDS_RANGE.min,
    Math.min(SUMMARY_SECONDS_RANGE.max, Math.round(secondsPerMessage))
  ) * 1000

  const boardLabel = displaySport
    ? `${displaySeasonName} / ${displaySport}`
    : displaySeasonName
  const boardAriaLabel = displaySport
    ? `${displaySeasonName} ${displaySport} auction summary board`
    : `${displaySeasonName} auction summary board`

  return (
    <div className="flex flex-col items-center justify-center gap-3 sm:gap-4 w-full min-h-0">
      <div className="w-[min(92vw,1800px,calc(72vh*16/9))] max-w-full max-h-[72vh] aspect-[16/9] mx-auto">
        <DotMatrixBoard
          messages={messages}
          holdMs={holdMs}
          variant="projector"
          palette="projector"
          shape="16:9"
          loop={true}
          ariaLabel={boardAriaLabel}
        />
      </div>

      <div className="min-h-[24px] flex items-center justify-center px-4 text-center shrink-0">
        <span className="text-xs md:text-sm font-medium tracking-widest text-muted uppercase">
          {boardLabel}
        </span>
      </div>
    </div>
  )
}
