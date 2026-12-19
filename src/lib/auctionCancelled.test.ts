import { describe, expect, it } from 'vitest'
import {
  AUCTION_CANCELLED_DEFAULT_MESSAGE,
  isAuctionCancelledPath,
  parseAuctionCancelled,
  parseAuctionCancelledMessage
} from './auctionCancelled'

describe('parseAuctionCancelled', () => {
  it('defaults to off', () => {
    expect(parseAuctionCancelled(undefined)).toBe(false)
    expect(parseAuctionCancelled(null)).toBe(false)
    expect(parseAuctionCancelled('true')).toBe(false)
  })

  it('reads booleans and { enabled } objects', () => {
    expect(parseAuctionCancelled(true)).toBe(true)
    expect(parseAuctionCancelled(false)).toBe(false)
    expect(parseAuctionCancelled({ enabled: true })).toBe(true)
  })
})

describe('isAuctionCancelledPath', () => {
  it('covers the public auction pages', () => {
    for (const path of [
      '/',
      '/teams',
      '/results',
      '/register',
      '/rosters/cricket',
      '/players/P-0001',
      '/reels',
      '/help',
      '/season/a/teams/b'
    ]) {
      expect(isAuctionCancelledPath(path)).toBe(true)
    }
  })

  it('keeps sign-in, admin, projector and utility pages open', () => {
    for (const path of [
      '/login',
      '/owner-login',
      '/admin',
      '/admin/logs',
      '/projector',
      '/privacy',
      '/status',
      '/system-map/'
    ]) {
      expect(isAuctionCancelledPath(path)).toBe(false)
    }
  })
})

describe('parseAuctionCancelledMessage', () => {
  it('falls back to the default for empty or non-string values', () => {
    expect(parseAuctionCancelledMessage(undefined)).toBe(AUCTION_CANCELLED_DEFAULT_MESSAGE)
    expect(parseAuctionCancelledMessage('   ')).toBe(AUCTION_CANCELLED_DEFAULT_MESSAGE)
  })

  it('collapses whitespace and keeps custom text', () => {
    expect(parseAuctionCancelledMessage('  Match   moved  ')).toBe('Match moved')
  })
})
