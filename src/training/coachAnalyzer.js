// Synchronous Coach Mode Analyzer (< 2ms per move, zero worker latency, 100% offline)
// Never mutates the caller's ChessEngine (always clones or cleanly unmakes).

import { PIECE_NAMES, PIECE_VALUES, opposite, squareToAlgebraic } from '../chess/engine.js';

// Returns a Set of squares containing `color`'s pieces that are attacked and either:
// - completely undefended, OR
// - attacked by an enemy piece of lower value (e.g., Pawn attacking Queen/Rook/Knight)
export function getThreatenedSquares(engine, color = engine.turn) {
  const threatened = new Set();
  const enemy = opposite(color);

  for (let sq = 0; sq < 64; sq++) {
    const p = engine.board[sq];
    if (!p || p[0] !== color || p[1] === 'k') continue;
    if (!engine.isSquareAttacked(sq, enemy)) continue;

    const defended = engine.isSquareAttacked(sq, color);
    if (!defended) {
      threatened.add(sq);
      continue;
    }

    // Check if any lower-value enemy piece legally attacks this square
    const clone = engine.clone();
    clone.turn = enemy;
    const enemyAttacks = clone._generatePseudoLegalMoves().filter((m) => m.to === sq);
    const myVal = PIECE_VALUES[p[1]];
    if (enemyAttacks.some((m) => {
      const att = clone.board[m.from];
      return att && att[1] !== 'k' && PIECE_VALUES[att[1]] < myVal;
    })) {
      threatened.add(sq);
    }
  }

  return threatened;
}

// Returns a kid-friendly explanation of why a red-highlighted piece on `sq` is in danger, or null.
export function describeThreat(engine, sq) {
  const piece = engine.board[sq];
  if (!piece || piece[1] === 'k') return null;

  const myColor = piece[0];
  const enemy = opposite(myColor);
  if (!engine.isSquareAttacked(sq, enemy)) return null;

  const clone = engine.clone();
  clone.turn = enemy;
  const attackers = clone._generatePseudoLegalMoves().filter((m) => m.to === sq);
  if (attackers.length === 0) return null;

  // Pick the lowest-value attacker for the clearest explanation
  attackers.sort((a, b) => {
    const pa = clone.board[a.from];
    const pb = clone.board[b.from];
    return (PIECE_VALUES[pa[1]] || 99) - (PIECE_VALUES[pb[1]] || 99);
  });

  const att = attackers[0];
  const attPiece = clone.board[att.from];
  const myName = PIECE_NAMES[piece[1]];
  const attName = PIECE_NAMES[attPiece[1]];
  const enemyLabel = enemy === 'w' ? 'White' : 'Black';
  const mySqAlg = squareToAlgebraic(sq);
  const attSqAlg = squareToAlgebraic(att.from);
  const defended = engine.isSquareAttacked(sq, myColor);

  const reason = defended
    ? `Your ${myName} on ${mySqAlg} is in danger — ${enemyLabel}'s ${attName} (${attSqAlg}) can capture it!`
    : `Your ${myName} on ${mySqAlg} is undefended — ${enemyLabel}'s ${attName} (${attSqAlg}) can capture it for free!`;

  return {
    sq,
    attackerSq: att.from,
    message: reason,
  };
}

// Summarizes the highest-value red-highlighted piece for `color`, or null if none.
export function describeHighestThreat(engine, color = engine.turn) {
  const threatened = getThreatenedSquares(engine, color);
  if (threatened.size === 0) return null;

  let bestSq = null;
  let bestVal = -1;
  for (const sq of threatened) {
    const p = engine.board[sq];
    const v = p ? PIECE_VALUES[p[1]] : 0;
    if (v > bestVal) {
      bestVal = v;
      bestSq = sq;
    }
  }
  return bestSq !== null ? describeThreat(engine, bestSq) : null;
}

// Given a selected square and its legal moves, returns a Set of destination squares
// where moving the piece would immediately hang it for a net material loss >= 2.
export function getUnsafeTargets(engine, fromSq) {
  const unsafe = new Set();
  const piece = engine.board[fromSq];
  if (!piece || piece[1] === 'k') return unsafe;

  const legal = engine.getLegalMoves(fromSq);
  for (const m of legal) {
    const check = analyzeBlunder(engine, fromSq, m.to, m.promotion || null);
    if (check) unsafe.add(m.to);
  }
  return unsafe;
}

// Checks whether playing `fromSq -> toSq` immediately hangs the moved piece for a net loss >= 2.
// Returns null if safe, or { attackerSq, attackerPiece, movedPiece, toSq, message }.
export function analyzeBlunder(engine, fromSq, toSq, promotion = null) {
  const movingPiece = engine.board[fromSq];
  if (!movingPiece) return null;

  const clone = engine.clone();
  const rec = clone.makeMove(fromSq, toSq, promotion);
  if (!rec) return null;

  // Don't interrupt a checkmate!
  const status = clone.getStatus();
  if (status.over && status.reason === 'checkmate') return null;

  const myColor = movingPiece[0];
  const enemyColor = opposite(myColor);
  // Measure the piece actually risked BEFORE promotion (a pawn is 1pt, not 9pt)
  const riskedVal = PIECE_VALUES[movingPiece[1]];
  if (riskedVal < 2) return null; // Pawns (including promotions) don't trigger false blunder warnings

  const capturedVal = rec.captured ? PIECE_VALUES[rec.captured[1]] : 0;

  // Find legal enemy captures onto toSq
  const enemyReplies = clone.getLegalMoves().filter((m) => m.to === toSq);
  if (enemyReplies.length === 0) return null;

  // Pick the lowest-value enemy attacker
  enemyReplies.sort((a, b) => {
    const pa = clone.board[a.from];
    const pb = clone.board[b.from];
    return (PIECE_VALUES[pa[1]] || 99) - (PIECE_VALUES[pb[1]] || 99);
  });

  const bestCapture = enemyReplies[0];
  const attackerPiece = clone.board[bestCapture.from];
  const attackerVal = attackerPiece[1] === 'k' ? 0 : PIECE_VALUES[attackerPiece[1]];

  // Check if we can recapture back on toSq after enemy captures
  clone.makeMove(bestCapture.from, bestCapture.to, bestCapture.promotion || null);
  const canRecapture = clone.getLegalMoves().some((m) => m.to === toSq);

  // Estimate net material swing for the mover
  const netLoss = canRecapture
    ? riskedVal - attackerVal - capturedVal
    : riskedVal - capturedVal;

  if (netLoss < 2) return null;

  const movedName = PIECE_NAMES[movingPiece[1]];
  const attackerName = PIECE_NAMES[attackerPiece[1]];
  const enemyLabel = enemyColor === 'w' ? 'White' : 'Black';
  const toAlg = squareToAlgebraic(toSq);

  return {
    attackerSq: bestCapture.from,
    attackerPiece,
    movedPiece: movingPiece,
    toSq,
    message: `Watch out! If your ${movedName} moves to ${toAlg}, ${enemyLabel}'s ${attackerName} can capture it.`,
  };
}

// Evaluates a just-committed move and returns an encouraging kid-friendly praise string, or null.
export function evaluateMovePraise(engineBefore, record, statusAfter) {
  if (!record) return null;

  if (statusAfter && statusAfter.over && statusAfter.reason === 'checkmate') {
    return 'Checkmate! Amazing game!';
  }

  if (record.promotion) {
    return `Awesome! You promoted your Pawn to a ${PIECE_NAMES[record.promotion]}!`;
  }

  if (record.castle) {
    return 'Nice castle — your King is tucked away safely!';
  }

  if (engineBefore && engineBefore.isInCheck(record.piece[0])) {
    return 'Great save! You escaped from check!';
  }

  if (record.captured) {
    const capVal = PIECE_VALUES[record.captured[1]];
    const capName = PIECE_NAMES[record.captured[1]];
    if (capVal >= 5) {
      return `Whoa! Huge capture — you won a ${capName}!`;
    }
    if (capVal >= 3) {
      return `Great capture! You won a ${capName}!`;
    }
  }

  if (statusAfter && statusAfter.inCheck) {
    return 'Nice check! You put the enemy King in danger!';
  }

  // Opening development praise (first 8 full moves: moving a Knight or Bishop off the back rank)
  if (
    engineBefore &&
    engineBefore.fullMoveNumber <= 8 &&
    (record.piece[1] === 'n' || record.piece[1] === 'b')
  ) {
    const fromRank = record.from >> 3;
    const homeRank = record.piece[0] === 'w' ? 7 : 0;
    if (fromRank === homeRank) {
      return `Good opening move! Bringing out your ${PIECE_NAMES[record.piece[1]]} early is smart!`;
    }
  }

  return null;
}
