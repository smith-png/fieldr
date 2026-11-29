import React, { useMemo } from 'react'
import { usePublicResults, type PublicResultRow } from '../../lib/resultsPoller'
import { formatPoints } from '../../lib/utils'
import type { Player, Team } from '../../types'
import DotMatrixBoard, { type DotMatrixMessageInput } from '../public/DotMatrixBoard'

const TICKER_HOLD_MS = 6000

export interface AuctionTickerLastSale {
  playerId?: string | null
  teamId?: string | null
  price?: number | null
  soldAt?: string | null
}

export interface AuctionTickerProps {
  players: readonly Player[]
  teams: readonly Team[]
  salePlayerId?: string | null
  saleTeamId?: string | null
  salePrice?: number | null
  saleAt?: string | null
}

interface MergedTickerRow {
  playerId: string
  athleteCode: number
  name: string
  status: 'sold' | 'unsold' | 'available'
  teamName: string | null
  salePrice: number | null
  soldAt: string | null
}

export function buildAuctionTickerMessages(
  resultsRows: readonly PublicResultRow[],
  players: readonly Player[],
  teams: readonly Team[],
  lastSale?: AuctionTickerLastSale
): DotMatrixMessageInput[] {
  const teamNameById = new Map<string, string>()
  for (const t of teams) {
    const clean = (t.name || '').trim()
    if (t.id && clean) teamNameById.set(t.id, clean)
  }

  const merged = new Map<string, MergedTickerRow>()

  for (const row of resultsRows) {
    if (!row.player_id) continue
    merged.set(row.player_id, {
      playerId: row.player_id,
      athleteCode: row.athlete_code,
      name: (row.name || '').trim(),
      status: row.status,
      teamName: (row.team_name ?? '').trim() || null,
      salePrice:
        row.status === 'sold' && typeof row.sale_price === 'number' && Number.isFinite(row.sale_price)
          ? row.sale_price
          : null,
      soldAt: row.status === 'sold' ? row.sold_at : null
    })
  }

  for (const p of players) {
    if (!p.id) continue
    const prev = merged.get(p.id)
    const status: 'sold' | 'unsold' | 'available' =
      p.status === 'sold' ? 'sold' : p.status === 'unsold' ? 'unsold' : 'available'
    const isSold = status === 'sold'
    const liveTeamName = p.team_id ? teamNameById.get(p.team_id) : undefined
    const teamName = isSold ? liveTeamName ?? prev?.teamName ?? null : null
    const livePrice =
      isSold && typeof p.purchase_price === 'number' && Number.isFinite(p.purchase_price)
        ? p.purchase_price
        : isSold
          ? prev?.salePrice ?? null
          : null
    const liveSoldAt = isSold
      ? lastSale?.playerId === p.id && lastSale.soldAt
        ? lastSale.soldAt
        : prev?.soldAt ?? null
      : null

    merged.set(p.id, {
      playerId: p.id,
      athleteCode: p.athlete_code ?? prev?.athleteCode ?? 0,
      name: (p.name || '').trim() || prev?.name || '',
      status,
      teamName,
      salePrice: livePrice,
      soldAt: liveSoldAt
    })
  }

  // Ensure the most recent sale event from projector_state is reflected immediately after a sale
  if (lastSale?.playerId) {
    const existing = merged.get(lastSale.playerId)
    const liveSaleTeamName = lastSale.teamId ? teamNameById.get(lastSale.teamId) : undefined
    const saleTeamName = liveSaleTeamName ?? existing?.teamName ?? null
    const salePrice =
      typeof lastSale.price === 'number' && Number.isFinite(lastSale.price)
        ? lastSale.price
        : existing?.salePrice ?? null
    if (existing && existing.status === 'sold') {
      merged.set(lastSale.playerId, {
        ...existing,
        teamName: saleTeamName,
        salePrice,
        soldAt: lastSale.soldAt ?? existing.soldAt
      })
    }
  }

  if (merged.size === 0) return []

  let soldCount = 0
  let remainingCount = 0
  let topPrice = 0
  let topBuy: MergedTickerRow | null = null
  let lastSoldTs = -1
  let lastSold: MergedTickerRow | null = null

  for (const row of merged.values()) {
    if (row.status === 'sold') {
      soldCount += 1
      const price = row.salePrice ?? 0
      if (price > topPrice && row.name) {
        topPrice = price
        topBuy = row
      }
      const ts = row.soldAt ? Date.parse(row.soldAt) : 0
      const safeTs = Number.isFinite(ts) ? ts : 0
      if (
        row.name &&
        (!lastSold ||
          safeTs > lastSoldTs ||
          (safeTs === lastSoldTs && row.athleteCode > lastSold.athleteCode))
      ) {
        lastSold = row
        lastSoldTs = safeTs
      }
    } else if (row.status === 'available') {
      remainingCount += 1
    }
  }

  const messages: DotMatrixMessageInput[] = []

  // 1. LAST SOLD (player, team, price)
  if (lastSold && lastSold.name) {
    messages.push({
      label: 'LAST SOLD',
      headline: lastSold.name,
      secondary: lastSold.teamName ?? undefined,
      tertiary: lastSold.salePrice != null ? formatPoints(lastSold.salePrice) : undefined,
      tone: 'green'
    })
  }

  // 2. SOLD n / REMAINING n
  if (soldCount > 0 || remainingCount > 0) {
    messages.push({
      headline: `SOLD ${soldCount} / REMAINING ${remainingCount}`,
      tone: 'green'
    })
  }

  // 3. TOP BUY (player and price)
  if (topBuy && topBuy.name && topPrice > 0) {
    messages.push({
      label: 'TOP BUY',
      headline: topBuy.name,
      tertiary: formatPoints(topPrice),
      tone: 'green'
    })
  }

  return messages
}

export const AuctionTicker: React.FC<AuctionTickerProps> = React.memo(
  ({ players, teams, salePlayerId, saleTeamId, salePrice, saleAt }) => {
    const results = usePublicResults()

    const messages = useMemo(
      () =>
        buildAuctionTickerMessages(results.rows, players, teams, {
          playerId: salePlayerId,
          teamId: saleTeamId,
          price: salePrice,
          soldAt: saleAt
        }),
      [results.rows, players, teams, salePlayerId, saleTeamId, salePrice, saleAt]
    )

    return (
      <div className="mt-5 sm:mt-6 w-full h-[7vh] min-h-[44px] max-h-[84px]">
        <DotMatrixBoard
          messages={messages}
          holdMs={TICKER_HOLD_MS}
          variant="projector"
          palette="projector"
          shape="strip"
          loop={true}
          ariaLabel="Live auction ticker"
        />
      </div>
    )
  }
)

AuctionTicker.displayName = 'AuctionTicker'

export default AuctionTicker
