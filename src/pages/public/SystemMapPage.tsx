import React, { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, MagnifyingGlass, Pause, Play, X } from '@phosphor-icons/react'
import { HeaderBar } from '../../components/layout/HeaderBar'
import { LazyNavigationMenu } from '../../components/layout/LazyNavigationMenu'
import { PUBLIC_PAGE_SHELL } from '../../components/public/publicStyles'
import { EDGES, GROUPS, NODE, NODES, type GroupId } from './systemMapData'
import './SystemMapPage.css'

type Step = [id: string, caption: string]
const JOURNEYS: { name: string; steps: Step[] }[] = [
  {
    name: 'A player is sold',
    steps: [
      ['adminauction', 'The auctioneer confirms the sale in the Auction Room.'],
      ['dauction', 'The auction module sends it to Supabase.'],
      ['sbrpc', 'One database function handles the whole sale.'],
      ['sbdb', 'The player, the purse and the history are saved.'],
      ['sbrealtime', 'Realtime tells the live screens something changed.'],
      ['pboard', 'The hall projector shows SOLD.'],
      ['ownerpanel', 'The owner sees the new purse and squad.'],
      ['results', 'The public results page picks it up on its next check.']
    ]
  },
  {
    name: 'An athlete registers',
    steps: [
      ['register', 'A player fills in the form.'],
      ['media', 'The photo is compressed on their phone.'],
      ['dplayers', 'The player module submits the entry.'],
      ['sbrpc', 'The database checks for bots and rate limits.'],
      ['sbdb', 'The entry waits as pending.'],
      ['adminathletes', 'An admin reviews and approves it.'],
      ['rosters', 'The athlete appears on the roster.']
    ]
  },
  {
    name: 'A reel team signs up',
    steps: [
      ['reels', 'The team lead fills in the reel form.'],
      ['dsite', 'The site module submits it.'],
      ['sbrpc', 'The database validates the entry.'],
      ['sbdb', 'It is saved with a reference code.'],
      ['reels', 'The lead checks status with that code.']
    ]
  },
  {
    name: 'The site ships',
    steps: [
      ['quality', 'Lint and tests check the code.'],
      ['buildscript', 'Vite builds the site.'],
      ['vercel', 'Vercel hosts the new version.'],
      ['app', 'The app shell loads in the browser.'],
      ['home', 'The home page is on your phone.']
    ]
  }
]

const wrap = (s: string) =>
  s.split(' ').reduce<string[]>((lines, word) => {
    const last = lines[lines.length - 1]
    if (last && (last + ' ' + word).length <= 14) lines[lines.length - 1] = last + ' ' + word
    else lines.push(word)
    return lines
  }, [])

interface DotProps {
  x: number
  y: number
  r: number
  label: string
  state?: 'on' | 'seen' | 'off'
  onPick: () => void
}

const Dot: React.FC<DotProps> = ({ x, y, r, label, state = 'seen', onPick }) => (
  <g
    className={`sm-dot is-${state}`}
    style={{ transform: `translate(${x}px, ${y}px)` }}
    role="button"
    tabIndex={0}
    aria-label={label}
    onClick={onPick}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        onPick()
      }
    }}
  >
    <circle r={Math.max(22, r + 8)} fill="transparent" />
    {state === 'on' && <circle className="sm-halo" r={r + 9} />}
    <circle className="sm-core" r={r} />
    {wrap(label).map((line, i) => (
      <text key={line + i} y={r + 16 + i * 13} textAnchor="middle">
        {line}
      </text>
    ))}
  </g>
)

export const SystemMapPage: React.FC = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [params, setParams] = useSearchParams()
  const picked = NODE[params.get('node') ?? ''] ?? null
  const [mode, setMode] = useState<'journey' | 'explore'>(picked ? 'explore' : 'journey')
  const [journey, setJourney] = useState(0)
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [group, setGroup] = useState<GroupId | null>(picked?.g ?? null)
  const [query, setQuery] = useState<string | null>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [{ w, h }, setSize] = useState({ w: 360, h: 480 })
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    const ro = new ResizeObserver(([e]) =>
      setSize({ w: e.contentRect.width, h: e.contentRect.height })
    )
    if (stage.current) ro.observe(stage.current)
    return () => {
      meta.remove()
      ro.disconnect()
    }
  }, [])

  const steps = JOURNEYS[journey].steps
  const last = steps.length - 1

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      if (document.hidden) return
      setStep((s) => Math.min(last, s + 1))
    }, 2600)
    return () => window.clearInterval(timer)
  }, [playing, last])

  useEffect(() => {
    if (step === last) setPlaying(false)
  }, [step, last])

  const pick = (id: string | null) => {
    setParams(id ? { node: id } : {}, { replace: true })
    if (!id) return
    setMode('explore')
    setGroup(NODE[id].g)
    setQuery(null)
    setPlaying(false)
  }

  // Journey stations snake down on tall screens and across on wide ones
  const tall = h > w
  const points = steps.map((_, i) => {
    const t = (i + 0.4) / steps.length
    const side = i % 2 ? 0.72 : 0.28
    return tall ? { x: w * side, y: h * t } : { x: w * (t + 0.01), y: h * side }
  })
  // A module visited twice keeps its first position
  const at = steps.map(([id], i) => points[steps.findIndex((s) => s[0] === id)] ?? points[i])
  const curve = (i: number) => {
    const a = at[i - 1]
    const b = at[i]
    return tall
      ? `M${a.x} ${a.y} C${a.x} ${(a.y + b.y) / 2} ${b.x} ${(a.y + b.y) / 2} ${b.x} ${b.y}`
      : `M${a.x} ${a.y} C${(a.x + b.x) / 2} ${a.y} ${(a.x + b.x) / 2} ${b.y} ${b.x} ${b.y}`
  }

  const ring = (i: number, n: number) => {
    const angle = (i / n) * Math.PI * 2 - Math.PI / 2
    return { x: w / 2 + Math.cos(angle) * w * 0.36, y: h / 2 - 16 + Math.sin(angle) * h * 0.38 }
  }
  const outer = GROUPS.filter((g) => g.id !== 'supabase')
  const members = NODES.filter((n) => n.g === group)
  const links = picked ? EDGES.filter((e) => e.from === picked.id || e.to === picked.id) : []
  const matches = query
    ? NODES.filter((n) => `${n.label} ${n.file}`.toLowerCase().includes(query.toLowerCase())).slice(0, 6)
    : []

  return (
    <div className={`${PUBLIC_PAGE_SHELL} system-map-page`}>
      <HeaderBar onOpenMenu={() => setIsMenuOpen(true)} />
      <LazyNavigationMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />

      <main className="sm-screen">
        <div className="sm-bar">
          <h1 className="font-syne font-semibold text-xl mr-auto">System Map</h1>
          {(['journey', 'explore'] as const).map((m) => (
            <button
              key={m}
              type="button"
              className="sm-chip"
              aria-pressed={mode === m}
              onClick={() => {
                setMode(m)
                setPlaying(false)
                pick(null)
              }}
            >
              {m === 'journey' ? 'Journeys' : 'Explore'}
            </button>
          ))}
          <button
            type="button"
            className="sm-chip"
            aria-label="Search modules"
            onClick={() => setQuery(query === null ? '' : null)}
          >
            <MagnifyingGlass size={16} />
          </button>
        </div>

        {query !== null && (
          <div className="sm-search">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find a module or file"
              aria-label="Find a module or file"
            />
            {matches.map((n) => (
              <button key={n.id} type="button" onClick={() => pick(n.id)}>
                {n.label}
              </button>
            ))}
          </div>
        )}

        {mode === 'journey' && (
          <div className="sm-rail">
            {JOURNEYS.map((j, i) => (
              <button
                key={j.name}
                type="button"
                className="sm-chip"
                aria-pressed={journey === i}
                onClick={() => {
                  setJourney(i)
                  setStep(0)
                  setPlaying(false)
                }}
              >
                {j.name}
              </button>
            ))}
          </div>
        )}

        <div ref={stage} className="sm-stage">
          <svg width={w} height={h} aria-label="Fieldr system map">
            {mode === 'journey' ? (
              <>
                {steps.slice(1).map((_, i) => (
                  <path key={i} d={curve(i + 1)} className={`sm-wire ${i < step ? 'is-lit' : ''}`} />
                ))}
                {step > 0 && !still && (
                  <circle key={`${journey}-${step}`} r={5} className="sm-pulse">
                    <animateMotion dur="0.8s" fill="freeze" path={curve(step)} begin="indefinite" ref={(el: SVGAnimationElement | null) => el?.beginElement()} />
                  </circle>
                )}
                {steps.map(([id], i) =>
                  steps.findIndex((s) => s[0] === id) !== i ? null : (
                    <Dot
                      key={`${journey}-${id}`}
                      {...at[i]}
                      r={9}
                      label={NODE[id].label}
                      state={steps[step][0] === id ? 'on' : i < step ? 'seen' : 'off'}
                      onPick={() => {
                        setStep(i)
                        setPlaying(false)
                      }}
                    />
                  )
                )}
              </>
            ) : group ? (
              <>
                {members.map((n, i) => (
                  <path
                    key={n.id}
                    d={`M${w / 2} ${h / 2 - 16}L${ring(i, members.length).x} ${ring(i, members.length).y}`}
                    className={`sm-wire ${picked?.id === n.id ? 'is-lit' : ''}`}
                  />
                ))}
                <text x={w / 2} y={h / 2 - 12} textAnchor="middle" className="sm-title">
                  {GROUPS.find((g) => g.id === group)?.label}
                </text>
                {members.map((n, i) => (
                  <Dot
                    key={n.id}
                    {...ring(i, members.length)}
                    r={10}
                    label={n.label}
                    state={picked?.id === n.id ? 'on' : 'seen'}
                    onPick={() => pick(n.id)}
                  />
                ))}
              </>
            ) : (
              <>
                {outer.map((g, i) => (
                  <path
                    key={g.id}
                    d={`M${w / 2} ${h / 2 - 16}L${ring(i, outer.length).x} ${ring(i, outer.length).y}`}
                    className="sm-wire"
                  />
                ))}
                {outer.map((g, i) => (
                  <Dot
                    key={g.id}
                    {...ring(i, outer.length)}
                    r={8 + NODES.filter((n) => n.g === g.id).length}
                    label={g.label}
                    onPick={() => setGroup(g.id)}
                  />
                ))}
                <Dot x={w / 2} y={h / 2 - 16} r={30} label="Supabase" state="on" onPick={() => setGroup('supabase')} />
              </>
            )}
          </svg>
          {mode === 'explore' && group && (
            <button
              type="button"
              className="sm-chip sm-back"
              onClick={() => {
                setGroup(null)
                pick(null)
              }}
            >
              <ArrowLeft size={14} /> All clusters
            </button>
          )}
        </div>

        {mode === 'journey' ? (
          <div className="sm-caption">
            <p aria-live="polite">{steps[step][1]}</p>
            <div className="flex items-center gap-2">
              <button type="button" className="sm-chip" aria-label="Previous step" disabled={step === 0} onClick={() => { setStep(step - 1); setPlaying(false) }}>
                <ArrowLeft size={16} />
              </button>
              <button
                type="button"
                className="sm-chip sm-play"
                onClick={() => {
                  if (step === last) setStep(0)
                  setPlaying(!playing)
                }}
              >
                {playing ? <Pause size={16} weight="fill" /> : <Play size={16} weight="fill" />}
                {playing ? 'Pause' : step === last ? 'Replay' : 'Play'}
              </button>
              <button type="button" className="sm-chip" aria-label="Next step" disabled={step === last} onClick={() => { setStep(step + 1); setPlaying(false) }}>
                <ArrowRight size={16} />
              </button>
              <span className="ml-auto font-mono text-xs text-muted">
                {step + 1} / {steps.length}
              </span>
            </div>
          </div>
        ) : picked ? (
          <div className="sm-caption sm-card">
            <div className="flex items-start gap-3">
              <h2 className="font-syne font-semibold mr-auto">{picked.label}</h2>
              <button type="button" className="sm-chip" aria-label="Close details" onClick={() => pick(null)}>
                <X size={16} />
              </button>
            </div>
            <p className="text-muted">{picked.description}</p>
            <p className="font-mono text-xs text-muted break-all">{picked.file}</p>
            <div className="flex flex-wrap gap-2">
              {links.map((e, i) => {
                const out = e.from === picked.id
                const other = NODE[out ? e.to : e.from]
                return (
                  <button key={i} type="button" className="sm-chip" title={e.label} onClick={() => pick(other.id)}>
                    {out ? <ArrowRight size={12} /> : <ArrowLeft size={12} />} {other.label}
                  </button>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="sm-caption">
            <p>{group ? 'Tap a module to see what it does.' : 'Tap a cluster to fly into it.'}</p>
          </div>
        )}
      </main>
    </div>
  )
}
