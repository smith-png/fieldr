import React, { useCallback, useEffect, useRef, useState } from 'react'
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

type SoundPhase = 'locked' | 'on' | 'muted'

// Dot map of the speaker icon. S = speaker, 1/2/3 = sound waves, x = mute cross.
const ICON_COLS = 13
const ICON_MAP = [
  '.............',
  '.....S.....3.',
  '....SS...2.3.',
  '...SS..1.2.3.',
  'SSSSS..1.2.3.',
  'SSSSS..1.2.3.',
  'SSSSS..1.2.3.',
  '...SS..1.2.3.',
  '....SS...2.3.',
  '.....S.....3.',
  '.............'
]
const MUTE_CROSS = new Set(['8,3', '9,4', '10,5', '11,6', '12,7', '12,3', '11,4', '9,6', '8,7'])
const PITCH = 3
const RED = '#FF5A4F'

const SpeakerDots: React.FC<{ phase: SoundPhase }> = ({ phase }) => {
  const dots: React.ReactNode[] = []
  ICON_MAP.forEach((row, y) => {
    for (let x = 0; x < ICON_COLS; x++) {
      const ch = row[x]
      const cx = x * PITCH + 1.5
      const cy = y * PITCH + 1.5
      const key = `${x},${y}`
      const crossed = phase === 'muted' && MUTE_CROSS.has(key)
      const isWave = ch === '1' || ch === '2' || ch === '3'
      if (ch === 'S' || (isWave && phase !== 'muted')) {
        dots.push(
          <circle
            key={key}
            cx={cx}
            cy={cy}
            r={1.05}
            fill={RED}
            className={isWave && phase === 'locked' ? `cancelled-wave cancelled-wave-${ch}` : undefined}
          />
        )
      } else if (crossed) {
        dots.push(<circle key={key} cx={cx} cy={cy} r={1.05} fill={RED} />)
      } else {
        dots.push(<circle key={key} cx={cx} cy={cy} r={0.7} fill={RED} opacity={0.12} />)
      }
    }
  })
  return (
    <svg
      viewBox={`0 0 ${ICON_COLS * PITCH} ${ICON_MAP.length * PITCH}`}
      width={ICON_COLS * 2.6}
      height={ICON_MAP.length * 2.6}
      aria-hidden="true"
    >
      {dots}
    </svg>
  )
}

const STYLES = `
@keyframes cancelled-wave {
  0%, 100% { opacity: 0.1; }
  35% { opacity: 1; }
}
@keyframes cancelled-glow {
  0%, 100% { opacity: 0; }
  50% { opacity: 1; }
}
.cancelled-wave { animation: cancelled-wave 1.6s ease-in-out infinite; }
.cancelled-wave-1 { animation-delay: 0s; }
.cancelled-wave-2 { animation-delay: 0.22s; }
.cancelled-wave-3 { animation-delay: 0.44s; }
.cancelled-glow {
  animation: cancelled-glow 2.2s ease-in-out infinite;
  box-shadow: 0 0 22px 2px rgba(255, 90, 79, 0.55), inset 0 0 14px rgba(255, 90, 79, 0.28);
  border: 2px solid rgba(255, 90, 79, 0.95);
}
@media (prefers-reduced-motion: reduce) {
  .cancelled-wave { animation: none; opacity: 1; }
  .cancelled-glow { animation: none; opacity: 0.55; }
}
`

/**
 * Plays the cancelled-screen song. The player is invisible (off-screen). Browsers block sound until
 * the visitor interacts, so the video starts muted, the board border breathes and a dot-matrix
 * speaker pulses until the first tap, which switches sound on. After that the speaker toggles mute.
 * Render inside a `relative` box that has the board's size.
 */
export const AuctionCancelledSong: React.FC<{ link: string }> = ({ link }) => {
  const videoId = parseYouTubeVideoId(link)
  const hostRef = useRef<HTMLDivElement | null>(null)
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const playerRef = useRef<YouTubePlayer | null>(null)
  const readyRef = useRef(false)
  const alreadyActive =
    typeof navigator !== 'undefined' &&
    Boolean((navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive)
  const wantSoundRef = useRef(alreadyActive)
  const [phase, setPhase] = useState<SoundPhase>(alreadyActive ? 'on' : 'locked')

  const apply = useCallback(() => {
    const player = playerRef.current
    if (!player || !readyRef.current) return
    try {
      if (wantSoundRef.current) {
        player.unMute()
        player.setVolume(100)
      } else {
        player.mute()
      }
      player.playVideo()
    } catch {
      // The player may already be gone.
    }
  }, [])

  const setWantSound = useCallback(
    (want: boolean) => {
      wantSoundRef.current = want
      setPhase(want ? 'on' : 'muted')
      apply()
    },
    [apply]
  )

  useEffect(() => {
    if (!videoId || !hostRef.current) return
    let disposed = false
    const mount = document.createElement('div')
    hostRef.current.appendChild(mount)

    loadYouTubeApi()
      .then((yt) => {
        if (disposed) return
        playerRef.current = new yt.Player(mount, {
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
              readyRef.current = true
              event.target.mute()
              event.target.playVideo()
              apply()
            }
          }
        })
      })
      .catch(() => {
        // No song is better than a broken page.
      })

    return () => {
      disposed = true
      readyRef.current = false
      try {
        playerRef.current?.destroy()
      } catch {
        // Ignore teardown errors.
      }
      playerRef.current = null
      mount.remove()
    }
  }, [videoId, apply])

  // Until the visitor first interacts, any tap, key press or click turns the sound on.
  useEffect(() => {
    if (!videoId || phase !== 'locked') return
    const onGesture = (event: Event) => {
      // A tap on the speaker is handled by the button itself.
      if (event.target instanceof Node && buttonRef.current?.contains(event.target)) return
      setWantSound(true)
    }
    GESTURE_EVENTS.forEach((name) => window.addEventListener(name, onGesture, true))
    return () => {
      GESTURE_EVENTS.forEach((name) => window.removeEventListener(name, onGesture, true))
    }
  }, [videoId, phase, setWantSound])

  if (!videoId) return null

  const label = phase === 'on' ? 'Mute sound' : 'Turn sound on'

  return (
    <>
      <style>{STYLES}</style>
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
      {phase === 'locked' && (
        <div
          aria-hidden="true"
          className="cancelled-glow pointer-events-none absolute inset-0 rounded-[16px]"
        />
      )}
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-pressed={phase === 'on'}
        onClick={() => setWantSound(phase !== 'on')}
        className="absolute top-2 right-2 z-10 w-11 h-11 flex items-center justify-center rounded-lg cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A4F]"
      >
        <SpeakerDots phase={phase} />
      </button>
    </>
  )
}
