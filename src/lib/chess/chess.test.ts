import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { ChessBoard2D } from '../../components/chess/ChessBoard2D';
import { ChessPieceSpecimenMatrix } from '../../components/chess/ChessPieceSvg';
import { chooseBestMove, perft0x88 } from './aiSearch';
import {
  isLightSquare,
  makeDoubleOutlineRingGeometry,
  makeSquareBorderGeometry,
  squareToCoords,
} from './boardScene';
import {
  advanceClockOnMove,
  CHESS_CLOCK_INITIAL_MS,
  CHESS_CLOCK_LOW_MS,
  computeLiveClockDisplay,
  createInitialClockState,
  formatClockMs,
  freezeClockAt,
  hasOnlyKing,
  reconcileRemoteClock,
  verifyRemoteTimeout,
} from './clock';
import { ChessGameState, formatOutcomeMessage, resolvePlayerColor } from './gameState';
import {
  analyzeCastlingForKing,
  buildHints,
  CHESS_HINTS_MODE_STORAGE_KEY,
  CHESS_HINTS_OPEN_STORAGE_KEY,
  formatSpecialMoveAnnouncement,
  loadHintsModePreference,
  loadHintsOpenPreference,
  resolveCastleByRookTap,
  saveHintsModePreference,
  saveHintsOpenPreference,
} from './hints';
import { CHESS_ONLINE_ENABLED } from './onlineConfig';
import {
  isUsernameAvailable,
  loadOnlineSession,
  parseChallengeOffer,
  parseLobbyPresenceState,
  parseMoveBroadcast,
  parseStateSyncBroadcast,
  parseTimeoutBroadcast,
  resolveUsernameWinner,
  saveOnlineSession,
  validateUsername,
} from './onlineLogic';
import { createPieceGeometrySet, geometriesForPiece, piecePartsForType } from './pieces';
import {
  CHESS_PIECE_SPRITES,
  PIECE_TYPES,
  renderAllPieceCombinationsMatrixSvg,
  renderPieceSvgInnerHtml,
} from './pieceSprites';
import {
  buildChessReportData,
  buildChessReportHtml,
  computeMaterialHistory,
  renderBoardDiagramSvg,
  renderMaterialGraphSvg,
} from './report';
import {
  CHESS_VIEW_STORAGE_KEY,
  loadChessViewPreference,
  saveChessViewPreference,
} from './viewPreference';

describe('chess game state and rules', () => {
  it('handles kingside and queenside castling and reports rook movement', () => {
    const game = new ChessGameState({
      fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',
      playerColor: 'w',
    });

    const targets = game.getLegalTargets('e1');
    const ks = targets.find((t) => t.to === 'g1');
    const qs = targets.find((t) => t.to === 'c1');
    expect(ks?.isCastle).toBe(true);
    expect(qs?.isCastle).toBe(true);

    const move = game.makeMove({ from: 'e1', to: 'g1' });
    expect(move).not.toBeNull();
    expect(move?.castleRook).toEqual({ from: 'h1', to: 'f1' });

    const snap = game.getSnapshot();
    expect(snap.pieces.find((p) => p.square === 'g1')?.type).toBe('k');
    expect(snap.pieces.find((p) => p.square === 'f1')?.type).toBe('r');
  });

  it('handles en passant capture and records capturedSquare accurately', () => {
    const game = new ChessGameState({ playerColor: 'w' });
    expect(game.makeMove({ from: 'e2', to: 'e4' })).not.toBeNull();
    expect(game.makeMove({ from: 'a7', to: 'a6' })).not.toBeNull();
    expect(game.makeMove({ from: 'e4', to: 'e5' })).not.toBeNull();
    expect(game.makeMove({ from: 'd7', to: 'd5' })).not.toBeNull();

    const targets = game.getLegalTargets('e5');
    const epTarget = targets.find((t) => t.to === 'd6');
    expect(epTarget).toBeDefined();
    expect(epTarget?.isEnPassant).toBe(true);
    expect(epTarget?.isCapture).toBe(true);

    const epMove = game.makeMove({ from: 'e5', to: 'd6' });
    expect(epMove).not.toBeNull();
    expect(epMove?.captured).toBe('p');
    expect(epMove?.capturedSquare).toBe('d5');

    const snap = game.getSnapshot();
    expect(snap.pieces.find((p) => p.square === 'd5')).toBeUndefined();
    expect(snap.pieces.find((p) => p.square === 'd6')?.color).toBe('w');
    expect(snap.captured.byWhite).toEqual(['p']);
    expect(snap.captured.advantageWhite).toBe(1);
  });

  it('detects and executes pawn promotion to any chosen piece', () => {
    for (const promo of ['q', 'r', 'b', 'n'] as const) {
      const game = new ChessGameState({
        fen: '4k3/P7/8/8/8/8/8/4K3 w - - 0 1',
        playerColor: 'w',
      });

      expect(game.isPromotionMove('a7', 'a8')).toBe(true);
      const targets = game.getLegalTargets('a7');
      expect(targets.find((t) => t.to === 'a8')?.isPromotion).toBe(true);

      const move = game.makeMove({ from: 'a7', to: 'a8', promotion: promo });
      expect(move?.promotion).toBe(promo);
      const promoted = game.getSnapshot().pieces.find((p) => p.square === 'a8');
      expect(promoted?.type).toBe(promo);
      expect(promoted?.color).toBe('w');
    }
  });

  it('detects check and checkmate (Scholar mate)', () => {
    const game = new ChessGameState({ playerColor: 'w' });
    expect(game.makeMove({ from: 'e2', to: 'e4' })).not.toBeNull();
    expect(game.makeMove({ from: 'e7', to: 'e5' })).not.toBeNull();
    expect(game.makeMove({ from: 'f1', to: 'c4' })).not.toBeNull();
    expect(game.makeMove({ from: 'b8', to: 'c6' })).not.toBeNull();
    expect(game.makeMove({ from: 'd1', to: 'h5' })).not.toBeNull();
    expect(game.makeMove({ from: 'g8', to: 'f6' })).not.toBeNull();
    const mateMove = game.makeMove({ from: 'h5', to: 'f7' });

    expect(mateMove).not.toBeNull();
    const snap = game.getSnapshot();
    expect(snap.inCheck).toBe(true);
    expect(snap.checkedKingSquare).toBe('e8');
    expect(snap.outcome).toEqual({ status: 'checkmate', winner: 'w' });
    expect(formatOutcomeMessage(snap.outcome, 'w')).toBe('Checkmate. You win.');
    expect(formatOutcomeMessage(snap.outcome, 'b')).toBe('Checkmate. Computer wins.');
  });

  it('detects stalemate', () => {
    const game = new ChessGameState({
      fen: '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1',
      playerColor: 'w',
    });
    // Qf7->g6 would be checkmate or Qf7->f6; let's play Qa7->c7 or similar: from 7k/5Q2/6K1 -> Qf8+? No, Qg7 is mate.
    // Play Kf6! Wait: Kg6->f6 leaves Black king on h8 with only g8? No, Qf7 guards g7,g8. Wait: Kf7? No, queen is on f7.
    // Setup direct stalemate after 1 move: White Queen on c7, King on f6, Black King on h8 -> Qg7 is mate, Qb7 -> ... wait.
    // Classic 1-move stalemate: 7k/5Q2/5K2/8/8/8/8/8 w -> Kg6 makes Black stalemate!
    const stalemateGame = new ChessGameState({
      fen: '7k/5Q2/5K2/8/8/8/8/8 w - - 0 1',
      playerColor: 'w',
    });
    expect(stalemateGame.makeMove({ from: 'f6', to: 'g6' })).not.toBeNull();
    const snap = stalemateGame.getSnapshot();
    expect(snap.inCheck).toBe(false);
    expect(snap.outcome).toEqual({ status: 'stalemate' });
    expect(formatOutcomeMessage(snap.outcome, 'w')).toBe('Stalemate. Draw.');
    expect(game.getSnapshot().outcome.status).toBe('playing');
  });

  it('undoes both player move and computer reply, and supports resign', () => {
    const game = new ChessGameState({ playerColor: 'w', difficulty: 'hard' });
    expect(game.getSnapshot().canUndo).toBe(false);

    game.makeMove({ from: 'e2', to: 'e4' });
    game.makeMove({ from: 'e7', to: 'e5' });
    expect(game.getSnapshot().plyCount).toBe(2);
    expect(game.getSnapshot().canUndo).toBe(true);

    const undone = game.undoPlayerTurn();
    expect(undone).toBe(2);
    expect(game.getSnapshot().plyCount).toBe(0);
    expect(game.getSnapshot().turn).toBe('w');

    game.makeMove({ from: 'd2', to: 'd4' });
    expect(game.resign()).toBe(true);
    const snap = game.getSnapshot();
    expect(snap.outcome).toEqual({ status: 'resigned', winner: 'b', loser: 'w' });
    expect(snap.canUndo).toBe(false);
    expect(snap.canResign).toBe(false);
    expect(game.makeMove({ from: 'd7', to: 'd5' })).toBeNull();
  });

  it('serializes and restores full move history via PGN/FEN', () => {
    const game = new ChessGameState({ playerColor: 'b', colorPreference: 'random', difficulty: 'hard' });
    game.makeMove({ from: 'e2', to: 'e4' });
    game.makeMove({ from: 'c7', to: 'c5' });
    const persisted = game.toPersisted();

    const restored = new ChessGameState({
      pgn: persisted.pgn,
      fen: persisted.fen,
      playerColor: persisted.playerColor,
      colorPreference: persisted.colorPreference,
      difficulty: persisted.difficulty,
      resignedBy: persisted.resignedBy,
    });

    const snap = restored.getSnapshot();
    expect(snap.fen).toBe(game.getSnapshot().fen);
    expect(snap.movePairs).toEqual([{ moveNumber: 1, white: 'e4', black: 'c5' }]);
    expect(snap.playerColor).toBe('b');
    expect(snap.colorPreference).toBe('random');
    expect(snap.difficulty).toBe('hard');
  });

  it('resolves color preferences properly', () => {
    expect(resolvePlayerColor('w')).toBe('w');
    expect(resolvePlayerColor('b')).toBe('b');
    expect(resolvePlayerColor('random', () => 0.1)).toBe('w');
    expect(resolvePlayerColor('random', () => 0.9)).toBe('b');
  });
});

describe('0x88 AI search engine', () => {
  it('matches chess.js perft counts on starting position and Kiwipete', () => {
    const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    expect(perft0x88(startFen, 1)).toBe(20);
    expect(perft0x88(startFen, 2)).toBe(400);
    expect(perft0x88(startFen, 3)).toBe(8902);

    // Kiwipete covers castling, en passant, promotions, and discovered checks
    const kiwipeteFen = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
    const chess = new Chess(kiwipeteFen);
    expect(perft0x88(kiwipeteFen, 1)).toBe(chess.moves().length);
    expect(perft0x88(kiwipeteFen, 2)).toBe(2039);
  });

  it('finds mate-in-1 across difficulties and completes well under 3 seconds', () => {
    const mateInOneFen = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1'; // Rd8#
    for (const diff of ['easy', 'medium', 'hard'] as const) {
      const t0 = performance.now();
      const move = chooseBestMove(mateInOneFen, diff, () => 0.5);
      const elapsed = performance.now() - t0;
      expect(move).toEqual({ from: 'd1', to: 'd8', promotion: undefined });
      expect(elapsed).toBeLessThan(2800);
    }
  });

  it('completes middlegame search well within 3 second budget on Hard', () => {
    const middlegameFen = 'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/PP2BPPP/R1BQ1RK1 w - - 0 8';
    const t0 = performance.now();
    const move = chooseBestMove(middlegameFen, 'hard');
    const elapsed = performance.now() - t0;
    expect(move).not.toBeNull();
    expect(elapsed).toBeLessThan(2800);

    const chess = new Chess(middlegameFen);
    expect(chess.move(move!)).not.toBeNull();
  });
});

describe('3D board coordinates and piece geometry', () => {
  it('maps chess squares to standard right-handed board coordinates and colors', () => {
    expect(isLightSquare(0, 0)).toBe(false); // a1 is dark (sage)
    expect(isLightSquare(7, 0)).toBe(true); // h1 is light (cream)
    expect(isLightSquare(3, 0)).toBe(true); // d1 (White Queen) is light
    expect(isLightSquare(3, 7)).toBe(false); // d8 (Black Queen) is dark

    expect(squareToCoords('a1')).toEqual({ file: 0, rank: 0, x: -3.5, z: 3.5 });
    expect(squareToCoords('h8')).toEqual({ file: 7, rank: 7, x: 3.5, z: -3.5 });
  });

  it('builds and disposes procedural geometries and cached EdgesGeometry for all six piece types', () => {
    const set = createPieceGeometrySet();
    for (const type of ['p', 'r', 'n', 'b', 'q', 'k'] as const) {
      const geos = geometriesForPiece(set, type);
      const parts = piecePartsForType(set, type);
      expect(geos.length).toBeGreaterThanOrEqual(2);
      expect(parts.length).toBe(geos.length);

      let totalEdgeVertices = 0;
      for (const pt of parts) {
        expect(pt.meshGeo.attributes.position.count).toBeGreaterThan(10);
        expect(pt.meshGeo.boundingBox).not.toBeNull();
        totalEdgeVertices += pt.edgeGeo.attributes.position?.count ?? 0;
      }
      expect(totalEdgeVertices).toBeGreaterThan(20);
    }
    set.dispose();

    const outlineGeo = makeDoubleOutlineRingGeometry(0.398, 0.45, 0.011, 64);
    expect(outlineGeo.attributes.position.count).toBe((64 + 1) * 4);
    expect(outlineGeo.index?.count).toBe(64 * 12);
    outlineGeo.dispose();

    const borderGeo = makeSquareBorderGeometry(0.496, 0.458);
    expect(borderGeo.attributes.position.count).toBeGreaterThanOrEqual(8);
    expect(borderGeo.attributes.normal.getY(0)).toBeCloseTo(1, 5);
    borderGeo.dispose();
  });
});

describe('2D piece symbols and same-colour square legibility', () => {
  it('defines double outlines, contrasting details, and a solid king cross across all 24 piece-on-square combinations', () => {
    for (const type of PIECE_TYPES) {
      const def = CHESS_PIECE_SPRITES[type];
      expect(def.silhouettePaths.length).toBeGreaterThanOrEqual(1);
      expect(def.detailPaths.length).toBeGreaterThanOrEqual(4);
    }
    expect(CHESS_PIECE_SPRITES.n.accentDots?.length).toBe(1);
    expect(CHESS_PIECE_SPRITES.k.silhouettePaths.length).toBe(2); // cross polygon + crown/body

    const matrixSvg = renderAllPieceCombinationsMatrixSvg();
    for (const color of ['w', 'b'] as const) {
      for (const type of PIECE_TYPES) {
        expect(matrixSvg).toContain(`data-combo="${color}-${type}-on-ivory"`);
        expect(matrixSvg).toContain(`data-combo="${color}-${type}-on-charcoal"`);
      }
    }
    expect(matrixSvg).toContain('non-scaling-stroke');
    expect(matrixSvg).toContain('#F0F2EE');
    expect(matrixSvg).toContain('#111111');

    const reactSpecimenHtml = renderToStaticMarkup(createElement(ChessPieceSpecimenMatrix));
    expect(reactSpecimenHtml).toContain('data-testid="chess-piece-specimen-matrix"');
    expect(reactSpecimenHtml).toContain('data-combo="w-k-on-ivory"');
    expect(reactSpecimenHtml).toContain('data-combo="b-k-on-charcoal"');

    // Scale-aware compact icon strokes still include both halo and contrasting outline
    const miniWhiteKing = renderPieceSvgInnerHtml('k', 'w', 18);
    expect(miniWhiteKing).toContain('stroke="#F0F2EE"');
    expect(miniWhiteKing).toContain('stroke="#111111"');
  });

  it('layers last-move amber, selected emerald, check red, and blue legal indicators in bottom-to-top order in 2D', () => {
    const game = new ChessGameState({
      fen: '4k3/8/8/8/4r3/8/4K3/8 w - - 0 1',
      playerColor: 'w',
    });
    const html = renderToStaticMarkup(
      createElement(ChessBoard2D, {
        pieces: game.getSnapshot().pieces,
        orientation: 'w',
        selectedSquare: 'e2',
        legalTargets: [
          { to: 'd2', isCapture: false, isPromotion: false, isEnPassant: false, isCastle: false },
          { to: 'e3', isCapture: false, isPromotion: false, isEnPassant: false, isCastle: false },
          { to: 'f2', isCapture: true, isPromotion: false, isEnPassant: false, isCastle: false },
          { to: 'g1', isCapture: false, isPromotion: false, isEnPassant: false, isCastle: true, castleSide: 'k' },
        ],
        lastMove: { from: 'e1', to: 'e2' },
        checkedKingSquare: 'e2',
        reducedMotion: true,
        dark: true,
        onSquareTap: () => {},
      }),
    );

    const lastFromIdx = html.indexOf('fill="#C88B0F" fill-opacity="0.35"');
    const lastToIdx = html.indexOf('fill="#C88B0F" fill-opacity="0.5"');
    const selFillIdx = html.indexOf('fill="#047554" fill-opacity="0.45"');
    const selBorderIdx = html.indexOf('stroke="#047554" stroke-width="3"');
    const checkIdx = html.indexOf('fill="#B91C1C" fill-opacity="0.82"');
    const pieceIdx = html.indexOf('<use href=');
    const legalDotIdx = html.indexOf('fill="#2F6FDB" stroke="#1E4FA8"');
    const legalRingIdx = html.indexOf('stroke="#2F6FDB" stroke-width="4"');

    expect(lastFromIdx).toBeGreaterThan(-1);
    expect(lastToIdx).toBeGreaterThan(-1);
    expect(selFillIdx).toBeGreaterThan(lastToIdx);
    expect(selBorderIdx).toBeGreaterThan(selFillIdx);
    expect(checkIdx).toBeGreaterThan(selBorderIdx);
    expect(pieceIdx).toBeGreaterThan(checkIdx);
    expect(legalDotIdx).toBeGreaterThan(pieceIdx);
    expect(legalRingIdx).toBeGreaterThan(pieceIdx);
    expect(html).toContain('stroke="#2F6FDB" stroke-width="1.5"');
    expect(html).toContain('>O-O<');
  });
});

describe('online chess rules, lobby logic, and resync', () => {
  it('exposes the CHESS_ONLINE_ENABLED flag and validates username format & case-insensitive uniqueness', () => {
    expect(typeof CHESS_ONLINE_ENABLED).toBe('boolean');

    expect(validateUsername('ab').valid).toBe(false);
    expect(validateUsername('12345678901234567').valid).toBe(false);
    expect(validateUsername('alice-bob').valid).toBe(false);
    expect(validateUsername('alice bob').valid).toBe(false);
    expect(validateUsername('  Alice_01 ')).toEqual({ valid: true, username: 'Alice_01' });

    const players = [
      {
        sessionId: 's1',
        username: 'Alice_01',
        usernameLower: 'alice_01',
        claimedAt: 1000,
        status: 'free' as const,
        gameId: null,
      },
    ];
    expect(isUsernameAvailable(players, 'alice_01', 's2')).toBe(false);
    expect(isUsernameAvailable(players, 'ALICE_01', 's1')).toBe(true);
    expect(isUsernameAvailable(players, 'Bob_99', 's2')).toBe(true);
  });

  it('resolves simultaneous username claims in favor of the earlier claim', () => {
    const rawPresence = {
      s2: [
        {
          sessionId: 's2',
          username: 'Sam',
          claimedAt: 2050,
          status: 'free',
          gameId: null,
        },
      ],
      s1: [
        {
          sessionId: 's1',
          username: 'sam',
          claimedAt: 2000,
          status: 'playing',
          gameId: 'g-1',
        },
      ],
    };

    const parsed = parseLobbyPresenceState(rawPresence);
    const winner = resolveUsernameWinner(parsed.rawClaims, 'sam');
    expect(winner?.sessionId).toBe('s1');
    expect(parsed.players).toHaveLength(1);
    expect(parsed.players[0].sessionId).toBe('s1');
    expect(parsed.players[0].status).toBe('playing');
  });

  it('validates remote moves against turn, move number, and chess.js legality, and disables undo online', () => {
    const game = new ChessGameState({ onlineMode: true, playerColor: 'w' });

    // Cannot apply Black move when it is White's turn
    expect(
      game.applyRemoteMove({ from: 'e7', to: 'e5', moveNumber: 1 }),
    ).toEqual({ ok: false, reason: 'wrong-turn' });

    expect(game.makeMove({ from: 'e2', to: 'e4' })).not.toBeNull();
    // Online mode disables undo
    expect(game.getSnapshot().canUndo).toBe(false);
    expect(game.undoPlayerTurn()).toBe(0);

    // Duplicate move number ignored
    expect(
      game.applyRemoteMove({ from: 'e7', to: 'e5', moveNumber: 1 }),
    ).toEqual({ ok: false, reason: 'duplicate-ply' });

    // Gap move number triggers resync instead of applying
    expect(
      game.applyRemoteMove({ from: 'g8', to: 'f6', moveNumber: 4 }),
    ).toEqual({ ok: false, reason: 'gap-ply' });

    // Illegal move ignored
    expect(
      game.applyRemoteMove({ from: 'e7', to: 'e4', moveNumber: 2 }),
    ).toEqual({ ok: false, reason: 'illegal' });

    // Valid Black reply on moveNumber 2 succeeds
    const applied = game.applyRemoteMove({ from: 'e7', to: 'e5', moveNumber: 2 });
    expect(applied.ok).toBe(true);
    expect(game.getSnapshot().plyCount).toBe(2);
  });

  it('reconciles missed moves from PGN without duplicating or accepting tampered history', () => {
    const remoteSource = new Chess();
    remoteSource.move('e4');
    remoteSource.move('e5');
    remoteSource.move('Nf3');
    remoteSource.move('Nc6');
    const fullPgn = remoteSource.pgn();

    const local = new ChessGameState({ onlineMode: true, playerColor: 'w' });
    local.makeMove({ from: 'e2', to: 'e4' });
    local.applyRemoteMove({ from: 'e7', to: 'e5', moveNumber: 2 });

    // Tampered PGN (replaces 1.e4 with 1.d4) must be rejected
    const tampered = new Chess();
    tampered.move('d4');
    tampered.move('d5');
    expect(local.reconcileFromRemotePgn(tampered.pgn())).toEqual({
      updated: false,
      valid: false,
      reason: 'history-mismatch',
    });

    // Valid extending PGN brings local from 2 plies -> 4 plies cleanly
    expect(local.reconcileFromRemotePgn(fullPgn)).toEqual({
      updated: true,
      valid: true,
    });
    expect(local.getSnapshot().plyCount).toBe(4);
    expect(local.getSnapshot().movePairs).toEqual([
      { moveNumber: 1, white: 'e4', black: 'e5' },
      { moveNumber: 2, white: 'Nf3', black: 'Nc6' },
    ]);

    // Idempotent if called again with same PGN
    expect(local.reconcileFromRemotePgn(fullPgn)).toEqual({
      updated: false,
      valid: true,
    });
  });

  it('supports draw by agreement and 60s disconnect claim win outcomes', () => {
    const g1 = new ChessGameState({ onlineMode: true, playerColor: 'w' });
    expect(g1.acceptDraw()).toBe(true);
    expect(formatOutcomeMessage(g1.getSnapshot().outcome, 'w', 'Bob')).toBe(
      'Draw by agreement.',
    );

    const g2 = new ChessGameState({ onlineMode: true, playerColor: 'b' });
    expect(g2.claimAbandonment('b')).toBe(true);
    expect(formatOutcomeMessage(g2.getSnapshot().outcome, 'b', 'Alice')).toBe(
      'Alice disconnected. You win.',
    );
  });

  it('keeps online name, sessionId, and match in sessionStorage across refreshes', () => {
    const map = new Map<string, string>();
    const memoryStorage: Pick<Storage, 'getItem' | 'setItem'> = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };

    const initial = loadOnlineSession(memoryStorage);
    expect(initial.mode).toBe('computer');
    expect(initial.sessionId.length).toBeGreaterThan(5);

    saveOnlineSession(
      {
        version: 1,
        mode: 'online',
        sessionId: initial.sessionId,
        username: 'Alice_9',
        claimedAt: 5000,
        activeGame: {
          gameId: 'game-abc',
          playerColor: 'b',
          opponentSessionId: 'opp-1',
          opponentUsername: 'Bob',
          pgn: '1. e4 e5',
          fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
          plyCount: 2,
          resignedBy: null,
          drawAgreed: false,
          abandonedWinner: null,
          timedOutBy: null,
          timeoutDraw: false,
          whiteMs: 600_000,
          blackMs: 600_000,
          lastMoveAt: null,
        },
      },
      memoryStorage,
    );

    const restored = loadOnlineSession(memoryStorage);
    expect(restored.mode).toBe('online');
    expect(restored.sessionId).toBe(initial.sessionId);
    expect(restored.username).toBe('Alice_9');
    expect(restored.activeGame?.gameId).toBe('game-abc');
    expect(restored.activeGame?.plyCount).toBe(2);
  });

  it('validates broadcast payload shapes strictly', () => {
    expect(parseMoveBroadcast({ gameId: 'g1', senderSessionId: 's1', moveNumber: 0, from: 'e2', to: 'e4' })).toBeNull();
    expect(parseMoveBroadcast({ gameId: 'g1', senderSessionId: 's1', moveNumber: 1, from: 'e2', to: 'e4' })).not.toBeNull();
    expect(parseStateSyncBroadcast({ gameId: 'g1', senderSessionId: 's1', pgn: '', plyCount: 0 })).not.toBeNull();
    expect(parseChallengeOffer({ challengeId: 'c1', gameId: 'g1', fromSessionId: 's1', fromUsername: 'Alice', toSessionId: 's2', toUsername: 'Bob', expiresAt: 999999 })).not.toBeNull();
  });
});

describe('move-list notation and report material graph data', () => {
  it('formats standard move-list notation pairs including captures, castling, and check', () => {
    const game = new ChessGameState({ playerColor: 'w', difficulty: 'medium' });
    const seq = [
      { from: 'e2', to: 'e4' },     // 1. e4
      { from: 'e7', to: 'e5' },     // 1... e5
      { from: 'g1', to: 'f3' },     // 2. Nf3
      { from: 'b8', to: 'c6' },     // 2... Nc6
      { from: 'f1', to: 'b5' },     // 3. Bb5
      { from: 'a7', to: 'a6' },     // 3... a6
      { from: 'b5', to: 'c6' },     // 4. Bxc6
      { from: 'd7', to: 'c6' },     // 4... dxc6
      { from: 'e1', to: 'g1' },     // 5. O-O
      { from: 'f8', to: 'c5' },     // 5... Bc5
      { from: 'f3', to: 'e5' },     // 6. Nxe5
      { from: 'c5', to: 'f2' },     // 6... Bxf2+
    ] as const;

    for (const m of seq) {
      expect(game.makeMove({ from: m.from, to: m.to })).not.toBeNull();
    }

    const snap = game.getSnapshot();
    expect(snap.movePairs).toEqual([
      { moveNumber: 1, white: 'e4', black: 'e5' },
      { moveNumber: 2, white: 'Nf3', black: 'Nc6' },
      { moveNumber: 3, white: 'Bb5', black: 'a6' },
      { moveNumber: 4, white: 'Bxc6', black: 'dxc6' },
      { moveNumber: 5, white: 'O-O', black: 'Bc5' },
      { moveNumber: 6, white: 'Nxe5', black: 'Bxf2+' },
    ]);
  });

  it('computes per-half-move material balance graph points from move history without engine searches', () => {
    const game = new ChessGameState({ playerColor: 'w', difficulty: 'hard' });
    // 1. e4 d5 2. exd5 (+1 White) Qxf5? No, 2... Qxd5 (0) 3. Nc3 Qd8 4. Bb5+ c6
    expect(game.makeMove({ from: 'e2', to: 'e4' })).not.toBeNull();
    expect(game.makeMove({ from: 'd7', to: 'd5' })).not.toBeNull();
    expect(game.makeMove({ from: 'e4', to: 'd5' })).not.toBeNull();
    expect(game.makeMove({ from: 'd8', to: 'd5' })).not.toBeNull();
    expect(game.makeMove({ from: 'f1', to: 'b5' })).not.toBeNull(); // Bb5+

    const snap = game.getSnapshot();
    const series = computeMaterialHistory(snap.history);

    expect(series).toHaveLength(6); // starting pos + 5 plies
    expect(series[0]).toEqual({ ply: 0, moveNumber: 0, balance: 0, isCheck: false });
    expect(series[1]).toMatchObject({ ply: 1, moveNumber: 1, side: 'w', san: 'e4', balance: 0, isCheck: false });
    expect(series[2]).toMatchObject({ ply: 2, moveNumber: 1, side: 'b', san: 'd5', balance: 0, isCheck: false });
    expect(series[3]).toMatchObject({ ply: 3, moveNumber: 2, side: 'w', san: 'exd5', balance: 1, isCheck: false });
    expect(series[4]).toMatchObject({ ply: 4, moveNumber: 2, side: 'b', san: 'Qxd5', balance: 0, isCheck: false });
    expect(series[5]).toMatchObject({ ply: 5, moveNumber: 3, side: 'w', san: 'Bb5+', balance: 0, isCheck: true });

    const graphSvg = renderMaterialGraphSvg(series);
    expect(graphSvg).toContain('<svg');
    expect(graphSvg).toContain('<polyline');
    expect(graphSvg).toContain('#B91C1C'); // check dot highlight
    expect(graphSvg).toContain('White advantage');
    expect(graphSvg).toContain('Black advantage');
  });

  it('builds anonymous light-paper HTML report at any point in a game without key moments or branding', () => {
    const game = new ChessGameState({ playerColor: 'b', difficulty: 'easy' });
    game.makeMove({ from: 'e2', to: 'e4' });
    game.makeMove({ from: 'e7', to: 'e5' });
    const snap = game.getSnapshot();

    const data = buildChessReportData({
      exportedAt: Date.UTC(2026, 3, 15, 10, 30),
      durationMs: 125_000,
      difficulty: snap.difficulty,
      playMode: 'computer',
      playerColor: snap.playerColor,
      outcome: snap.outcome,
      pieces: snap.pieces,
      history: snap.history,
      movePairs: snap.movePairs,
      captured: snap.captured,
      checkedKingSquare: snap.checkedKingSquare,
    });

    expect(data.resultLabel).toBe('In progress');
    expect(data.difficultyLabel).toBe('Easy');
    expect(data.durationLabel).toBe('2m 05s');
    expect(data.moveCountLabel).toBe('1 move (2 half-moves)');

    const boardSvg = renderBoardDiagramSvg(data);
    expect(boardSvg).toContain('#F0F2EE');
    expect(boardSvg).toContain('#1A1A1A');

    const html = buildChessReportHtml(data);
    expect(html).toContain('@page');
    expect(html).toContain('size: A4');
    expect(html).toContain('#F0F2EE');
    expect(html).toContain('#0B0B0B');
    expect(html).toContain('Syne Report');
    expect(html).toContain('DM Sans Report');
    expect(html).toContain('font-weight: 500');
    expect(html).toContain('font-weight: 600');
    expect(html).not.toContain('font-weight: 700');
    expect(html).not.toContain('font-weight: 800');
    expect(html).not.toContain('Fieldr');
    expect(html.toLowerCase()).not.toContain('key moments');
  });
});

describe('local view preference storage', () => {
  it('loads and saves chess-view preference safely without throwing', () => {
    const map = new Map<string, string>();
    const storage: Pick<Storage, 'getItem' | 'setItem'> = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };

    expect(loadChessViewPreference(storage)).toBe('3d');

    saveChessViewPreference('2d', storage);
    expect(map.get(CHESS_VIEW_STORAGE_KEY)).toBe('2d');
    expect(loadChessViewPreference(storage)).toBe('2d');

    saveChessViewPreference('3d', storage);
    expect(loadChessViewPreference(storage)).toBe('3d');

    map.set(CHESS_VIEW_STORAGE_KEY, 'invalid-mode');
    expect(loadChessViewPreference(storage)).toBe('3d');

    const brokenStorage: Pick<Storage, 'getItem' | 'setItem'> = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(loadChessViewPreference(brokenStorage)).toBe('3d');
    expect(() => saveChessViewPreference('2d', brokenStorage)).not.toThrow();
  });
});

describe('castling tap UX, undo special moves, and report special notation', () => {
  it('resolves castling when tapping king -> rook or rook -> king, and rejects illegal castle taps', () => {
    const game = new ChessGameState({
      fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',
      playerColor: 'w',
    });
    const snap = game.getSnapshot();

    // e1 -> h1 (kingside) and h1 -> e1
    expect(
      resolveCastleByRookTap({
        selectedSquare: 'e1',
        tappedSquare: 'h1',
        playerColor: 'w',
        pieces: snap.pieces,
        getLegalTargets: (sq) => game.getLegalTargets(sq),
      }),
    ).toEqual({ from: 'e1', to: 'g1' });

    expect(
      resolveCastleByRookTap({
        selectedSquare: 'h1',
        tappedSquare: 'e1',
        playerColor: 'w',
        pieces: snap.pieces,
        getLegalTargets: (sq) => game.getLegalTargets(sq),
      }),
    ).toEqual({ from: 'e1', to: 'g1' });

    // e1 -> a1 (queenside) and a1 -> e1
    expect(
      resolveCastleByRookTap({
        selectedSquare: 'e1',
        tappedSquare: 'a1',
        playerColor: 'w',
        pieces: snap.pieces,
        getLegalTargets: (sq) => game.getLegalTargets(sq),
      }),
    ).toEqual({ from: 'e1', to: 'c1' });

    expect(
      resolveCastleByRookTap({
        selectedSquare: 'a1',
        tappedSquare: 'e1',
        playerColor: 'w',
        pieces: snap.pieces,
        getLegalTargets: (sq) => game.getLegalTargets(sq),
      }),
    ).toEqual({ from: 'e1', to: 'c1' });

    // Blocked queenside right returns null
    const noQueenside = new ChessGameState({
      fen: 'r3k2r/8/8/8/8/8/8/R3K2R w K - 0 1',
      playerColor: 'w',
    });
    expect(
      resolveCastleByRookTap({
        selectedSquare: 'a1',
        tappedSquare: 'e1',
        playerColor: 'w',
        pieces: noQueenside.getSnapshot().pieces,
        getLegalTargets: (sq) => noQueenside.getLegalTargets(sq),
      }),
    ).toBeNull();
  });

  it('announces castle and en passant in human status copy and restores Undo cleanly after castle, en passant, and promotion', () => {
    // 1. Castling Undo
    const castleGame = new ChessGameState({
      fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',
      playerColor: 'w',
    });
    const beforeCastleFen = castleGame.getSnapshot().fen;
    const castleRec = castleGame.makeMove({ from: 'e1', to: 'g1' })!;
    expect(formatSpecialMoveAnnouncement(castleRec)).toBe('White castled kingside');
    expect(castleGame.makeMove({ from: 'e8', to: 'c8' })).not.toBeNull();
    expect(castleGame.undoPlayerTurn()).toBe(2);
    expect(castleGame.getSnapshot().fen).toBe(beforeCastleFen);
    expect(castleGame.getSnapshot().pieces.find((p) => p.square === 'h1')?.type).toBe('r');

    // 2. En passant Undo
    const epGame = new ChessGameState({ playerColor: 'w' });
    epGame.makeMove({ from: 'e2', to: 'e4' });
    epGame.makeMove({ from: 'a7', to: 'a6' });
    epGame.makeMove({ from: 'e4', to: 'e5' });
    epGame.makeMove({ from: 'd7', to: 'd5' });
    const beforeEpFen = epGame.getSnapshot().fen;
    const epRec = epGame.makeMove({ from: 'e5', to: 'd6' })!;
    expect(formatSpecialMoveAnnouncement(epRec)).toBe('En passant capture');
    epGame.makeMove({ from: 'a6', to: 'a5' });
    expect(epGame.undoPlayerTurn()).toBe(2);
    expect(epGame.getSnapshot().fen).toBe(beforeEpFen);
    expect(epGame.getSnapshot().pieces.find((p) => p.square === 'd5')?.type).toBe('p');
    expect(epGame.getSnapshot().captured.byWhite).toEqual([]);

    // 3. Promotion-with-capture Undo
    const promoGame = new ChessGameState({
      fen: '1n2k3/2P5/8/8/8/8/8/4K3 w - - 0 1',
      playerColor: 'w',
    });
    const beforePromoFen = promoGame.getSnapshot().fen;
    promoGame.makeMove({ from: 'c7', to: 'b8', promotion: 'q' });
    expect(promoGame.getSnapshot().pieces.find((p) => p.square === 'b8')?.type).toBe('q');
    expect(promoGame.makeMove({ from: 'e8', to: 'e7' })).not.toBeNull();
    expect(promoGame.undoPlayerTurn()).toBe(2);
    expect(promoGame.getSnapshot().fen).toBe(beforePromoFen);
    expect(promoGame.getSnapshot().pieces.find((p) => p.square === 'c7')?.type).toBe('p');
    expect(promoGame.getSnapshot().pieces.find((p) => p.square === 'b8')?.type).toBe('n');
  });

  it('shows O-O, O-O-O, e.p., =Q, and timeout result accurately in the Export report', () => {
    const game = new ChessGameState({ playerColor: 'w', onlineMode: true });
    const seq = [
      { from: 'e2', to: 'e4' },
      { from: 'b7', to: 'b6' },
      { from: 'e4', to: 'e5' },
      { from: 'd7', to: 'd5' },
      { from: 'e5', to: 'd6' }, // exd6 e.p.
      { from: 'c8', to: 'b7' },
      { from: 'g1', to: 'f3' },
      { from: 'b8', to: 'c6' },
      { from: 'f1', to: 'b5' },
      { from: 'd8', to: 'd7' },
      { from: 'e1', to: 'g1' }, // O-O
      { from: 'e8', to: 'c8' }, // O-O-O
      { from: 'd6', to: 'e7' }, // dxe7
      { from: 'h7', to: 'h6' },
      { from: 'e7', to: 'f8', promotion: 'q' as const }, // exf8=Q
    ] as const;

    for (const mv of seq) {
      expect(game.makeMove(mv)).not.toBeNull();
    }

    game.applyTimeout('b');
    const snap = game.getSnapshot();
    const data = buildChessReportData({
      exportedAt: Date.UTC(2026, 4, 1),
      durationMs: 90_000,
      difficulty: 'medium',
      playMode: 'online',
      playerColor: 'w',
      outcome: snap.outcome,
      pieces: snap.pieces,
      history: snap.history,
      movePairs: snap.movePairs,
      captured: snap.captured,
      checkedKingSquare: snap.checkedKingSquare,
    });

    expect(data.resultLabel).toBe('White wins (Time)');
    const html = buildChessReportHtml(data);
    expect(html).toContain('exd6 e.p.');
    expect(html).toContain('O-O');
    expect(html).toContain('O-O-O');
    expect(html).toContain('=Q');
  });
});

describe('rules-only collapsible hint box and castling reason diagnostics', () => {
  it('computes all six exact castling unavailability reasons from FEN and history', () => {
    // 1. King has moved (explicitly via history even if king returned to e1)
    const movedKing = new ChessGameState({ playerColor: 'w' });
    movedKing.makeMove({ from: 'e2', to: 'e4' });
    movedKing.makeMove({ from: 'e7', to: 'e5' });
    movedKing.makeMove({ from: 'e1', to: 'e2' });
    movedKing.makeMove({ from: 'b8', to: 'c6' });
    movedKing.makeMove({ from: 'e2', to: 'e1' });
    movedKing.makeMove({ from: 'a7', to: 'a6' });
    const kMovedRes = analyzeCastlingForKing(
      movedKing.getSnapshot().fen,
      'w',
      movedKing.getSnapshot().history,
    );
    expect(kMovedRes.kingside).toEqual({ legal: false, reason: 'king has moved' });
    expect(kMovedRes.queenside).toEqual({ legal: false, reason: 'king has moved' });

    // 2. That rook has moved (h1 moved while queenside right Q still exists)
    const rMovedRes = analyzeCastlingForKing('r3k2r/8/8/8/8/8/8/R3K2R w Qkq - 0 1', 'w');
    expect(rMovedRes.kingside).toEqual({ legal: false, reason: 'that rook has moved' });
    expect(rMovedRes.queenside).toEqual({ legal: true });

    // 3. Pieces in between
    const blockedRes = analyzeCastlingForKing('r3k2r/8/8/8/8/8/8/R2NK1NR w KQkq - 0 1', 'w');
    expect(blockedRes.kingside).toEqual({ legal: false, reason: 'pieces in between' });
    expect(blockedRes.queenside).toEqual({ legal: false, reason: 'pieces in between' });

    // 4. King is in check
    const inCheckRes = analyzeCastlingForKing('4r2k/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'w');
    expect(inCheckRes.kingside).toEqual({ legal: false, reason: 'king is in check' });
    expect(inCheckRes.queenside).toEqual({ legal: false, reason: 'king is in check' });

    // 5. King would pass through an attacked square (f1 and d1 attacked)
    const passRes = analyzeCastlingForKing('3r1r1k/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'w');
    expect(passRes.kingside).toEqual({
      legal: false,
      reason: 'king would pass through an attacked square',
    });
    expect(passRes.queenside).toEqual({
      legal: false,
      reason: 'king would pass through an attacked square',
    });

    // 6. King would land on an attacked square (g1 and c1 attacked)
    const landRes = analyzeCastlingForKing('2r3rk/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'w');
    expect(landRes.kingside).toEqual({
      legal: false,
      reason: 'king would land on an attacked square',
    });
    expect(landRes.queenside).toEqual({
      legal: false,
      reason: 'king would land on an attacked square',
    });
  });

  it('detects check source, en passant pawn+target, halfmove/repetition warnings, and pinned piece with 0 moves', () => {
    // 1. Check source + 3 ways out
    const checkHints = buildHints({
      fen: '4r2k/8/8/8/8/8/8/R3K2R w KQ - 0 1',
      playerColor: 'w',
      selectedSquare: null,
      legalTargets: [],
      lastMoveRecord: null,
      outcome: { status: 'playing' },
      playMode: 'online',
    });
    expect(checkHints.length).toBeGreaterThanOrEqual(1);
    expect(checkHints[0].id).toBe('rule-check');
    expect(checkHints[0].severity).toBe('alert');
    expect(checkHints[0].kind).toBe('rule');
    expect(checkHints[0].text).toContain('rook on e8');
    expect(checkHints[0].text.toLowerCase()).toContain('move');
    expect(checkHints[0].text.toLowerCase()).toContain('block');
    expect(checkHints[0].text.toLowerCase()).toContain('capture');

    // 2. King selected in check also explains castling unavailability
    const kingCheckHints = buildHints({
      fen: '4r2k/8/8/8/8/8/8/R3K2R w KQ - 0 1',
      playerColor: 'w',
      selectedSquare: 'e1',
      legalTargets: [],
      lastMoveRecord: null,
      outcome: { status: 'playing' },
      playMode: 'computer',
      hintsMode: 'rules',
    });
    expect(kingCheckHints.some((h) => h.id === 'rule-castle-reason' && h.text.includes('king is in check'))).toBe(true);

    // 3. Pinned piece with 0 legal moves
    const pinnedGame = new ChessGameState({
      fen: '4r2k/8/8/8/8/8/4N3/4K3 w - - 0 1',
      playerColor: 'w',
    });
    const pinnedHints = buildHints({
      fen: pinnedGame.getSnapshot().fen,
      playerColor: 'w',
      selectedSquare: 'e2',
      legalTargets: pinnedGame.getLegalTargets('e2'),
      lastMoveRecord: null,
      outcome: { status: 'playing' },
      playMode: 'computer',
      hintsMode: 'rules',
    });
    expect(pinnedHints[0].text).toContain('0 legal moves');
    expect(pinnedHints[0].text).toContain('pinned');

    // 4. En passant names the pawn and target square
    const epGame = new ChessGameState({ playerColor: 'w' });
    epGame.makeMove({ from: 'e2', to: 'e4' });
    epGame.makeMove({ from: 'a7', to: 'a6' });
    epGame.makeMove({ from: 'e4', to: 'e5' });
    epGame.makeMove({ from: 'd7', to: 'd5' });
    const epHints = buildHints({
      fen: epGame.getSnapshot().fen,
      playerColor: 'w',
      selectedSquare: null,
      legalTargets: [],
      lastMoveRecord: epGame.getSnapshot().history[3],
      outcome: { status: 'playing' },
      playMode: 'online',
    });
    const epHint = epHints.find((h) => h.id === 'rule-en-passant');
    expect(epHint).toBeDefined();
    expect(epHint?.text).toContain('e5');
    expect(epHint?.text).toContain('d6');

    // 5. Halfmove clock >= 40 warning + repetition twice warning
    const fiftyHints = buildHints({
      fen: '4k3/8/8/8/8/8/8/R3K3 w - - 44 60',
      playerColor: 'w',
      selectedSquare: null,
      legalTargets: [],
      lastMoveRecord: null,
      outcome: { status: 'playing' },
      playMode: 'online',
      repetitionCount: 2,
    });
    expect(fiftyHints.some((h) => h.id === 'rule-fifty-move-warn' && h.severity === 'warn' && h.text.includes('28 moves'))).toBe(true);
    expect(fiftyHints.some((h) => h.id === 'rule-repetition-warn' && h.severity === 'warn')).toBe(true);

    // 6. Online clock under 60 seconds
    const clockHints = buildHints({
      fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1',
      playerColor: 'w',
      selectedSquare: null,
      legalTargets: [],
      lastMoveRecord: null,
      outcome: { status: 'playing' },
      playMode: 'online',
      clock: { whiteMs: 42_000, blackMs: 300_000 },
    });
    expect(clockHints.some((h) => h.id === 'rule-clock-low' && h.severity === 'warn' && h.text.includes('60 seconds'))).toBe(true);

    // 7. Castling currently legal when nothing is selected
    const castleReady = buildHints({
      fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',
      playerColor: 'w',
      selectedSquare: null,
      legalTargets: [],
      lastMoveRecord: null,
      outcome: { status: 'playing' },
      playMode: 'online',
    });
    expect(castleReady.some((h) => h.id === 'rule-castle-legal' && h.text.includes('You can castle kingside or queenside'))).toBe(true);

    // 8. Hidden when game is over
    expect(
      buildHints({
        fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1',
        playerColor: 'w',
        selectedSquare: null,
        legalTargets: [],
        lastMoveRecord: null,
        outcome: { status: 'stalemate' },
        playMode: 'computer',
      }),
    ).toEqual([]);
  });

  it('detects undefended & lower-value attacked pieces, attacked legal destinations, and blocks awareness hints in online mode', () => {
    // White knight on f3 attacked by Black pawn on g4 (lower-value attacker); White bishop on c4 undefended & attacked by Black knight on a5? No, let's test f3 knight attacked by g4 pawn + undefended rook on a1 attacked by bishop on d4.
    const fen = '4k3/8/8/8/3b2p1/5N2/6P1/R3K3 w - - 0 1';
    const game = new ChessGameState({ fen, playerColor: 'w' });

    const computerHints = buildHints({
      fen,
      playerColor: 'w',
      selectedSquare: null,
      legalTargets: [],
      lastMoveRecord: {
        from: 'c5',
        to: 'd4',
        san: 'Bd4',
        color: 'b',
        piece: 'b',
        flags: 'n',
      },
      outcome: { status: 'playing' },
      playMode: 'computer',
      hintsMode: 'rules_and_awareness',
    });
    expect(computerHints.length).toBeLessThanOrEqual(3);
    expect(computerHints.some((h) => h.kind === 'awareness' && h.severity === 'alert' && h.text.includes("Black's bishop now attacks your rook on a1"))).toBe(true);
    expect(computerHints.some((h) => h.kind === 'awareness' && h.severity === 'alert' && h.text.includes('knight on f3 is attacked by a pawn'))).toBe(true);

    // Selected knight legal squares attacked by Black + move giving check
    const knightGame = new ChessGameState({
      fen: '4k3/8/6r1/8/8/5N2/8/4K3 w - - 0 1',
      playerColor: 'w',
    });
    const knightSelectHints = buildHints({
      fen: knightGame.getSnapshot().fen,
      playerColor: 'w',
      selectedSquare: 'f3',
      legalTargets: knightGame.getLegalTargets('f3'),
      lastMoveRecord: null,
      outcome: { status: 'playing' },
      playMode: 'computer',
      hintsMode: 'rules_and_awareness',
    });
    expect(knightSelectHints.length).toBeLessThanOrEqual(3);
    expect(knightSelectHints.some((h) => h.kind === 'awareness' && h.severity === 'warn' && h.text.includes('attacked by Black'))).toBe(true);

    // Capture material balance line
    const capHints = buildHints({
      fen: '4k3/8/8/8/8/8/8/4K2Q w - - 0 1',
      playerColor: 'w',
      selectedSquare: null,
      legalTargets: [],
      lastMoveRecord: {
        from: 'd1',
        to: 'h1',
        san: 'Qxh1',
        color: 'w',
        piece: 'q',
        captured: 'r',
        flags: 'c',
      },
      outcome: { status: 'playing' },
      playMode: 'computer',
      hintsMode: 'rules_and_awareness',
    });
    expect(capHints.some((h) => h.id === 'awareness-capture-material' && h.text.includes('9 points'))).toBe(true);

    // Online mode NEVER returns awareness hints even if hintsMode is passed as 'rules_and_awareness'
    const onlineHints = buildHints({
      fen,
      playerColor: 'w',
      selectedSquare: null,
      legalTargets: [],
      lastMoveRecord: {
        from: 'c5',
        to: 'd4',
        san: 'Bd4',
        color: 'b',
        piece: 'b',
        flags: 'n',
      },
      outcome: { status: 'playing' },
      playMode: 'online',
      hintsMode: 'rules_and_awareness',
    });
    expect(onlineHints.every((h) => h.kind === 'rule')).toBe(true);

    // Computer 'rules' mode also omits awareness hints
    const rulesOnlyHints = buildHints({
      fen,
      playerColor: 'w',
      selectedSquare: null,
      legalTargets: [],
      lastMoveRecord: null,
      outcome: { status: 'playing' },
      playMode: 'computer',
      hintsMode: 'rules',
    });
    expect(rulesOnlyHints.every((h) => h.kind === 'rule')).toBe(true);
    expect(game.getSnapshot().pieces.length).toBeGreaterThan(0);

    // Persistence with default collapsed + default rules_and_awareness + error tolerance
    const map = new Map<string, string>();
    const storage: Pick<Storage, 'getItem' | 'setItem'> = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };
    expect(loadHintsOpenPreference(storage)).toBe(false);
    saveHintsOpenPreference(true, storage);
    expect(map.get(CHESS_HINTS_OPEN_STORAGE_KEY)).toBe('1');
    expect(loadHintsOpenPreference(storage)).toBe(true);

    expect(loadHintsModePreference(storage)).toBe('rules_and_awareness');
    saveHintsModePreference('rules', storage);
    expect(map.get(CHESS_HINTS_MODE_STORAGE_KEY)).toBe('rules');
    expect(loadHintsModePreference(storage)).toBe('rules');

    const broken: Pick<Storage, 'getItem' | 'setItem'> = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(loadHintsOpenPreference(broken)).toBe(false);
    expect(loadHintsModePreference(broken)).toBe('rules_and_awareness');
    expect(() => saveHintsOpenPreference(true, broken)).not.toThrow();
    expect(() => saveHintsModePreference('rules', broken)).not.toThrow();
  });
});

describe('10-minute online clock, timeouts, lone-king draws, and sync reconciliation', () => {
  it('starts clocks only after White move 1, formats mm:ss, and computes remaining time from timestamps', () => {
    const init = createInitialClockState();
    expect(init.whiteMs).toBe(CHESS_CLOCK_INITIAL_MS);
    expect(init.blackMs).toBe(CHESS_CLOCK_INITIAL_MS);
    expect(formatClockMs(init.whiteMs)).toBe('10:00');
    expect(formatClockMs(CHESS_CLOCK_LOW_MS - 100)).toBe('00:20');
    expect(formatClockMs(19_000)).toBe('00:19');
    expect(formatClockMs(0)).toBe('00:00');

    // Before move 1 (plyCount === 0), clock does NOT run
    expect(
      computeLiveClockDisplay({
        clock: init,
        activeTurn: 'w',
        plyCount: 0,
        outcomeStatus: 'playing',
        nowMs: 500_000,
      }),
    ).toEqual({
      whiteMs: CHESS_CLOCK_INITIAL_MS,
      blackMs: CHESS_CLOCK_INITIAL_MS,
      runningColor: null,
    });

    // After White's first move at t=10_000, Black's clock starts ticking; White still has 10:00
    const afterPly1 = advanceClockOnMove({
      prevClock: init,
      moverColor: 'w',
      prevPlyCount: 0,
      outcomeAfterMove: { status: 'playing' },
      nowMs: 10_000,
    });
    expect(afterPly1).toEqual({
      whiteMs: CHESS_CLOCK_INITIAL_MS,
      blackMs: CHESS_CLOCK_INITIAL_MS,
      lastMoveAt: 10_000,
    });

    const duringBlackTurn = computeLiveClockDisplay({
      clock: afterPly1,
      activeTurn: 'b',
      plyCount: 1,
      outcomeStatus: 'playing',
      nowMs: 15_500,
    });
    expect(duringBlackTurn).toEqual({
      whiteMs: CHESS_CLOCK_INITIAL_MS,
      blackMs: CHESS_CLOCK_INITIAL_MS - 5_500,
      runningColor: 'b',
    });

    // Freezing stops the active clock cleanly (resign / draw agreement)
    const frozen = freezeClockAt({
      clock: afterPly1,
      activeTurn: 'b',
      plyCount: 1,
      nowMs: 15_500,
    });
    expect(frozen).toEqual({
      whiteMs: CHESS_CLOCK_INITIAL_MS,
      blackMs: CHESS_CLOCK_INITIAL_MS - 5_500,
      lastMoveAt: null,
    });
  });

  it('resolves timeout loss vs lone-king insufficient-material draw', () => {
    // Side with extra pawn/queen vs timed-out opponent -> winner wins on time
    const normalTimeout = new ChessGameState({
      onlineMode: true,
      playerColor: 'w',
      fen: '4k3/8/8/8/8/8/4P3/4K3 b - - 0 1',
    });
    expect(normalTimeout.applyTimeout('b')).toBe(true);
    expect(normalTimeout.getSnapshot().outcome).toEqual({
      status: 'timeout',
      winner: 'w',
      loser: 'b',
    });
    expect(formatOutcomeMessage(normalTimeout.getSnapshot().outcome, 'w', 'Bob')).toBe(
      'Black ran out of time. White wins.',
    );

    // Winner has ONLY a king left -> draw by insufficient material instead of win
    const loneKingTimeout = new ChessGameState({
      onlineMode: true,
      playerColor: 'b',
      fen: '4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1',
    });
    expect(hasOnlyKing(loneKingTimeout.getSnapshot().pieces, 'b')).toBe(true);
    expect(loneKingTimeout.applyTimeout('w')).toBe(true);
    expect(loneKingTimeout.getSnapshot().outcome).toEqual({
      status: 'draw',
      reason: 'insufficient',
    });
    expect(formatOutcomeMessage(loneKingTimeout.getSnapshot().outcome, 'b', 'Alice')).toBe(
      'Draw by insufficient material.',
    );
  });

  it('verifies timeout claims with tolerance and reconciles clocks and timeouts across reconnect', () => {
    const clock = {
      whiteMs: 1500,
      blackMs: 500_000,
      lastMoveAt: 100_000,
    };

    // Valid within skew tolerance (e.g. opponent reports 0 slightly before local hits 0)
    expect(
      verifyRemoteTimeout({
        clock,
        timedOutColor: 'w',
        activeTurn: 'w',
        plyCount: 10,
        nowMs: 100_400, // 1100ms remaining locally <= 2000ms tolerance
      }),
    ).toBe(true);

    // Invalid premature timeout when plenty of time remains
    expect(
      verifyRemoteTimeout({
        clock,
        timedOutColor: 'w',
        activeTurn: 'w',
        plyCount: 10,
        nowMs: 100_000, // 1500ms if tolerance is tighter:
        toleranceMs: 500,
      }),
    ).toBe(false);

    // Wrong turn color rejected
    expect(
      verifyRemoteTimeout({
        clock,
        timedOutColor: 'b',
        activeTurn: 'w',
        plyCount: 10,
        nowMs: 900_000,
      }),
    ).toBe(false);

    // Reconcile remote clock clamps slight future skew cleanly
    const reconciled = reconcileRemoteClock({
      localClock: createInitialClockState(),
      remoteWhiteMs: 590_000,
      remoteBlackMs: 595_000,
      remoteLastMoveAt: 205_000, // 5000ms ahead -> clamped back to nowMs
      localPlyCount: 2,
      remotePlyCount: 3,
      outcomeStatus: 'playing',
      nowMs: 200_000,
    });
    expect(reconciled).toEqual({
      whiteMs: 590_000,
      blackMs: 595_000,
      lastMoveAt: 200_000,
    });

    // Timeout broadcast parser & sessionStorage clock restoration
    expect(
      parseTimeoutBroadcast({
        gameId: 'g1',
        senderSessionId: 's1',
        timedOutColor: 'b',
        whiteMs: 420_000,
        blackMs: 0,
        at: 123456,
      }),
    ).toEqual({
      gameId: 'g1',
      senderSessionId: 's1',
      timedOutColor: 'b',
      whiteMs: 420_000,
      blackMs: 0,
      at: 123456,
    });

    const syncGame = new ChessGameState({ onlineMode: true, playerColor: 'w' });
    syncGame.makeMove({ from: 'e2', to: 'e4' });
    expect(
      syncGame.reconcileFromRemotePgn(syncGame.getPgn(), { timedOutBy: 'b' }),
    ).toEqual({ updated: true, valid: true });
    expect(syncGame.getSnapshot().outcome).toEqual({
      status: 'timeout',
      winner: 'w',
      loser: 'b',
    });

    // sessionStorage preserves whiteMs / blackMs / lastMoveAt / timedOutBy
    const map = new Map<string, string>();
    const storage: Pick<Storage, 'getItem' | 'setItem'> = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };
    const sess = loadOnlineSession(storage);
    saveOnlineSession(
      {
        version: 1,
        mode: 'online',
        sessionId: sess.sessionId,
        username: 'Alice_9',
        claimedAt: 1000,
        activeGame: {
          gameId: 'g-clock',
          playerColor: 'w',
          opponentSessionId: 'opp',
          opponentUsername: 'Bob',
          pgn: '1. e4',
          fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
          plyCount: 1,
          resignedBy: null,
          drawAgreed: false,
          abandonedWinner: null,
          timedOutBy: null,
          timeoutDraw: false,
          whiteMs: 598_000,
          blackMs: 600_000,
          lastMoveAt: 99_000,
        },
      },
      storage,
    );
    const restored = loadOnlineSession(storage);
    expect(restored.activeGame?.whiteMs).toBe(598_000);
    expect(restored.activeGame?.blackMs).toBe(600_000);
    expect(restored.activeGame?.lastMoveAt).toBe(99_000);
  });
});



