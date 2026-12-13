// Main Application Controller (Normal 1P/2P Chess + Kid-Friendly Training Mode & Coach)
import { ChessEngine, PIECE_NAMES } from './chess/engine.js';
import { findBestMove, getHint } from './chess/ai.js';
import { loadPieceImages, getPieceDataUrl } from './ui/pieces.js';
import { BoardRenderer } from './ui/boardRenderer.js';
import { InputController } from './ui/inputController.js';
import { SoundEffects } from './ui/sound.js';
import { renderRulesContent } from './ui/rulesGuide.js';
import { TrainingHubUI } from './ui/trainingHub.js';
import { DRILLS } from './training/drillsData.js';
import { PUZZLES } from './training/puzzlesData.js';
import { ENDGAMES } from './training/endgamesData.js';
import { TrainingController } from './training/trainingController.js';
import { DemoPlayer, buildDemoSteps } from './training/demoPlayer.js';
import {
  getThreatenedSquares,
  getUnsafeTargets,
  analyzeBlunder,
  evaluateMovePraise,
  describeThreat,
  describeHighestThreat,
} from './training/coachAnalyzer.js';
import { DEFAULT_SETTINGS, loadSession, saveSession, clearGameMoves } from './storage/sessionStore.js';
import {
  BADGE_DEFS,
  loadTrainingProgress,
  recordDrillCompletion,
  recordPuzzleSolved,
  recordEndgameWin,
  recordCoachSave,
  resetTrainingProgress,
} from './storage/trainingStore.js';

const CATALOG = { allDrills: DRILLS, allPuzzles: PUZZLES, allEndgames: ENDGAMES };

class ChessApp {
  constructor() {
    this.engine = new ChessEngine();
    this.settings = { ...DEFAULT_SETTINGS, coach: { ...DEFAULT_SETTINGS.coach } };
    this.training = new TrainingController();
    this.demo = new DemoPlayer();
    this.demoArrow = null; // { from, to } while "Show Me How" previews a move
    this.demoCaption = null;
    this.demoAwaitingTry = false; // Locks board after demo finishes until "Now You Try!" or "Retry"
    this.trainingProgress = loadTrainingProgress();
    this.sound = new SoundEffects();
    this.renderer = null;
    this.input = null;
    this.trainingHub = null;

    this.selectedSq = null;
    this.legalTargets = new Set();
    this.captureTargets = new Set();
    this.dragState = null;
    this.hoverSq = null;
    this.hint = null;
    this.trainingHintSourceSq = null;
    this.isThinking = false;
    this.pendingPromotion = null;
    this.pendingBlunder = null; // { fromSq, toSq, promotion, viaDrag, info }
    this.activeThreatArrow = null; // { from, to } visual attacker arrow when a red-highlighted piece is tapped
    this.gameOverDismissed = false;

    this._worker = null;
    this._workerReqId = 0;
    this._workerPending = new Map();
    this._hintReqToken = 0;
    this._gameOverTimer = null;
    this._praiseTimer = null;
    this._threatTimer = null;
    this._promoOpenedAt = 0;
    this._renderScheduled = false;

    this._cacheDom();
  }

  _cacheDom() {
    this.el = {
      canvas: document.getElementById('chess-board'),
      boardWrap: document.getElementById('board-wrap'),
      statusPill: document.getElementById('status-pill'),
      turnSwatch: document.getElementById('turn-swatch'),
      statusText: document.getElementById('status-text'),
      modeBadge: document.getElementById('mode-badge'),
      capturedTop: document.getElementById('captured-top'),
      capturedBottom: document.getElementById('captured-bottom'),

      trainingBar: document.getElementById('training-bar'),
      trainingPrompt: document.getElementById('training-prompt'),
      trainingTip: document.getElementById('training-tip'),

      hintBanner: document.getElementById('hint-banner'),
      hintText: document.getElementById('hint-text'),
      hintClose: document.getElementById('hint-close'),

      coachToast: document.getElementById('coach-toast'),
      coachToastText: document.getElementById('coach-toast-text'),

      threatToast: document.getElementById('threat-toast'),
      threatToastText: document.getElementById('threat-toast-text'),
      threatClose: document.getElementById('threat-close'),

      blunderBanner: document.getElementById('blunder-banner'),
      blunderText: document.getElementById('blunder-text'),
      btnBlunderTakeback: document.getElementById('btn-blunder-takeback'),
      btnBlunderPlay: document.getElementById('btn-blunder-play'),

      demoToast: document.getElementById('demo-toast'),
      demoToastText: document.getElementById('demo-toast-text'),
      btnDemoTry: document.getElementById('btn-demo-try'),
      btnDemoAgain: document.getElementById('btn-demo-again'),

      btnHint: document.getElementById('btn-hint'),
      btnUndo: document.getElementById('btn-undo'),
      btnTrain: document.getElementById('btn-train'),
      btnRules: document.getElementById('btn-rules'),
      btnSettings: document.getElementById('btn-settings'),
      btnDemo: document.getElementById('btn-demo'),
      btnDemoLabel: document.getElementById('btn-demo-label'),
      iconDemoPlay: document.getElementById('icon-demo-play'),
      iconDemoStop: document.getElementById('icon-demo-stop'),
      btnReset: document.getElementById('btn-reset'),
      btnResetLabel: document.getElementById('btn-reset-label'),

      modalReset: document.getElementById('modal-reset'),
      btnResetCancel: document.getElementById('btn-reset-cancel'),
      btnResetConfirm: document.getElementById('btn-reset-confirm'),

      modalPromotion: document.getElementById('modal-promotion'),
      promoCard: document.querySelector('#modal-promotion .modal-card'),
      promoChoices: document.getElementById('promo-choices'),
      btnPromoCancel: document.getElementById('btn-promo-cancel'),

      modalSettings: document.getElementById('modal-settings'),
      group1p: document.getElementById('group-1p'),
      group2p: document.getElementById('group-2p'),
      toggleTabletop: document.getElementById('toggle-tabletop'),
      toggleCoach: document.getElementById('toggle-coach'),
      toggleSound: document.getElementById('toggle-sound'),
      offlineStatusText: document.getElementById('offline-status-text'),

      modalRules: document.getElementById('modal-rules'),
      rulesContent: document.getElementById('rules-content'),

      modalTraining: document.getElementById('modal-training'),
      trainingHubContent: document.getElementById('training-hub-content'),
      btnTrainingExit: document.getElementById('btn-training-exit'),

      modalTrainingComplete: document.getElementById('modal-training-complete'),
      trainDoneStars: document.getElementById('train-done-stars'),
      trainDoneTitle: document.getElementById('train-done-title'),
      trainDoneDesc: document.getElementById('train-done-desc'),
      trainDoneBadges: document.getElementById('train-done-badges'),
      btnTrainReplay: document.getElementById('btn-train-replay'),
      btnTrainNext: document.getElementById('btn-train-next'),

      modalGameover: document.getElementById('modal-gameover'),
      gameoverTitle: document.getElementById('gameover-title'),
      gameoverDesc: document.getElementById('gameover-desc'),
      btnGameoverReview: document.getElementById('btn-gameover-review'),
      btnGameoverNew: document.getElementById('btn-gameover-new'),
    };
  }

  _activeEngine() {
    return this.training.active ? this.training.engine : this.engine;
  }

  async init() {
    this._registerServiceWorker();
    this._initWorker();

    // Load saved session from localStorage
    const saved = loadSession();
    if (saved) {
      this.settings = saved.settings;
      if (saved.moves.length > 0) {
        const ok = this.engine.loadFromMoves(saved.moves);
        if (!ok) this.engine.reset();
      }
    }

    this.sound.muted = this.settings.muted;

    // Load SVG chess piece images
    const pieceImages = await loadPieceImages();
    this.renderer = new BoardRenderer(this.el.canvas, pieceImages);
    this._syncRendererOptions();

    // Build Rules Guide with "Practice ->" shortcuts
    renderRulesContent(this.el.rulesContent, {
      onPracticePiece: (pieceChar) => {
        this._closeModal(this.el.modalRules);
        const pieceDrills = DRILLS.filter((d) => d.piece === pieceChar);
        const nextIncomplete = pieceDrills.find((d) => !this.trainingProgress.drills[d.id]?.completed);
        const target = nextIncomplete || pieceDrills[0];
        if (target) this._startTrainingDrill(target.id);
      },
    });

    // Build Training Hub UI
    this.trainingHub = new TrainingHubUI(this.el.trainingHubContent, {
      getProgress: () => this.trainingProgress,
      getCoachSettings: () => this.settings.coach,
      onStartDrill: (drillId) => {
        this._closeModal(this.el.modalTraining);
        this._startTrainingDrill(drillId);
      },
      onStartPuzzle: (puzzleId) => {
        this._closeModal(this.el.modalTraining);
        this._startTrainingPuzzle(puzzleId);
      },
      onStartEndgame: (endgameId) => {
        this._closeModal(this.el.modalTraining);
        this._startTrainingEndgame(endgameId);
      },
      onUpdateCoach: (partial) => {
        this.settings.coach = { ...this.settings.coach, ...partial };
        if (!this.settings.coach.enabled || !this.settings.coach.showThreats) {
          this._clearThreatToast();
        }
        if (!this.settings.coach.enabled || !this.settings.coach.blunderCheck) {
          this._clearBlunder();
        }
        this._persist();
        this._syncSettingsUI();
        this._updateHUD();
        this._requestRender();
      },
      onResetProgress: () => {
        this.trainingProgress = resetTrainingProgress();
      },
    });

    // Wire touch/mouse input
    this.input = new InputController(this.el.canvas, this.renderer, {
      canInteract: () => this._canHumanMove(),
      getPieceAt: (sq) => this._activeEngine().board[sq],
      isOwnPiece: (piece) => piece[0] === this._activeEngine().turn,
      getLegalMovesFrom: (sq) =>
        this.training.active
          ? this.training.getLegalMovesFrom(sq)
          : this.engine.getLegalMoves(sq),
      onSelectChange: (sq, targets, captures) => {
        this.selectedSq = sq;
        this.legalTargets = targets;
        this.captureTargets = captures || new Set();
        // If player selects a red-highlighted piece in Coach Mode, explain why it's in danger + show attacker arrow
        this.activeThreatArrow = null;
        if (
          sq !== null &&
          !this.training.active &&
          this.settings.coach.enabled &&
          this.settings.coach.showThreats &&
          !this.pendingBlunder
        ) {
          const threatened = getThreatenedSquares(this.engine, this.engine.turn);
          if (threatened.has(sq)) {
            const info = describeThreat(this.engine, sq);
            if (info) {
              this.activeThreatArrow = { from: info.attackerSq, to: info.sq };
              this._showThreatToast(info.message, this.engine.turn);
            }
          }
        }
        this._requestRender();
      },
      onDragUpdate: (drag, hoverSq) => {
        this.dragState = drag;
        this.hoverSq = hoverSq;
        this._requestRender();
      },
      onAttemptMove: (fromSq, toSq, viaDrag) => {
        this._handleHumanMoveAttempt(fromSq, toSq, viaDrag);
      },
    });

    this._bindUI();
    this._setupResizeObserver();
    this._syncSettingsUI();
    this._updateHUD();
    this._requestRender();

    // If restored into a 1P game where it's the robot's turn, let robot move
    this._maybeTriggerRobotTurn();
  }

  _registerServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      this.el.offlineStatusText.textContent = 'Offline caching not supported in this browser';
      return;
    }
    if (window.location.protocol === 'file:') {
      this.el.offlineStatusText.textContent = 'Running locally';
      return;
    }
    navigator.serviceWorker
      .register('./sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        if (reg && reg.active) {
          this.el.offlineStatusText.textContent = 'Ready to play offline';
        } else {
          this.el.offlineStatusText.textContent = 'Caching for offline play...';
        }
      })
      .catch(() => {
        this.el.offlineStatusText.textContent = 'Offline cache unavailable';
      });
  }

  _initWorker() {
    if (window.location.protocol === 'file:' || typeof Worker === 'undefined') {
      return;
    }
    try {
      this._worker = new Worker(new URL('./chess/aiWorker.js', import.meta.url), {
        type: 'module',
      });
      this._worker.onmessage = (e) => {
        const { id, ok, move, hint, error } = e.data;
        const pending = this._workerPending.get(id);
        if (!pending) return;
        this._workerPending.delete(id);
        if (ok) pending.resolve({ move, hint });
        else pending.reject(new Error(error));
      };
      this._worker.onerror = (err) => {
        const error = new Error(err?.message || 'AI worker error');
        for (const pending of this._workerPending.values()) {
          pending.reject(error);
        }
        this._workerPending.clear();
        try {
          this._worker.terminate();
        } catch {
          // Ignore
        }
        this._worker = null;
      };
    } catch {
      this._worker = null;
    }
  }

  _runAI(type, { fenOverride = null, difficultyOverride = null } = {}) {
    const fen = fenOverride || this.engine.toFEN();
    const difficulty = difficultyOverride || this.settings.difficulty;

    if (this._worker) {
      const id = ++this._workerReqId;
      return new Promise((resolve, reject) => {
        this._workerPending.set(id, { resolve, reject });
        this._worker.postMessage({ id, type, fen, difficulty });
      });
    }

    return new Promise((resolve) => {
      setTimeout(() => {
        const clone = fenOverride ? new ChessEngine(fenOverride) : this.engine.clone();
        if (type === 'move') {
          resolve({ move: findBestMove(clone, difficulty) });
        } else {
          resolve({ hint: getHint(clone) });
        }
      }, 30);
    });
  }

  _cancelPendingWorkerRequests() {
    if (this._workerPending.size === 0) return;
    for (const pending of this._workerPending.values()) {
      pending.reject(new Error('Cancelled'));
    }
    this._workerPending.clear();
    if (this._worker) {
      try {
        this._worker.terminate();
      } catch {
        // Ignore
      }
      this._worker = null;
      this._initWorker();
    }
  }

  _setupResizeObserver() {
    const resize = () => {
      const rect = this.el.boardWrap.getBoundingClientRect();
      const size = Math.min(rect.width, rect.height);
      if (size > 0) {
        this.renderer.resize(size);
        this._requestRender();
      }
    };

    const observer = new ResizeObserver(resize);
    observer.observe(this.el.boardWrap);
    window.addEventListener('orientationchange', () => setTimeout(resize, 80));
    resize();
  }

  _syncRendererOptions() {
    if (!this.renderer) return;
    if (this.training.active) {
      this.renderer.flipped = false;
      this.renderer.tabletopFlipTopPieces = false;
      return;
    }
    this.renderer.flipped = this.settings.mode === '1p' && this.settings.humanColor === 'b';
    this.renderer.tabletopFlipTopPieces =
      this.settings.mode === '2p' && this.settings.tabletopFlip;
  }

  _canHumanMove() {
    if (this.pendingPromotion || this.pendingBlunder) return false;
    if (this.training.active) {
      if (this.demo.playing || this.demoAwaitingTry || this.training.solved || this.isThinking) return false;
      if (this.training.kind === 'endgame') {
        const st = this.training.engine.getStatus();
        return !st.over && this.training.engine.turn === 'w';
      }
      return true;
    }
    if (this.isThinking) return false;
    const status = this.engine.getStatus();
    if (status.over) return false;
    if (this.settings.mode === '1p' && this.engine.turn !== this.settings.humanColor) {
      return false;
    }
    return true;
  }

  // ── TRAINING MODE LIFECYCLE ────────────────────────────────────────────────

  _stopDemo({ clearToast = true } = {}) {
    this.demo.stop();
    this.demoArrow = null;
    this.demoCaption = null;
    this.demoAwaitingTry = false;
    if (clearToast && this.el.demoToast) {
      this.el.demoToast.classList.add('hidden');
    }
  }

  async _startTrainingDemo() {
    if (!this.training.active || !this.training.item) return;
    const steps = buildDemoSteps(this.training.kind, this.training.item);
    if (steps.length === 0) return;

    this._stopDemo();
    this.isThinking = false;
    this._cancelPendingWorkerRequests();
    this._clearHint();
    this._clearBlunder();
    this._clearPraise();
    this._clearThreatToast();
    this._cancelPromotion();
    this.renderer.cancelAnimation();
    this.input.clearSelection();

    // Start walkthrough from the clean initial board of this challenge
    this.training.restart();
    this._updateHUD();
    this._requestRender();

    const kind = this.training.kind;
    await this.demo.play(steps, {
      onPreview: ({ step }) => {
        this.demoArrow = { from: step.fromSq, to: step.toSq };
        this.demoCaption = step.caption;
        this._updateHUD();
        this._requestRender();
      },
      onExecute: ({ step }) => {
        this.demoArrow = null;
        const movingPiece = this.training.engine.board[step.fromSq];
        let collectedStar = false;
        let captured = false;

        if (kind === 'endgame') {
          const rec = this.training.engine.makeMove(step.fromSq, step.toSq, step.promotion || null);
          captured = Boolean(rec && rec.captured);
        } else {
          // Execute via training controller for star pickup & animations, WITHOUT recording progress
          const res = this.training.attemptMove(step.fromSq, step.toSq, step.promotion || null);
          collectedStar = Boolean(res.collectedStar);
          captured = Boolean(res.record && res.record.captured);
        }

        const finalPiece = this.training.engine.board[step.toSq];
        if (movingPiece) {
          this.renderer.animateMove(finalPiece || movingPiece, step.fromSq, step.toSq, 250);
        }
        if (collectedStar) this.sound.playStar();
        else if (captured) this.sound.playCapture();
        else this.sound.playMove();

        if (step.postCaption) {
          this.demoCaption = step.postCaption;
        }
        this._updateHUD();
        this._requestRender();
      },
      onComplete: () => {
        this.demoArrow = null;
        this.demoAwaitingTry = true;
        this.sound.playHint();
        this.el.demoToastText.textContent =
          kind === 'endgame'
            ? 'Now you try! Keep pushing the Black King to the edge!'
            : 'That\'s how it\'s done! Ready to try it yourself?';
        this.el.demoToast.classList.remove('hidden');
        this._updateHUD();
        this._requestRender();
      },
    });
  }

  _startTrainingDrill(drillId) {
    this._stopDemo();
    this._clearBlunder();
    this._clearPraise();
    this._clearThreatToast();
    this._clearHint();
    this.isThinking = false;
    this._cancelPendingWorkerRequests();
    this.renderer.cancelAnimation();
    this.input.clearSelection();

    if (!this.training.startDrill(drillId)) return;
    this._syncRendererOptions();
    this._updateHUD();
    this._requestRender();
  }

  _startTrainingPuzzle(puzzleId) {
    this._stopDemo();
    this._clearBlunder();
    this._clearPraise();
    this._clearThreatToast();
    this._clearHint();
    this.isThinking = false;
    this._cancelPendingWorkerRequests();
    this.renderer.cancelAnimation();
    this.input.clearSelection();

    if (!this.training.startPuzzle(puzzleId)) return;
    this._syncRendererOptions();
    this._updateHUD();
    this._requestRender();
  }

  _startTrainingEndgame(endgameId) {
    this._stopDemo();
    this._clearBlunder();
    this._clearPraise();
    this._clearThreatToast();
    this._clearHint();
    this.isThinking = false;
    this._cancelPendingWorkerRequests();
    this.renderer.cancelAnimation();
    this.input.clearSelection();

    if (!this.training.startEndgame(endgameId)) return;
    this._syncRendererOptions();
    this._updateHUD();
    this._requestRender();
  }

  _exitTrainingMode() {
    this._stopDemo();
    this.isThinking = false;
    this._cancelPendingWorkerRequests();
    this.training.exit();
    this._clearHint();
    this._clearThreatToast();
    this._cancelPromotion();
    this.renderer.cancelAnimation();
    this.input.clearSelection();
    this._syncRendererOptions();
    this._updateHUD();
    this._requestRender();
    this._maybeTriggerRobotTurn();
  }

  _handleTrainingMove(fromSq, toSq, promotion, viaDrag) {
    const movingPiece = this.training.engine.board[fromSq];
    const res = this.training.attemptMove(fromSq, toSq, promotion);

    this._clearHint();
    this.input.clearSelection();

    if (res.wrongMove) {
      this.sound.playGentleNudge();
      this._updateHUD();
      this._requestRender();
      return;
    }

    if (!res.accepted) return;

    const finalPiece = this.training.engine.board[toSq];
    if (!viaDrag && movingPiece) {
      this.renderer.animateMove(finalPiece || movingPiece, fromSq, toSq, 165);
    }

    if (res.solved) {
      this.sound.playSuccess();
      let newlyUnlocked = [];
      if (this.training.kind === 'drill') {
        newlyUnlocked = recordDrillCompletion(
          this.trainingProgress,
          this.training.item.id,
          res.starsEarned,
          this.training.movesCount,
          CATALOG
        );
      } else if (this.training.kind === 'endgame') {
        newlyUnlocked = recordEndgameWin(
          this.trainingProgress,
          this.training.item.id,
          res.starsEarned,
          CATALOG
        );
      } else {
        newlyUnlocked = recordPuzzleSolved(
          this.trainingProgress,
          this.training.item.id,
          res.withoutHint,
          res.attempts,
          CATALOG
        );
      }
      this._updateHUD();
      this._requestRender();
      setTimeout(() => this._showTrainingCelebration(res, newlyUnlocked), 340);
    } else if (res.needsRobotReply) {
      this.sound.playMove();
      this._updateHUD();
      this._requestRender();
      this._triggerEndgameRobotTurn();
    } else if (res.endgameDraw) {
      this.sound.playGentleNudge();
      this._updateHUD();
      this._requestRender();
    } else if (res.collectedStar) {
      this.sound.playStar();
      this._updateHUD();
      this._requestRender();
    } else {
      this.sound.playMove();
      this._updateHUD();
      this._requestRender();
    }
  }

  async _triggerEndgameRobotTurn() {
    if (!this.training.active || this.training.kind !== 'endgame') return;
    if (this.training.engine.turn !== 'b') return;
    const fenAtStart = this.training.engine.toFEN();
    const diff = this.training.item?.difficulty || 'easy';

    this.isThinking = true;
    this._updateHUD();
    const minDelay = new Promise((r) => setTimeout(r, 340));

    try {
      const [{ move }] = await Promise.all([
        this._runAI('move', { fenOverride: fenAtStart, difficultyOverride: diff }),
        minDelay,
      ]);
      if (!this.isThinking || !this.training.active || this.training.engine.toFEN() !== fenAtStart) {
        return;
      }
      this.isThinking = false;
      if (move) {
        const movingPiece = this.training.engine.board[move.from];
        const applied = this.training.applyEndgameRobotMove(move);
        if (applied && movingPiece) {
          this.renderer.animateMove(this.training.engine.board[move.to] || movingPiece, move.from, move.to, 175);
          if (applied.status && applied.status.over) this.sound.playGentleNudge();
          else if (applied.record.captured) this.sound.playCapture();
          else this.sound.playMove();
        }
      }
    } catch {
      this.isThinking = false;
    } finally {
      this._updateHUD();
      this._requestRender();
    }
  }

  _showTrainingCelebration(res, newlyUnlocked) {
    if (!this.training.active || !this.training.solved) return;

    if (this.training.kind === 'drill' || this.training.kind === 'endgame') {
      const stars = res.starsEarned || 2;
      this.el.trainDoneStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
      this.el.trainDoneStars.classList.remove('hidden');
      this.el.trainDoneTitle.textContent =
        this.training.kind === 'endgame'
          ? 'Checkmate!'
          : stars === 3
            ? 'Superstar!'
            : 'Drill Complete!';
    } else {
      this.el.trainDoneStars.textContent = '★';
      this.el.trainDoneStars.classList.remove('hidden');
      this.el.trainDoneTitle.textContent = 'Puzzle Solved!';
    }

    this.el.trainDoneDesc.textContent = res.message;

    if (newlyUnlocked && newlyUnlocked.length > 0) {
      const names = newlyUnlocked
        .map((id) => BADGE_DEFS.find((b) => b.id === id)?.title)
        .filter(Boolean)
        .join(', ');
      this.el.trainDoneBadges.textContent = `New Badge Unlocked: ${names}!`;
      this.el.trainDoneBadges.classList.remove('hidden');
    } else {
      this.el.trainDoneBadges.classList.add('hidden');
    }

    const nextId = this.training.getNextItemId();
    this.el.btnTrainNext.textContent = nextId ? 'Next Challenge' : 'Back to Hub';
    this._openModal(this.el.modalTrainingComplete);
  }

  // ── MOVE HANDLING & COACH MODE ─────────────────────────────────────────────

  _handleHumanMoveAttempt(fromSq, toSq, viaDrag) {
    const eng = this._activeEngine();
    const legalMoves = (this.training.active
      ? this.training.getLegalMovesFrom(fromSq)
      : eng.getLegalMoves(fromSq)
    ).filter((m) => m.to === toSq);
    if (legalMoves.length === 0) return;

    // Check if this move is a pawn promotion
    if (legalMoves.some((m) => m.promotion)) {
      this._openPromotionPicker(fromSq, toSq, eng.turn, viaDrag);
      return;
    }

    if (this.training.active) {
      this._handleTrainingMove(fromSq, toSq, null, viaDrag);
      return;
    }

    // Coach Mode: Friendly Blunder Check before committing
    if (this.settings.coach.enabled && this.settings.coach.blunderCheck) {
      const blunder = analyzeBlunder(this.engine, fromSq, toSq, null);
      if (blunder) {
        this._showBlunderCheck(fromSq, toSq, null, viaDrag, blunder);
        return;
      }
    }

    this._commitMove(fromSq, toSq, null, !viaDrag, true);
  }

  _isTopPlayerSide(color) {
    if (this.training.active) return false;
    if (this.settings.mode !== '2p' || !this.settings.tabletopFlip) return false;
    const topColor = this.renderer && this.renderer.flipped ? 'w' : 'b';
    return color === topColor;
  }

  _positionToast(el, forColor) {
    if (!el) return;
    el.classList.toggle('toast-top-player', this._isTopPlayerSide(forColor));
  }

  _showThreatToast(text, forColor = this.engine.turn, autoDismissMs = 4500) {
    if (!text) return;
    if (this._threatTimer) clearTimeout(this._threatTimer);
    this._clearHint();
    this._clearPraise();
    this._positionToast(this.el.threatToast, forColor);
    this.el.threatToastText.textContent = text;
    this.el.threatToast.classList.remove('hidden');
    if (autoDismissMs > 0) {
      this._threatTimer = setTimeout(() => {
        this._threatTimer = null;
        this.activeThreatArrow = null;
        this.el.threatToast.classList.add('hidden');
        this._requestRender();
      }, autoDismissMs);
    }
  }

  _clearThreatToast() {
    if (this._threatTimer) {
      clearTimeout(this._threatTimer);
      this._threatTimer = null;
    }
    this.activeThreatArrow = null;
    this.el.threatToast.classList.add('hidden');
  }

  _showBlunderCheck(fromSq, toSq, promotion, viaDrag, info) {
    this._clearHint();
    this._clearPraise();
    this._clearThreatToast();
    this.pendingBlunder = { fromSq, toSq, promotion, viaDrag, info };
    this._positionToast(this.el.blunderBanner, this.engine.turn);
    this.el.blunderText.textContent = info.message;
    this.el.blunderBanner.classList.remove('hidden');
    this.sound.playGentleNudge();
    this._updateHUD();
    this._requestRender();
  }

  _clearBlunder() {
    this.pendingBlunder = null;
    this.el.blunderBanner.classList.add('hidden');
  }

  _showPraise(text, forColor = this.engine.turn) {
    if (!text) return;
    if (this._praiseTimer) clearTimeout(this._praiseTimer);
    this._clearThreatToast();
    this._positionToast(this.el.coachToast, forColor);
    this.el.coachToastText.textContent = text;
    this.el.coachToast.classList.remove('hidden');
    this._praiseTimer = setTimeout(() => {
      this._praiseTimer = null;
      this.el.coachToast.classList.add('hidden');
    }, 3400);
  }

  _clearPraise() {
    if (this._praiseTimer) {
      clearTimeout(this._praiseTimer);
      this._praiseTimer = null;
    }
    this.el.coachToast.classList.add('hidden');
  }

  _openPromotionPicker(fromSq, toSq, color, viaDrag) {
    this.pendingPromotion = { fromSq, toSq, viaDrag };
    this._promoOpenedAt = performance.now();
    const shouldRotate =
      !this.training.active &&
      this.settings.mode === '2p' &&
      this.settings.tabletopFlip &&
      this.renderer.isPieceRotated(color + 'p');
    if (this.el.promoCard) {
      this.el.promoCard.classList.toggle('rotated-180', shouldRotate);
    }

    const pieces = [
      { type: 'q', label: 'Queen' },
      { type: 'r', label: 'Rook' },
      { type: 'b', label: 'Bishop' },
      { type: 'n', label: 'Knight' },
    ];

    this.el.promoChoices.innerHTML = '';
    for (const p of pieces) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'promo-btn';
      btn.innerHTML = `<img src="${getPieceDataUrl(color + p.type)}" alt="${p.label}" /><span>${p.label}</span>`;
      btn.addEventListener('click', () => {
        const pending = this.pendingPromotion;
        this.pendingPromotion = null;
        this._closeModal(this.el.modalPromotion);
        if (!pending) return;
        if (this.training.active) {
          this._handleTrainingMove(pending.fromSq, pending.toSq, p.type, pending.viaDrag);
        } else {
          // Run Coach Mode Blunder Check on promotion moves too
          if (this.settings.coach.enabled && this.settings.coach.blunderCheck) {
            const blunder = analyzeBlunder(this.engine, pending.fromSq, pending.toSq, p.type);
            if (blunder) {
              this._showBlunderCheck(pending.fromSq, pending.toSq, p.type, pending.viaDrag, blunder);
              return;
            }
          }
          this._commitMove(pending.fromSq, pending.toSq, p.type, !pending.viaDrag, true);
        }
      });
      this.el.promoChoices.appendChild(btn);
    }

    this._openModal(this.el.modalPromotion);
  }

  _cancelPromotion() {
    this.pendingPromotion = null;
    this._closeModal(this.el.modalPromotion);
  }

  _commitMove(fromSq, toSq, promotion = null, animate = true, isHuman = false) {
    const engineBefore =
      isHuman && this.settings.coach.enabled && this.settings.coach.praise
        ? this.engine.clone()
        : null;

    const movingPiece = this.engine.board[fromSq];
    const record = this.engine.makeMove(fromSq, toSq, promotion);
    if (!record) return;

    this._clearHint();
    this._clearBlunder();
    this._clearThreatToast();
    this.input.clearSelection();
    this.gameOverDismissed = false;
    this._persist();

    const finalPiece = this.engine.board[toSq];
    if (animate && movingPiece) {
      this.renderer.animateMove(finalPiece || movingPiece, fromSq, toSq, 175);
    }

    const status = this.engine.getStatus();
    if (status.over) {
      this.sound.playGameOver();
    } else if (status.inCheck) {
      this.sound.playCheck();
    } else if (record.captured) {
      this.sound.playCapture();
    } else {
      this.sound.playMove();
    }

    let showedPraise = false;
    if (engineBefore) {
      const praise = evaluateMovePraise(engineBefore, record, status);
      if (praise) {
        this._showPraise(praise, record.piece[0]);
        showedPraise = true;
      }
    }

    // If Coach Mode Danger Radar is active and the next human player has a red-highlighted piece,
    // explain what is in danger (on that player's side in Tabletop mode!)
    if (
      !showedPraise &&
      !status.over &&
      this.settings.coach.enabled &&
      this.settings.coach.showThreats &&
      (this.settings.mode === '2p' || this.engine.turn === this.settings.humanColor)
    ) {
      const threat = describeHighestThreat(this.engine, this.engine.turn);
      if (threat) {
        this.activeThreatArrow = { from: threat.attackerSq, to: threat.sq };
        this._showThreatToast(threat.message, this.engine.turn, 4200);
      }
    }

    this._updateHUD();
    this._requestRender();

    if (this._gameOverTimer) {
      clearTimeout(this._gameOverTimer);
      this._gameOverTimer = null;
    }

    if (status.over) {
      this._gameOverTimer = setTimeout(() => {
        this._gameOverTimer = null;
        const currentStatus = this.engine.getStatus();
        if (currentStatus.over && !this.training.active) {
          this._showGameOverModal(currentStatus);
        }
      }, 320);
    } else {
      this._maybeTriggerRobotTurn();
    }
  }

  async _maybeTriggerRobotTurn() {
    if (this.training.active) return;
    if (this.settings.mode !== '1p') return;
    if (this.engine.turn === this.settings.humanColor) return;
    const status = this.engine.getStatus();
    if (status.over) return;

    this.isThinking = true;
    this._updateHUD();

    const fenAtStart = this.engine.toFEN();
    const minDelay = new Promise((r) => setTimeout(r, 340));

    try {
      const [{ move }] = await Promise.all([this._runAI('move'), minDelay]);
      if (!this.isThinking || this.training.active || this.engine.toFEN() !== fenAtStart) return;
      this.isThinking = false;
      if (move) {
        this._commitMove(move.from, move.to, move.promotion || null, true, false);
      } else {
        this._updateHUD();
      }
    } catch {
      this.isThinking = false;
      this._updateHUD();
    }
  }

  async _requestHint() {
    if (!this._canHumanMove()) return;

    // 2-stage friendly hint inside Training Mode (or AI hint in Endgames)
    if (this.training.active) {
      if (this.training.kind === 'endgame') {
        const token = ++this._hintReqToken;
        this._positionToast(this.el.hintBanner, 'w');
        this.el.btnHint.disabled = true;
        this.el.hintText.textContent = 'Thinking of a good move...';
        this.el.hintBanner.classList.remove('hidden');
        const fenAtStart = this.training.engine.toFEN();
        try {
          const { hint } = await this._runAI('hint', { fenOverride: fenAtStart });
          if (token !== this._hintReqToken || !this.training.active || this.training.engine.toFEN() !== fenAtStart) {
            return;
          }
          if (hint && hint.move) {
            this.training.usedHint = true;
            this.hint = hint;
            this.el.hintText.textContent = hint.reason;
            this.el.hintBanner.classList.remove('hidden');
            this.el.btnHint.classList.add('hint-active');
            this.sound.playHint();
            this._requestRender();
          } else {
            this._clearHint();
          }
        } catch {
          if (token === this._hintReqToken) this._clearHint();
        } finally {
          this._updateHUD();
        }
        return;
      }

      const hint = this.training.requestHint();
      if (!hint) return;
      this.hint = hint.move ? { move: hint.move, reason: hint.reason } : null;
      this.trainingHintSourceSq = hint.sourceOnlySq ?? null;
      this._positionToast(this.el.hintBanner, 'w');
      this.el.hintText.textContent =
        hint.stage === 1 ? `${hint.reason} (Tap Hint again for arrow)` : hint.reason;
      this.el.hintBanner.classList.remove('hidden');
      this.el.btnHint.classList.add('hint-active');
      this.sound.playHint();
      this._requestRender();
      return;
    }

    const token = ++this._hintReqToken;
    this._clearThreatToast();
    this._clearPraise();
    this._positionToast(this.el.hintBanner, this.engine.turn);
    this.el.btnHint.disabled = true;
    this.el.hintText.textContent = 'Thinking of a good move...';
    this.el.hintBanner.classList.remove('hidden');

    const fenAtStart = this.engine.toFEN();
    try {
      const { hint } = await this._runAI('hint');
      if (token !== this._hintReqToken || this.training.active || this.engine.toFEN() !== fenAtStart) {
        return;
      }
      if (hint && hint.move) {
        this.hint = hint;
        this._positionToast(this.el.hintBanner, this.engine.turn);
        this.el.hintText.textContent = hint.reason;
        this.el.hintBanner.classList.remove('hidden');
        this.el.btnHint.classList.add('hint-active');
        this.sound.playHint();
        this._requestRender();
      } else {
        this._clearHint();
      }
    } catch {
      if (token === this._hintReqToken) {
        this._clearHint();
      }
    } finally {
      this._updateHUD();
    }
  }

  _clearHint() {
    this._hintReqToken++;
    this.hint = null;
    this.trainingHintSourceSq = null;
    this.el.hintBanner.classList.add('hidden');
    this.el.btnHint.classList.remove('hint-active');
  }

  _canUndo() {
    if (this.training.active) {
      return this.training.canUndo();
    }
    if (this.engine.history.length === 0) return false;
    if (
      this.settings.mode === '1p' &&
      this.settings.humanColor === 'b' &&
      this.engine.history.length === 1
    ) {
      return false;
    }
    return true;
  }

  _handleUndo() {
    if (!this._canUndo()) return;

    if (this.training.active) {
      this._stopDemo();
      this.isThinking = false;
      this._cancelPendingWorkerRequests();
      this._clearHint();
      this.renderer.cancelAnimation();
      this.input.clearSelection();
      this.training.undo();
      this._updateHUD();
      this._requestRender();
      return;
    }

    if (this._gameOverTimer) {
      clearTimeout(this._gameOverTimer);
      this._gameOverTimer = null;
    }
    this.isThinking = false;
    this._cancelPendingWorkerRequests();
    this._clearHint();
    this._clearBlunder();
    this._clearPraise();
    this._clearThreatToast();
    this._cancelPromotion();
    this.renderer.cancelAnimation();
    this.input.clearSelection();
    this.gameOverDismissed = false;

    if (this.settings.mode === '1p') {
      this.engine.undo();
      if (this.engine.history.length > 0 && this.engine.turn !== this.settings.humanColor) {
        this.engine.undo();
      }
    } else {
      this.engine.undo();
    }

    this._persist();
    this._updateHUD();
    this._requestRender();
    this._maybeTriggerRobotTurn();
  }

  _resetGame() {
    if (this._gameOverTimer) {
      clearTimeout(this._gameOverTimer);
      this._gameOverTimer = null;
    }
    this.isThinking = false;
    this._cancelPendingWorkerRequests();
    this._clearHint();
    this._clearBlunder();
    this._clearPraise();
    this._clearThreatToast();
    this._cancelPromotion();
    this.renderer.cancelAnimation();
    this.input.clearSelection();
    this.gameOverDismissed = false;

    this.engine.reset();
    clearGameMoves(this.settings);
    this._updateHUD();
    this._requestRender();
    this._maybeTriggerRobotTurn();
  }

  _persist() {
    saveSession(this.engine.exportMoves(), this.settings);
  }

  _updateHUD() {
    if (this.training.active) {
      this._updateTrainingHUD();
      return;
    }

    // Normal game HUD
    this.el.trainingBar.classList.add('hidden');
    this.el.capturedTop.classList.remove('hidden');
    this.el.capturedBottom.classList.remove('hidden');
    this.el.modeBadge.classList.remove('training-exit-pill');
    this.el.btnResetLabel.textContent = 'Reset';
    this.el.btnTrain.classList.remove('hint-active');
    this.el.turnSwatch.classList.remove('hidden');

    const status = this.engine.getStatus();
    const turnName = this.engine.turn === 'w' ? 'White' : 'Black';

    this.el.turnSwatch.classList.toggle('black', this.engine.turn === 'b');
    this.el.statusPill.classList.toggle('in-check', Boolean(status.inCheck && !status.over));

    if (status.over) {
      if (status.reason === 'checkmate') {
        const winnerName = status.winner === 'w' ? 'White' : 'Black';
        this.el.statusText.textContent = `Checkmate — ${winnerName} wins!`;
      } else {
        const drawLabels = {
          stalemate: 'Draw — Stalemate',
          repetition: 'Draw — Repetition',
          'fifty-move': 'Draw — 50-Move Rule',
          'insufficient-material': 'Draw — Insufficient Material',
        };
        this.el.statusText.textContent = drawLabels[status.reason] || 'Draw';
      }
    } else if (this.isThinking) {
      this.el.statusText.textContent = 'Robot is thinking...';
    } else if (status.inCheck) {
      this.el.statusText.textContent = `${turnName} is in check!`;
    } else if (this.settings.mode === '1p') {
      const isHuman = this.engine.turn === this.settings.humanColor;
      this.el.statusText.textContent = isHuman ? `Your turn (${turnName})` : `Robot's turn`;
    } else {
      this.el.statusText.textContent = `${turnName}'s turn`;
    }

    const coachTag = this.settings.coach.enabled ? ' · Coach' : '';
    if (this.settings.mode === '1p') {
      const diffLabel = { easy: 'Friendly', medium: 'Medium', hard: 'Strong' }[
        this.settings.difficulty
      ];
      this.el.modeBadge.textContent = `1P · ${diffLabel}${coachTag}`;
    } else {
      const base = this.settings.tabletopFlip ? '2P · Tabletop' : '2P · Local';
      this.el.modeBadge.textContent = `${base}${coachTag}`;
    }

    this.el.btnHint.disabled = !this._canHumanMove();
    this.el.btnUndo.disabled = !this._canUndo();
    this._renderCapturedStrips();
  }

  _updateTrainingHUD() {
    this.el.capturedTop.classList.add('hidden');
    this.el.capturedBottom.classList.add('hidden');
    this.el.trainingBar.classList.remove('hidden');
    const inDemo = this.demo.playing || this.demoAwaitingTry;
    this.el.trainingBar.classList.toggle('tone-good', !inDemo && this.training.feedbackTone === 'good');
    this.el.trainingBar.classList.toggle('tone-nudge', !inDemo && this.training.feedbackTone === 'nudge');
    this.el.trainingBar.classList.toggle('tone-demo', inDemo);
    this.el.trainingPrompt.textContent = this.demoCaption || this.training.feedbackText;

    if (!inDemo && this.training.kind === 'drill' && this.training.item.parentTip) {
      this.el.trainingTip.textContent = `Tip: ${this.training.item.parentTip}`;
      this.el.trainingTip.classList.remove('hidden');
    } else if (!inDemo && this.training.kind === 'endgame' && this.training.item.tip) {
      this.el.trainingTip.textContent = `Tip: ${this.training.item.tip}`;
      this.el.trainingTip.classList.remove('hidden');
    } else {
      this.el.trainingTip.classList.add('hidden');
    }

    this.el.turnSwatch.classList.add('hidden');
    this.el.statusPill.classList.remove('in-check');

    if (this.demo.playing) {
      this.el.statusText.textContent = `Demo · Step ${this.demo.stepIndex}/${this.demo.totalSteps}`;
    } else if (this.demoAwaitingTry) {
      this.el.statusText.textContent = 'Demo Complete';
    } else if (this.training.kind === 'drill') {
      const total = (this.training.item.stars || []).length;
      const got = total - this.training.remainingStars.size;
      const progressText = total > 0 ? ` · ★ ${got}/${total}` : '';
      this.el.statusText.textContent = `${this.training.item.title}${progressText}`;
    } else if (this.training.kind === 'endgame') {
      this.el.statusText.textContent = this.isThinking
        ? 'Robot is thinking...'
        : `Endgame: ${this.training.item.title}`;
    } else {
      this.el.statusText.textContent = `Puzzle: ${this.training.item.title}`;
    }

    this.el.modeBadge.textContent = '← Back to Game';
    this.el.modeBadge.classList.add('training-exit-pill');
    this.el.btnResetLabel.textContent = 'Retry';
    this.el.btnTrain.classList.add('hint-active');
    this.el.iconDemoPlay.classList.toggle('hidden', this.demo.playing);
    this.el.iconDemoStop.classList.toggle('hidden', !this.demo.playing);
    this.el.btnDemoLabel.textContent = this.demo.playing ? 'Stop' : 'Show Me';
    this.el.btnDemo.classList.toggle('active', this.demo.playing);
    this.el.btnHint.disabled = !this._canHumanMove();
    this.el.btnUndo.disabled = inDemo || !this._canUndo();
  }

  _renderCapturedStrips() {
    const cap = this.engine.getCapturedPieces();
    const bottomColor = this.renderer.flipped ? 'b' : 'w';
    const topColor = bottomColor === 'w' ? 'b' : 'w';

    const renderStrip = (container, pieces, advantage) => {
      container.innerHTML = '';
      for (const p of pieces) {
        const img = document.createElement('img');
        img.src = getPieceDataUrl(p);
        img.alt = `${p[0] === 'w' ? 'White' : 'Black'} ${PIECE_NAMES[p[1]] || ''}`.trim();
        container.appendChild(img);
      }
      if (advantage > 0) {
        const span = document.createElement('span');
        span.className = 'captured-adv';
        span.textContent = `+${advantage}`;
        container.appendChild(span);
      }
    };

    const topPieces = topColor === 'w' ? cap.byWhite : cap.byBlack;
    const bottomPieces = bottomColor === 'w' ? cap.byWhite : cap.byBlack;
    const topAdv = topColor === 'w' ? cap.advantage : -cap.advantage;
    const bottomAdv = bottomColor === 'w' ? cap.advantage : -cap.advantage;

    renderStrip(this.el.capturedTop, topPieces, topAdv);
    renderStrip(this.el.capturedBottom, bottomPieces, bottomAdv);
  }

  _showGameOverModal(status) {
    if (this.gameOverDismissed) return;
    if (status.reason === 'checkmate') {
      const winner = status.winner === 'w' ? 'White' : 'Black';
      this.el.gameoverTitle.textContent = 'Checkmate!';
      if (this.settings.mode === '1p') {
        const humanWon = status.winner === this.settings.humanColor;
        this.el.gameoverDesc.textContent = humanWon
          ? `Great game! You beat the robot playing as ${winner}.`
          : `The robot won this round as ${winner}. Want a rematch?`;
      } else {
        this.el.gameoverDesc.textContent = `${winner} wins the game!`;
      }
    } else {
      this.el.gameoverTitle.textContent = 'Draw!';
      const reasons = {
        stalemate: 'Stalemate — no legal moves remaining.',
        repetition: 'Threefold repetition — the same position occurred three times.',
        'fifty-move': 'Fifty-move rule reached without a capture or pawn move.',
        'insufficient-material': 'Neither player has enough pieces left to checkmate.',
      };
      this.el.gameoverDesc.textContent = reasons[status.reason] || 'The game ended in a draw.';
    }
    this._openModal(this.el.modalGameover);
  }

  _requestRender() {
    if (this._renderScheduled) return;
    this._renderScheduled = true;
    requestAnimationFrame(() => {
      this._renderScheduled = false;
      this._renderFrame();
    });
  }

  _buildTrainingOverlay() {
    if (this.training.active) {
      const ov = this.training.getOverlayState();
      ov.sourceOnlySq = this.trainingHintSourceSq;
      return ov;
    }

    const overlay = {};
    let hasAny = false;

    if (this.pendingBlunder) {
      overlay.blunderArrow = {
        from: this.pendingBlunder.info.attackerSq,
        to: this.pendingBlunder.toSq,
      };
      hasAny = true;
    } else if (this.activeThreatArrow) {
      overlay.blunderArrow = this.activeThreatArrow;
      hasAny = true;
    }

    if (
      this.settings.coach.enabled &&
      this.settings.coach.showThreats &&
      this._canHumanMove()
    ) {
      overlay.threatenedSquares = getThreatenedSquares(this.engine, this.engine.turn);
      if (this.selectedSq !== null) {
        overlay.unsafeTargets = getUnsafeTargets(this.engine, this.selectedSq);
      }
      hasAny = true;
    }

    return hasAny ? overlay : null;
  }

  _renderFrame() {
    const eng = this._activeEngine();
    const inCheck = eng.isInCheck(eng.turn);
    const checkKingSq = inCheck ? eng.findKing(eng.turn) : null;
    const trainingOverlay = this._buildTrainingOverlay();

    const activeHint = this.demoArrow ? { move: this.demoArrow } : this.hint;

    this.renderer.render({
      board: eng.board,
      selectedSq: this.selectedSq,
      legalTargets: this.legalTargets,
      captureTargets: this.captureTargets,
      lastMove: eng.getLastMove(),
      checkKingSq,
      hint: activeHint,
      drag: this.dragState,
      hoverSq: this.hoverSq,
      trainingOverlay,
    });

    if (
      this.renderer.animation ||
      (trainingOverlay?.starBursts && trainingOverlay.starBursts.length > 0)
    ) {
      this._requestRender();
    }
  }

  _openModal(modalEl) {
    modalEl.classList.remove('hidden');
  }

  _closeModal(modalEl) {
    modalEl.classList.add('hidden');
  }

  _syncSettingsUI() {
    document.querySelectorAll('.seg-btn[data-setting]').forEach((btn) => {
      const key = btn.dataset.setting;
      const val = btn.dataset.value;
      btn.classList.toggle('active', this.settings[key] === val);
    });

    this.el.group1p.classList.toggle('hidden', this.settings.mode !== '1p');
    this.el.group2p.classList.toggle('hidden', this.settings.mode !== '2p');
    this.el.toggleTabletop.checked = this.settings.tabletopFlip;
    this.el.toggleCoach.checked = this.settings.coach.enabled;
    this.el.toggleSound.checked = !this.settings.muted;
  }

  _openTrainingHub() {
    this.el.btnTrainingExit.classList.toggle('hidden', !this.training.active);
    this.trainingHub.render();
    this._openModal(this.el.modalTraining);
    requestAnimationFrame(() => this.trainingHub.scrollActiveTabIntoView());
  }

  _bindUI() {
    this.el.btnHint.addEventListener('click', () => this._requestHint());
    this.el.hintClose.addEventListener('click', () => {
      this._clearHint();
      this._requestRender();
    });
    if (this.el.threatClose) {
      this.el.threatClose.addEventListener('click', () => {
        this._clearThreatToast();
        this._requestRender();
      });
    }

    this.el.btnUndo.addEventListener('click', () => this._handleUndo());
    this.el.btnTrain.addEventListener('click', () => {
      if (this.demo.playing || this.demoAwaitingTry) {
        this._stopDemo();
        this.training.restart();
        this._updateHUD();
        this._requestRender();
      }
      this._openTrainingHub();
    });
    this.el.btnRules.addEventListener('click', () => {
      if (this.demo.playing || this.demoAwaitingTry) {
        this._stopDemo();
        this.training.restart();
        this._updateHUD();
        this._requestRender();
      }
      this._openModal(this.el.modalRules);
    });
    this.el.btnSettings.addEventListener('click', () => {
      if (this.demo.playing || this.demoAwaitingTry) {
        this._stopDemo();
        this.training.restart();
        this._updateHUD();
        this._requestRender();
      }
      this._syncSettingsUI();
      this._openModal(this.el.modalSettings);
    });
    this.el.btnDemo.addEventListener('click', () => {
      if (!this.training.active) return;
      if (this.demo.playing) {
        this._stopDemo();
        this.training.restart();
        this._updateHUD();
        this._requestRender();
      } else {
        this._startTrainingDemo();
      }
    });

    this.el.btnDemoTry.addEventListener('click', () => {
      this._stopDemo();
      this.training.restart();
      this.renderer.cancelAnimation();
      this.input.clearSelection();
      this._updateHUD();
      this._requestRender();
    });

    this.el.btnDemoAgain.addEventListener('click', () => {
      this._startTrainingDemo();
    });

    this.el.modeBadge.addEventListener('click', () => {
      if (this.training.active) {
        this._exitTrainingMode();
      } else {
        this._syncSettingsUI();
        this._openModal(this.el.modalSettings);
      }
    });

    this.el.btnTrainingExit.addEventListener('click', () => {
      this._closeModal(this.el.modalTraining);
      this._exitTrainingMode();
    });

    // Blunder check buttons
    this.el.btnBlunderTakeback.addEventListener('click', () => {
      const turnColor = this.engine.turn;
      this._clearBlunder();
      const newlyUnlocked = recordCoachSave(this.trainingProgress, CATALOG);
      this._updateHUD();
      if (newlyUnlocked && newlyUnlocked.includes('safe_hands')) {
        this._showPraise('New Badge Unlocked: Safe Hands!', turnColor);
      }
      this._requestRender();
    });

    this.el.btnBlunderPlay.addEventListener('click', () => {
      const pending = this.pendingBlunder;
      this._clearBlunder();
      if (pending) {
        this._commitMove(pending.fromSq, pending.toSq, pending.promotion, !pending.viaDrag, true);
      }
    });

    // Training celebration buttons
    this.el.btnTrainReplay.addEventListener('click', () => {
      this._closeModal(this.el.modalTrainingComplete);
      this.training.restart();
      this._clearHint();
      this.input.clearSelection();
      this._updateHUD();
      this._requestRender();
    });

    this.el.btnTrainNext.addEventListener('click', () => {
      this._closeModal(this.el.modalTrainingComplete);
      const nextId = this.training.getNextItemId();
      if (!nextId) {
        this._openTrainingHub();
        return;
      }
      if (this.training.kind === 'drill') this._startTrainingDrill(nextId);
      else if (this.training.kind === 'endgame') this._startTrainingEndgame(nextId);
      else this._startTrainingPuzzle(nextId);
    });

    // Reset (or Retry in Training Mode)
    this.el.btnReset.addEventListener('click', () => {
      if (this.training.active) {
        this._stopDemo();
        this.isThinking = false;
        this._cancelPendingWorkerRequests();
        this.training.restart();
        this._clearHint();
        this.renderer.cancelAnimation();
        this.input.clearSelection();
        this._updateHUD();
        this._requestRender();
      } else {
        this._openModal(this.el.modalReset);
      }
    });
    this.el.btnResetCancel.addEventListener('click', () => this._closeModal(this.el.modalReset));
    this.el.btnResetConfirm.addEventListener('click', () => {
      this._closeModal(this.el.modalReset);
      this._resetGame();
    });

    // Game over modal buttons
    this.el.btnGameoverReview.addEventListener('click', () => {
      this.gameOverDismissed = true;
      this._closeModal(this.el.modalGameover);
    });
    this.el.btnGameoverNew.addEventListener('click', () => {
      this._closeModal(this.el.modalGameover);
      this._resetGame();
    });

    // Promotion cancel & backdrop dismiss (ignore ghost clicks right after opening)
    if (this.el.btnPromoCancel) {
      this.el.btnPromoCancel.addEventListener('click', () => this._cancelPromotion());
    }
    this.el.modalPromotion.addEventListener('click', (e) => {
      if (e.target === this.el.modalPromotion && performance.now() - this._promoOpenedAt > 300) {
        this._cancelPromotion();
      }
    });

    // Escape key closes any open modal or cancels an active demo
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!this.el.modalPromotion.classList.contains('hidden')) {
        this._cancelPromotion();
        return;
      }
      if (this.demo.playing || this.demoAwaitingTry) {
        this._stopDemo();
        this.training.restart();
        this._updateHUD();
        this._requestRender();
        return;
      }
      [
        this.el.modalReset,
        this.el.modalSettings,
        this.el.modalRules,
        this.el.modalTraining,
        this.el.modalTrainingComplete,
        this.el.modalGameover,
      ].forEach((m) => {
        if (!m.classList.contains('hidden')) this._closeModal(m);
      });
    });

    // Sync across tabs (both active game and training progress)
    window.addEventListener('storage', (e) => {
      if (e.key === 'touch_chess_training_v1') {
        this.trainingProgress = loadTrainingProgress();
        if (!this.el.modalTraining.classList.contains('hidden')) {
          this.trainingHub.render();
        }
        return;
      }
      if (e.key !== 'touch_chess_session_v1') return;
      const synced = loadSession();
      if (!synced) return;
      this.settings = synced.settings;
      this.sound.muted = this.settings.muted;
      if (!this.engine.loadFromMoves(synced.moves)) {
        this.engine.reset();
      }
      if (!this.training.active) {
        this.isThinking = false;
        this._cancelPendingWorkerRequests();
        this._clearHint();
        this._clearBlunder();
        this._clearThreatToast();
        this._cancelPromotion();
        this.renderer.cancelAnimation();
        this.input.clearSelection();
      }
      this._syncRendererOptions();
      this._syncSettingsUI();
      this._updateHUD();
      this._requestRender();
    });

    // Generic modal close buttons & backdrop click
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = document.getElementById(btn.dataset.close);
        if (target) this._closeModal(target);
      });
    });

    [
      this.el.modalReset,
      this.el.modalSettings,
      this.el.modalRules,
      this.el.modalTraining,
      this.el.modalGameover,
    ].forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) this._closeModal(backdrop);
      });
    });

    // Settings segmented controls
    document.querySelectorAll('.seg-btn[data-setting]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.setting;
        const val = btn.dataset.value;
        if (this.settings[key] === val) return;

        this.settings[key] = val;
        this._syncRendererOptions();
        this._syncSettingsUI();
        this._clearHint();
        this._clearBlunder();
        this.input.clearSelection();
        this._persist();
        this._updateHUD();
        this._requestRender();

        if (!this.training.active && (key === 'mode' || key === 'humanColor')) {
          this.isThinking = false;
          this._cancelPendingWorkerRequests();
          this._maybeTriggerRobotTurn();
        }
      });
    });

    this.el.toggleTabletop.addEventListener('change', (e) => {
      this.settings.tabletopFlip = e.target.checked;
      this._syncRendererOptions();
      this._persist();
      this._updateHUD();
      this._requestRender();
    });

    this.el.toggleCoach.addEventListener('change', (e) => {
      this.settings.coach.enabled = e.target.checked;
      this._clearBlunder();
      this._clearThreatToast();
      this._persist();
      this._updateHUD();
      this._requestRender();
    });

    this.el.toggleSound.addEventListener('change', (e) => {
      this.settings.muted = !e.target.checked;
      this.sound.muted = this.settings.muted;
      this._persist();
    });
  }
}

const app = new ChessApp();
app.init();
