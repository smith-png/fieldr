import type { RealtimeChannel } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../data/client';
import { resolvePlayerColor } from './gameState';
import {
  CHESS_CHALLENGE_TTL_MS,
  CHESS_CONNECT_TIMEOUT_MS,
  CHESS_GAME_CHANNEL_PREFIX,
  CHESS_INITIAL_PEER_GRACE_MS,
  CHESS_LOBBY_CHANNEL,
  CHESS_ONLINE_ENABLED,
} from './onlineConfig';
import {
  type ChallengeAcceptPayload,
  type ChallengeOffer,
  type LobbyPlayer,
  type MoveBroadcastPayload,
  type StateSyncPayload,
  type TimeoutBroadcastPayload,
  generateRandomId,
  isUsernameAvailable,
  parseChallengeAccept,
  parseChallengeOffer,
  parseChallengeReply,
  parseLobbyPresenceState,
  parseMoveBroadcast,
  parseStateSyncBroadcast,
  parseTimeoutBroadcast,
  resolveUsernameWinner,
  validateUsername,
} from './onlineLogic';
import type { ChessMoveInput, ColorPreference, PieceColor } from './types';

export type ConnectionState = 'idle' | 'connecting' | 'connected' | 'error';

export interface OnlineMatchDescriptor {
  gameId: string;
  playerColor: PieceColor;
  opponentSessionId: string;
  opponentUsername: string;
}

export interface OnlineClientCallbacks {
  onConnectionChange?: (state: ConnectionState, errorMessage: string | null) => void;
  onLobbyPlayersChange?: (players: LobbyPlayer[]) => void;
  onUsernameRevoked?: (reason: string) => void;
  onIncomingChallenge?: (offer: ChallengeOffer | null) => void;
  onOutgoingChallenge?: (offer: ChallengeOffer | null) => void;
  onChallengeFeedback?: (message: string | null) => void;
  onMatchStarted?: (match: OnlineMatchDescriptor) => void;
  onGamePresenceChange?: (info: {
    opponentConnected: boolean;
    opponentDisconnectedAt: number | null;
  }) => void;
  onGameSubscribed?: () => void;
  onRemoteMove?: (payload: MoveBroadcastPayload) => void;
  onSyncRequest?: (plyCount: number) => void;
  onStateSync?: (payload: StateSyncPayload) => void;
  onRemoteResign?: (color: PieceColor) => void;
  onRemoteDrawOffer?: (color: PieceColor) => void;
  onRemoteDrawResponse?: (accepted: boolean) => void;
  onRemoteClaimWin?: (winner: PieceColor) => void;
  onRemoteTimeout?: (payload: TimeoutBroadcastPayload) => void;
  onRemoteRematchOffer?: (info: {
    color: PieceColor;
    nextGameId: string;
    nextWhiteSessionId: string;
  }) => void;
  onRemoteRematchAccept?: (info: {
    nextGameId: string;
    nextWhiteSessionId: string;
  }) => void;
  onRemoteRematchDecline?: () => void;
}

export class ChessOnlineClient {
  private sessionId: string;
  private claimedUsername: string | null = null;
  private claimedAt: number | null = null;
  private lobbyStatus: 'free' | 'playing' = 'free';
  private activeGameId: string | null = null;
  private activeMatch: OnlineMatchDescriptor | null = null;

  private callbacks: OnlineClientCallbacks;
  private lobbyChannel: RealtimeChannel | null = null;
  private gameChannel: RealtimeChannel | null = null;
  private connectionState: ConnectionState = 'idle';
  private connectionError: string | null = null;
  private connectTimer: number | null = null;

  private rawClaims: LobbyPlayer[] = [];
  private lobbyPlayers: LobbyPlayer[] = [];

  private incomingChallenge: ChallengeOffer | null = null;
  private incomingTimer: number | null = null;
  private outgoingChallenge: ChallengeOffer | null = null;
  private outgoingTimer: number | null = null;

  private opponentConnected = false;
  private opponentSeenOnChannel = false;
  private opponentDisconnectedAt: number | null = null;
  private peerGraceTimer: number | null = null;
  private disposed = false;

  constructor(
    options: {
      sessionId: string;
      username?: string | null;
      claimedAt?: number | null;
    },
    callbacks: OnlineClientCallbacks,
  ) {
    this.sessionId = options.sessionId;
    this.claimedUsername = options.username ?? null;
    this.claimedAt = options.claimedAt ?? null;
    this.callbacks = callbacks;
  }

  getSessionId(): string {
    return this.sessionId;
  }

  getClaimedUsername(): string | null {
    return this.claimedUsername;
  }

  getClaimedAt(): number | null {
    return this.claimedAt;
  }

  getConnectionState(): { state: ConnectionState; error: string | null } {
    return { state: this.connectionState, error: this.connectionError };
  }

  getLobbyPlayers(): LobbyPlayer[] {
    return this.lobbyPlayers;
  }

  setCallbacks(callbacks: OnlineClientCallbacks) {
    this.callbacks = callbacks;
  }

  private setConnection(state: ConnectionState, errorMessage: string | null) {
    this.connectionState = state;
    this.connectionError = errorMessage;
    this.callbacks.onConnectionChange?.(state, errorMessage);
  }

  connectLobby(resumeMatch?: OnlineMatchDescriptor | null): void {
    if (this.disposed) return;

    if (!CHESS_ONLINE_ENABLED) {
      this.setConnection('error', 'Online play is currently turned off.');
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      this.setConnection(
        'error',
        'Online play is unavailable because the server connection is not configured. You can still play the computer.',
      );
      return;
    }

    if (this.lobbyChannel && (this.connectionState === 'connected' || this.connectionState === 'connecting')) {
      if (resumeMatch && (!this.activeMatch || this.activeMatch.gameId !== resumeMatch.gameId)) {
        this.joinGameChannel(resumeMatch);
      }
      return;
    }

    this.teardownLobbyOnly();
    this.setConnection('connecting', null);

    if (resumeMatch) {
      this.lobbyStatus = 'playing';
      this.activeGameId = resumeMatch.gameId;
    }

    const channel = supabase.channel(CHESS_LOBBY_CHANNEL, {
      config: {
        broadcast: { self: false },
        presence: { key: this.sessionId },
      },
    });
    this.lobbyChannel = channel;

    if (this.connectTimer !== null) {
      window.clearTimeout(this.connectTimer);
    }
    this.connectTimer = window.setTimeout(() => {
      if (this.disposed || this.lobbyChannel !== channel) return;
      if (this.connectionState === 'connecting') {
        this.teardownLobbyOnly();
        this.setConnection(
          'error',
          'Timed out connecting to the online lobby. Check your connection or play the computer.',
        );
      }
    }, CHESS_CONNECT_TIMEOUT_MS);

    const handlePresenceSync = () => {
      if (this.disposed || this.lobbyChannel !== channel) return;
      const parsed = parseLobbyPresenceState(
        channel.presenceState() as Record<string, unknown[]>,
      );
      this.rawClaims = parsed.rawClaims;
      this.lobbyPlayers = parsed.players;

      // Enforce earliest-claim-keeps-username if two clients claimed simultaneously
      if (this.claimedUsername) {
        const winner = resolveUsernameWinner(
          parsed.rawClaims,
          this.claimedUsername.toLowerCase(),
        );
        if (winner && winner.sessionId !== this.sessionId) {
          this.claimedUsername = null;
          this.claimedAt = null;
          void channel.untrack();
          this.callbacks.onUsernameRevoked?.(
            'Another player claimed that username a moment earlier. Choose a different name.',
          );
        }
      }

      this.callbacks.onLobbyPlayersChange?.(this.lobbyPlayers);
    };

    channel
      .on('presence', { event: 'sync' }, handlePresenceSync)
      .on('presence', { event: 'join' }, handlePresenceSync)
      .on('presence', { event: 'leave' }, handlePresenceSync)
      .on('broadcast', { event: 'challenge_sent' }, ({ payload }) => {
        if (this.disposed || this.lobbyChannel !== channel) return;
        const offer = parseChallengeOffer(payload);
        if (!offer || offer.toSessionId !== this.sessionId) return;
        if (!this.claimedUsername) return;
        if (offer.expiresAt <= Date.now()) return;

        // If already busy in a game or another challenge, decline immediately
        if (this.lobbyStatus === 'playing' || this.incomingChallenge || this.outgoingChallenge) {
          void channel.send({
            type: 'broadcast',
            event: 'challenge_declined',
            payload: {
              challengeId: offer.challengeId,
              fromSessionId: offer.fromSessionId,
              toSessionId: this.sessionId,
              reason: 'busy',
            },
          });
          return;
        }

        this.setIncomingChallenge(offer);
      })
      .on('broadcast', { event: 'challenge_accepted' }, ({ payload }) => {
        if (this.disposed || this.lobbyChannel !== channel) return;
        const accept = parseChallengeAccept(payload);
        if (!accept || accept.fromSessionId !== this.sessionId) return;
        if (!this.outgoingChallenge || this.outgoingChallenge.challengeId !== accept.challengeId) {
          return;
        }
        this.clearOutgoingChallenge();

        const playerColor: PieceColor =
          accept.whiteSessionId === this.sessionId ? 'w' : 'b';
        const opponentSessionId =
          playerColor === 'w' ? accept.blackSessionId : accept.whiteSessionId;
        const opponentUsername =
          playerColor === 'w' ? accept.blackUsername : accept.whiteUsername;

        const match: OnlineMatchDescriptor = {
          gameId: accept.gameId,
          playerColor,
          opponentSessionId,
          opponentUsername,
        };
        this.joinGameChannel(match);
        void this.updateLobbyStatus('playing', accept.gameId);
        this.callbacks.onMatchStarted?.(match);
      })
      .on('broadcast', { event: 'challenge_declined' }, ({ payload }) => {
        if (this.disposed || this.lobbyChannel !== channel) return;
        const reply = parseChallengeReply(payload);
        if (!reply || reply.fromSessionId !== this.sessionId) return;
        if (!this.outgoingChallenge || this.outgoingChallenge.challengeId !== reply.challengeId) {
          return;
        }
        const targetName = this.outgoingChallenge.toUsername;
        this.clearOutgoingChallenge();
        this.callbacks.onChallengeFeedback?.(
          reply.reason === 'busy'
            ? `${targetName} is busy right now.`
            : `${targetName} declined the challenge.`,
        );
      })
      .on('broadcast', { event: 'challenge_cancelled' }, ({ payload }) => {
        if (this.disposed || this.lobbyChannel !== channel) return;
        const reply = parseChallengeReply(payload);
        if (!reply || reply.toSessionId !== this.sessionId) return;
        if (!this.incomingChallenge || this.incomingChallenge.challengeId !== reply.challengeId) {
          return;
        }
        const fromName = this.incomingChallenge.fromUsername;
        this.clearIncomingChallenge();
        this.callbacks.onChallengeFeedback?.(`${fromName} cancelled the challenge.`);
      })
      .subscribe(async (status) => {
        if (this.disposed || this.lobbyChannel !== channel) return;

        if (status === 'SUBSCRIBED') {
          if (this.connectTimer !== null) {
            window.clearTimeout(this.connectTimer);
            this.connectTimer = null;
          }
          this.setConnection('connected', null);

          if (this.claimedUsername) {
            await this.trackLobbyPresence();
          }
          if (resumeMatch && (!this.activeMatch || this.activeMatch.gameId !== resumeMatch.gameId)) {
            this.joinGameChannel(resumeMatch);
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          if (this.connectTimer !== null) {
            window.clearTimeout(this.connectTimer);
            this.connectTimer = null;
          }
          this.setConnection(
            'error',
            'Could not reach the online chess server. Check your connection or play the computer.',
          );
        } else if (status === 'CLOSED') {
          if (this.connectionState !== 'idle') {
            this.setConnection(
              'error',
              'Disconnected from the online lobby. Retry or switch to computer.',
            );
          }
        }
      });
  }

  private async trackLobbyPresence(): Promise<void> {
    if (!this.lobbyChannel || !this.claimedUsername) return;
    const now = this.claimedAt ?? Date.now();
    this.claimedAt = now;
    try {
      await this.lobbyChannel.track({
        sessionId: this.sessionId,
        username: this.claimedUsername,
        claimedAt: now,
        status: this.lobbyStatus,
        gameId: this.activeGameId,
      });
    } catch {
      /* ignore transient track failure */
    }
  }

  async claimUsername(
    rawInput: string,
  ): Promise<{ ok: true; username: string; claimedAt: number } | { ok: false; error: string }> {
    const validated = validateUsername(rawInput);
    if (!validated.valid) {
      return { ok: false, error: validated.error };
    }
    if (!this.lobbyChannel || this.connectionState !== 'connected') {
      return { ok: false, error: 'Still connecting to the online lobby. Try again in a moment.' };
    }

    // Refresh snapshot from live presence state before claiming
    const live = parseLobbyPresenceState(
      this.lobbyChannel.presenceState() as Record<string, unknown[]>,
    );
    this.rawClaims = live.rawClaims;
    this.lobbyPlayers = live.players;

    if (!isUsernameAvailable(live.rawClaims, validated.username, this.sessionId)) {
      return { ok: false, error: 'That username is already taken online.' };
    }

    const claimedAt = Date.now();
    this.claimedUsername = validated.username;
    this.claimedAt = claimedAt;
    await this.trackLobbyPresence();
    return { ok: true, username: validated.username, claimedAt };
  }

  async updateLobbyStatus(status: 'free' | 'playing', gameId: string | null): Promise<void> {
    this.lobbyStatus = status;
    this.activeGameId = gameId;
    if (this.claimedUsername && this.lobbyChannel && this.connectionState === 'connected') {
      await this.trackLobbyPresence();
    }
  }

  // ---- Challenges ----------------------------------------------------------

  private setIncomingChallenge(offer: ChallengeOffer) {
    this.clearIncomingChallenge();
    this.incomingChallenge = offer;
    this.callbacks.onIncomingChallenge?.(offer);
    const delay = Math.max(100, offer.expiresAt - Date.now());
    this.incomingTimer = window.setTimeout(() => {
      if (this.incomingChallenge?.challengeId === offer.challengeId) {
        this.clearIncomingChallenge();
        this.callbacks.onChallengeFeedback?.('Challenge expired.');
      }
    }, delay);
  }

  private clearIncomingChallenge() {
    if (this.incomingTimer !== null) {
      window.clearTimeout(this.incomingTimer);
      this.incomingTimer = null;
    }
    this.incomingChallenge = null;
    this.callbacks.onIncomingChallenge?.(null);
  }

  private clearOutgoingChallenge() {
    if (this.outgoingTimer !== null) {
      window.clearTimeout(this.outgoingTimer);
      this.outgoingTimer = null;
    }
    this.outgoingChallenge = null;
    this.callbacks.onOutgoingChallenge?.(null);
  }

  async sendChallenge(
    target: LobbyPlayer,
    colorPref: ColorPreference,
  ): Promise<{ ok: true; offer: ChallengeOffer } | { ok: false; error: string }> {
    if (!this.lobbyChannel || this.connectionState !== 'connected' || !this.claimedUsername) {
      return { ok: false, error: 'Connect and set a username first.' };
    }
    if (target.sessionId === this.sessionId) {
      return { ok: false, error: 'You cannot challenge yourself.' };
    }
    if (target.status !== 'free') {
      return { ok: false, error: `${target.username} is already in a game.` };
    }
    if (this.outgoingChallenge || this.incomingChallenge) {
      return { ok: false, error: 'Resolve your current challenge first.' };
    }

    const offer: ChallengeOffer = {
      challengeId: generateRandomId(),
      gameId: generateRandomId(),
      fromSessionId: this.sessionId,
      fromUsername: this.claimedUsername,
      toSessionId: target.sessionId,
      toUsername: target.username,
      challengerColorPref: colorPref,
      resolvedChallengerColor: resolvePlayerColor(colorPref),
      expiresAt: Date.now() + CHESS_CHALLENGE_TTL_MS,
    };

    this.outgoingChallenge = offer;
    this.callbacks.onChallengeFeedback?.(null);
    this.callbacks.onOutgoingChallenge?.(offer);
    this.outgoingTimer = window.setTimeout(() => {
      if (this.outgoingChallenge?.challengeId === offer.challengeId) {
        this.clearOutgoingChallenge();
        this.callbacks.onChallengeFeedback?.(`Challenge to ${offer.toUsername} expired.`);
      }
    }, CHESS_CHALLENGE_TTL_MS);

    await this.lobbyChannel.send({
      type: 'broadcast',
      event: 'challenge_sent',
      payload: offer,
    });

    return { ok: true, offer };
  }

  async acceptIncomingChallenge(): Promise<OnlineMatchDescriptor | null> {
    const offer = this.incomingChallenge;
    if (!offer || !this.lobbyChannel || !this.claimedUsername) return null;
    if (Date.now() >= offer.expiresAt) {
      this.clearIncomingChallenge();
      this.callbacks.onChallengeFeedback?.('Challenge expired.');
      return null;
    }

    this.clearIncomingChallenge();

    const challengerIsWhite = offer.resolvedChallengerColor === 'w';
    const acceptPayload: ChallengeAcceptPayload = {
      challengeId: offer.challengeId,
      gameId: offer.gameId,
      fromSessionId: offer.fromSessionId,
      toSessionId: this.sessionId,
      whiteSessionId: challengerIsWhite ? offer.fromSessionId : this.sessionId,
      blackSessionId: challengerIsWhite ? this.sessionId : offer.fromSessionId,
      whiteUsername: challengerIsWhite ? offer.fromUsername : this.claimedUsername,
      blackUsername: challengerIsWhite ? this.claimedUsername : offer.fromUsername,
    };

    const match: OnlineMatchDescriptor = {
      gameId: offer.gameId,
      playerColor: challengerIsWhite ? 'b' : 'w',
      opponentSessionId: offer.fromSessionId,
      opponentUsername: offer.fromUsername,
    };

    this.joinGameChannel(match);
    await this.updateLobbyStatus('playing', offer.gameId);

    await this.lobbyChannel.send({
      type: 'broadcast',
      event: 'challenge_accepted',
      payload: acceptPayload,
    });

    this.callbacks.onMatchStarted?.(match);
    return match;
  }

  async declineIncomingChallenge(): Promise<void> {
    const offer = this.incomingChallenge;
    if (!offer) return;
    this.clearIncomingChallenge();
    if (!this.lobbyChannel) return;
    await this.lobbyChannel.send({
      type: 'broadcast',
      event: 'challenge_declined',
      payload: {
        challengeId: offer.challengeId,
        fromSessionId: offer.fromSessionId,
        toSessionId: this.sessionId,
        reason: 'declined',
      },
    });
  }

  async cancelOutgoingChallenge(): Promise<void> {
    const offer = this.outgoingChallenge;
    if (!offer) return;
    this.clearOutgoingChallenge();
    if (!this.lobbyChannel) return;
    await this.lobbyChannel.send({
      type: 'broadcast',
      event: 'challenge_cancelled',
      payload: {
        challengeId: offer.challengeId,
        fromSessionId: this.sessionId,
        toSessionId: offer.toSessionId,
        reason: 'cancelled',
      },
    });
  }

  // ---- Per-Game Channel ----------------------------------------------------

  joinGameChannel(match: OnlineMatchDescriptor): void {
    if (this.disposed || !CHESS_ONLINE_ENABLED || !supabase) return;

    this.leaveGameChannelOnly();
    this.activeMatch = match;
    this.opponentConnected = false;
    this.opponentSeenOnChannel = false;
    this.opponentDisconnectedAt = null;
    this.callbacks.onGamePresenceChange?.({
      opponentConnected: false,
      opponentDisconnectedAt: null,
    });

    const channelName = `${CHESS_GAME_CHANNEL_PREFIX}${match.gameId}`;
    const channel = supabase.channel(channelName, {
      config: {
        broadcast: { self: false },
        presence: { key: this.sessionId },
      },
    });
    this.gameChannel = channel;

    const evaluatePeerPresence = () => {
      if (this.disposed || this.gameChannel !== channel) return;
      const state = channel.presenceState() as Record<string, unknown[]>;
      const peerPresent =
        Array.isArray(state[match.opponentSessionId]) && state[match.opponentSessionId].length > 0;

      if (peerPresent) {
        if (this.peerGraceTimer !== null) {
          window.clearTimeout(this.peerGraceTimer);
          this.peerGraceTimer = null;
        }
        this.opponentSeenOnChannel = true;
        this.opponentConnected = true;
        this.opponentDisconnectedAt = null;
        this.callbacks.onGamePresenceChange?.({
          opponentConnected: true,
          opponentDisconnectedAt: null,
        });
      } else if (this.opponentSeenOnChannel) {
        if (this.opponentConnected || this.opponentDisconnectedAt === null) {
          this.opponentConnected = false;
          this.opponentDisconnectedAt = this.opponentDisconnectedAt ?? Date.now();
          this.callbacks.onGamePresenceChange?.({
            opponentConnected: false,
            opponentDisconnectedAt: this.opponentDisconnectedAt,
          });
        }
      }
    };

    channel
      .on('presence', { event: 'sync' }, evaluatePeerPresence)
      .on('presence', { event: 'join' }, evaluatePeerPresence)
      .on('presence', { event: 'leave' }, evaluatePeerPresence)
      .on('broadcast', { event: 'move' }, ({ payload }) => {
        if (this.disposed || this.gameChannel !== channel) return;
        const move = parseMoveBroadcast(payload);
        if (
          !move ||
          move.gameId !== match.gameId ||
          move.senderSessionId !== match.opponentSessionId
        ) {
          return;
        }
        this.callbacks.onRemoteMove?.(move);
      })
      .on('broadcast', { event: 'sync_request' }, ({ payload }) => {
        if (this.disposed || this.gameChannel !== channel || !payload || typeof payload !== 'object') {
          return;
        }
        const r = payload as Record<string, unknown>;
        if (r.gameId !== match.gameId || r.senderSessionId !== match.opponentSessionId) return;
        const plyCount = typeof r.plyCount === 'number' ? r.plyCount : 0;
        this.callbacks.onSyncRequest?.(plyCount);
      })
      .on('broadcast', { event: 'state_sync' }, ({ payload }) => {
        if (this.disposed || this.gameChannel !== channel) return;
        const sync = parseStateSyncBroadcast(payload);
        if (
          !sync ||
          sync.gameId !== match.gameId ||
          sync.senderSessionId !== match.opponentSessionId
        ) {
          return;
        }
        this.callbacks.onStateSync?.(sync);
      })
      .on('broadcast', { event: 'resign' }, ({ payload }) => {
        if (this.disposed || this.gameChannel !== channel || !payload || typeof payload !== 'object') {
          return;
        }
        const r = payload as Record<string, unknown>;
        if (r.gameId !== match.gameId || r.senderSessionId !== match.opponentSessionId) return;
        const oppColor: PieceColor = match.playerColor === 'w' ? 'b' : 'w';
        this.callbacks.onRemoteResign?.(oppColor);
      })
      .on('broadcast', { event: 'draw_offer' }, ({ payload }) => {
        if (this.disposed || this.gameChannel !== channel || !payload || typeof payload !== 'object') {
          return;
        }
        const r = payload as Record<string, unknown>;
        if (r.gameId !== match.gameId || r.senderSessionId !== match.opponentSessionId) return;
        const oppColor: PieceColor = match.playerColor === 'w' ? 'b' : 'w';
        this.callbacks.onRemoteDrawOffer?.(oppColor);
      })
      .on('broadcast', { event: 'draw_response' }, ({ payload }) => {
        if (this.disposed || this.gameChannel !== channel || !payload || typeof payload !== 'object') {
          return;
        }
        const r = payload as Record<string, unknown>;
        if (r.gameId !== match.gameId || r.senderSessionId !== match.opponentSessionId) return;
        this.callbacks.onRemoteDrawResponse?.(Boolean(r.accepted));
      })
      .on('broadcast', { event: 'claim_win' }, ({ payload }) => {
        if (this.disposed || this.gameChannel !== channel || !payload || typeof payload !== 'object') {
          return;
        }
        const r = payload as Record<string, unknown>;
        if (r.gameId !== match.gameId || r.senderSessionId !== match.opponentSessionId) return;
        const winner: PieceColor = match.playerColor === 'w' ? 'b' : 'w';
        this.callbacks.onRemoteClaimWin?.(winner);
      })
      .on('broadcast', { event: 'timeout' }, ({ payload }) => {
        if (this.disposed || this.gameChannel !== channel) return;
        const parsed = parseTimeoutBroadcast(payload);
        if (
          !parsed ||
          parsed.gameId !== match.gameId ||
          parsed.senderSessionId !== match.opponentSessionId
        ) {
          return;
        }
        this.callbacks.onRemoteTimeout?.(parsed);
      })
      .on('broadcast', { event: 'rematch_offer' }, ({ payload }) => {
        if (this.disposed || this.gameChannel !== channel || !payload || typeof payload !== 'object') {
          return;
        }
        const r = payload as Record<string, unknown>;
        if (
          r.gameId !== match.gameId ||
          r.senderSessionId !== match.opponentSessionId ||
          typeof r.nextGameId !== 'string' ||
          !r.nextGameId ||
          typeof r.nextWhiteSessionId !== 'string' ||
          !r.nextWhiteSessionId
        ) {
          return;
        }
        const oppColor: PieceColor = match.playerColor === 'w' ? 'b' : 'w';
        this.callbacks.onRemoteRematchOffer?.({
          color: oppColor,
          nextGameId: r.nextGameId,
          nextWhiteSessionId: r.nextWhiteSessionId,
        });
      })
      .on('broadcast', { event: 'rematch_accept' }, ({ payload }) => {
        if (this.disposed || this.gameChannel !== channel || !payload || typeof payload !== 'object') {
          return;
        }
        const r = payload as Record<string, unknown>;
        if (
          r.gameId !== match.gameId ||
          r.senderSessionId !== match.opponentSessionId ||
          typeof r.nextGameId !== 'string' ||
          !r.nextGameId ||
          typeof r.nextWhiteSessionId !== 'string' ||
          !r.nextWhiteSessionId
        ) {
          return;
        }
        this.callbacks.onRemoteRematchAccept?.({
          nextGameId: r.nextGameId,
          nextWhiteSessionId: r.nextWhiteSessionId,
        });
      })
      .on('broadcast', { event: 'rematch_decline' }, ({ payload }) => {
        if (this.disposed || this.gameChannel !== channel || !payload || typeof payload !== 'object') {
          return;
        }
        const r = payload as Record<string, unknown>;
        if (r.gameId !== match.gameId || r.senderSessionId !== match.opponentSessionId) return;
        this.callbacks.onRemoteRematchDecline?.();
      })
      .subscribe(async (status) => {
        if (this.disposed || this.gameChannel !== channel) return;
        if (status === 'SUBSCRIBED') {
          try {
            await channel.track({
              sessionId: this.sessionId,
              username: this.claimedUsername ?? '',
              color: match.playerColor,
            });
          } catch {
            /* ignore */
          }

          evaluatePeerPresence();
          if (!this.opponentSeenOnChannel && this.peerGraceTimer === null) {
            this.peerGraceTimer = window.setTimeout(() => {
              this.peerGraceTimer = null;
              if (this.disposed || this.gameChannel !== channel) return;
              if (!this.opponentSeenOnChannel && this.opponentDisconnectedAt === null) {
                this.opponentConnected = false;
                this.opponentDisconnectedAt = Date.now();
                this.callbacks.onGamePresenceChange?.({
                  opponentConnected: false,
                  opponentDisconnectedAt: this.opponentDisconnectedAt,
                });
              }
            }, CHESS_INITIAL_PEER_GRACE_MS);
          }

          this.callbacks.onGameSubscribed?.();
        }
      });
  }

  async broadcastMove(params: {
    moveNumber: number;
    input: ChessMoveInput;
    pgn: string;
    fen: string;
    whiteMs?: number;
    blackMs?: number;
    lastMoveAt?: number | null;
  }): Promise<void> {
    if (!this.gameChannel || !this.activeMatch) return;
    await this.gameChannel.send({
      type: 'broadcast',
      event: 'move',
      payload: {
        gameId: this.activeMatch.gameId,
        senderSessionId: this.sessionId,
        moveNumber: params.moveNumber,
        from: params.input.from,
        to: params.input.to,
        promotion: params.input.promotion,
        pgn: params.pgn,
        fen: params.fen,
        whiteMs: params.whiteMs,
        blackMs: params.blackMs,
        lastMoveAt: params.lastMoveAt,
      },
    });
  }

  async broadcastTimeout(params: {
    timedOutColor: PieceColor;
    whiteMs: number;
    blackMs: number;
    at: number;
  }): Promise<void> {
    if (!this.gameChannel || !this.activeMatch) return;
    await this.gameChannel.send({
      type: 'broadcast',
      event: 'timeout',
      payload: {
        gameId: this.activeMatch.gameId,
        senderSessionId: this.sessionId,
        timedOutColor: params.timedOutColor,
        whiteMs: params.whiteMs,
        blackMs: params.blackMs,
        at: params.at,
      },
    });
  }

  async broadcastSyncRequest(plyCount: number): Promise<void> {
    if (!this.gameChannel || !this.activeMatch) return;
    await this.gameChannel.send({
      type: 'broadcast',
      event: 'sync_request',
      payload: {
        gameId: this.activeMatch.gameId,
        senderSessionId: this.sessionId,
        plyCount,
      },
    });
  }

  async broadcastStateSync(payload: Omit<StateSyncPayload, 'gameId' | 'senderSessionId'>): Promise<void> {
    if (!this.gameChannel || !this.activeMatch) return;
    await this.gameChannel.send({
      type: 'broadcast',
      event: 'state_sync',
      payload: {
        gameId: this.activeMatch.gameId,
        senderSessionId: this.sessionId,
        ...payload,
      },
    });
  }

  async broadcastResign(): Promise<void> {
    if (!this.gameChannel || !this.activeMatch) return;
    await this.gameChannel.send({
      type: 'broadcast',
      event: 'resign',
      payload: {
        gameId: this.activeMatch.gameId,
        senderSessionId: this.sessionId,
      },
    });
  }

  async broadcastDrawOffer(): Promise<void> {
    if (!this.gameChannel || !this.activeMatch) return;
    await this.gameChannel.send({
      type: 'broadcast',
      event: 'draw_offer',
      payload: {
        gameId: this.activeMatch.gameId,
        senderSessionId: this.sessionId,
      },
    });
  }

  async broadcastDrawResponse(accepted: boolean): Promise<void> {
    if (!this.gameChannel || !this.activeMatch) return;
    await this.gameChannel.send({
      type: 'broadcast',
      event: 'draw_response',
      payload: {
        gameId: this.activeMatch.gameId,
        senderSessionId: this.sessionId,
        accepted,
      },
    });
  }

  async broadcastClaimWin(): Promise<void> {
    if (!this.gameChannel || !this.activeMatch) return;
    await this.gameChannel.send({
      type: 'broadcast',
      event: 'claim_win',
      payload: {
        gameId: this.activeMatch.gameId,
        senderSessionId: this.sessionId,
      },
    });
  }

  async broadcastRematchOffer(nextGameId: string, nextWhiteSessionId: string): Promise<void> {
    if (!this.gameChannel || !this.activeMatch) return;
    await this.gameChannel.send({
      type: 'broadcast',
      event: 'rematch_offer',
      payload: {
        gameId: this.activeMatch.gameId,
        senderSessionId: this.sessionId,
        nextGameId,
        nextWhiteSessionId,
      },
    });
  }

  async broadcastRematchAccept(nextGameId: string, nextWhiteSessionId: string): Promise<void> {
    if (!this.gameChannel || !this.activeMatch) return;
    await this.gameChannel.send({
      type: 'broadcast',
      event: 'rematch_accept',
      payload: {
        gameId: this.activeMatch.gameId,
        senderSessionId: this.sessionId,
        nextGameId,
        nextWhiteSessionId,
      },
    });
  }

  async broadcastRematchDecline(): Promise<void> {
    if (!this.gameChannel || !this.activeMatch) return;
    await this.gameChannel.send({
      type: 'broadcast',
      event: 'rematch_decline',
      payload: {
        gameId: this.activeMatch.gameId,
        senderSessionId: this.sessionId,
      },
    });
  }

  leaveGameToLobby(): void {
    this.leaveGameChannelOnly();
    void this.updateLobbyStatus('free', null);
  }

  private leaveGameChannelOnly() {
    if (this.peerGraceTimer !== null) {
      window.clearTimeout(this.peerGraceTimer);
      this.peerGraceTimer = null;
    }
    this.activeMatch = null;
    this.opponentConnected = false;
    this.opponentSeenOnChannel = false;
    this.opponentDisconnectedAt = null;
    if (this.gameChannel && supabase) {
      const ch = this.gameChannel;
      this.gameChannel = null;
      void supabase.removeChannel(ch);
    } else {
      this.gameChannel = null;
    }
  }

  private teardownLobbyOnly() {
    if (this.connectTimer !== null) {
      window.clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
    this.clearIncomingChallenge();
    this.clearOutgoingChallenge();
    this.rawClaims = [];
    this.lobbyPlayers = [];
    if (this.lobbyChannel && supabase) {
      const ch = this.lobbyChannel;
      this.lobbyChannel = null;
      void supabase.removeChannel(ch);
    } else {
      this.lobbyChannel = null;
    }
  }

  disconnectAll(): void {
    this.leaveGameChannelOnly();
    this.teardownLobbyOnly();
    this.lobbyStatus = 'free';
    this.activeGameId = null;
    this.setConnection('idle', null);
  }

  dispose(): void {
    this.disposed = true;
    this.disconnectAll();
  }
}
