// Chess AI & Friendly Hint Engine
// Uses Negamax with Alpha-Beta pruning, MVV-LVA move ordering,
// quiescence search, and simplified PeSTO-inspired piece-square tables.

import { PIECE_NAMES, squareToAlgebraic } from './engine.js';

const MATERIAL = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables from White's perspective (index 0 = a8, index 63 = h1)
const PST = {
  p: [
     0,  0,  0,  0,  0,  0,  0,  0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
     5,  5, 10, 25, 25, 10,  5,  5,
     0,  0,  0, 20, 20,  0,  0,  0,
     5, -5,-10,  0,  0,-10, -5,  5,
     5, 10, 10,-20,-20, 10, 10,  5,
     0,  0,  0,  0,  0,  0,  0,  0,
  ],
  n: [
   -50,-40,-30,-30,-30,-30,-40,-50,
   -40,-20,  0,  0,  0,  0,-20,-40,
   -30,  0, 10, 15, 15, 10,  0,-30,
   -30,  5, 15, 20, 20, 15,  5,-30,
   -30,  0, 15, 20, 20, 15,  0,-30,
   -30,  5, 10, 15, 15, 10,  5,-30,
   -40,-20,  0,  5,  5,  0,-20,-40,
   -50,-40,-30,-30,-30,-30,-40,-50,
  ],
  b: [
   -20,-10,-10,-10,-10,-10,-10,-20,
   -10,  0,  0,  0,  0,  0,  0,-10,
   -10,  0,  5, 10, 10,  5,  0,-10,
   -10,  5,  5, 10, 10,  5,  5,-10,
   -10,  0, 10, 10, 10, 10,  0,-10,
   -10, 10, 10, 10, 10, 10, 10,-10,
   -10,  5,  0,  0,  0,  0,  5,-10,
   -20,-10,-10,-10,-10,-10,-10,-20,
  ],
  r: [
     0,  0,  0,  0,  0,  0,  0,  0,
     5, 10, 10, 10, 10, 10, 10,  5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
     0,  0,  0,  5,  5,  0,  0,  0,
  ],
  q: [
   -20,-10,-10, -5, -5,-10,-10,-20,
   -10,  0,  0,  0,  0,  0,  0,-10,
   -10,  0,  5,  5,  5,  5,  0,-10,
    -5,  0,  5,  5,  5,  5,  0, -5,
     0,  0,  5,  5,  5,  5,  0, -5,
   -10,  5,  5,  5,  5,  5,  0,-10,
   -10,  0,  5,  0,  0,  0,  0,-10,
   -20,-10,-10, -5, -5,-10,-10,-20,
  ],
  k: [
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -20,-30,-30,-40,-40,-30,-30,-20,
   -10,-20,-20,-20,-20,-20,-20,-10,
    20, 20,  0,  0,  0,  0, 20, 20,
    20, 30, 10,  0,  0, 10, 30, 20,
  ],
};

function mirrorSq(sq) {
  return ((7 - (sq >> 3)) << 3) | (sq & 7);
}

export function evaluateBoard(engine) {
  let score = 0;
  const board = engine.board;

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p) continue;
    const color = p[0];
    const type = p[1];
    const val = MATERIAL[type];
    const pstVal = color === 'w' ? PST[type][sq] : PST[type][mirrorSq(sq)];
    if (color === 'w') {
      score += val + pstVal;
    } else {
      score -= val + pstVal;
    }
  }

  return engine.turn === 'w' ? score : -score;
}

function scoreMoveForOrdering(engine, move) {
  let score = 0;
  const victim = engine.board[move.to];
  const attacker = engine.board[move.from];
  if (victim) {
    score += 10 * MATERIAL[victim[1]] - MATERIAL[attacker[1]];
  }
  if (move.enPassant) {
    score += 900;
  }
  if (move.promotion) {
    score += MATERIAL[move.promotion] * 8;
  }
  if (move.castle) {
    score += 60;
  }
  return score;
}

function orderMoves(engine, moves) {
  return moves
    .map((m) => ({ m, s: scoreMoveForOrdering(engine, m) }))
    .sort((a, b) => b.s - a.s)
    .map((x) => x.m);
}

function quiescence(engine, alpha, beta, qDepth = 0) {
  const standPat = evaluateBoard(engine);
  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;
  if (qDepth >= 4) return alpha;

  const legal = engine.getLegalMoves().filter((m) => m.capture || m.promotion);
  const ordered = orderMoves(engine, legal);

  for (const move of ordered) {
    engine._applyMoveRaw(move);
    const score = -quiescence(engine, -beta, -alpha, qDepth + 1);
    engine._unapplyMoveRaw();

    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }

  return alpha;
}

const INF = 1000000;
const MATE_SCORE = 100000;

function negamax(engine, depth, alpha, beta, ply, useQuiescence) {
  const legal = engine.getLegalMoves();
  if (legal.length === 0) {
    if (engine.isInCheck(engine.turn)) {
      return -MATE_SCORE + ply;
    }
    return 0; // Stalemate
  }

  if (depth === 0) {
    return useQuiescence ? quiescence(engine, alpha, beta) : evaluateBoard(engine);
  }

  const ordered = orderMoves(engine, legal);
  let best = -INF;

  for (const move of ordered) {
    engine._applyMoveRaw(move);
    const score = -negamax(engine, depth - 1, -beta, -alpha, ply + 1, useQuiescence);
    engine._unapplyMoveRaw();

    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }

  return best;
}

export function findBestMove(engine, difficulty = 'medium') {
  const legal = engine.getLegalMoves();
  if (legal.length === 0) return null;
  if (legal.length === 1) return legal[0];

  const ordered = orderMoves(engine, legal);

  const config = {
    easy: { depth: 1, quiescence: false, noise: 130, pickTopK: 4 },
    medium: { depth: 2, quiescence: true, noise: 22, pickTopK: 2 },
    hard: { depth: 3, quiescence: true, noise: 0, pickTopK: 1 },
  }[difficulty] || { depth: 2, quiescence: true, noise: 20, pickTopK: 2 };

  const scoredMoves = [];
  for (const move of ordered) {
    engine._applyMoveRaw(move);
    const score = -negamax(engine, config.depth - 1, -INF, INF, 1, config.quiescence);
    engine._unapplyMoveRaw();
    const jitter = config.noise > 0 ? (Math.random() * 2 - 1) * config.noise : 0;
    scoredMoves.push({ move, score, noisyScore: score + jitter });
  }

  scoredMoves.sort((a, b) => b.noisyScore - a.noisyScore);

  if (difficulty === 'easy') {
    // Still take immediate checkmates, otherwise pick gently among top moves
    const mateMove = scoredMoves.find((s) => s.score > MATE_SCORE - 10);
    if (mateMove) return mateMove.move;
    const poolSize = Math.min(config.pickTopK, scoredMoves.length);
    const idx = Math.floor(Math.random() * poolSize);
    return scoredMoves[idx].move;
  }

  return scoredMoves[0].move;
}

export function getHint(engine) {
  const move = findBestMove(engine, 'hard');
  if (!move) return null;

  const piece = engine.board[move.from];
  const pieceName = PIECE_NAMES[piece[1]];
  const toAlg = squareToAlgebraic(move.to);
  const victim = engine.board[move.to];

  // Check if this move gives check or checkmate
  engine._applyMoveRaw(move);
  const givesCheck = engine.isInCheck(engine.turn);
  const oppMoves = engine.getLegalMoves();
  const givesMate = givesCheck && oppMoves.length === 0;
  engine._unapplyMoveRaw();

  let reason;
  if (givesMate) {
    reason = `Checkmate! Move ${pieceName} to ${toAlg}`;
  } else if (move.castle) {
    reason = 'Castle to tuck your King somewhere safe';
  } else if (move.promotion) {
    reason = `Promote your Pawn to a ${PIECE_NAMES[move.promotion]} on ${toAlg}`;
  } else if (victim) {
    reason = `Capture the ${PIECE_NAMES[victim[1]]} on ${toAlg} with your ${pieceName}`;
  } else if (move.enPassant) {
    reason = `Capture en passant on ${toAlg}`;
  } else if (givesCheck) {
    reason = `Put the King in check: ${pieceName} to ${toAlg}`;
  } else {
    reason = `Try moving your ${pieceName} to ${toAlg}`;
  }

  return { move, reason };
}
