import React, { useEffect, useRef } from 'react'
import { parseYouTubeVideoId } from '../../lib/auctionCancelled'

interface YouTubePlayer {
  mute: () => void
  unMute: () => void
  setVolume: (volume: number) => void
  playVideo: () => void
  destroy: () => void
}

interface YouTubeApi {
  Player: new (
    element: HTMLElement,
    options: {
      host?: string
      width?: number
      height?: number
      videoId: string
      playerVars?: Record<string, string | number>
      events?: { onReady?: (event: { target: YouTubePlayer }) => void }
    }
  ) => YouTubePlayer
}

declare global {
  interface Window {
    YT?: YouTubeApi
    onYouTubeIframeAPIReady?: () => void
  }
}

const API_SRC = 'https://www.youtube.com/iframe_api'
const GESTURE_EVENTS = ['pointerdown', 'touchend', 'keydown', 'click'] as const

let apiPromise: Promise<YouTubeApi> | null = null

function loadYouTubeApi(): Promise<YouTubeApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (apiPromise) return apiPromise
  apiPromise = new Promise<YouTubeApi>((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      previous?.()
      if (window.YT?.Player) resolve(window.YT)
      else reject(new Error('YouTube player unavailable'))
    }
    const script = document.createElement('script')
    script.src = API_SRC
    script.async = true
    script.onerror = () => {
      apiPromise = null
      reject(new Error('Could not load the YouTube player'))
    }
    document.head.appendChild(script)
  })
  return apiPromise
}

/**
 * Plays the cancelled-screen song with nothing visible. Browsers block sound until the visitor
 * interacts, so the video starts muted straight away and is unmuted on the first tap, key press
 * or click anywhere on the page. Renders only an off-screen, non-interactive player.
 */
export const AuctionCancelledSong: React.FC<{ link: string }> = ({ link }) => {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const videoId = parseYouTubeVideoId(link)

  useEffect(() => {
    if (!videoId || !hostRef.current) return
    let disposed = false
    let player: YouTubePlayer | null = null
    let ready = false
    let unlocked = false

    const mount = document.createElement('div')
    hostRef.current.appendChild(mount)

    const applyUnlock = () => {
      if (!player || !ready || !unlocked) return
      try {
        player.unMute()
        player.setVolume(100)
        player.playVideo()
      } catch {
        // The player may already be gone.
      }
    }

    const onGesture = () => {
      unlocked = true
      applyUnlock()
      GESTURE_EVENTS.forEach((name) => window.removeEventListener(name, onGesture, true))
    }
    GESTURE_EVENTS.forEach((name) => window.addEventListener(name, onGesture, true))

    loadYouTubeApi()
      .then((yt) => {
        if (disposed) return
        player = new yt.Player(mount, {
          host: 'https://www.youtube-nocookie.com',
          width: 200,
          height: 200,
          videoId,
          playerVars: {
            autoplay: 1,
            controls: 0,
            disablekb: 1,
            fs: 0,
            loop: 1,
            playlist: videoId,
            playsinline: 1,
            modestbranding: 1,
            rel: 0
          },
          events: {
            onReady: (event) => {
              if (disposed) return
              ready = true
              event.target.mute()
              event.target.playVideo()
              applyUnlock()
            }
          }
        })
      })
      .catch(() => {
        // No song is better than a broken page.
      })

    return () => {
      disposed = true
      GESTURE_EVENTS.forEach((name) => window.removeEventListener(name, onGesture, true))
      try {
        player?.destroy()
      } catch {
        // Ignore teardown errors.
      }
      mount.remove()
    }
  }, [videoId])

  if (!videoId) return null
  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        left: '-9999px',
        top: 0,
        width: 200,
        height: 200,
        opacity: 0,
        pointerEvents: 'none',
        overflow: 'hidden'
      }}
    />
  )
}
