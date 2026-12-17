import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '../data/client'
import {
  DIRECT_RETRY_MS,
  DIRECT_TIMEOUT_MS,
  RelayEventBudget,
  computeRelayIntervalMs,
  deserializeCompactSnapshot,
  evaluateRoomMembership,
  hasInputChanged,
  quantizeInputPacket,
  serializeSnapshotUnderBudget,
  type CompactInputPacket,
  type CompactWorldSnapshot,
  type RoomMember,
  type TransportMode,
  validateUsername
} from './multiplayer'
import type { CoilWorldState, PlayerInput } from './types'

const ROOM_CHANNEL_NAME = 'coil-garden-room-v1'

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    {
      urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302']
    }
  ]
}

export type NetworkConnectionStatus =
  | 'idle'
  | 'joining'
  | 'connected'
  | 'paused-hidden'
  | 'error'

export interface CoilRoomInfo {
  members: RoomMember[]
  hostId: string | null
  isHost: boolean
  badge: TransportMode
  relayedCount: number
}

export interface CoilNetworkCallbacks {
  onStatusChange?: (status: NetworkConnectionStatus, error: string | null) => void
  onRoomUpdate?: (info: CoilRoomInfo) => void
  onRemoteInput?: (peerId: string, input: PlayerInput) => void
  onSnapshot?: (snapshot: CompactWorldSnapshot, receivedAtMs: number) => void
}

type SignalMessage =
  | { from: string; to: string; kind: 'offer'; sdp: RTCSessionDescriptionInit }
  | { from: string; to: string; kind: 'answer'; sdp: RTCSessionDescriptionInit }
  | { from: string; to: string; kind: 'ice'; candidate: RTCIceCandidateInit }
  | { from: string; to: string; kind: 'renegotiate' }

interface PeerLink {
  peerId: string
  pairChannel: RealtimeChannel
  pairSubscribed: boolean
  pendingSignals: SignalMessage[]
  pendingIceCandidates: RTCIceCandidateInit[]
  pc: RTCPeerConnection | null
  dc: RTCDataChannel | null
  mode: TransportMode
  fallbackTimer: number | null
  retryTimer: number | null
  lastRelayStateAt: number
  lastRelayInputAt: number
  lastInputSeq: number
  makingOffer: boolean
}

function generateSessionId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID()
    }
  } catch {
    // Fallback below
  }
  return `coil-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function pairChannelName(a: string, b: string): string {
  return a < b ? `coil-pair:${a}:${b}` : `coil-pair:${b}:${a}`
}

export class CoilNetworkClient {
  readonly sessionId: string
  private callbacks: CoilNetworkCallbacks
  private roomChannel: RealtimeChannel | null = null
  private peers = new Map<string, PeerLink>()
  private relayBudget = new RelayEventBudget()

  private status: NetworkConnectionStatus = 'idle'
  private errorMessage: string | null = null
  private wantsConnected = false
  private savedUsername: string | null = null
  private savedUsernameLower: string | null = null
  private joinedAt = 0
  private hasTracked = false

  private seatedMembers: RoomMember[] = []
  private hostId: string | null = null
  private isHost = false
  private hostRelayedCount = 1

  private lastSentPacket: CompactInputPacket | null = null
  private pendingRelayInput: CompactInputPacket | null = null
  private inputSeq = 0
  private relayInputTimer: number | null = null
  private disposed = false

  private onVisibilityChange = () => {
    if (this.disposed || !this.wantsConnected) return
    if (document.hidden) {
      this.leaveRoomKeepIntent()
      this.setStatus('paused-hidden', null)
    } else if (this.savedUsername) {
      this.joinedAt = Date.now()
      this.connectRoomChannel()
    }
  }

  constructor(callbacks: CoilNetworkCallbacks = {}) {
    this.sessionId = generateSessionId()
    this.callbacks = callbacks
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange)
    }
  }

  isConfigured(): boolean {
    return supabase !== null
  }

  getStatus(): { status: NetworkConnectionStatus; error: string | null } {
    return { status: this.status, error: this.errorMessage }
  }

  getRoomInfo(): CoilRoomInfo {
    return {
      members: this.seatedMembers,
      hostId: this.hostId,
      isHost: this.isHost,
      badge: this.computeLocalBadge(),
      relayedCount: this.countRelayedPeers()
    }
  }

  private setStatus(status: NetworkConnectionStatus, error: string | null): void {
    this.status = status
    this.errorMessage = error
    this.callbacks.onStatusChange?.(status, error)
  }

  private computeLocalBadge(): TransportMode {
    if (this.isHost) {
      return this.countRelayedPeers() > 0 ? 'relay' : 'direct'
    }
    if (!this.hostId) return 'direct'
    const hostLink = this.peers.get(this.hostId)
    return hostLink?.mode ?? 'direct'
  }

  private countRelayedPeers(): number {
    let count = 0
    for (const link of this.peers.values()) {
      if (link.mode === 'relay') count += 1
    }
    return count
  }

  private emitRoomUpdate(): void {
    this.callbacks.onRoomUpdate?.(this.getRoomInfo())
  }

  join(usernameRaw: string): { ok: true } | { ok: false; error: string } {
    if (this.disposed) return { ok: false, error: 'Session closed.' }

    const parsed = validateUsername(usernameRaw)
    if (!parsed.ok) {
      this.setStatus('error', parsed.error)
      return { ok: false, error: parsed.error }
    }

    if (!supabase) {
      const msg = 'Multiplayer is unavailable because Supabase is not configured.'
      this.setStatus('error', msg)
      return { ok: false, error: msg }
    }

    this.leaveRoomInternal()
    this.wantsConnected = true
    this.savedUsername = parsed.username
    this.savedUsernameLower = parsed.usernameLower
    this.joinedAt = Date.now()
    this.relayBudget.reset()

    if (typeof document !== 'undefined' && document.hidden) {
      this.setStatus('paused-hidden', null)
      return { ok: true }
    }

    this.connectRoomChannel()
    return { ok: true }
  }

  leave(): void {
    this.wantsConnected = false
    this.savedUsername = null
    this.savedUsernameLower = null
    this.leaveRoomInternal()
    this.setStatus('idle', null)
  }

  private leaveRoomKeepIntent(): void {
    this.leaveRoomInternal()
  }

  private leaveRoomInternal(): void {
    this.hasTracked = false
    this.seatedMembers = []
    this.hostId = null
    this.isHost = false
    this.lastSentPacket = null
    this.pendingRelayInput = null

    if (this.relayInputTimer !== null) {
      window.clearTimeout(this.relayInputTimer)
      this.relayInputTimer = null
    }

    for (const peerId of Array.from(this.peers.keys())) {
      this.closePeerLink(peerId)
    }
    this.peers.clear()

    if (this.roomChannel && supabase) {
      const ch = this.roomChannel
      this.roomChannel = null
      try {
        void ch.untrack()
      } catch {
        // Ignore untrack failures on teardown
      }
      void supabase.removeChannel(ch)
    }
  }

  private connectRoomChannel(): void {
    if (!supabase || !this.savedUsername || !this.savedUsernameLower || this.disposed) return

    this.setStatus('joining', null)
    const ch = supabase.channel(ROOM_CHANNEL_NAME, {
      config: {
        presence: { key: this.sessionId }
      }
    })
    this.roomChannel = ch

    ch.on('presence', { event: 'sync' }, () => {
      if (this.roomChannel !== ch || this.disposed) return
      this.handlePresenceSync(ch)
    })

    ch.subscribe((subStatus) => {
      if (this.roomChannel !== ch || this.disposed) return
      if (subStatus === 'SUBSCRIBED') {
        this.handlePresenceSync(ch)
      } else if (subStatus === 'CHANNEL_ERROR' || subStatus === 'TIMED_OUT') {
        this.leaveRoomInternal()
        this.wantsConnected = false
        this.setStatus('error', 'Could not connect to the courtyard room.')
      }
    })
  }

  private parsePresenceMembers(ch: RealtimeChannel): RoomMember[] {
    const rawState = ch.presenceState<Record<string, unknown>>()
    const list: RoomMember[] = []
    for (const key of Object.keys(rawState)) {
      const entries = rawState[key]
      if (!Array.isArray(entries)) continue
      for (const raw of entries) {
        if (!raw || typeof raw !== 'object') continue
        const rec = raw as Record<string, unknown>
        const sessionId = typeof rec.sessionId === 'string' ? rec.sessionId : key
        const username = typeof rec.username === 'string' ? rec.username : ''
        const usernameLower =
          typeof rec.usernameLower === 'string'
            ? rec.usernameLower
            : username.toLowerCase()
        const joinedAt = typeof rec.joinedAt === 'number' ? rec.joinedAt : 0
        const colorIndex = typeof rec.colorIndex === 'number' ? rec.colorIndex : 0
        if (sessionId && username) {
          list.push({ sessionId, username, usernameLower, joinedAt, colorIndex })
        }
      }
    }
    return list
  }

  private handlePresenceSync(ch: RealtimeChannel): void {
    if (!this.savedUsername || !this.savedUsernameLower) return
    const rawMembers = this.parsePresenceMembers(ch)
    const result = evaluateRoomMembership(
      rawMembers,
      this.sessionId,
      this.savedUsernameLower
    )

    if (result.status === 'duplicate' || result.status === 'full') {
      this.wantsConnected = false
      this.leaveRoomInternal()
      this.setStatus('error', result.error)
      return
    }

    if (!this.hasTracked) {
      // Ensure late joiner's priority never outranks existing members due to device clock skew
      let maxExistingJoinedAt = 0
      for (const m of rawMembers) {
        if (m.joinedAt > maxExistingJoinedAt) {
          maxExistingJoinedAt = m.joinedAt
        }
      }
      if (maxExistingJoinedAt >= this.joinedAt) {
        this.joinedAt = maxExistingJoinedAt + 1
      }
      this.hasTracked = true
      void ch.track({
        sessionId: this.sessionId,
        username: this.savedUsername,
        usernameLower: this.savedUsernameLower,
        joinedAt: this.joinedAt,
        colorIndex: result.myColorIndex
      })
    }

    const meConfirmed = result.seated.some((m) => m.sessionId === this.sessionId)
    if (!meConfirmed) {
      return
    }

    this.seatedMembers = result.seated
    this.hostId = result.host?.sessionId ?? null
    this.isHost = this.hostId === this.sessionId

    if (this.status !== 'connected') {
      this.setStatus('connected', null)
    }

    this.reconcilePeers()
    this.emitRoomUpdate()
  }

  private reconcilePeers(): void {
    const desiredPeerIds = new Set<string>()
    if (this.isHost) {
      for (const m of this.seatedMembers) {
        if (m.sessionId !== this.sessionId) desiredPeerIds.add(m.sessionId)
      }
    } else if (this.hostId) {
      desiredPeerIds.add(this.hostId)
    }

    for (const existingId of Array.from(this.peers.keys())) {
      if (!desiredPeerIds.has(existingId)) {
        this.closePeerLink(existingId)
      }
    }

    for (const peerId of desiredPeerIds) {
      if (!this.peers.has(peerId)) {
        this.openPeerLink(peerId, this.isHost)
      }
    }
  }

  private openPeerLink(peerId: string, initiateOffer: boolean): void {
    if (!supabase || this.disposed) return

    const chName = pairChannelName(this.sessionId, peerId)
    const pairCh = supabase.channel(chName, {
      config: {
        broadcast: { self: false }
      }
    })

    const link: PeerLink = {
      peerId,
      pairChannel: pairCh,
      pairSubscribed: false,
      pendingSignals: [],
      pendingIceCandidates: [],
      pc: null,
      dc: null,
      mode: 'direct',
      fallbackTimer: null,
      retryTimer: null,
      lastRelayStateAt: 0,
      lastRelayInputAt: 0,
      lastInputSeq: -1,
      makingOffer: false
    }
    this.peers.set(peerId, link)

    pairCh.on('broadcast', { event: 'sig' }, ({ payload }) => {
      if (this.disposed || this.peers.get(peerId) !== link) return
      const msg = payload as SignalMessage | undefined
      if (!msg || msg.from !== peerId || msg.to !== this.sessionId) return
      void this.handleSignalMessage(link, msg)
    })

    pairCh.on('broadcast', { event: 'relay_input' }, ({ payload }) => {
      if (this.disposed || !this.isHost || this.peers.get(peerId) !== link) return
      this.handleIncomingInput(link, payload)
    })

    pairCh.on('broadcast', { event: 'relay_state' }, ({ payload }) => {
      if (this.disposed || this.isHost || this.peers.get(peerId) !== link) return
      if (!payload || typeof payload !== 'object') return
      const rec = payload as { snap?: unknown; rk?: unknown }
      if (typeof rec.rk === 'number' && rec.rk >= 1) {
        this.hostRelayedCount = rec.rk
      }
      const snap = deserializeCompactSnapshot(rec.snap)
      if (snap) {
        this.callbacks.onSnapshot?.(snap, performance.now())
      }
    })

    pairCh.subscribe((subStatus) => {
      if (this.disposed || this.peers.get(peerId) !== link) return
      if (subStatus === 'SUBSCRIBED') {
        link.pairSubscribed = true
        const queued = link.pendingSignals.splice(0, link.pendingSignals.length)
        for (const sig of queued) {
          void pairCh.send({ type: 'broadcast', event: 'sig', payload: sig })
        }
      }
    })

    this.startDirectAttempt(link, initiateOffer)
  }

  private startDirectAttempt(link: PeerLink, initiateOffer: boolean): void {
    this.teardownRtcOnly(link)

    const pc = new RTCPeerConnection(RTC_CONFIG)
    link.pc = pc

    pc.onicecandidate = (e) => {
      if (e.candidate && this.peers.get(link.peerId) === link) {
        this.sendSignal(link, {
          from: this.sessionId,
          to: link.peerId,
          kind: 'ice',
          candidate: e.candidate.toJSON()
        })
      }
    }

    pc.oniceconnectionstatechange = () => {
      if (this.peers.get(link.peerId) !== link) return
      const st = pc.iceConnectionState
      if (st === 'failed' || st === 'closed' || st === 'disconnected') {
        this.switchToRelay(link)
      }
    }

    if (initiateOffer) {
      const dc = pc.createDataChannel('coil', {
        ordered: false,
        maxRetransmits: 0
      })
      this.attachDataChannel(link, dc)

      link.makingOffer = true
      void pc
        .createOffer()
        .then(async (offer) => {
          if (this.peers.get(link.peerId) !== link || pc.signalingState === 'closed') return
          await pc.setLocalDescription(offer)
          if (pc.localDescription) {
            this.sendSignal(link, {
              from: this.sessionId,
              to: link.peerId,
              kind: 'offer',
              sdp: pc.localDescription.toJSON()
            })
          }
        })
        .catch(() => {
          this.switchToRelay(link)
        })
        .finally(() => {
          link.makingOffer = false
        })
    } else {
      pc.ondatachannel = (e) => {
        if (this.peers.get(link.peerId) !== link) return
        this.attachDataChannel(link, e.channel)
      }
    }

    // Fallback to cloud relay if DataChannel does not open within 5 seconds
    link.fallbackTimer = window.setTimeout(() => {
      if (this.peers.get(link.peerId) !== link) return
      if (!link.dc || link.dc.readyState !== 'open') {
        this.switchToRelay(link)
      }
    }, DIRECT_TIMEOUT_MS)
  }

  private attachDataChannel(link: PeerLink, dc: RTCDataChannel): void {
    link.dc = dc
    dc.onopen = () => {
      if (this.peers.get(link.peerId) !== link) return
      if (link.fallbackTimer !== null) {
        window.clearTimeout(link.fallbackTimer)
        link.fallbackTimer = null
      }
      if (link.retryTimer !== null) {
        window.clearTimeout(link.retryTimer)
        link.retryTimer = null
      }
      if (link.mode !== 'direct') {
        link.mode = 'direct'
        this.emitRoomUpdate()
      }
    }

    dc.onclose = () => {
      if (this.peers.get(link.peerId) !== link) return
      this.switchToRelay(link)
    }

    dc.onerror = () => {
      if (this.peers.get(link.peerId) !== link) return
      this.switchToRelay(link)
    }

    dc.onmessage = (evt) => {
      if (this.peers.get(link.peerId) !== link || typeof evt.data !== 'string') return
      if (this.isHost) {
        try {
          const parsed = JSON.parse(evt.data) as unknown
          this.handleIncomingInput(link, parsed)
        } catch {
          // Ignore malformed packet
        }
      } else {
        const snap = deserializeCompactSnapshot(evt.data)
        if (snap) {
          this.callbacks.onSnapshot?.(snap, performance.now())
        }
      }
    }
  }

  private switchToRelay(link: PeerLink): void {
    if (link.fallbackTimer !== null) {
      window.clearTimeout(link.fallbackTimer)
      link.fallbackTimer = null
    }
    if (link.mode !== 'relay') {
      link.mode = 'relay'
      this.emitRoomUpdate()
    }
    if (link.retryTimer === null && !this.disposed) {
      link.retryTimer = window.setTimeout(() => {
        link.retryTimer = null
        if (this.peers.get(link.peerId) !== link || this.disposed) return
        if (this.isHost) {
          this.startDirectAttempt(link, true)
        } else {
          this.sendSignal(link, {
            from: this.sessionId,
            to: link.peerId,
            kind: 'renegotiate'
          })
          this.startDirectAttempt(link, false)
        }
      }, DIRECT_RETRY_MS)
    }
  }

  private sendSignal(link: PeerLink, msg: SignalMessage): void {
    if (!link.pairSubscribed) {
      if (link.pendingSignals.length < 24) {
        link.pendingSignals.push(msg)
      }
      return
    }
    void link.pairChannel.send({
      type: 'broadcast',
      event: 'sig',
      payload: msg
    })
  }

  private async flushPendingIce(
    link: PeerLink,
    pc: RTCPeerConnection
  ): Promise<void> {
    if (!pc.remoteDescription || link.pendingIceCandidates.length === 0) return
    const queued = link.pendingIceCandidates.splice(0, link.pendingIceCandidates.length)
    for (const candidate of queued) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate))
    }
  }

  private async handleSignalMessage(
    link: PeerLink,
    msg: SignalMessage
  ): Promise<void> {
    if (msg.kind === 'renegotiate') {
      if (this.isHost && link.mode === 'relay') {
        this.startDirectAttempt(link, true)
      }
      return
    }

    if (!link.pc) {
      this.startDirectAttempt(link, false)
    }
    const pc = link.pc
    if (!pc || pc.signalingState === 'closed') return

    try {
      if (msg.kind === 'offer') {
        if (link.makingOffer) return
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp))
        await this.flushPendingIce(link, pc)
        const answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)
        if (pc.localDescription) {
          this.sendSignal(link, {
            from: this.sessionId,
            to: link.peerId,
            kind: 'answer',
            sdp: pc.localDescription.toJSON()
          })
        }
      } else if (msg.kind === 'answer') {
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp))
          await this.flushPendingIce(link, pc)
        }
      } else if (msg.kind === 'ice') {
        if (pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate))
        } else if (link.pendingIceCandidates.length < 32) {
          link.pendingIceCandidates.push(msg.candidate)
        }
      }
    } catch {
      // Fall back to relay if negotiation fails
      this.switchToRelay(link)
    }
  }

  private handleIncomingInput(link: PeerLink, raw: unknown): void {
    if (!raw || typeof raw !== 'object') return
    const pkt = raw as Partial<CompactInputPacket>
    if (pkt.v !== 1 || typeof pkt.q !== 'number') return
    if (pkt.q <= link.lastInputSeq) return
    link.lastInputSeq = pkt.q
    this.callbacks.onRemoteInput?.(link.peerId, {
      targetAngle: typeof pkt.a === 'number' ? pkt.a : null,
      turnDelta: 0,
      boosting: pkt.b === 1
    })
  }

  private teardownRtcOnly(link: PeerLink): void {
    if (link.fallbackTimer !== null) {
      window.clearTimeout(link.fallbackTimer)
      link.fallbackTimer = null
    }
    if (link.retryTimer !== null) {
      window.clearTimeout(link.retryTimer)
      link.retryTimer = null
    }
    if (link.dc) {
      link.dc.onopen = null
      link.dc.onclose = null
      link.dc.onerror = null
      link.dc.onmessage = null
      try {
        link.dc.close()
      } catch {
        // Ignore close errors
      }
      link.dc = null
    }
    if (link.pc) {
      link.pc.onicecandidate = null
      link.pc.oniceconnectionstatechange = null
      link.pc.ondatachannel = null
      try {
        link.pc.close()
      } catch {
        // Ignore close errors
      }
      link.pc = null
    }
  }

  private closePeerLink(peerId: string): void {
    const link = this.peers.get(peerId)
    if (!link) return
    this.peers.delete(peerId)
    this.teardownRtcOnly(link)
    if (supabase) {
      void supabase.removeChannel(link.pairChannel)
    }
  }

  /**
   * Host-only: send 20Hz snapshot to direct DataChannel peers, and rate-limited
   * min(6, 20/k) snapshots to relayed peers under the global 80 events/s budget.
   */
  broadcastSnapshot(world: CoilWorldState, nowMs = performance.now()): void {
    if (!this.isHost || this.peers.size === 0 || this.disposed) return

    const { json, snapshot } = serializeSnapshotUnderBudget(world)

    let relayedCount = 0
    for (const link of this.peers.values()) {
      if (link.mode === 'relay') relayedCount += 1
    }

    const relayIntervalMs = computeRelayIntervalMs(relayedCount)

    for (const link of this.peers.values()) {
      if (link.mode === 'direct' && link.dc && link.dc.readyState === 'open') {
        if (link.dc.bufferedAmount < 32768) {
          try {
            link.dc.send(json)
          } catch {
            this.switchToRelay(link)
          }
        }
      } else if (link.mode === 'relay' && link.pairSubscribed) {
        if (nowMs - link.lastRelayStateAt < relayIntervalMs) continue
        if (!this.relayBudget.canSend(nowMs, 2)) continue
        this.relayBudget.recordSend(nowMs, 2)
        link.lastRelayStateAt = nowMs
        void link.pairChannel.send({
          type: 'broadcast',
          event: 'relay_state',
          payload: { snap: snapshot, rk: relayedCount }
        })
      }
    }
  }

  /**
   * Client-only: send input only when it changes; direct over DataChannel or
   * rate-limited via private pair relay channel.
   */
  sendLocalInput(input: PlayerInput, nowMs = performance.now()): void {
    if (this.isHost || !this.hostId || this.disposed) return
    const link = this.peers.get(this.hostId)
    if (!link) return

    const pkt = quantizeInputPacket(input, this.inputSeq + 1)
    if (!hasInputChanged(this.lastSentPacket, pkt)) {
      return
    }

    if (link.mode === 'direct' && link.dc && link.dc.readyState === 'open') {
      this.inputSeq = pkt.q
      this.lastSentPacket = pkt
      try {
        link.dc.send(JSON.stringify(pkt))
      } catch {
        this.switchToRelay(link)
      }
      return
    }

    // Relayed input: only send when changed, paced at <= min(6, 20/k) Hz
    this.pendingRelayInput = pkt
    const estimatedK = Math.max(
      1,
      this.hostRelayedCount,
      Math.min(7, this.seatedMembers.length - 1)
    )
    const intervalMs = computeRelayIntervalMs(estimatedK)
    const elapsed = nowMs - link.lastRelayInputAt

    if (elapsed >= intervalMs && link.pairSubscribed && this.relayBudget.canSend(nowMs, 2)) {
      this.flushPendingRelayInput(link, nowMs)
    } else if (this.relayInputTimer === null) {
      const waitMs = Math.max(20, intervalMs - elapsed)
      this.relayInputTimer = window.setTimeout(() => {
        this.relayInputTimer = null
        if (this.disposed || this.isHost || !this.hostId) return
        const activeLink = this.peers.get(this.hostId)
        if (!activeLink || !this.pendingRelayInput || !activeLink.pairSubscribed) return
        const t = performance.now()
        if (this.relayBudget.canSend(t, 2)) {
          this.flushPendingRelayInput(activeLink, t)
        }
      }, waitMs)
    }
  }

  private flushPendingRelayInput(link: PeerLink, nowMs: number): void {
    const pkt = this.pendingRelayInput
    if (!pkt) return
    this.pendingRelayInput = null
    this.inputSeq = pkt.q
    this.lastSentPacket = pkt
    link.lastRelayInputAt = nowMs
    this.relayBudget.recordSend(nowMs, 2)
    void link.pairChannel.send({
      type: 'broadcast',
      event: 'relay_input',
      payload: pkt
    })
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.wantsConnected = false
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange)
    }
    this.leaveRoomInternal()
  }
}
