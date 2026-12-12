// Training Mode Controller: runs Piece Movement Drills & Curated Chess Puzzles
// Uses its own isolated ChessEngine instance so normal 1P/2P games are never disturbed.

import { ChessEngine, algebraicToSquare, squareToAlgebraic, PIECE_NAMES } from '../chess/engine.js';
import { DRILLS } from './drillsData.js';
import { PUZZLES } from './puzzlesData.js';
import { ENDGAMES } from './endgamesData.js';

export class TrainingController {
  constructor() {
    this.active = false;
    this.kind = null; // 'drill' | 'puzzle'
    this.item = null;
    this.engine = new ChessEngine();

    this.movesCount = 0;
    this.attempts = 0;
    this.hintStage = 0; // 0 = none, 1 = gentle nudge + source ring, 2 = full arrow
    this.usedHint = false;
    this.solved = false;

    this.remainingStars = new Set(); // square indices
    this.goalSq = null;
    this.dangerSquares = new Set();
    this.starBursts = []; // { sq, startTime }
    this.feedbackText = '';
    this.feedbackTone = 'neutral'; // 'neutral' | 'good' | 'nudge'

    this._moveHistory = []; // snapshots for Undo inside drills
  }

  startDrill(drillId) {
    const drill = DRILLS.find((d) => d.id === drillId);
    if (!drill) return false;

    this.active = true;
    this.kind = 'drill';
    this.item = drill;
    this.engine = new ChessEngine(drill.fen);
    this.movesCount = 0;
    this.attempts = 0;
    this.hintStage = 0;
    this.usedHint = false;
    this.solved = false;
    this.remainingStars = new Set((drill.stars || []).map(algebraicToSquare).filter((s) => s !== null));
    this.goalSq = drill.goalSq ? algebraicToSquare(drill.goalSq) : null;
    this.dangerSquares = this._computeDangerSquares();
    this.starBursts = [];
    this.feedbackText = drill.prompt;
    this.feedbackTone = 'neutral';
    this._moveHistory = [];
    return true;
  }

  startPuzzle(puzzleId) {
    const puzzle = PUZZLES.find((p) => p.id === puzzleId);
    if (!puzzle) return false;

    this.active = true;
    this.kind = 'puzzle';
    this.item = puzzle;
    this.engine = new ChessEngine(puzzle.fen);
    this.movesCount = 0;
    this.attempts = 0;
    this.hintStage = 0;
    this.usedHint = false;
    this.solved = false;
    this.remainingStars = new Set();
    this.goalSq = null;
    this.dangerSquares = new Set();
    this.starBursts = [];
    this.feedbackText = puzzle.prompt;
    this.feedbackTone = 'neutral';
    this._moveHistory = [];
    return true;
  }

  startEndgame(endgameId) {
    const endgame = ENDGAMES.find((e) => e.id === endgameId);
    if (!endgame) return false;

    this.active = true;
    this.kind = 'endgame';
    this.item = endgame;
    this.engine = new ChessEngine(endgame.fen);
    this.movesCount = 0;
    this.attempts = 0;
    this.hintStage = 0;
    this.usedHint = false;
    this.solved = false;
    this.remainingStars = new Set();
    this.goalSq = null;
    this.dangerSquares = new Set();
    this.starBursts = [];
    this.feedbackText = endgame.prompt;
    this.feedbackTone = 'neutral';
    this._moveHistory = [];
    return true;
  }

  exit() {
    this.active = false;
    this.kind = null;
    this.item = null;
    this.remainingStars.clear();
    this.dangerSquares.clear();
    this.starBursts = [];
  }

  restart() {
    if (!this.active || !this.item) return;
    if (this.kind === 'drill') this.startDrill(this.item.id);
    else if (this.kind === 'puzzle') this.startPuzzle(this.item.id);
    else if (this.kind === 'endgame') this.startEndgame(this.item.id);
  }

  _computeDangerSquares() {
    const set = new Set();
    if (this.kind !== 'drill' || !this.item?.avoidDanger) return set;
    for (let sq = 0; sq < 64; sq++) {
      if (this.engine.isSquareAttacked(sq, 'b')) {
        set.add(sq);
      }
    }
    return set;
  }

  getLegalMovesFrom(sq) {
    if (!this.active || this.solved) return [];
    const legal = this.engine.getLegalMoves(sq);
    if (this.kind === 'drill' && this.item.avoidDanger) {
      return legal.filter((m) => !this.dangerSquares.has(m.to));
    }
    return legal;
  }

  canUndo() {
    if (!this.active || this.solved) return false;
    if (this.kind === 'drill') return this._moveHistory.length > 0;
    if (this.kind === 'endgame') return this.engine.history.length > 0;
    return false;
  }

  undo() {
    if (!this.canUndo()) return false;
    if (this.kind === 'endgame') {
      // Undo back to White's turn
      this.engine.undo();
      if (this.engine.history.length > 0 && this.engine.turn !== 'w') {
        this.engine.undo();
      }
      this.solved = false;
      this.hintStage = 0;
      this.feedbackText = this.item.prompt;
      this.feedbackTone = 'neutral';
      return true;
    }
    const snap = this._moveHistory.pop();
    this.engine = new ChessEngine(snap.fen);
    this.remainingStars = new Set(snap.stars);
    this.movesCount = snap.movesCount;
    this.hintStage = 0;
    this.dangerSquares = this._computeDangerSquares();
    this.feedbackText = this.item.prompt;
    this.feedbackTone = 'neutral';
    return true;
  }

  // Returns { accepted, solved, collectedStar, starsEarned, message, wrongMove, endgameDraw, needsRobotReply }
  attemptMove(fromSq, toSq, promotion = null) {
    if (!this.active || this.solved) return { accepted: false };

    if (this.kind === 'drill') {
      return this._attemptDrillMove(fromSq, toSq, promotion);
    }
    if (this.kind === 'endgame') {
      return this._attemptEndgameMove(fromSq, toSq, promotion);
    }
    return this._attemptPuzzleMove(fromSq, toSq, promotion);
  }

  _attemptEndgameMove(fromSq, toSq, promotion) {
    const rec = this.engine.makeMove(fromSq, toSq, promotion);
    if (!rec) return { accepted: false };

    this.movesCount++;
    this.hintStage = 0;
    const status = this.engine.getStatus();

    if (status.over) {
      if (status.reason === 'checkmate' && status.winner === 'w') {
        this.solved = true;
        const starsEarned = this.usedHint ? 2 : 3;
        const msg = `Checkmate! You finished "${this.item.title}"!`;
        this.feedbackText = msg;
        this.feedbackTone = 'good';
        return { accepted: true, solved: true, starsEarned, message: msg, record: rec };
      }
      const drawMsg =
        status.reason === 'stalemate'
          ? 'Oops, Stalemate! Tap Undo or Retry and leave the Black King a square to move until checkmate!'
          : status.reason === 'checkmate'
            ? 'The Robot won that round — tap Retry to try again!'
            : 'That ended in a draw — tap Undo or Retry to go for checkmate!';
      this.feedbackText = drawMsg;
      this.feedbackTone = 'nudge';
      return { accepted: true, solved: false, endgameDraw: true, message: drawMsg, record: rec };
    }

    this.feedbackText = status.inCheck ? 'Nice check! Robot is thinking...' : 'Robot is thinking...';
    this.feedbackTone = status.inCheck ? 'good' : 'neutral';
    return {
      accepted: true,
      solved: false,
      needsRobotReply: this.engine.turn === 'b',
      message: this.feedbackText,
      record: rec,
    };
  }

  applyEndgameRobotMove(move) {
    if (!this.active || this.kind !== 'endgame' || !move) return null;
    const rec = this.engine.makeMove(move.from, move.to, move.promotion || null);
    if (!rec) return null;
    const status = this.engine.getStatus();
    if (status.over) {
      this.feedbackText =
        status.reason === 'checkmate'
          ? 'The Robot won that round — tap Retry to try again!'
          : 'Draw — tap Retry to try again!';
      this.feedbackTone = 'nudge';
    } else {
      this.feedbackText = this.item.prompt;
      this.feedbackTone = 'neutral';
    }
    return { record: rec, status };
  }

  _attemptDrillMove(fromSq, toSq, promotion) {
    const legal = this.getLegalMovesFrom(fromSq).filter((m) => m.to === toSq);
    if (legal.length === 0) return { accepted: false };

    // Save snapshot for Undo
    this._moveHistory.push({
      fen: this.engine.toFEN(),
      stars: Array.from(this.remainingStars),
      movesCount: this.movesCount,
    });

    const rec = this.engine.makeMove(fromSq, toSq, promotion);
    if (!rec) {
      this._moveHistory.pop();
      return { accepted: false };
    }

    // Keep turn on White so the child can keep hopping smoothly
    this.engine.turn = 'w';
    this.movesCount++;
    this.hintStage = 0;
    this.dangerSquares = this._computeDangerSquares();

    let collectedStar = false;
    if (this.remainingStars.has(toSq)) {
      this.remainingStars.delete(toSq);
      collectedStar = true;
      this.starBursts.push({ sq: toSq, startTime: performance.now() });
    }

    // Check completion condition
    let done = false;
    if (this.item.requirePromotion) {
      done = Boolean(rec.promotion);
    } else if (this.goalSq !== null) {
      done = toSq === this.goalSq && this.remainingStars.size === 0;
    } else {
      done = this.remainingStars.size === 0;
    }

    if (done) {
      this.solved = true;
      const starsEarned = !this.usedHint && this.movesCount <= this.item.parMoves
        ? 3
        : !this.usedHint
          ? 2
          : 1;
      const msg = starsEarned === 3
        ? `Superstar! Completed in ${this.movesCount} moves!`
        : `Awesome job! You finished "${this.item.title}"!`;
      this.feedbackText = msg;
      this.feedbackTone = 'good';
      return { accepted: true, solved: true, collectedStar, starsEarned, message: msg, record: rec };
    }

    if (collectedStar) {
      const left = this.remainingStars.size;
      this.feedbackText = left === 1 ? 'Nice! Just 1 more star to go!' : `Great move! ${left} stars left!`;
      this.feedbackTone = 'good';
    } else {
      this.feedbackText = this.item.prompt;
      this.feedbackTone = 'neutral';
    }

    return { accepted: true, solved: false, collectedStar, message: this.feedbackText, record: rec };
  }

  _attemptPuzzleMove(fromSq, toSq, promotion) {
    const legal = this.engine.getLegalMoves(fromSq).filter((m) => m.to === toSq);
    if (legal.length === 0) return { accepted: false };

    this.attempts++;
    const fromAlg = squareToAlgebraic(fromSq);
    const toAlg = squareToAlgebraic(toSq);
    const puzzle = this.item;

    // Check semantic validators & curated solutions
    const clone = this.engine.clone();
    const rec = clone.makeMove(fromSq, toSq, promotion);
    if (!rec) return { accepted: false };

    let isCorrect = (puzzle.solutions || []).some(
      (s) => s.from === fromAlg && s.to === toAlg && (!s.promotion || s.promotion === promotion)
    );

    if (!isCorrect && puzzle.validator === 'mate1') {
      const st = clone.getStatus();
      if (st.over && st.reason === 'checkmate') isCorrect = true;
    } else if (!isCorrect && puzzle.validator === 'escape-check') {
      // Any legal move escapes check, ensure the King isn't immediately losing a piece unnecessarily
      if (!clone.isInCheck('w')) isCorrect = true;
    } else if (!isCorrect && puzzle.validator === 'save-piece' && puzzle.threatenedSq) {
      const threatSq = algebraicToSquare(puzzle.threatenedSq);
      // Either moved the threatened piece to a safe square, or defended/captured the attacker safely
      if (fromSq === threatSq && !clone.isSquareAttacked(toSq, 'b')) {
        isCorrect = true;
      }
    }

    if (isCorrect) {
      this.engine.makeMove(fromSq, toSq, promotion);
      this.solved = true;
      this.hintStage = 0;
      this.feedbackText = puzzle.celebration || 'Awesome! You solved the puzzle!';
      this.feedbackTone = 'good';
      return {
        accepted: true,
        solved: true,
        withoutHint: !this.usedHint,
        attempts: this.attempts,
        message: this.feedbackText,
        record: rec,
      };
    }

    // Gentle, encouraging non-punishing nudge!
    this.feedbackText = `Not quite — try again! ${puzzle.nudge}`;
    this.feedbackTone = 'nudge';
    return {
      accepted: false,
      wrongMove: true,
      message: this.feedbackText,
    };
  }

  // 2-stage kid-friendly hint:
  // Stage 1: gentle nudge + highlight source piece only
  // Stage 2: full arrow from -> to
  requestHint() {
    if (!this.active || this.solved) return null;
    this.usedHint = true;
    this.hintStage = Math.min(2, this.hintStage + 1);

    if (this.kind === 'puzzle') {
      const sol = this.item.solutions?.[0];
      if (!sol) return null;
      const fromSq = algebraicToSquare(sol.from);
      const toSq = algebraicToSquare(sol.to);
      if (this.hintStage === 1) {
        return {
          stage: 1,
          sourceOnlySq: fromSq,
          reason: this.item.nudge,
        };
      }
      const piece = this.engine.board[fromSq];
      const name = piece ? PIECE_NAMES[piece[1]] : 'piece';
      const promoText = sol.promotion ? ` and pick ${PIECE_NAMES[sol.promotion]}` : '';
      return {
        stage: 2,
        move: { from: fromSq, to: toSq, promotion: sol.promotion },
        reason: `Move your ${name} from ${sol.from} to ${sol.to}${promoText}!`,
      };
    }

    // Drill hint: find the best next move toward a remaining star or goal
    const targets = this.remainingStars.size > 0
      ? Array.from(this.remainingStars)
      : this.goalSq !== null
        ? [this.goalSq]
        : [];
    const bestMove = this._findBestDrillMove(targets);

    if (this.hintStage === 1 || !bestMove) {
      return {
        stage: 1,
        sourceOnlySq: bestMove ? bestMove.from : null,
        reason: this.item.hintNudge || this.item.prompt,
      };
    }

    const piece = this.engine.board[bestMove.from];
    const name = piece ? PIECE_NAMES[piece[1]] : 'piece';
    return {
      stage: 2,
      move: bestMove,
      reason: `Try moving your ${name} to ${squareToAlgebraic(bestMove.to)}!`,
    };
  }

  _findBestDrillMove(targetSquares) {
    if (targetSquares.length === 0) return null;
    const allMoves = [];
    for (let sq = 0; sq < 64; sq++) {
      const p = this.engine.board[sq];
      if (p && p[0] === 'w') {
        allMoves.push(...this.getLegalMovesFrom(sq));
      }
    }
    if (allMoves.length === 0) return null;

    // 1. Direct landing on any target square
    const direct = allMoves.find((m) => targetSquares.includes(m.to));
    if (direct) return direct;

    // 2. Otherwise move closest to the nearest target square
    let best = allMoves[0];
    let bestDist = Infinity;
    for (const m of allMoves) {
      const [mr, mc] = [m.to >> 3, m.to & 7];
      for (const t of targetSquares) {
        const d = Math.hypot(mr - (t >> 3), mc - (t & 7));
        if (d < bestDist) {
          bestDist = d;
          best = m;
        }
      }
    }
    return best;
  }

  getNextItemId() {
    if (!this.active || !this.item) return null;
    if (this.kind === 'drill') {
      const idx = DRILLS.findIndex((d) => d.id === this.item.id);
      return idx >= 0 && idx + 1 < DRILLS.length ? DRILLS[idx + 1].id : null;
    }
    if (this.kind === 'endgame') {
      const idx = ENDGAMES.findIndex((e) => e.id === this.item.id);
      return idx >= 0 && idx + 1 < ENDGAMES.length ? ENDGAMES[idx + 1].id : null;
    }
    const packPuzzles = PUZZLES.filter((p) => p.pack === this.item.pack);
    const idx = packPuzzles.findIndex((p) => p.id === this.item.id);
    if (idx >= 0 && idx + 1 < packPuzzles.length) return packPuzzles[idx + 1].id;
    // Otherwise advance to the first puzzle of the next pack
    const globalIdx = PUZZLES.findIndex((p) => p.id === this.item.id);
    return globalIdx >= 0 && globalIdx + 1 < PUZZLES.length ? PUZZLES[globalIdx + 1].id : null;
  }

  getOverlayState() {
    // Prune finished star bursts (> 450ms)
    const now = performance.now();
    this.starBursts = this.starBursts.filter((b) => now - b.startTime < 450);

    return {
      stars: this.remainingStars,
      goalSq: this.goalSq,
      dangerSquares: this.dangerSquares,
      starBursts: this.starBursts,
    };
  }
}
