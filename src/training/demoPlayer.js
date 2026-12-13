// Animated "Show Me How" Step-by-Step Walkthrough Player for Drills, Puzzles & Endgames
// Uses monotonic cancellation tokens so stopping, retrying, or exiting cancels cleanly.

import { algebraicToSquare, PIECE_NAMES } from '../chess/engine.js';

export function buildDemoSteps(kind, item) {
  if (!item) return [];

  if (kind === 'drill') {
    return (item.demoMoves || [])
      .map((m) => ({
        fromSq: algebraicToSquare(m.from),
        toSq: algebraicToSquare(m.to),
        promotion: m.promotion || null,
        caption: m.caption || item.prompt,
      }))
      .filter((s) => s.fromSq !== null && s.toSq !== null);
  }

  if (kind === 'puzzle') {
    const sol = item.solutions?.[0];
    if (!sol) return [];
    const fromSq = algebraicToSquare(sol.from);
    const toSq = algebraicToSquare(sol.to);
    if (fromSq === null || toSq === null) return [];
    const promoName = sol.promotion ? PIECE_NAMES[sol.promotion] : '';
    const alreadyMentions = promoName && item.nudge.toLowerCase().includes(promoName.toLowerCase());
    const promoNote = promoName && !alreadyMentions ? ` (pick ${promoName}!)` : '';
    return [
      {
        fromSq,
        toSq,
        promotion: sol.promotion || null,
        caption: `${item.nudge}${promoNote}`,
        postCaption: item.celebration || 'That\'s the winning move!',
      },
    ];
  }

  if (kind === 'endgame') {
    return (item.demoSequence || [])
      .map((m) => ({
        fromSq: algebraicToSquare(m.from),
        toSq: algebraicToSquare(m.to),
        promotion: m.promotion || null,
        caption: m.caption || item.prompt,
      }))
      .filter((s) => s.fromSq !== null && s.toSq !== null);
  }

  return [];
}

export class DemoPlayer {
  constructor() {
    this.playing = false;
    this.stepIndex = 0;
    this.totalSteps = 0;
    this._token = 0;
    this._timerId = null;
  }

  _wait(ms, token) {
    return new Promise((resolve) => {
      this._timerId = setTimeout(() => {
        this._timerId = null;
        resolve(token === this._token);
      }, ms);
    });
  }

  stop() {
    this._token++;
    if (this._timerId) {
      clearTimeout(this._timerId);
      this._timerId = null;
    }
    const wasPlaying = this.playing;
    this.playing = false;
    this.stepIndex = 0;
    this.totalSteps = 0;
    return wasPlaying;
  }

  async play(steps, callbacks, { previewMs = 850, holdMs = 850 } = {}) {
    this.stop();
    if (!steps || steps.length === 0) return false;

    const token = ++this._token;
    this.playing = true;
    this.totalSteps = steps.length;

    for (let i = 0; i < steps.length; i++) {
      if (token !== this._token) return false;
      this.stepIndex = i + 1;
      const step = steps[i];

      // 1. Preview arrow + kid-friendly caption
      if (callbacks.onPreview) {
        callbacks.onPreview({ stepIndex: i + 1, totalSteps: steps.length, step });
      }
      if (!(await this._wait(previewMs, token))) return false;

      // 2. Execute the move & animate piece glide
      if (callbacks.onExecute) {
        callbacks.onExecute({ stepIndex: i + 1, totalSteps: steps.length, step });
      }
      if (!(await this._wait(holdMs, token))) return false;
    }

    if (token !== this._token) return false;
    this.playing = false;
    if (callbacks.onComplete) callbacks.onComplete();
    return true;
  }
}
