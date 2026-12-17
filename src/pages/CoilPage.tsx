import { useCallback, useEffect, useRef, useState } from 'react'
import { EyeSlash, WarningCircle } from '@phosphor-icons/react'
import { CoilHud, type DragIndicator } from '../components/coil/CoilHud'
import { CoilJoinOverlay } from '../components/coil/CoilJoinOverlay'
import {
  cloneSnakesForInterpolation,
  createWorld,
  getLeaderboard,
  interpolateSnakes,
  stepWorld
} from '../lib/coil/engine'
import {
  DIRECT_SNAPSHOT_HZ,
  buildCompactSnapshot,
  buildLeaderboardFromSnapshot,
  extractLocalHudFromSnapshot,
  interpolateAndPredictSnapshot,
  restoreWorldFromSnapshot,
  snapshotToFruitItems,
  syncWorldMembers,
  type CompactWorldSnapshot,
  type TransportMode
} from '../lib/coil/multiplayer'
import {
  CoilNetworkClient,
  type CoilRoomInfo,
  type NetworkConnectionStatus
} from '../lib/coil/network'
import { CoilScene } from '../lib/coil/scene'
import {
  BASE_SPEED,
  BOOST_SPEED,
  FIXED_DT,
  INITIAL_SNAKE_LENGTH,
  type CoilWorldState,
  type FruitItem,
  type LeaderboardEntry,
  type PlayerInput,
  type SnakeRenderPose,
  type SnakeState
} from '../lib/coil/types'
import { supabase } from '../lib/data/client'

type PageMode = 'join' | 'multiplayer' | 'solo'

interface HudSnapshot {
  leaderboard: LeaderboardEntry[]
  poses: SnakeRenderPose[]
  fruits: FruitItem[]
  localLength: number
  localAlive: boolean
  localShielded: boolean
  respawnTimer: number
  deathReason: string | null
  boosting: boolean
}

function buildWorldHudSnapshot(
  world: CoilWorldState,
  poses: SnakeRenderPose[]
): HudSnapshot {
  const local = world.snakes.find((s) => s.id === world.localPlayerId)
  return {
    leaderboard: getLeaderboard(world),
    poses,
    fruits: world.fruits.slice(),
    localLength: local ? local.length : INITIAL_SNAKE_LENGTH,
    localAlive: local ? local.alive : false,
    localShielded: local ? local.spawnShieldTimer > 0 : false,
    respawnTimer: local ? local.respawnTimer : 0,
    deathReason: local ? local.deathReason : null,
    boosting: local ? local.boosting : false
  }
}

function buildEmptyHudSnapshot(fruits: FruitItem[]): HudSnapshot {
  return {
    leaderboard: [],
    poses: [],
    fruits,
    localLength: INITIAL_SNAKE_LENGTH,
    localAlive: true,
    localShielded: false,
    respawnTimer: 0,
    deathReason: null,
    boosting: false
  }
}

export default function CoilPage() {
  const stageRef = useRef<HTMLDivElement>(null)
  const [webglError, setWebglError] = useState<string | null>(null)
  const [contextLost, setContextLost] = useState(false)
  const [dragIndicator, setDragIndicator] = useState<DragIndicator | null>(null)

  const [mode, setMode] = useState<PageMode>('join')
  const modeRef = useRef<PageMode>('join')
  const [joining, setJoining] = useState(false)
  const [joinError, setJoinError] = useState<string | null>(null)
  const [lastUsername, setLastUsername] = useState('')
  const [netStatus, setNetStatus] = useState<NetworkConnectionStatus>('idle')
  const [connectionBadge, setConnectionBadge] = useState<TransportMode | null>(null)
  const [roomPlayerCount, setRoomPlayerCount] = useState(1)

  const previewWorldRef = useRef<CoilWorldState | null>(null)
  const soloWorldRef = useRef<CoilWorldState | null>(null)
  const soloPrevSnakesRef = useRef<SnakeState[]>([])

  const networkRef = useRef<CoilNetworkClient | null>(null)
  const roomInfoRef = useRef<CoilRoomInfo | null>(null)
  const wasHostRef = useRef(false)
  const hostWorldRef = useRef<CoilWorldState | null>(null)
  const hostPrevSnakesRef = useRef<SnakeState[]>([])
  const remoteInputsRef = useRef<Map<string, PlayerInput>>(new Map())

  const lastSnapshotRef = useRef<CompactWorldSnapshot | null>(null)
  const prevSnapRef = useRef<CompactWorldSnapshot | null>(null)
  const currSnapRef = useRef<CompactWorldSnapshot | null>(null)
  const prevSnapAtRef = useRef(0)
  const currSnapAtRef = useRef(0)
  const remoteFruitsCacheRef = useRef<{ tick: number; items: FruitItem[] }>({
    tick: -1,
    items: []
  })

  if (!previewWorldRef.current) {
    previewWorldRef.current = createWorld({ playerName: 'Guest', botCount: 0 })
  }

  const [hud, setHud] = useState<HudSnapshot>(() =>
    buildEmptyHudSnapshot(previewWorldRef.current?.fruits ?? [])
  )

  const dragAngleRef = useRef<number | null>(null)
  const activePointerIdRef = useRef<number | null>(null)
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null)
  const keysPressedRef = useRef<Set<string>>(new Set())
  const boostButtonRef = useRef(false)
  const spaceBoostRef = useRef(false)

  const resetInputs = useCallback(() => {
    keysPressedRef.current.clear()
    spaceBoostRef.current = false
    boostButtonRef.current = false
    dragAngleRef.current = null
    activePointerIdRef.current = null
    dragOriginRef.current = null
    setDragIndicator(null)
  }, [])

  const leaveToLobby = useCallback(() => {
    if (networkRef.current) {
      networkRef.current.dispose()
      networkRef.current = null
    }
    modeRef.current = 'join'
    setMode('join')
    setJoining(false)
    setNetStatus('idle')
    setConnectionBadge(null)
    setRoomPlayerCount(1)
    roomInfoRef.current = null
    wasHostRef.current = false
    hostWorldRef.current = null
    hostPrevSnakesRef.current = []
    soloWorldRef.current = null
    soloPrevSnakesRef.current = []
    remoteInputsRef.current.clear()
    lastSnapshotRef.current = null
    prevSnapRef.current = null
    currSnapRef.current = null
    resetInputs()
  }, [resetInputs])

  const startSolo = useCallback(
    (username: string) => {
      if (networkRef.current) {
        networkRef.current.dispose()
        networkRef.current = null
      }
      setLastUsername(username === 'You' ? '' : username)
      setJoinError(null)
      setJoining(false)
      setConnectionBadge(null)
      resetInputs()

      const world = createWorld({ playerName: username })
      soloWorldRef.current = world
      soloPrevSnakesRef.current = cloneSnakesForInterpolation(world.snakes)
      modeRef.current = 'solo'
      setMode('solo')
      setHud(
        buildWorldHudSnapshot(
          world,
          interpolateSnakes(world.snakes, world.snakes, 1)
        )
      )
    },
    [resetInputs]
  )

  const joinMultiplayer = useCallback(
    (username: string) => {
      if (networkRef.current) {
        networkRef.current.dispose()
        networkRef.current = null
      }

      setLastUsername(username)
      setJoinError(null)
      setJoining(true)
      resetInputs()

      roomInfoRef.current = null
      wasHostRef.current = false
      hostWorldRef.current = null
      hostPrevSnakesRef.current = []
      remoteInputsRef.current.clear()
      lastSnapshotRef.current = null
      prevSnapRef.current = null
      currSnapRef.current = null
      prevSnapAtRef.current = 0
      currSnapAtRef.current = 0
      remoteFruitsCacheRef.current = { tick: -1, items: [] }

      const client = new CoilNetworkClient({
        onStatusChange: (status, err) => {
          setNetStatus(status)
          if (status === 'error') {
            client.dispose()
            if (networkRef.current === client) {
              networkRef.current = null
            }
            modeRef.current = 'join'
            setMode('join')
            setJoining(false)
            setJoinError(err ?? 'Could not join the courtyard.')
            setConnectionBadge(null)
          } else if (status === 'joining') {
            setJoining(true)
          } else if (status === 'paused-hidden') {
            wasHostRef.current = false
            hostWorldRef.current = null
            prevSnapRef.current = null
            currSnapRef.current = null
            remoteInputsRef.current.clear()
            resetInputs()
          } else if (status === 'connected') {
            setJoining(false)
            setJoinError(null)
            modeRef.current = 'multiplayer'
            setMode('multiplayer')
          }
        },
        onRoomUpdate: (info) => {
          roomInfoRef.current = info
          setConnectionBadge(info.badge)
          setRoomPlayerCount(info.members.length)

          // Drop stale remote inputs for disconnected peers
          const activeIds = new Set(info.members.map((m) => m.sessionId))
          for (const key of Array.from(remoteInputsRef.current.keys())) {
            if (!activeIds.has(key)) {
              remoteInputsRef.current.delete(key)
            }
          }

          if (info.isHost) {
            if (!wasHostRef.current || !hostWorldRef.current) {
              // Initial host or host failover: restore seamlessly from last snapshot without resetting scores
              const restored = restoreWorldFromSnapshot(
                lastSnapshotRef.current,
                info.members,
                client.sessionId
              )
              hostWorldRef.current = restored
              hostPrevSnakesRef.current = cloneSnakesForInterpolation(restored.snakes)
              lastSnapshotRef.current = buildCompactSnapshot(restored)
              wasHostRef.current = true
            } else {
              syncWorldMembers(
                hostWorldRef.current,
                info.members,
                client.sessionId
              )
              hostPrevSnakesRef.current = cloneSnakesForInterpolation(
                hostWorldRef.current.snakes
              )
            }
          } else {
            wasHostRef.current = false
            hostWorldRef.current = null
          }
        },
        onRemoteInput: (peerId, input) => {
          remoteInputsRef.current.set(peerId, input)
        },
        onSnapshot: (snapshot, receivedAtMs) => {
          if (currSnapRef.current && snapshot.t < currSnapRef.current.t) {
            return
          }
          prevSnapRef.current = currSnapRef.current
          prevSnapAtRef.current = currSnapAtRef.current
          currSnapRef.current = snapshot
          currSnapAtRef.current = receivedAtMs
          lastSnapshotRef.current = snapshot
        }
      })

      networkRef.current = client
      const res = client.join(username)
      if (!res.ok) {
        client.dispose()
        networkRef.current = null
        modeRef.current = 'join'
        setMode('join')
        setJoining(false)
        setJoinError(res.error)
      }
    },
    [resetInputs]
  )

  // Dispose network client on unmount
  useEffect(() => {
    return () => {
      if (networkRef.current) {
        networkRef.current.dispose()
        networkRef.current = null
      }
    }
  }, [])

  // Mark page noindex and prevent mobile overscroll bounce
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    const prevTitle = document.title
    document.title = 'Coil'

    const root = document.documentElement
    const prevOverscroll = root.style.overscrollBehavior
    root.style.overscrollBehavior = 'none'

    return () => {
      meta.remove()
      document.title = prevTitle
      root.style.overscrollBehavior = prevOverscroll
    }
  }, [])

  // Keyboard steering (Arrow keys / WASD) & Space boost (active only while playing)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modeRef.current === 'join') return
      const target = e.target
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement
      ) {
        return
      }

      if (e.code === 'Space') {
        e.preventDefault()
        spaceBoostRef.current = true
        return
      }
      if (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'KeyW' ||
        e.code === 'KeyA' ||
        e.code === 'KeyS' ||
        e.code === 'KeyD'
      ) {
        e.preventDefault()
        keysPressedRef.current.add(e.code)
      }
    }

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceBoostRef.current = false
        return
      }
      keysPressedRef.current.delete(e.code)
    }

    const onBlur = () => {
      resetInputs()
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [resetInputs])

  // Main Three.js scene + 30Hz authoritative/solo simulation + interpolated rendering loop
  useEffect(() => {
    const host = stageRef.current
    if (!host) return

    let scene: CoilScene
    try {
      scene = new CoilScene(host)
    } catch {
      setWebglError(
        '3D graphics (WebGL) could not start in this browser. Enable hardware acceleration and reload.'
      )
      return
    }

    const canvas = scene.getCanvas()
    const onLost = (e: Event) => {
      e.preventDefault()
      setContextLost(true)
    }
    const onRestored = () => {
      setContextLost(false)
    }
    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)

    let accumulator = 0
    let snapshotBroadcastAccum = 0
    let lastTime = performance.now()
    let lastHudSync = 0
    let lastAliveState = true
    let cancelNextFrame: (() => void) | null = null
    let stopped = false

    const snapshotIntervalSec = 1 / DIRECT_SNAPSHOT_HZ

    const computeInput = (): PlayerInput => {
      let targetAngle = dragAngleRef.current
      if (targetAngle === null) {
        const keys = keysPressedRef.current
        let kx = 0
        let kz = 0
        if (keys.has('ArrowLeft') || keys.has('KeyA')) kx -= 1
        if (keys.has('ArrowRight') || keys.has('KeyD')) kx += 1
        if (keys.has('ArrowUp') || keys.has('KeyW')) kz -= 1
        if (keys.has('ArrowDown') || keys.has('KeyS')) kz += 1
        if (kx !== 0 || kz !== 0) {
          targetAngle = Math.atan2(kz, kx)
        }
      }
      return {
        targetAngle,
        turnDelta: 0,
        boosting: spaceBoostRef.current || boostButtonRef.current
      }
    }

    const frame = (now: number) => {
      if (stopped) return
      const rawDt = (now - lastTime) / 1000
      lastTime = now
      const dt = Math.min(0.1, Math.max(0, rawDt))
      const activeMode = modeRef.current

      if (activeMode === 'join') {
        const preview = previewWorldRef.current
        const elapsed = now / 1000
        scene.renderFrame([], 'preview', preview?.fruits ?? [], elapsed, dt)
        cancelNextFrame = scene.scheduleNextFrame(frame)
        return
      }

      if (activeMode === 'solo') {
        const world = soloWorldRef.current
        if (world) {
          accumulator += dt
          let stepped = false
          const input = computeInput()

          while (accumulator >= FIXED_DT) {
            soloPrevSnakesRef.current = cloneSnakesForInterpolation(world.snakes)
            stepWorld(world, input, FIXED_DT)
            accumulator -= FIXED_DT
            stepped = true
          }

          const alpha = accumulator / FIXED_DT
          const poses = interpolateSnakes(
            soloPrevSnakesRef.current,
            world.snakes,
            alpha
          )

          scene.renderFrame(
            poses,
            world.localPlayerId,
            world.fruits,
            world.elapsed + accumulator,
            dt
          )

          const local = world.snakes.find((s) => s.id === world.localPlayerId)
          const localAlive = local ? local.alive : false
          const aliveChanged = localAlive !== lastAliveState
          lastAliveState = localAlive

          if (aliveChanged || (stepped && now - lastHudSync >= 66)) {
            lastHudSync = now
            setHud(buildWorldHudSnapshot(world, poses))
          }
        }

        cancelNextFrame = scene.scheduleNextFrame(frame)
        return
      }

      // Multiplayer mode
      const client = networkRef.current
      const info = roomInfoRef.current
      const input = computeInput()

      if (client && info?.isHost && hostWorldRef.current) {
        const world = hostWorldRef.current
        accumulator += dt
        snapshotBroadcastAccum += dt
        let stepped = false

        while (accumulator >= FIXED_DT) {
          hostPrevSnakesRef.current = cloneSnakesForInterpolation(world.snakes)
          stepWorld(world, input, FIXED_DT, remoteInputsRef.current)
          accumulator -= FIXED_DT
          stepped = true
        }

        if (stepped) {
          lastSnapshotRef.current = buildCompactSnapshot(world)
        }

        if (snapshotBroadcastAccum >= snapshotIntervalSec) {
          snapshotBroadcastAccum %= snapshotIntervalSec
          client.broadcastSnapshot(world, now)
        }

        const alpha = accumulator / FIXED_DT
        const poses = interpolateSnakes(
          hostPrevSnakesRef.current,
          world.snakes,
          alpha
        )

        scene.renderFrame(
          poses,
          client.sessionId,
          world.fruits,
          world.elapsed + accumulator,
          dt
        )

        const local = world.snakes.find((s) => s.id === client.sessionId)
        const localAlive = local ? local.alive : false
        const aliveChanged = localAlive !== lastAliveState
        lastAliveState = localAlive

        if (aliveChanged || (stepped && now - lastHudSync >= 66)) {
          lastHudSync = now
          setHud(buildWorldHudSnapshot(world, poses))
        }
      } else if (client) {
        // Non-host client: send input changes and interpolate/predict latest snapshot
        client.sendLocalInput(input, now)

        const currSnap = currSnapRef.current
        if (currSnap) {
          const poses = interpolateAndPredictSnapshot(
            prevSnapRef.current,
            currSnap,
            prevSnapAtRef.current,
            currSnapAtRef.current,
            now,
            BASE_SPEED,
            BOOST_SPEED
          )

          if (remoteFruitsCacheRef.current.tick !== currSnap.t) {
            remoteFruitsCacheRef.current = {
              tick: currSnap.t,
              items: snapshotToFruitItems(currSnap)
            }
          }
          const fruits = remoteFruitsCacheRef.current.items
          const elapsedSinceSnapSec = Math.max(0, (now - currSnapAtRef.current) / 1000)
          const simElapsed = currSnap.e + elapsedSinceSnapSec

          scene.renderFrame(poses, client.sessionId, fruits, simElapsed, dt)

          const localStats = extractLocalHudFromSnapshot(
            currSnap,
            client.sessionId,
            elapsedSinceSnapSec
          )
          const aliveChanged = localStats.localAlive !== lastAliveState
          lastAliveState = localStats.localAlive

          if (aliveChanged || now - lastHudSync >= 66) {
            lastHudSync = now
            setHud({
              leaderboard: buildLeaderboardFromSnapshot(currSnap, client.sessionId),
              poses,
              fruits,
              ...localStats
            })
          }
        } else {
          const preview = previewWorldRef.current
          scene.renderFrame([], client.sessionId, preview?.fruits ?? [], now / 1000, dt)
        }
      }

      cancelNextFrame = scene.scheduleNextFrame(frame)
    }

    cancelNextFrame = scene.scheduleNextFrame(frame)

    return () => {
      stopped = true
      cancelNextFrame?.()
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      scene.dispose()
    }
  }, [])

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode === 'join' || activePointerIdRef.current !== null) return
    activePointerIdRef.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    dragOriginRef.current = { x: e.clientX, y: e.clientY }
    setDragIndicator({
      originX: e.clientX,
      originY: e.clientY,
      currentX: e.clientX,
      currentY: e.clientY
    })
  }

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !dragOriginRef.current) {
      return
    }
    const dx = e.clientX - dragOriginRef.current.x
    const dy = e.clientY - dragOriginRef.current.y
    if (dx * dx + dy * dy >= 64) {
      dragAngleRef.current = Math.atan2(dy, dx)
    }
    setDragIndicator({
      originX: dragOriginRef.current.x,
      originY: dragOriginRef.current.y,
      currentX: e.clientX,
      currentY: e.clientY
    })
  }

  const clearPointerDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    activePointerIdRef.current = null
    dragOriginRef.current = null
    dragAngleRef.current = null
    setDragIndicator(null)
  }

  const localPlayerId =
    mode === 'multiplayer'
      ? (networkRef.current?.sessionId ?? 'local-player')
      : (soloWorldRef.current?.localPlayerId ?? 'local-player')

  return (
    <div
      className="fixed inset-0 z-[100] overflow-hidden bg-[#D9CCB3] font-sans select-none"
      style={{ overscrollBehavior: 'none' }}
    >
      {/* 3D Courtyard Canvas Stage */}
      <div
        ref={stageRef}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={clearPointerDrag}
        onPointerCancel={clearPointerDrag}
        className="absolute inset-0 touch-none"
      />

      {/* Join Screen Overlay */}
      {!webglError && mode === 'join' && (
        <CoilJoinOverlay
          supabaseAvailable={supabase !== null}
          joining={joining}
          errorMessage={joinError}
          initialUsername={lastUsername}
          onJoinMultiplayer={joinMultiplayer}
          onPlaySolo={startSolo}
        />
      )}

      {/* HUD Overlay */}
      {!webglError && mode !== 'join' && (
        <CoilHud
          leaderboard={hud.leaderboard}
          poses={hud.poses}
          fruits={hud.fruits}
          localPlayerId={localPlayerId}
          localLength={hud.localLength}
          localAlive={hud.localAlive}
          localShielded={hud.localShielded}
          respawnTimer={hud.respawnTimer}
          deathReason={hud.deathReason}
          boosting={hud.boosting}
          dragIndicator={dragIndicator}
          connectionBadge={mode === 'multiplayer' ? (connectionBadge ?? 'direct') : null}
          playerCount={mode === 'multiplayer' ? roomPlayerCount : undefined}
          onLeave={leaveToLobby}
          onBoostStart={() => {
            boostButtonRef.current = true
          }}
          onBoostEnd={() => {
            boostButtonRef.current = false
          }}
        />
      )}

      {/* Paused while tab is hidden */}
      {!webglError && mode === 'multiplayer' && netStatus === 'paused-hidden' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#161B15]/88 p-6 text-[#F7F5EE]">
          <div className="max-w-xs rounded-2xl border border-[#EAE4D3]/20 bg-[#1E251C] p-5 text-center shadow-2xl">
            <EyeSlash size={28} className="mx-auto text-[#A5CF8E]" />
            <h2 className="mt-2 font-syne text-base font-semibold">
              Paused while tab hidden
            </h2>
            <p className="mt-1 text-xs text-[#C8CEBF]">
              Rejoining the courtyard automatically when this tab is visible.
            </p>
          </div>
        </div>
      )}

      {/* WebGL Error / Context Lost Fallback */}
      {(webglError || contextLost) && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#161B15]/92 p-6 text-[#F7F5EE]">
          <div className="max-w-sm rounded-2xl border border-[#EAE4D3]/20 bg-[#1E251C] p-6 text-center shadow-2xl">
            <WarningCircle
              size={32}
              weight="regular"
              className="mx-auto text-[#E0AE42]"
            />
            <h2 className="mt-3 font-syne text-lg font-semibold">
              {contextLost ? 'Graphics paused' : 'Unable to start 3D garden'}
            </h2>
            <p className="mt-2 text-sm text-[#C8CEBF]">
              {webglError ??
                'The browser paused 3D rendering. Reload or wait a moment to restore the courtyard.'}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
