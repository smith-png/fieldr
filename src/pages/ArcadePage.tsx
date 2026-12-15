import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { createArcade, type ArcadeMode, type CoinSide } from '../lib/arcade/game'

const MODES: { mode: ArcadeMode; label: string }[] = [
  { mode: 'toss', label: 'Toss' },
  { mode: 'nets', label: 'Nets' },
  { mode: 'rally', label: 'Rally' }
]
const SIDES: CoinSide[] = ['Heads', 'Tails']

const tab = (on: boolean) =>
  `flex-1 rounded-xl border border-[#395F3D] py-3 text-center text-sm font-medium ${
    on ? 'bg-[#395F3D]' : 'bg-[#1b1b1b]'
  }`

export default function ArcadePage({ mode }: { mode: ArcadeMode }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const gameRef = useRef<ReturnType<typeof createArcade> | null>(null)
  const callRef = useRef<CoinSide>('Heads')
  const [call, setCall] = useState<CoinSide>('Heads')
  const [hud, setHud] = useState({ title: '', detail: '' })
  useDocumentTitle(MODES.find((m) => m.mode === mode)?.label)

  useEffect(() => {
    let gone = false
    setHud({ title: '', detail: '' })
    // the coin faces are drawn with Syne, so wait for it (but never for long)
    Promise.race([
      document.fonts.load("700 40px 'Syne'"),
      new Promise((resolve) => setTimeout(resolve, 1500))
    ])
      .catch(() => {})
      .then(() => {
        if (gone || !hostRef.current) return
        try {
          gameRef.current = createArcade(hostRef.current, mode, (title, detail = '') =>
            setHud({ title, detail })
          )
          gameRef.current.setCall(callRef.current)
        } catch {
          setHud({ title: '3D unavailable', detail: 'This game needs WebGL.' })
        }
      })
    return () => {
      gone = true
      gameRef.current?.dispose()
      gameRef.current = null
    }
  }, [mode])

  const pick = (side: CoinSide) => {
    callRef.current = side
    setCall(side)
    gameRef.current?.setCall(side)
  }

  return (
    <main className="fixed inset-0 bg-[#121212] text-[#F0F2EE] select-none">
      <div className="relative mx-auto h-full max-w-[480px]">
        <div ref={hostRef} className="h-full w-full touch-none cursor-pointer" />
        <nav
          aria-label="Games"
          className="absolute inset-x-3 top-[calc(env(safe-area-inset-top,0px)+12px)] flex gap-2"
        >
          {MODES.map((m) => (
            <Link
              key={m.mode}
              to={`/${m.mode}`}
              replace
              aria-current={m.mode === mode ? 'page' : undefined}
              className={tab(m.mode === mode)}
            >
              {m.label}
            </Link>
          ))}
        </nav>
        <div
          aria-live="polite"
          className="pointer-events-none absolute inset-x-4 top-[calc(env(safe-area-inset-top,0px)+76px)] text-center"
        >
          <h1 className="font-syne text-3xl font-bold">{hud.title}</h1>
          <p className="mt-1 text-sm text-[#CBD1CB]">{hud.detail}</p>
        </div>
        {mode === 'toss' && (
          <div className="absolute inset-x-3 bottom-[calc(env(safe-area-inset-bottom,0px)+14px)] flex gap-2">
            {SIDES.map((side) => (
              <button
                key={side}
                type="button"
                aria-pressed={call === side}
                onClick={() => pick(side)}
                className={tab(call === side)}
              >
                {side}
              </button>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}
