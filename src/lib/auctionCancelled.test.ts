import { describe, expect, it } from 'vitest'
import {
  AUCTION_CANCELLED_DEFAULT_MESSAGE,
  isAuctionCancelledPath,
  parseAuctionCancelled,
  parseAuctionCancelledMessage,
  parseAuctionCancelledSong,
  parseYouTubeVideoId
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

describe('parseYouTubeVideoId', () => {
  it('reads common YouTube link shapes and bare ids', () => {
    const id = 'dQw4w9WgXcQ'
    expect(parseYouTubeVideoId(`https://www.youtube.com/watch?v=${id}&t=3`)).toBe(id)
    expect(parseYouTubeVideoId(`https://youtu.be/${id}?si=abc`)).toBe(id)
    expect(parseYouTubeVideoId(`https://music.youtube.com/watch?v=${id}`)).toBe(id)
    expect(parseYouTubeVideoId(`youtube.com/shorts/${id}`)).toBe(id)
    expect(parseYouTubeVideoId(id)).toBe(id)
  })

  it('rejects other links and empty values', () => {
    expect(parseYouTubeVideoId('https://example.com/watch?v=dQw4w9WgXcQ')).toBeNull()
    expect(parseYouTubeVideoId('')).toBeNull()
    expect(parseAuctionCancelledSong('not a link')).toBe('')
  })
})
