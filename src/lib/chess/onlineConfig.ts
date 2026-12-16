/**
 * Feature switch for online multiplayer chess.
 * Set to `false` during auction week to hide Online play and open zero Supabase connections.
 */
export const CHESS_ONLINE_ENABLED = true;

export const CHESS_LOBBY_CHANNEL = 'chess-lobby-v1';
export const CHESS_GAME_CHANNEL_PREFIX = 'chess-game-';

export const CHESS_CHALLENGE_TTL_MS = 30_000;
export const CHESS_DISCONNECT_CLAIM_MS = 60_000;
export const CHESS_CONNECT_TIMEOUT_MS = 12_000;
export const CHESS_INITIAL_PEER_GRACE_MS = 4_000;
