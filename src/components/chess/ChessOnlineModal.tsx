import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Cube,
  FileText,
  Robot,
  Shuffle,
  SquaresFour,
  Sword,
  User,
  Users,
  WarningCircle,
  WifiSlash,
  X,
} from '@phosphor-icons/react';
import { motion } from 'motion/react';
import { STAGE_DISPLAY, STAGE_SANS } from '../stage/StageControls';
import type { ConnectionState } from '../../lib/chess/onlineClient';
import { CHESS_ONLINE_ENABLED } from '../../lib/chess/onlineConfig';
import type {
  ChallengeOffer,
  LobbyPlayer,
  PlayMode,
} from '../../lib/chess/onlineLogic';
import type { ColorPreference, Difficulty } from '../../lib/chess/types';
import type { ChessViewMode } from '../../lib/chess/viewPreference';

const DIFFICULTIES: readonly { id: Difficulty; label: string }[] = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
];

const SIDE_OPTIONS: readonly { id: ColorPreference; label: string }[] = [
  { id: 'w', label: 'White' },
  { id: 'b', label: 'Black' },
  { id: 'random', label: 'Random' },
];

interface ChessOnlineModalProps {
  open: boolean;
  playMode: PlayMode;
  onSelectMode: (mode: PlayMode) => void;
  sessionStarted: boolean;
  inActiveOnlineGame: boolean;
  onClose: () => void;
  onRequestExportReport: () => void;
  exportDisabled?: boolean;
  viewMode: ChessViewMode;
  onChangeViewMode: (next: ChessViewMode) => void;
  surfaceStyle: React.CSSProperties;
  reducedMotion: boolean;

  // Computer mode props
  setupSide: ColorPreference;
  setSetupSide: (side: ColorPreference) => void;
  setupDiff: Difficulty;
  setSetupDiff: (diff: Difficulty) => void;
  onStartComputerGame: () => void;

  // Online mode props
  connectionState: ConnectionState;
  connectionError: string | null;
  onRetryConnect: () => void;
  selfSessionId: string;
  claimedUsername: string | null;
  usernameError: string | null;
  onClearUsernameError: () => void;
  onClaimUsername: (rawName: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  lobbyPlayers: LobbyPlayer[];
  outgoingChallenge: ChallengeOffer | null;
  incomingChallenge: ChallengeOffer | null;
  challengeFeedback: string | null;
  onSendChallenge: (target: LobbyPlayer, side: ColorPreference) => Promise<void>;
  onCancelChallenge: () => Promise<void>;
  onAcceptIncoming: () => Promise<void>;
  onDeclineIncoming: () => Promise<void>;
}

function secondsRemaining(expiresAt: number, now: number): number {
  return Math.max(0, Math.ceil((expiresAt - now) / 1000));
}

export function ChessOnlineModal({
  open,
  playMode,
  onSelectMode,
  sessionStarted,
  inActiveOnlineGame,
  onClose,
  onRequestExportReport,
  exportDisabled,
  viewMode,
  onChangeViewMode,
  surfaceStyle,
  reducedMotion,
  setupSide,
  setSetupSide,
  setupDiff,
  setSetupDiff,
  onStartComputerGame,
  connectionState,
  connectionError,
  onRetryConnect,
  selfSessionId,
  claimedUsername,
  usernameError,
  onClearUsernameError,
  onClaimUsername,
  lobbyPlayers,
  outgoingChallenge,
  incomingChallenge,
  challengeFeedback,
  onSendChallenge,
  onCancelChallenge,
  onAcceptIncoming,
  onDeclineIncoming,
}: ChessOnlineModalProps) {
  const [nameInput, setNameInput] = useState(claimedUsername ?? '');
  const [submittingName, setSubmittingName] = useState(false);
  const [localNameError, setLocalNameError] = useState<string | null>(null);
  const [challengeTarget, setChallengeTarget] = useState<LobbyPlayer | null>(null);
  const [challengeSide, setChallengeSide] = useState<ColorPreference>('random');
  const [sendingChallenge, setSendingChallenge] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!outgoingChallenge && !incomingChallenge) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [outgoingChallenge, incomingChallenge]);

  useEffect(() => {
    if (!challengeTarget) return;
    const stillFree = lobbyPlayers.find(
      (p) => p.sessionId === challengeTarget.sessionId && p.status === 'free',
    );
    if (!stillFree) {
      setChallengeTarget(null);
    }
  }, [challengeTarget, lobbyPlayers]);

  useEffect(() => {
    if (outgoingChallenge || incomingChallenge) {
      setChallengeTarget(null);
    }
  }, [outgoingChallenge, incomingChallenge]);

  if (!open) return null;

  const effectiveMode: PlayMode = CHESS_ONLINE_ENABLED ? playMode : 'computer';
  const canDismiss =
    (effectiveMode === 'computer' && sessionStarted) ||
    (effectiveMode === 'online' && inActiveOnlineGame);

  const otherPlayers = lobbyPlayers.filter((p) => p.sessionId !== selfSessionId);
  const activeError = localNameError || usernameError;

  const handleNameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingName) return;
    setSubmittingName(true);
    setLocalNameError(null);
    onClearUsernameError();
    const res = await onClaimUsername(nameInput);
    setSubmittingName(false);
    if (!res.ok) {
      setLocalNameError(res.error);
    }
  };

  const handleConfirmChallenge = async () => {
    if (!challengeTarget || sendingChallenge) return;
    setSendingChallenge(true);
    await onSendChallenge(challengeTarget, challengeSide);
    setSendingChallenge(false);
    setChallengeTarget(null);
  };

  const incomingSideHint = incomingChallenge
    ? incomingChallenge.challengerColorPref === 'random'
      ? 'Random sides'
      : `You play ${incomingChallenge.resolvedChallengerColor === 'w' ? 'Black' : 'White'}`
    : '';

  return (
    <motion.div
      initial={reducedMotion ? undefined : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reducedMotion ? undefined : { opacity: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.16 }}
      className="absolute inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.54)', fontFamily: STAGE_SANS }}
      role="dialog"
      aria-modal="true"
      aria-label="Chess menu"
    >
      <div
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-sm flex-col gap-4 overflow-y-auto rounded-2xl p-5 sm:p-6"
        style={surfaceStyle}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <h2
            className="text-xl font-medium tracking-[-0.02em] text-[var(--st-ink)]"
            style={{ fontFamily: STAGE_DISPLAY }}
          >
            {effectiveMode === 'online' ? 'Online chess' : 'Chess menu'}
          </h2>
          {canDismiss && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--st-ink)]/70 hover:bg-[var(--st-ink)]/10 hover:text-[var(--st-ink)]"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Computer / Online Segmented Choice (hidden when CHESS_ONLINE_ENABLED is false) */}
        {CHESS_ONLINE_ENABLED && (
          <div
            className="grid grid-cols-2 gap-1.5 rounded-full border border-[var(--st-ink)]/15 p-1"
            role="group"
            aria-label="Game mode"
          >
            <button
              type="button"
              aria-pressed={effectiveMode === 'computer'}
              onClick={() => onSelectMode('computer')}
              className={[
                'flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-sm font-medium transition-colors',
                effectiveMode === 'computer'
                  ? 'bg-[var(--st-ink)] text-[var(--st-bg)]'
                  : 'text-[var(--st-ink)]/70 hover:text-[var(--st-ink)]',
              ].join(' ')}
              style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
            >
              <Robot size={16} />
              <span>Computer</span>
            </button>
            <button
              type="button"
              aria-pressed={effectiveMode === 'online'}
              onClick={() => onSelectMode('online')}
              className={[
                'flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-sm font-medium transition-colors',
                effectiveMode === 'online'
                  ? 'bg-[var(--st-ink)] text-[var(--st-bg)]'
                  : 'text-[var(--st-ink)]/70 hover:text-[var(--st-ink)]',
              ].join(' ')}
              style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
            >
              <Users size={16} />
              <span>Online</span>
            </button>
          </div>
        )}

        {/* Board View Switch (local device preference only, never synced) */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--st-ink)]/65">Board view</span>
          <div
            className="grid grid-cols-2 gap-1 rounded-full border border-[var(--st-ink)]/15 p-0.5"
            role="group"
            aria-label="Board view"
          >
            <button
              type="button"
              aria-pressed={viewMode === '3d'}
              onClick={() => onChangeViewMode('3d')}
              className={[
                'inline-flex min-h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors',
                viewMode === '3d'
                  ? 'bg-[var(--st-ink)] text-[var(--st-bg)]'
                  : 'text-[var(--st-ink)]/70 hover:text-[var(--st-ink)]',
              ].join(' ')}
              style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
            >
              <Cube size={14} />
              <span>3D</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === '2d'}
              onClick={() => onChangeViewMode('2d')}
              className={[
                'inline-flex min-h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors',
                viewMode === '2d'
                  ? 'bg-[var(--st-ink)] text-[var(--st-bg)]'
                  : 'text-[var(--st-ink)]/70 hover:text-[var(--st-ink)]',
              ].join(' ')}
              style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
            >
              <SquaresFour size={14} />
              <span>Top-down</span>
            </button>
          </div>
        </div>

        {/* Computer Mode Body */}
        {effectiveMode === 'computer' && (
          <>
            <div className="flex flex-col gap-2">
              <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--st-ink)]/65">
                <User size={14} />
                Play as
              </span>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="Choose color">
                {SIDE_OPTIONS.map((opt) => {
                  const active = setupSide === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSetupSide(opt.id)}
                      className={[
                        'flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border text-sm font-medium transition-colors',
                        active
                          ? 'border-[var(--st-ink)] bg-[var(--st-ink)] text-[var(--st-bg)]'
                          : 'border-[var(--st-ink)]/18 text-[var(--st-ink)] hover:bg-[var(--st-ink)]/8',
                      ].join(' ')}
                      style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
                    >
                      {opt.id === 'random' && <Shuffle size={15} />}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--st-ink)]/65">
                <Robot size={14} />
                Computer strength
              </span>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="Choose difficulty">
                {DIFFICULTIES.map((opt) => {
                  const active = setupDiff === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSetupDiff(opt.id)}
                      className={[
                        'flex min-h-11 items-center justify-center whitespace-nowrap rounded-full border text-sm font-medium transition-colors',
                        active
                          ? 'border-[var(--st-ink)] bg-[var(--st-ink)] text-[var(--st-bg)]'
                          : 'border-[var(--st-ink)]/18 text-[var(--st-ink)] hover:bg-[var(--st-ink)]/8',
                      ].join(' ')}
                      style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[var(--st-ink)]/12 pt-3">
              <button
                type="button"
                disabled={exportDisabled}
                onClick={onRequestExportReport}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--st-ink)]/20 px-4 text-sm font-medium text-[var(--st-ink)] transition-colors hover:bg-[var(--st-ink)]/8 disabled:cursor-not-allowed disabled:opacity-40"
                style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
              >
                <FileText size={16} />
                <span>Export report</span>
              </button>

              <div className="flex items-center gap-2">
                {canDismiss && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full border border-[var(--st-ink)]/18 px-4 text-sm font-medium text-[var(--st-ink)] hover:bg-[var(--st-ink)]/8"
                    style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
                  >
                    Resume
                  </button>
                )}
                <button
                  type="button"
                  onClick={onStartComputerGame}
                  className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full bg-[var(--st-ink)] px-5 text-sm font-medium text-[var(--st-bg)] hover:opacity-90"
                  style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
                >
                  Start game
                </button>
              </div>
            </div>
          </>
        )}

        {/* Online Mode Body */}
        {effectiveMode === 'online' && (
          <div className="flex flex-col gap-3">
            {connectionState === 'connecting' && (
              <div className="flex flex-col items-center gap-3 py-5 text-center">
                <p className="text-sm font-medium text-[var(--st-ink)]/80">
                  Connecting to online lobby...
                </p>
                <button
                  type="button"
                  onClick={() => onSelectMode('computer')}
                  className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full border border-[var(--st-ink)]/18 px-4 text-sm font-medium text-[var(--st-ink)] hover:bg-[var(--st-ink)]/8"
                  style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
                >
                  Play Computer instead
                </button>
              </div>
            )}

            {connectionState === 'error' && (
              <div className="flex flex-col gap-3 py-2">
                <div className="flex items-start gap-2.5 text-sm text-[#B91C1C]">
                  <WifiSlash size={18} className="mt-0.5 shrink-0" />
                  <span>
                    {connectionError ??
                      'Could not connect to the online lobby. Computer play still works.'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onSelectMode('computer')}
                    className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full border border-[var(--st-ink)]/18 px-4 text-sm font-medium text-[var(--st-ink)] hover:bg-[var(--st-ink)]/8"
                    style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
                  >
                    Play Computer
                  </button>
                  <button
                    type="button"
                    onClick={onRetryConnect}
                    className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full bg-[var(--st-ink)] px-5 text-sm font-medium text-[var(--st-bg)] hover:opacity-90"
                    style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
                  >
                    Retry
                  </button>
                </div>
              </div>
            )}

            {connectionState === 'connected' && !claimedUsername && (
              <form onSubmit={handleNameSubmit} className="flex flex-col gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-[var(--st-ink)]/70">
                    Choose a username
                  </span>
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => {
                      setNameInput(e.target.value);
                      if (localNameError) setLocalNameError(null);
                      if (usernameError) onClearUsernameError();
                    }}
                    maxLength={16}
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="player_one"
                    className="min-h-11 w-full rounded-xl border border-[var(--st-ink)]/22 bg-transparent px-3.5 text-sm text-[var(--st-ink)] placeholder:text-[var(--st-ink)]/35 focus:border-[var(--st-ink)] focus:outline-none"
                  />
                </label>
                <p className="text-xs text-[var(--st-ink)]/55">
                  3 to 16 letters, numbers, or underscores. Active only while this tab stays open.
                </p>
                {activeError && (
                  <div className="flex items-start gap-2 text-xs font-medium text-[#B91C1C]">
                    <WarningCircle size={15} className="mt-0.5 shrink-0" />
                    <span>{activeError}</span>
                  </div>
                )}
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={submittingName}
                    className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full bg-[var(--st-ink)] px-5 text-sm font-medium text-[var(--st-bg)] hover:opacity-90 disabled:opacity-45"
                    style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
                  >
                    {submittingName ? 'Joining...' : 'Join lobby'}
                  </button>
                </div>
              </form>
            )}

            {connectionState === 'connected' && claimedUsername && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--st-ink)]/12 pb-2 text-xs text-[var(--st-ink)]/70">
                  <span className="truncate font-medium text-[var(--st-ink)]">
                    Signed in as {claimedUsername}
                  </span>
                  <span className="shrink-0 tabular-nums text-[var(--st-ink)]/55">
                    {otherPlayers.length} {otherPlayers.length === 1 ? 'player' : 'players'} online
                  </span>
                </div>

                {incomingChallenge && (
                  <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--st-ink)]/30 bg-[var(--st-ink)]/6 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[var(--st-ink)]">
                        {incomingChallenge.fromUsername} challenged you
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-medium tabular-nums text-[var(--st-ink)]">
                        <Clock size={13} />
                        {secondsRemaining(incomingChallenge.expiresAt, nowMs)}s
                      </span>
                    </div>
                    <p className="text-xs text-[var(--st-ink)]/75">{incomingSideHint}</p>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => void onDeclineIncoming()}
                        className="inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--st-ink)]/22 px-4 text-xs font-medium text-[var(--st-ink)] hover:bg-[var(--st-ink)]/8"
                        style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
                      >
                        <X size={14} />
                        <span>Decline</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onAcceptIncoming()}
                        className="inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--st-ink)] px-4 text-xs font-medium text-[var(--st-bg)] hover:opacity-90"
                        style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
                      >
                        <Check size={14} />
                        <span>Accept</span>
                      </button>
                    </div>
                  </div>
                )}

                {outgoingChallenge && (
                  <div className="flex flex-col gap-2 rounded-xl border border-[var(--st-ink)]/18 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[var(--st-ink)]">
                        Waiting for {outgoingChallenge.toUsername}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-medium tabular-nums text-[var(--st-ink)]">
                        <Clock size={13} />
                        {secondsRemaining(outgoingChallenge.expiresAt, nowMs)}s
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[var(--st-ink)]/65">
                      <span>
                        Side:{' '}
                        {outgoingChallenge.challengerColorPref === 'random'
                          ? 'Random'
                          : outgoingChallenge.challengerColorPref === 'w'
                            ? 'White'
                            : 'Black'}
                      </span>
                      <button
                        type="button"
                        onClick={() => void onCancelChallenge()}
                        className="font-medium text-[var(--st-ink)] underline-offset-2 hover:underline"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {challengeFeedback && !outgoingChallenge && !incomingChallenge && (
                  <p className="text-xs font-medium text-[var(--st-ink)]/80">{challengeFeedback}</p>
                )}

                {challengeTarget ? (
                  <div className="flex flex-col gap-3 rounded-xl border border-[var(--st-ink)]/18 p-3.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setChallengeTarget(null)}
                        aria-label="Back to player list"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--st-ink)]/70 hover:bg-[var(--st-ink)]/10"
                      >
                        <ArrowLeft size={16} />
                      </button>
                      <span className="text-sm font-medium text-[var(--st-ink)]">
                        Challenge {challengeTarget.username}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2" role="group" aria-label="Play as color">
                      {SIDE_OPTIONS.map((opt) => {
                        const active = challengeSide === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setChallengeSide(opt.id)}
                            className={[
                              'flex min-h-10 items-center justify-center gap-1 whitespace-nowrap rounded-full border text-xs font-medium transition-colors',
                              active
                                ? 'border-[var(--st-ink)] bg-[var(--st-ink)] text-[var(--st-bg)]'
                                : 'border-[var(--st-ink)]/18 text-[var(--st-ink)] hover:bg-[var(--st-ink)]/8',
                            ].join(' ')}
                            style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
                          >
                            {opt.id === 'random' && <Shuffle size={13} />}
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setChallengeTarget(null)}
                        className="inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-full border border-[var(--st-ink)]/18 px-4 text-xs font-medium text-[var(--st-ink)]"
                        style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        disabled={sendingChallenge}
                        onClick={() => void handleConfirmChallenge()}
                        className="inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--st-ink)] px-4 text-xs font-medium text-[var(--st-bg)] hover:opacity-90 disabled:opacity-45"
                        style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
                      >
                        <Sword size={14} />
                        <span>Send challenge</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex max-h-[38dvh] flex-col divide-y divide-[var(--st-ink)]/10 overflow-y-auto pr-1">
                    {otherPlayers.length === 0 ? (
                      <p className="py-6 text-center text-xs text-[var(--st-ink)]/55">
                        No other players online yet. Open /chess in another browser to play.
                      </p>
                    ) : (
                      otherPlayers.map((player) => {
                        const isFree = player.status === 'free';
                        const disabled =
                          !isFree || Boolean(outgoingChallenge) || Boolean(incomingChallenge);
                        return (
                          <div
                            key={player.sessionId}
                            className="flex min-h-12 items-center justify-between gap-2 py-2"
                          >
                            <div className="flex min-w-0 flex-col">
                              <span className="truncate text-sm font-medium text-[var(--st-ink)]">
                                {player.username}
                              </span>
                              <span
                                className={
                                  isFree
                                    ? 'text-xs font-medium text-[var(--st-ink)]'
                                    : 'text-xs text-[var(--st-ink)]/50'
                                }
                              >
                                {isFree ? 'Free' : 'Playing'}
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={disabled}
                              onClick={() => {
                                setChallengeSide('random');
                                setChallengeTarget(player);
                              }}
                              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--st-ink)]/22 px-3.5 text-xs font-medium text-[var(--st-ink)] transition-colors enabled:hover:border-[var(--st-ink)] enabled:hover:bg-[var(--st-ink)] enabled:hover:text-[var(--st-bg)] disabled:cursor-not-allowed disabled:opacity-35"
                              style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
                            >
                              <Sword size={14} />
                              <span>Challenge</span>
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-[var(--st-ink)]/12 pt-3">
                  <button
                    type="button"
                    disabled={exportDisabled}
                    onClick={onRequestExportReport}
                    className="inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--st-ink)]/20 px-3.5 text-xs font-medium text-[var(--st-ink)] transition-colors hover:bg-[var(--st-ink)]/8 disabled:cursor-not-allowed disabled:opacity-40"
                    style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
                  >
                    <FileText size={15} />
                    <span>Export report</span>
                  </button>
                  {canDismiss && (
                    <button
                      type="button"
                      onClick={onClose}
                      className="inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-full border border-[var(--st-ink)]/18 px-3.5 text-xs font-medium text-[var(--st-ink)] hover:bg-[var(--st-ink)]/8"
                      style={{ fontFamily: STAGE_DISPLAY, fontWeight: 500 }}
                    >
                      Resume
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
}
