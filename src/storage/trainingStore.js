// LocalStorage Persistence for Training Progress (Drills, Puzzles, Stars, Badges)
// Stored separately from active game session so training never disturbs an in-progress game.

const TRAINING_STORAGE_KEY = 'touch_chess_training_v1';

export const BADGE_DEFS = [
  {
    id: 'first_star',
    title: 'First Star',
    desc: 'Complete your very first piece drill',
    icon: '★',
  },
  {
    id: 'knight_jumper',
    title: 'Knight Jumper',
    desc: 'Complete all Knight movement drills',
    icon: '♞',
  },
  {
    id: 'pawn_pro',
    title: 'Pawn Pro',
    desc: 'Complete all Pawn movement drills',
    icon: '♟',
  },
  {
    id: 'piece_master',
    title: 'Piece Master',
    desc: 'Complete at least one drill for every piece',
    icon: '♛',
  },
  {
    id: 'puzzle_starter',
    title: 'Puzzle Explorer',
    desc: 'Solve 5 chess puzzles',
    icon: '🧩',
  },
  {
    id: 'checkmate_hero',
    title: 'Checkmate Hero',
    desc: 'Solve all Mate in 1 puzzles',
    icon: '♔',
  },
  {
    id: 'safe_hands',
    title: 'Safe Hands',
    desc: 'Listen to Coach and take back a blunder 3 times',
    icon: '🛡',
  },
  {
    id: 'star_collector',
    title: 'Star Collector',
    desc: 'Earn 25 total stars in Piece Drills',
    icon: '✦',
  },
  {
    id: 'special_moves_pro',
    title: 'Special Moves Pro',
    desc: 'Solve all Special Moves puzzles',
    icon: '♖',
  },
  {
    id: 'endgame_champ',
    title: 'Endgame Champ',
    desc: 'Win 3 Endgame challenges vs. Robot',
    icon: '♕',
  },
];

export function createEmptyProgress() {
  return {
    version: 1,
    drills: {},    // id -> { completed: true, stars: 1..3, bestMoves: number, completedAt: number }
    puzzles: {},   // id -> { solved: true, withoutHint: boolean, attempts: number, solvedAt: number }
    endgames: {},  // id -> { completed: true, stars: 1..3, completedAt: number }
    badges: [],
    stats: {
      totalStars: 0,
      puzzlesSolved: 0,
      endgamesWon: 0,
      coachSaves: 0,
    },
    updatedAt: Date.now(),
  };
}

export function loadTrainingProgress() {
  try {
    const raw = window.localStorage.getItem(TRAINING_STORAGE_KEY);
    if (!raw) return createEmptyProgress();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return createEmptyProgress();

    const base = createEmptyProgress();
    base.drills = parsed.drills && typeof parsed.drills === 'object' ? parsed.drills : {};
    base.puzzles = parsed.puzzles && typeof parsed.puzzles === 'object' ? parsed.puzzles : {};
    base.endgames = parsed.endgames && typeof parsed.endgames === 'object' ? parsed.endgames : {};
    base.badges = Array.isArray(parsed.badges) ? parsed.badges.filter((b) => typeof b === 'string') : [];
    base.stats = {
      ...base.stats,
      ...(parsed.stats && typeof parsed.stats === 'object' ? parsed.stats : {}),
    };
    base.updatedAt = parsed.updatedAt || Date.now();
    recomputeStats(base);
    return base;
  } catch {
    return createEmptyProgress();
  }
}

export function saveTrainingProgress(progress) {
  try {
    progress.updatedAt = Date.now();
    window.localStorage.setItem(TRAINING_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore quota / private browsing errors gracefully
  }
}

export function resetTrainingProgress() {
  const empty = createEmptyProgress();
  saveTrainingProgress(empty);
  return empty;
}

export function recomputeStats(progress) {
  let totalStars = 0;
  for (const d of Object.values(progress.drills)) {
    if (d && d.completed) totalStars += Math.max(1, Math.min(3, Number(d.stars) || 1));
  }
  let puzzlesSolved = 0;
  for (const p of Object.values(progress.puzzles)) {
    if (p && p.solved) puzzlesSolved++;
  }
  let endgamesWon = 0;
  for (const e of Object.values(progress.endgames || {})) {
    if (e && e.completed) {
      endgamesWon++;
      totalStars += Math.max(1, Math.min(3, Number(e.stars) || 2));
    }
  }
  progress.stats.totalStars = totalStars;
  progress.stats.puzzlesSolved = puzzlesSolved;
  progress.stats.endgamesWon = endgamesWon;
  progress.stats.coachSaves = Math.max(0, Number(progress.stats.coachSaves) || 0);
}

export function evaluateBadges(progress, { allDrills = [], allPuzzles = [] } = {}) {
  const newlyUnlocked = [];
  const has = (id) => progress.badges.includes(id);
  const unlock = (id) => {
    if (!has(id)) {
      progress.badges.push(id);
      newlyUnlocked.push(id);
    }
  };

  recomputeStats(progress);

  const completedDrillIds = Object.keys(progress.drills).filter((id) => progress.drills[id]?.completed);
  if (completedDrillIds.length >= 1) unlock('first_star');
  if (progress.stats.totalStars >= 25) unlock('star_collector');
  if (progress.stats.puzzlesSolved >= 5) unlock('puzzle_starter');
  if (progress.stats.endgamesWon >= 3) unlock('endgame_champ');
  if (progress.stats.coachSaves >= 3) unlock('safe_hands');

  if (allDrills.length > 0) {
    const byPiece = (piece) => allDrills.filter((d) => d.piece === piece);
    const allDone = (list) => list.length > 0 && list.every((d) => progress.drills[d.id]?.completed);
    if (allDone(byPiece('n'))) unlock('knight_jumper');
    if (allDone(byPiece('p'))) unlock('pawn_pro');

    const pieces = ['p', 'r', 'n', 'b', 'q', 'k'];
    if (pieces.every((pc) => byPiece(pc).some((d) => progress.drills[d.id]?.completed))) {
      unlock('piece_master');
    }
  }

  if (allPuzzles.length > 0) {
    const mate1 = allPuzzles.filter((p) => p.pack === 'mate1');
    if (mate1.length > 0 && mate1.every((p) => progress.puzzles[p.id]?.solved)) {
      unlock('checkmate_hero');
    }
    const special = allPuzzles.filter((p) => p.pack === 'special');
    if (special.length > 0 && special.every((p) => progress.puzzles[p.id]?.solved)) {
      unlock('special_moves_pro');
    }
  }

  return newlyUnlocked;
}

export function recordDrillCompletion(progress, drillId, stars, movesCount, catalog = {}) {
  const prev = progress.drills[drillId];
  const clampedStars = Math.max(1, Math.min(3, stars));
  progress.drills[drillId] = {
    completed: true,
    stars: prev ? Math.max(prev.stars || 0, clampedStars) : clampedStars,
    bestMoves: prev && prev.bestMoves ? Math.min(prev.bestMoves, movesCount) : movesCount,
    completedAt: Date.now(),
  };
  const newlyUnlocked = evaluateBadges(progress, catalog);
  saveTrainingProgress(progress);
  return newlyUnlocked;
}

export function recordPuzzleSolved(progress, puzzleId, withoutHint, attempts, catalog = {}) {
  const prev = progress.puzzles[puzzleId];
  progress.puzzles[puzzleId] = {
    solved: true,
    withoutHint: Boolean(prev?.withoutHint || withoutHint),
    attempts: prev && prev.attempts ? Math.min(prev.attempts, attempts) : attempts,
    solvedAt: Date.now(),
  };
  const newlyUnlocked = evaluateBadges(progress, catalog);
  saveTrainingProgress(progress);
  return newlyUnlocked;
}

export function recordEndgameWin(progress, endgameId, stars, catalog = {}) {
  if (!progress.endgames) progress.endgames = {};
  const prev = progress.endgames[endgameId];
  const clampedStars = Math.max(1, Math.min(3, stars));
  progress.endgames[endgameId] = {
    completed: true,
    stars: prev ? Math.max(prev.stars || 0, clampedStars) : clampedStars,
    completedAt: Date.now(),
  };
  const newlyUnlocked = evaluateBadges(progress, catalog);
  saveTrainingProgress(progress);
  return newlyUnlocked;
}

export function recordCoachSave(progress, catalog = {}) {
  progress.stats.coachSaves = (progress.stats.coachSaves || 0) + 1;
  const newlyUnlocked = evaluateBadges(progress, catalog);
  saveTrainingProgress(progress);
  return newlyUnlocked;
}
