import { useState, type FormEvent } from 'react'
import { Play, UsersThree, WarningCircle } from '@phosphor-icons/react'
import { validateUsername } from '../../lib/coil/multiplayer'

interface CoilJoinOverlayProps {
  supabaseAvailable: boolean
  joining: boolean
  errorMessage: string | null
  initialUsername?: string
  onJoinMultiplayer: (username: string) => void
  onPlaySolo: (username: string) => void
}

export function CoilJoinOverlay({
  supabaseAvailable,
  joining,
  errorMessage,
  initialUsername = '',
  onJoinMultiplayer,
  onPlaySolo
}: CoilJoinOverlayProps) {
  const [username, setUsername] = useState(initialUsername)
  const [localError, setLocalError] = useState<string | null>(null)

  const displayError = localError ?? errorMessage

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (joining) return

    const parsed = validateUsername(username)
    if (!parsed.ok) {
      setLocalError(parsed.error)
      return
    }

    setLocalError(null)
    if (supabaseAvailable) {
      onJoinMultiplayer(parsed.username)
    } else {
      onPlaySolo(parsed.username)
    }
  }

  const handleSoloClick = () => {
    if (joining) return
    const trimmed = username.trim()
    if (trimmed.length === 0) {
      setLocalError(null)
      onPlaySolo('You')
      return
    }
    const parsed = validateUsername(trimmed)
    if (!parsed.ok) {
      setLocalError(parsed.error)
      return
    }
    setLocalError(null)
    onPlaySolo(parsed.username)
  }

  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center p-4 bg-[#161B15]/58"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-sm rounded-2xl border border-[#EAE4D3]/18 bg-[#161B15]/95 p-6 text-[#F7F5EE] shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#A5CF8E]">
              Garden Court
            </p>
            <h1 className="mt-1 font-syne text-3xl font-bold tracking-tight text-[#F7F5EE]">
              Coil
            </h1>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#EAE4D3]/15 bg-[#20281E] text-[#A5CF8E]">
            <UsersThree size={20} weight="regular" />
          </div>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[#C8CEBF]">
          Choose a name to enter the courtyard. Up to 8 players share one garden.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="coil-username"
              className="block text-xs font-medium text-[#D6DBD0]"
            >
              Username
            </label>
            <input
              id="coil-username"
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value)
                if (localError) setLocalError(null)
              }}
              maxLength={14}
              autoFocus
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              disabled={joining}
              placeholder="2 to 14 letters, numbers, or _"
              className="mt-1.5 w-full rounded-xl border border-[#EAE4D3]/22 bg-[#1E251C] px-3.5 py-2.5 text-sm text-[#F7F5EE] placeholder-[#899182] focus:border-[#A5CF8E] focus:outline-none disabled:opacity-60"
            />
          </div>

          {displayError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#D86A54]/40 bg-[#3B1E1A]/85 px-3 py-2.5 text-xs text-[#FADBD3]"
            >
              <WarningCircle
                size={16}
                weight="fill"
                className="mt-0.5 shrink-0 text-[#E68875]"
              />
              <span>{displayError}</span>
            </div>
          )}

          {!supabaseAvailable && (
            <div className="flex items-start gap-2 rounded-xl border border-[#E0AE42]/35 bg-[#2D2719]/90 px-3 py-2.5 text-xs text-[#EFE2BC]">
              <WarningCircle
                size={16}
                weight="fill"
                className="mt-0.5 shrink-0 text-[#E0AE42]"
              />
              <span>
                Live rooms are unavailable right now. You can still play the solo courtyard.
              </span>
            </div>
          )}

          <div className="flex flex-col gap-2 pt-1">
            {supabaseAvailable && (
              <button
                type="submit"
                disabled={joining}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#A5CF8E] px-4 py-2.5 text-sm font-semibold text-[#151A14] transition-colors hover:bg-[#B8DCA4] disabled:opacity-60"
              >
                <Play size={16} weight="fill" />
                <span>{joining ? 'Entering courtyard...' : 'Join Courtyard'}</span>
              </button>
            )}

            <button
              type="button"
              disabled={joining}
              onClick={handleSoloClick}
              className={[
                'flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors disabled:opacity-60',
                supabaseAvailable
                  ? 'border border-[#EAE4D3]/20 bg-[#1E251C] text-[#EAE4D3] hover:bg-[#273025]'
                  : 'bg-[#A5CF8E] font-semibold text-[#151A14] hover:bg-[#B8DCA4]'
              ].join(' ')}
            >
              <span>Practice Solo</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
