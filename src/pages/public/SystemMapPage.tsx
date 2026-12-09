import React, { useEffect, useMemo, useRef, useState } from 'react'
import './SystemMapPage.css'

const CANVAS_W = 1360
const CANVAS_H = 1080

type GroupId = 'shared' | 'live' | 'public' | 'admin' | 'data'
type NodeKind = 'actor' | 'db'
type Side = 't' | 'b' | 'l' | 'r'

interface MapGroup {
  id: GroupId
  label: string
  code: string
  x: number
  y: number
  w: number
  h: number
}

interface MapNode {
  id: string
  label: string
  file: string
  g: GroupId | null
  x: number
  y: number
  w: number
  h: number
  kind?: NodeKind
}

interface ComputedEdge {
  i: number
  f: string
  t: string
  label: string
  dash: boolean
  a: MapNode
  b: MapNode
  d: string
  mx: number
  my: number
  labelWidth: number
}

const GROUPS: readonly MapGroup[] = [
  { id: 'shared', label: 'Shared Platform', code: '01', x: 20, y: 120, w: 1320, h: 150 },
  { id: 'live', label: 'Live Broadcast', code: '02', x: 20, y: 340, w: 420, h: 360 },
  { id: 'public', label: 'Public Surfaces', code: '03', x: 460, y: 340, w: 440, h: 360 },
  { id: 'admin', label: 'Admin Console', code: '04', x: 920, y: 340, w: 420, h: 360 },
  { id: 'data', label: 'Data Layer', code: '05', x: 20, y: 780, w: 1320, h: 280 }
]

const makeNode = (
  id: string,
  label: string,
  file: string,
  g: GroupId | null,
  x: number,
  y: number,
  w = 190,
  kind?: NodeKind
): MapNode => ({ id, label, file, g, x, y, w, h: 56, kind })

const NODES: readonly MapNode[] = [
  makeNode('spectator', 'Spectator', 'Person', null, 255, 24, 190, 'actor'),
  makeNode('participant', 'Participant', 'Person', null, 690, 24, 190, 'actor'),
  makeNode('adminuser', 'Admin User', 'Person', null, 1140, 24, 180, 'actor'),

  makeNode('theme', 'Theme & Toast Contexts', 'theme.tsx', 'shared', 40, 170),
  makeNode('app', 'App Shell & Routing', 'App.tsx', 'shared', 255, 170),
  makeNode('auth', 'Auth Context', 'AuthContext.tsx', 'shared', 470, 170),
  makeNode('img', 'Image Compression', '', 'shared', 685, 170),
  makeNode('cache', 'Caching, Polling, Prefetch', 'queryCache.ts', 'shared', 900, 170),
  makeNode('share', 'Share Card Generators', '', 'shared', 1115, 170, 205),

  makeNode('pctl', 'Projector Control', '', 'live', 140, 395, 180),
  makeNode('pboard', 'Projector Board', 'ProjectorPage.tsx', 'live', 140, 505, 180),
  makeNode('engine', 'Live Auction Engine', 'AdminAuction.tsx', 'live', 40, 615, 180),
  makeNode('scenes', 'Projector Scenes', 'CreditsScene.tsx', 'live', 240, 615, 180),

  makeNode('home', 'Home Overview', 'HomePage.tsx', 'public', 480, 395),
  makeNode('register', 'Athlete Registration', 'RegisterPage.tsx', 'public', 690, 395),
  makeNode('reel', 'Reel Status', 'ReelStatusPage.tsx', 'public', 480, 505),
  makeNode('results', 'Live Results', 'ResultsPage.tsx', 'public', 690, 505),
  makeNode('roster', 'Roster & Team Detail', '', 'public', 585, 615),

  makeNode('review', 'Registrations Review', '', 'admin', 940, 395, 180),
  makeNode('setup', 'Admin Setup Console', 'AdminSetup.tsx', 'admin', 1140, 395, 180),
  makeNode('sync', 'Admin Realtime Sync', '', 'admin', 1040, 505, 180),
  makeNode('backup', 'Season Backup & Restore', 'seasonBackup.ts', 'admin', 1140, 615, 180),

  makeNode('site', 'Site Content Data', 'site.ts', 'data', 180, 830, 180),
  makeNode('auction', 'Auction Data', 'auction.ts', 'data', 420, 830, 180),
  makeNode('players', 'Players & Athletes Data', 'players.ts', 'data', 660, 830, 180),
  makeNode('seasons', 'Seasons & Teams Data', 'seasons.ts', 'data', 1000, 830, 190),
  makeNode('client', 'Supabase Client', 'client.ts', 'data', 420, 970, 180),
  makeNode('db', 'Supabase Database', 'Postgres', 'data', 660, 970, 180, 'db')
]

// [from, to, label, dashed]
const RAW_EDGES: ReadonlyArray<readonly [string, string, string, boolean?]> = [
  ['spectator', 'app', 'opens app', true],
  ['participant', 'register', 'submits registration', true],
  ['adminuser', 'setup', 'operates console', true],
  ['app', 'auth', 'provides auth'],
  ['app', 'pboard', 'renders routes'],
  ['app', 'home', 'renders routes'],
  ['auth', 'client', 'authenticates via'],
  ['pctl', 'img', 'compresses images'],
  ['register', 'img', 'compresses photos'],
  ['register', 'cache', 'uses cache'],
  ['cache', 'register', 'prefetches routes'],
  ['results', 'share', 'generates cards', true],
  ['roster', 'share', 'generates cards', true],
  ['pctl', 'pboard', 'drives stage', true],
  ['pctl', 'site', 'loads site'],
  ['pboard', 'scenes', 'renders scenes'],
  ['pboard', 'auction', 'loads auction'],
  ['pboard', 'players', 'loads players'],
  ['pboard', 'seasons', 'loads seasons'],
  ['engine', 'auction', 'mutates auction', true],
  ['roster', 'players', 'loads players'],
  ['roster', 'seasons', 'loads seasons'],
  ['review', 'sync', 'subscribes via'],
  ['setup', 'sync', 'subscribes via'],
  ['sync', 'client', 'syncs via'],
  ['backup', 'seasons', 'exports season', true],
  ['site', 'client', 'queries via'],
  ['players', 'client', 'queries via'],
  ['players', 'seasons', 'reads seasons'],
  ['client', 'db', 'queries']
]

const NODES_BY_ID: Record<string, MapNode> = Object.fromEntries(NODES.map((n) => [n.id, n]))

const cx = (n: MapNode) => n.x + n.w / 2
const cy = (n: MapNode) => n.y + n.h / 2
const bez = (p0: number, p1: number, p2: number, p3: number, t: number) => {
  const u = 1 - t
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3
}

function buildComputedEdges(): ComputedEdge[] {
  interface DraftEdge {
    i: number
    f: string
    t: string
    label: string
    dash: boolean
    a: MapNode
    b: MapNode
    sa: Side
    sb: Side
    apt: [number, number]
    bpt: [number, number]
  }

  const ports: Record<string, Array<{ e: DraftEdge; end: 'a' | 'b'; other: MapNode }>> = {}

  const drafts: DraftEdge[] = RAW_EDGES.map(([f, t, label, dash], i) => {
    const a = NODES_BY_ID[f]
    const b = NODES_BY_ID[t]
    const dy = cy(b) - cy(a)
    let sa: Side
    let sb: Side
    if (Math.abs(dy) < 70) {
      sa = cx(b) > cx(a) ? 'r' : 'l'
      sb = sa === 'r' ? 'l' : 'r'
    } else if (dy > 0) {
      sa = 'b'
      sb = 't'
    } else {
      sa = 't'
      sb = 'b'
    }
    const e: DraftEdge = {
      i,
      f,
      t,
      label,
      dash: Boolean(dash),
      a,
      b,
      sa,
      sb,
      apt: [0, 0],
      bpt: [0, 0]
    }
    const aKey = f + sa
    const bKey = t + sb
    if (!ports[aKey]) ports[aKey] = []
    if (!ports[bKey]) ports[bKey] = []
    ports[aKey].push({ e, end: 'a', other: b })
    ports[bKey].push({ e, end: 'b', other: a })
    return e
  })

  Object.entries(ports).forEach(([key, list]) => {
    const side = key.slice(-1) as Side
    const horiz = side === 't' || side === 'b'
    list.sort((p, q) => (horiz ? cx(p.other) - cx(q.other) : cy(p.other) - cy(q.other)))
    list.forEach((p, j) => {
      const n = p.end === 'a' ? p.e.a : p.e.b
      const fr = (j + 1) / (list.length + 1)
      let x: number
      let y: number
      if (side === 't') {
        x = n.x + n.w * fr
        y = n.y
      } else if (side === 'b') {
        x = n.x + n.w * fr
        y = n.y + n.h
      } else if (side === 'l') {
        x = n.x
        y = n.y + n.h * fr
      } else {
        x = n.x + n.w
        y = n.y + n.h * fr
      }
      if (p.end === 'a') {
        p.e.apt = [x, y]
      } else {
        p.e.bpt = [x, y]
      }
    })
  })

  return drafts.map((e) => {
    const [x1, y1] = e.apt
    const [x2, y2] = e.bpt
    let c1: [number, number]
    let c2: [number, number]
    if (e.sa === 'b' || e.sa === 't') {
      const k = Math.max(36, Math.abs(y2 - y1) * 0.5) * (e.sa === 'b' ? 1 : -1)
      c1 = [x1, y1 + k]
      c2 = [x2, y2 - k]
    } else {
      const k = Math.max(30, Math.abs(x2 - x1) * 0.4) * (e.sa === 'r' ? 1 : -1)
      c1 = [x1 + k, y1]
      c2 = [x2 - k, y2]
    }
    const mx = bez(x1, c1[0], c2[0], x2, 0.5)
    const my = bez(y1, c1[1], c2[1], y2, 0.5)
    return {
      i: e.i,
      f: e.f,
      t: e.t,
      label: e.label,
      dash: e.dash,
      a: e.a,
      b: e.b,
      d: `M${x1} ${y1} C${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${x2} ${y2}`,
      mx,
      my,
      labelWidth: e.label.length * 6.6 + 14
    }
  })
}

const COMPUTED_EDGES = buildComputedEdges()

const INDEX_GROUPS: ReadonlyArray<{ id: GroupId | null; label: string; rows: ComputedEdge[] }> = [
  { id: null, label: 'People' },
  ...GROUPS.map((g) => ({ id: g.id as GroupId | null, label: g.label }))
]
  .map((g) => ({
    ...g,
    rows: COMPUTED_EDGES.filter((e) => (e.a.g ?? null) === g.id)
  }))
  .filter((g) => g.rows.length > 0)

function getGroupName(id: GroupId | null): string {
  const found = GROUPS.find((g) => g.id === id)
  return found ? found.label : 'People'
}

export const SystemMapPage: React.FC = () => {
  const stageRef = useRef<HTMLDivElement>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [scale, setScale] = useState<number>(1)

  // Keep /system-map out of search indexes while mounted
  useEffect(() => {
    if (typeof document === 'undefined') return
    const existing = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')
    if (existing) {
      const previous = existing.getAttribute('content')
      existing.setAttribute('content', 'noindex, nofollow')
      return () => {
        if (previous === null) {
          existing.removeAttribute('content')
        } else {
          existing.setAttribute('content', previous)
        }
      }
    }
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    return () => {
      meta.remove()
    }
  }, [])

  // Scale the 1360x1080 canvas to fit stage width, down to 0.55 (scroll horizontally below that)
  useEffect(() => {
    if (typeof window === 'undefined') return
    const fit = () => {
      const stage = stageRef.current
      if (!stage) return
      const next = Math.max(0.55, Math.min(1, (stage.clientWidth - 2) / CANVAS_W))
      setScale(next)
    }
    fit()
    window.addEventListener('resize', fit, { passive: true })
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null
    if (stageRef.current) ro?.observe(stageRef.current)
    return () => {
      window.removeEventListener('resize', fit)
      ro?.disconnect()
    }
  }, [])

  const { relatedIds, outgoingEdges, incomingEdges } = useMemo(() => {
    if (!selectedId) {
      return {
        relatedIds: new Set<string>(),
        outgoingEdges: [] as ComputedEdge[],
        incomingEdges: [] as ComputedEdge[]
      }
    }
    const rel = new Set<string>()
    const out: ComputedEdge[] = []
    const inn: ComputedEdge[] = []
    for (const e of COMPUTED_EDGES) {
      if (e.f === selectedId) {
        out.push(e)
        rel.add(e.f)
        rel.add(e.t)
      }
      if (e.t === selectedId) {
        inn.push(e)
        rel.add(e.f)
        rel.add(e.t)
      }
    }
    return { relatedIds: rel, outgoingEdges: out, incomingEdges: inn }
  }, [selectedId])

  const selectedNode = selectedId ? NODES_BY_ID[selectedId] : null

  return (
    <div className="system-map">
      <div className="sm-wrap">
        <header className="sm-intro">
          <div className="sm-eyebrow">Architecture &middot; smith-png/fieldr</div>
          <h1>System Map</h1>
          <div className="sm-legend">
            <span>
              <svg width="34" height="8" aria-hidden="true">
                <line x1="0" y1="4" x2="34" y2="4" stroke="#9aa097" strokeWidth="1.4" />
              </svg>
              Reads or uses
            </span>
            <span>
              <svg width="34" height="8" aria-hidden="true">
                <line
                  x1="0"
                  y1="4"
                  x2="34"
                  y2="4"
                  stroke="#9aa097"
                  strokeWidth="1.4"
                  strokeDasharray="4 4"
                />
              </svg>
              User action or write
            </span>
            <span>
              <svg width="14" height="14" aria-hidden="true">
                <rect
                  x="1"
                  y="1"
                  width="12"
                  height="12"
                  rx="6"
                  fill="rgba(4,117,84,.25)"
                  stroke="#047554"
                />
              </svg>
              Person
            </span>
          </div>
        </header>

        <section className="sm-inspector" aria-live="polite">
          {!selectedNode ? (
            <span className="sm-hint">
              Nothing selected. Tap a block in the map to see its connections.
            </span>
          ) : (
            <>
              <div className="sm-col sm-main">
                <div className="sm-eyebrow">{getGroupName(selectedNode.g)}</div>
                <h3>{selectedNode.label}</h3>
                {selectedNode.file && selectedNode.kind !== 'actor' && (
                  <div className="sm-file">{selectedNode.file}</div>
                )}
              </div>
              <div className="sm-col">
                <div className="sm-eyebrow">Uses</div>
                <ul>
                  {outgoingEdges.length > 0 ? (
                    outgoingEdges.map((e) => (
                      <li key={e.i}>
                        <i>{e.label}</i>
                        <b>{NODES_BY_ID[e.t].label}</b>
                      </li>
                    ))
                  ) : (
                    <li className="sm-hint">None</li>
                  )}
                </ul>
              </div>
              <div className="sm-col">
                <div className="sm-eyebrow">Used by</div>
                <ul>
                  {incomingEdges.length > 0 ? (
                    incomingEdges.map((e) => (
                      <li key={e.i}>
                        <i>{e.label}</i>
                        <b>{NODES_BY_ID[e.f].label}</b>
                      </li>
                    ))
                  ) : (
                    <li className="sm-hint">None</li>
                  )}
                </ul>
              </div>
              <button
                className="sm-clear"
                type="button"
                onClick={() => setSelectedId(null)}
              >
                Clear
              </button>
            </>
          )}
        </section>

        <div
          className="sm-stage"
          ref={stageRef}
          style={{ height: `${CANVAS_H * scale + 2}px` }}
          onClick={() => setSelectedId(null)}
        >
          <div
            className={`sm-canvas${selectedId ? ' sm-focus' : ''}`}
            style={{
              transform: `scale(${scale})`,
              marginRight: `${CANVAS_W * scale - CANVAS_W}px`,
              marginBottom: `${CANVAS_H * scale - CANVAS_H}px`
            }}
          >
            {GROUPS.map((g) => (
              <div
                key={g.id}
                className="sm-group"
                style={{ left: `${g.x}px`, top: `${g.y}px`, width: `${g.w}px`, height: `${g.h}px` }}
              >
                <div className="sm-gl">
                  <em>{g.code}</em>
                  {g.label}
                </div>
              </div>
            ))}

            <svg
              className="sm-edges"
              viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
              aria-hidden="true"
            >
              <defs>
                <marker
                  id="sm-ah"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M0 1 L9 5 L0 9z" fill="#3a3e3a" />
                </marker>
                <marker
                  id="sm-ah-on"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M0 1 L9 5 L0 9z" fill="#2fbf8a" />
                </marker>
              </defs>
              {COMPUTED_EDGES.map((e) => {
                const isOn = Boolean(selectedId && (e.f === selectedId || e.t === selectedId))
                return (
                  <path
                    key={e.i}
                    d={e.d}
                    className={`sm-edge${e.dash ? ' sm-dash' : ''}${isOn ? ' sm-on' : ''}`}
                    markerEnd={isOn ? 'url(#sm-ah-on)' : 'url(#sm-ah)'}
                  />
                )
              })}
            </svg>

            {NODES.map((n) => {
              const isSelected = selectedId === n.id
              const isRelated = relatedIds.has(n.id)
              const kindClass = n.kind ? ` sm-${n.kind}` : ''
              const stateClass = `${isRelated ? ' sm-rel' : ''}${isSelected ? ' sm-sel' : ''}`
              return (
                <button
                  key={n.id}
                  type="button"
                  aria-pressed={isSelected}
                  className={`sm-node${kindClass}${stateClass}`}
                  style={{
                    left: `${n.x}px`,
                    top: `${n.y}px`,
                    width: `${n.w}px`,
                    height: `${n.h}px`
                  }}
                  onClick={(ev) => {
                    ev.stopPropagation()
                    setSelectedId(n.id)
                  }}
                >
                  <span className="sm-n">{n.label}</span>
                  {n.file && <span className="sm-f">{n.file}</span>}
                </button>
              )
            })}

            <svg
              className="sm-edges"
              viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
              aria-hidden="true"
            >
              {COMPUTED_EDGES.map((e) => {
                const isOn = Boolean(selectedId && (e.f === selectedId || e.t === selectedId))
                return (
                  <g key={e.i} className={`sm-elabel${isOn ? ' sm-on' : ''}`}>
                    <rect
                      x={e.mx - e.labelWidth / 2}
                      y={e.my - 10}
                      width={e.labelWidth}
                      height={20}
                      rx={3}
                    />
                    <text x={e.mx} y={e.my + 3.5} textAnchor="middle">
                      {e.label}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>
        </div>

        <section className="sm-index">
          <div className="sm-eyebrow">Index</div>
          <h2>Every connection</h2>
          <div className="sm-idx-grid">
            {INDEX_GROUPS.map((g) => (
              <div key={g.id ?? 'people'} className="sm-idx-card">
                <h4>{g.label}</h4>
                <table>
                  <tbody>
                    {g.rows.map((e) => (
                      <tr key={e.i}>
                        <td>{e.a.label}</td>
                        <td>{e.label} &rarr;</td>
                        <td>{e.b.label}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </section>

        <footer className="sm-footer">
          <span>Fieldr System Map</span>
          <span>Redrawn from gitdiagram.com/smith-png/fieldr</span>
        </footer>
      </div>
    </div>
  )
}
