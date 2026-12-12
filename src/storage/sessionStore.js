// LocalStorage Session Persistence
// Automatically persists the active game moves & user settings across reloads and restarts.

const STORAGE_KEY = 'touch_chess_session_v1';

export const DEFAULT_SETTINGS = {
  mode: '1p',            // '1p' (vs Robot) | '2p' (Local)
  difficulty: 'easy',    // 'easy' | 'medium' | 'hard'
  humanColor: 'w',       // 'w' | 'b' (used in 1p mode)
  tabletopFlip: false,   // 2p mode: rotate top player's pieces 180deg
  muted: false,          // sound effects muted
  coach: {
    enabled: false,
    showThreats: true,
    blunderCheck: true,
    praise: true,
  },
};

export function loadSession() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;

    const settings = {
      ...DEFAULT_SETTINGS,
      ...(parsed.settings || {}),
      coach: {
        ...DEFAULT_SETTINGS.coach,
        ...(parsed.settings && typeof parsed.settings.coach === 'object' ? parsed.settings.coach : {}),
      },
    };

    // Validate settings fields
    if (!['1p', '2p'].includes(settings.mode)) settings.mode = DEFAULT_SETTINGS.mode;
    if (!['easy', 'medium', 'hard'].includes(settings.difficulty)) {
      settings.difficulty = DEFAULT_SETTINGS.difficulty;
    }
    if (!['w', 'b'].includes(settings.humanColor)) settings.humanColor = 'w';
    settings.tabletopFlip = Boolean(settings.tabletopFlip);
    settings.muted = Boolean(settings.muted);
    settings.coach = {
      enabled: Boolean(settings.coach.enabled),
      showThreats: Boolean(settings.coach.showThreats),
      blunderCheck: Boolean(settings.coach.blunderCheck),
      praise: Boolean(settings.coach.praise),
    };

    const moves = Array.isArray(parsed.moves) ? parsed.moves : [];
    return {
      version: 1,
      moves,
      settings,
      updatedAt: parsed.updatedAt || Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveSession(moves, settings) {
  try {
    const payload = {
      version: 1,
      moves,
      settings,
      updatedAt: Date.now(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / private mode errors gracefully
  }
}

export function clearGameMoves(settings) {
  saveSession([], settings);
}
