// Web Worker wrapper for non-blocking AI moves and Hints
import { ChessEngine } from './engine.js';
import { findBestMove, getHint } from './ai.js';

self.onmessage = (event) => {
  const { id, type, fen, difficulty } = event.data;
  try {
    const engine = new ChessEngine(fen);
    if (type === 'move') {
      const move = findBestMove(engine, difficulty);
      self.postMessage({ id, ok: true, move });
    } else if (type === 'hint') {
      const hint = getHint(engine);
      self.postMessage({ id, ok: true, hint });
    } else {
      self.postMessage({ id, ok: false, error: 'Unknown worker request: ' + type });
    }
  } catch (err) {
    self.postMessage({ id, ok: false, error: err?.message || String(err) });
  }
};
