// Automated Training Mode Test Suite (Drills, Puzzles, Coach Analyzer, Progress Store)
import { ChessEngine, algebraicToSquare } from '../src/chess/engine.js';
import { DRILLS } from '../src/training/drillsData.js';
import { PUZZLES } from '../src/training/puzzlesData.js';
import { ENDGAMES } from '../src/training/endgamesData.js';
import { TrainingController } from '../src/training/trainingController.js';
import { buildDemoSteps } from '../src/training/demoPlayer.js';
import {
  getThreatenedSquares,
  getUnsafeTargets,
  analyzeBlunder,
  evaluateMovePraise,
  describeThreat,
  describeHighestThreat,
} from '../src/training/coachAnalyzer.js';
import {
  createEmptyProgress,
  recordDrillCompletion,
  recordPuzzleSolved,
  recordEndgameWin,
  recordCoachSave,
} from '../src/storage/trainingStore.js';

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function assertEq(a, b, msg) {
  if (a !== b) throw new Error(`${msg}: expected ${b}, got ${a}`);
}

export function runTrainingTests() {
  const tests = [
    {
      name: 'All 16 piece drills load cleanly and have legal moves',
      fn: () => {
        assertEq(DRILLS.length, 16, 'Expected 16 drills');
        const ctrl = new TrainingController();
        for (const d of DRILLS) {
          assert(ctrl.startDrill(d.id), `Failed to start drill ${d.id}`);
          let totalMoves = 0;
          for (let sq = 0; sq < 64; sq++) {
            const p = ctrl.engine.board[sq];
            if (p && p[0] === 'w') totalMoves += ctrl.getLegalMovesFrom(sq).length;
          }
          assert(totalMoves > 0, `Drill ${d.id} has no legal moves`);
          // Verify hint works for stage 1 and stage 2
          const h1 = ctrl.requestHint();
          const h2 = ctrl.requestHint();
          assert(h1 && h1.stage === 1, `Drill ${d.id} stage 1 hint`);
          assert(h2 && h2.stage === 2, `Drill ${d.id} stage 2 hint`);
        }
      },
    },
    {
      name: 'Knight drill completes with 3 stars in par moves + supports undo',
      fn: () => {
        const ctrl = new TrainingController();
        ctrl.startDrill('knight-1');
        // b1 -> c3 -> e4 -> d6
        const r1 = ctrl.attemptMove(algebraicToSquare('b1'), algebraicToSquare('c3'));
        assert(r1.accepted && r1.collectedStar && !r1.solved, 'c3 star');
        assert(ctrl.undo(), 'Undo works inside drill');
        assertEq(ctrl.remainingStars.size, 3, 'Undo restores star');
        ctrl.attemptMove(algebraicToSquare('b1'), algebraicToSquare('c3'));
        const r2 = ctrl.attemptMove(algebraicToSquare('c3'), algebraicToSquare('e4'));
        assert(r2.accepted && r2.collectedStar, 'e4 star');
        const r3 = ctrl.attemptMove(algebraicToSquare('e4'), algebraicToSquare('d6'));
        assert(r3.accepted && r3.solved && r3.starsEarned === 3, '3 stars earned');
      },
    },
    {
      name: 'Pawn promotion drill completes on promotion',
      fn: () => {
        const ctrl = new TrainingController();
        ctrl.startDrill('pawn-3');
        const r1 = ctrl.attemptMove(algebraicToSquare('e6'), algebraicToSquare('e7'));
        assert(r1.accepted && !r1.solved, 'e6-e7');
        const r2 = ctrl.attemptMove(algebraicToSquare('e7'), algebraicToSquare('e8'), 'q');
        assert(r2.accepted && r2.solved && r2.starsEarned === 3, 'Promoted & 3 stars');
      },
    },
    {
      name: 'Drill danger squares recompute when enemy piece is captured',
      fn: () => {
        const ctrl = new TrainingController();
        ctrl.startDrill('rook-3');
        assert(ctrl.dangerSquares.size > 0, 'Bishop creates danger squares');
        // a1 -> a5 -> e5 captures the Black Bishop
        assert(ctrl.attemptMove(algebraicToSquare('a1'), algebraicToSquare('a5')).accepted, 'a1-a5');
        assert(ctrl.attemptMove(algebraicToSquare('a5'), algebraicToSquare('e5')).accepted, 'a5xe5');
        assertEq(ctrl.dangerSquares.size, 0, 'Danger squares cleared after capturing Bishop');
      },
    },
    {
      name: 'All 30 puzzles load cleanly and every curated solution is legal & solves the puzzle',
      fn: () => {
        assertEq(PUZZLES.length, 30, 'Expected 30 puzzles');
        const ctrl = new TrainingController();
        for (const p of PUZZLES) {
          assert(p.solutions && p.solutions.length > 0, `Puzzle ${p.id} missing solutions`);
          for (const sol of p.solutions) {
            assert(ctrl.startPuzzle(p.id), `Failed to start puzzle ${p.id}`);
            if (p.pack === 'escape') {
              assert(ctrl.engine.isInCheck('w'), `Escape puzzle ${p.id} must start in check`);
            }
            const res = ctrl.attemptMove(
              algebraicToSquare(sol.from),
              algebraicToSquare(sol.to),
              sol.promotion || null
            );
            assert(res.accepted && res.solved, `Solution ${sol.from}-${sol.to} failed for ${p.id}`);
            if (p.pack === 'mate1' || p.validator === 'mate1') {
              assertEq(ctrl.engine.getStatus().reason, 'checkmate', `Mate1 ${p.id} must be checkmate`);
            }
            if (p.pack === 'forks') {
              // Ensure the forking piece is NOT immediately capturable for free
              const toSq = algebraicToSquare(sol.to);
              const blackCaptures = ctrl.engine.getLegalMoves().filter((m) => m.to === toSq);
              assertEq(blackCaptures.length, 0, `Fork puzzle ${p.id} solution ${sol.to} must not be immediately capturable`);
            }
          }
        }
        // Verify special-5 Stage 2 hint mentions Knight
        ctrl.startPuzzle('special-5');
        ctrl.requestHint();
        const h2 = ctrl.requestHint();
        assert(h2 && h2.reason.includes('Knight'), 'special-5 Stage 2 hint must mention Knight');
      },
    },
    {
      name: 'All 6 Endgame practice modes load cleanly, allow moves, robot replies & undo',
      fn: () => {
        assertEq(ENDGAMES.length, 6, 'Expected 6 endgames');
        const ctrl = new TrainingController();
        for (const eg of ENDGAMES) {
          assert(ctrl.startEndgame(eg.id), `Failed to start endgame ${eg.id}`);
          const moves = ctrl.engine.getLegalMoves();
          assert(moves.length > 0, `Endgame ${eg.id} has legal moves`);
          const r = ctrl.attemptMove(moves[0].from, moves[0].to, moves[0].promotion || null);
          assert(r.accepted, `First move accepted in ${eg.id}`);
          assert(ctrl.canUndo(), `Can undo in ${eg.id}`);
          assert(ctrl.undo(), `Undo succeeded in ${eg.id}`);
          assertEq(ctrl.engine.toFEN(), eg.fen, `Undo restored initial FEN in ${eg.id}`);
        }
      },
    },
    {
      name: 'Show Me How demos are 100% legal across all 16 drills, 30 puzzles & 6 endgames',
      fn: () => {
        const ctrl = new TrainingController();
        // 1. All 16 drills: demoMoves must be legal and solve the drill
        for (const d of DRILLS) {
          assert(ctrl.startDrill(d.id), `Start drill ${d.id}`);
          const steps = buildDemoSteps('drill', d);
          assert(steps.length > 0, `Drill ${d.id} has demoMoves`);
          let solved = false;
          for (const s of steps) {
            const res = ctrl.attemptMove(s.fromSq, s.toSq, s.promotion);
            assert(res.accepted, `Drill ${d.id} demo move ${s.fromSq}->${s.toSq} must be legal`);
            if (res.solved) solved = true;
          }
          assert(solved, `Drill ${d.id} demoMoves must complete the drill`);
        }

        // 2. All 30 puzzles: demo step must exist and solve the puzzle
        for (const p of PUZZLES) {
          assert(ctrl.startPuzzle(p.id), `Start puzzle ${p.id}`);
          const steps = buildDemoSteps('puzzle', p);
          assertEq(steps.length, 1, `Puzzle ${p.id} has 1 demo step`);
          const res = ctrl.attemptMove(steps[0].fromSq, steps[0].toSq, steps[0].promotion);
          assert(res.accepted && res.solved, `Puzzle ${p.id} demo step solves puzzle`);
        }

        // 3. All 6 endgames: every move in demoSequence must be legal
        for (const eg of ENDGAMES) {
          assert(ctrl.startEndgame(eg.id), `Start endgame ${eg.id}`);
          const steps = buildDemoSteps('endgame', eg);
          assert(steps.length >= 2, `Endgame ${eg.id} has demoSequence`);
          for (const s of steps) {
            const rec = ctrl.engine.makeMove(s.fromSq, s.toSq, s.promotion);
            assert(rec, `Endgame ${eg.id} demo move ${s.fromSq}->${s.toSq} must be legal`);
          }
        }
      },
    },
    {
      name: 'Puzzle wrong move gives gentle nudge and keeps puzzle unsolved',
      fn: () => {
        const ctrl = new TrainingController();
        ctrl.startPuzzle('mate1-1');
        // Play a non-mate move (Rd2)
        const res = ctrl.attemptMove(algebraicToSquare('d1'), algebraicToSquare('d2'));
        assert(!res.accepted && res.wrongMove && !ctrl.solved, 'Wrong move rejected gently');
        assert(res.message.includes('try again'), 'Friendly nudge message');
      },
    },
    {
      name: 'Coach analyzer detects threatened pieces, unsafe targets, blunders & praise without mutating engine',
      fn: () => {
        // White Queen on e2 attacked by Black Rook on e5 (undefended)
        const e = new ChessEngine('6k1/5ppp/3p4/4r3/8/8/4QPPP/6K1 w - - 0 1');
        const fenBefore = e.toFEN();
        const threatened = getThreatenedSquares(e, 'w');
        assert(threatened.has(algebraicToSquare('e2')), 'Queen on e2 flagged as threatened');
        const desc = describeThreat(e, algebraicToSquare('e2'));
        assert(desc && desc.message.includes('Queen') && desc.message.includes('Rook'), 'Threat explanation names pieces');
        const highest = describeHighestThreat(e, 'w');
        assert(highest && highest.sq === algebraicToSquare('e2'), 'Highest threat is Queen on e2');

        // Moving Queen to e4 hangs it to Rook on e5
        const blunder = analyzeBlunder(e, algebraicToSquare('e2'), algebraicToSquare('e4'));
        assert(blunder && blunder.attackerSq === algebraicToSquare('e5'), 'Blunder detected');

        const unsafe = getUnsafeTargets(e, algebraicToSquare('e2'));
        assert(unsafe.has(algebraicToSquare('e4')), 'e4 flagged as unsafe target');
        assert(!unsafe.has(algebraicToSquare('d2')), 'd2 is safe');
        assertEq(e.toFEN(), fenBefore, 'Engine was not mutated');

        // Winning promotion (dxe8=Q capturing Rook, even if recaptured by Rook) must NOT trigger blunder check
        const promoEng = new ChessEngine('3rr1k1/3P1ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1');
        assertEq(
          analyzeBlunder(promoEng, algebraicToSquare('d7'), algebraicToSquare('e8'), 'q'),
          null,
          'Winning pawn promotion capture must not be flagged as a blunder'
        );

        // Praise for castling
        const castleEng = new ChessEngine('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1');
        const before = castleEng.clone();
        const rec = castleEng.makeMove(algebraicToSquare('e1'), algebraicToSquare('g1'));
        const praise = evaluateMovePraise(before, rec, castleEng.getStatus());
        assert(praise && praise.toLowerCase().includes('castle'), 'Castle praise returned');
      },
    },
    {
      name: 'Training progress & badge unlocking work and keep best star ratings',
      fn: () => {
        const origWindow = globalThis.window;
        const store = new Map();
        globalThis.window = {
          localStorage: {
            getItem: (k) => (store.has(k) ? store.get(k) : null),
            setItem: (k, v) => store.set(k, v),
          },
        };
        try {
          const prog = createEmptyProgress();
          const cat = { allDrills: DRILLS, allPuzzles: PUZZLES };
          const b1 = recordDrillCompletion(prog, 'rook-1', 3, 3, cat);
          assert(b1.includes('first_star'), 'first_star unlocked');
          // Completing again with fewer stars must keep 3 stars
          recordDrillCompletion(prog, 'rook-1', 1, 5, cat);
          assertEq(prog.drills['rook-1'].stars, 3, 'Best star count preserved');

          recordCoachSave(prog, cat);
          recordCoachSave(prog, cat);
          const bSave = recordCoachSave(prog, cat);
          assert(bSave.includes('safe_hands'), 'safe_hands unlocked after 3 saves');

          for (const p of PUZZLES.filter((x) => x.pack === 'mate1')) {
            recordPuzzleSolved(prog, p.id, true, 1, cat);
          }
          assert(prog.badges.includes('checkmate_hero'), 'checkmate_hero unlocked');
          assert(prog.badges.includes('puzzle_starter'), 'puzzle_starter unlocked');

          recordEndgameWin(prog, 'endgame-ladder', 3, cat);
          recordEndgameWin(prog, 'endgame-queen', 3, cat);
          const bEnd = recordEndgameWin(prog, 'endgame-rook', 2, cat);
          assert(bEnd.includes('endgame_champ'), 'endgame_champ unlocked after 3 wins');
        } finally {
          globalThis.window = origWindow;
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
