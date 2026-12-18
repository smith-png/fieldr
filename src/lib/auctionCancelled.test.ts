import { describe, expect, it } from 'vitest'
import { isAuctionCancelledPath, parseAuctionCancelled } from './auctionCancelled'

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
