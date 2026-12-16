import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { ChessPieceSpecimenMatrix } from '../../components/chess/ChessPieceSvg';
import { chooseBestMove, perft0x88 } from './aiSearch';
import {
  isLightSquare,
  makeDoubleOutlineRingGeometry,
  squareToCoords,
} from './boardScene';
import { ChessGameState, formatOutcomeMessage, resolvePlayerColor } from './gameState';
import { CHESS_ONLINE_ENABLED } from './onlineConfig';
import {
  isUsernameAvailable,
  loadOnlineSession,
  parseChallengeOffer,
  parseLobbyPresenceState,
  parseMoveBroadcast,
  parseStateSyncBroadcast,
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



