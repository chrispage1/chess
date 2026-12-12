// Automated Chess Rules Engine & AI Test Suite (Perft + Edge Cases)
import { ChessEngine, algebraicToSquare } from '../src/chess/engine.js';
import { findBestMove, getHint } from '../src/chess/ai.js';

function perft(engine, depth) {
  if (depth === 0) return 1;
  const moves = engine.getLegalMoves();
  if (depth === 1) return moves.length;
  let nodes = 0;
  for (const m of moves) {
    engine._applyMoveRaw(m);
    nodes += perft(engine, depth - 1);
    engine._unapplyMoveRaw();
  }
  return nodes;
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

function assertEq(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(`${message}: expected ${expected}, got ${actual}`);
  }
}

export function runAllTests() {
  const tests = [
    {
      name: 'Perft depth 1..3 from initial position',
      fn: () => {
        const e = new ChessEngine();
        assertEq(perft(e, 1), 20, 'Depth 1');
        assertEq(perft(e, 2), 400, 'Depth 2');
        assertEq(perft(e, 3), 8902, 'Depth 3');
      },
    },
    {
      name: 'Perft depth 2 on Kiwipete (castling, promotions, en passant, pins)',
      fn: () => {
        const e = new ChessEngine('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
        assertEq(perft(e, 1), 48, 'Kiwipete depth 1');
        assertEq(perft(e, 2), 2039, 'Kiwipete depth 2');
      },
    },
    {
      name: 'Perft depth 3 on En Passant horizontal pin edge case (Position 3)',
      fn: () => {
        const e = new ChessEngine('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1');
        assertEq(perft(e, 1), 14, 'Pos3 depth 1');
        assertEq(perft(e, 2), 191, 'Pos3 depth 2');
        assertEq(perft(e, 3), 2812, 'Pos3 depth 3');
      },
    },
    {
      name: 'Fool\'s Mate checkmate detection',
      fn: () => {
        const e = new ChessEngine();
        assert(e.makeMove(algebraicToSquare('f2'), algebraicToSquare('f3')), 'f3');
        assert(e.makeMove(algebraicToSquare('e7'), algebraicToSquare('e5')), 'e5');
        assert(e.makeMove(algebraicToSquare('g2'), algebraicToSquare('g4')), 'g4');
        assert(e.makeMove(algebraicToSquare('d8'), algebraicToSquare('h4')), 'Qh4#');
        const status = e.getStatus();
        assertEq(status.over, true, 'Game over');
        assertEq(status.reason, 'checkmate', 'Reason');
        assertEq(status.winner, 'b', 'Black wins');
      },
    },
    {
      name: 'Stalemate detection',
      fn: () => {
        const e = new ChessEngine('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
        const status = e.getStatus();
        assertEq(status.over, true, 'Game over');
        assertEq(status.reason, 'stalemate', 'Stalemate');
        assertEq(status.winner, null, 'Draw');
      },
    },
    {
      name: 'Castling blocked through attacked square, allowed when safe',
      fn: () => {
        // f1 is attacked by black rook on f8 -> cannot castle kingside
        const blocked = new ChessEngine('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
        const kingMoves = blocked.getLegalMoves(algebraicToSquare('e1')).map((m) => m.to);
        assert(!kingMoves.includes(algebraicToSquare('g1')), 'Kingside castle must be blocked');
        assert(kingMoves.includes(algebraicToSquare('c1')), 'Queenside castle must be allowed');
      },
    },
    {
      name: 'En passant execution and undo restore',
      fn: () => {
        const e = new ChessEngine();
        e.makeMove(algebraicToSquare('e2'), algebraicToSquare('e4'));
        e.makeMove(algebraicToSquare('a7'), algebraicToSquare('a6'));
        e.makeMove(algebraicToSquare('e4'), algebraicToSquare('e5'));
        e.makeMove(algebraicToSquare('d7'), algebraicToSquare('d5'));
        const fenBefore = e.toFEN();
        const rec = e.makeMove(algebraicToSquare('e5'), algebraicToSquare('d6'));
        assert(rec && rec.enPassant, 'En passant move accepted');
        assertEq(e.board[algebraicToSquare('d5')], null, 'Captured pawn removed');
        e.undo();
        assertEq(e.toFEN(), fenBefore, 'FEN restored after undo');
      },
    },
    {
      name: 'Pawn promotion to Knight and Queen',
      fn: () => {
        const e = new ChessEngine('8/P7/8/8/8/8/7k/4K3 w - - 0 1');
        const rec = e.makeMove(algebraicToSquare('a7'), algebraicToSquare('a8'), 'n');
        assert(rec, 'Promotion accepted');
        assertEq(e.board[algebraicToSquare('a8')], 'wn', 'Promoted to White Knight');
      },
    },
    {
      name: 'Threefold repetition detection',
      fn: () => {
        const e = new ChessEngine();
        const seq = [
          ['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8'],
          ['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8'],
        ];
        for (const [a, b] of seq) {
          assert(e.makeMove(algebraicToSquare(a), algebraicToSquare(b)), `${a}-${b}`);
        }
        const status = e.getStatus();
        assertEq(status.over, true, 'Game over on 3-fold');
        assertEq(status.reason, 'repetition', 'Reason repetition');
      },
    },
    {
      name: 'Insufficient material detection (K+B vs K)',
      fn: () => {
        const e = new ChessEngine('8/8/8/4k3/8/8/4B3/4K3 w - - 0 1');
        const status = e.getStatus();
        assertEq(status.over, true, 'Game over');
        assertEq(status.reason, 'insufficient-material', 'Insufficient material');
      },
    },
    {
      name: 'Persistence round-trip via exportMoves / loadFromMoves',
      fn: () => {
        const e1 = new ChessEngine();
        e1.makeMove(algebraicToSquare('e2'), algebraicToSquare('e4'));
        e1.makeMove(algebraicToSquare('e7'), algebraicToSquare('e5'));
        e1.makeMove(algebraicToSquare('g1'), algebraicToSquare('f3'));
        const exported = e1.exportMoves();
        const e2 = new ChessEngine();
        assert(e2.loadFromMoves(exported), 'Loaded moves');
        assertEq(e2.toFEN(), e1.toFEN(), 'Exact FEN match');
      },
    },
    {
      name: 'Threefold repetition after 2-square pawn push (unused en passant)',
      fn: () => {
        const e = new ChessEngine();
        const seq = [
          ['e2', 'e4'], ['e7', 'e5'],
          ['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8'],
          ['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8'],
        ];
        for (const [a, b] of seq) {
          assert(e.makeMove(algebraicToSquare(a), algebraicToSquare(b)), `${a}-${b}`);
        }
        const status = e.getStatus();
        assertEq(status.over, true, 'Game over on 3-fold after 1.e4 e5');
        assertEq(status.reason, 'repetition', 'Reason repetition');
      },
    },
    {
      name: 'Promoted pawn does not appear in opponent captured strip',
      fn: () => {
        const e = new ChessEngine('8/P7/8/8/8/8/7k/4K3 w - - 0 1');
        assert(e.makeMove(algebraicToSquare('a7'), algebraicToSquare('a8'), 'q'), 'a8=Q');
        const cap = e.getCapturedPieces();
        assertEq(cap.byWhite.length, 0, 'White captured none');
        assertEq(cap.byBlack.length, 0, 'Black captured none (promoted pawn not counted)');
      },
    },
    {
      name: 'Insufficient material with multiple same-colored bishops',
      fn: () => {
        const e = new ChessEngine('8/8/8/4k3/8/2B5/4B3/4K3 w - - 0 1');
        // c3 (row 5, col 2 -> odd) and e2 (row 6, col 4 -> even) are opposite colors -> NOT draw
        assertEq(e.isInsufficientMaterial(), false, 'Opposite color bishops can mate');
        // c3 (odd) and d2 (row 6, col 3 -> odd) are same color -> draw
        const same = new ChessEngine('8/8/8/4k3/8/2B5/3B4/4K3 w - - 0 1');
        assertEq(same.isInsufficientMaterial(), true, 'Same-color bishops are insufficient');
      },
    },
    {
      name: 'Corrupted saved moves & non-numeric fromFilter rejected safely',
      fn: () => {
        const e = new ChessEngine();
        assertEq(e.getLegalMoves('52').length, 0, 'String square rejected');
        assertEq(e.loadFromMoves([{ from: '52', to: '36' }]), false, 'Bad move types rejected');
      },
    },
    {
      name: 'AI & Hint find mate in 1 and legal moves across difficulties',
      fn: () => {
        const mateIn1 = new ChessEngine('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1');
        const hint = getHint(mateIn1);
        assert(hint && hint.move, 'Hint returned');
        assertEq(hint.move.to, algebraicToSquare('a8'), 'Hint finds Ra8#');

        const start = new ChessEngine();
        for (const diff of ['easy', 'medium', 'hard']) {
          const mv = findBestMove(start, diff);
          assert(mv && start.getLegalMoves(mv.from).some((m) => m.to === mv.to), `Legal ${diff} move`);
        }
      },
    },
  ];

  const results = [];
  for (const t of tests) {
    try {
      t.fn();
      results.push({ name: t.name, pass: true });
    } catch (err) {
      results.push({ name: t.name, pass: false, error: err.message });
    }
  }
  return results;
}
