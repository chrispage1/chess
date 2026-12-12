// Gentle, zero-asset Web Audio API sound effects (mutable)

export class SoundEffects {
  constructor() {
    this.muted = false;
    this._ctx = null;
  }

  _ensureCtx() {
    if (this.muted) return null;
    if (!this._ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this._ctx = new AudioCtx();
    }
    if (this._ctx.state === 'suspended') {
      this._ctx.resume().catch(() => {});
    }
    return this._ctx;
  }

  _tone(freq, duration, type = 'sine', volume = 0.14, delay = 0) {
    const ctx = this._ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playMove() {
    this._tone(210, 0.07, 'triangle', 0.16);
    this._tone(140, 0.05, 'sine', 0.10, 0.015);
  }

  playCapture() {
    this._tone(160, 0.09, 'sawtooth', 0.11);
    this._tone(290, 0.07, 'triangle', 0.12, 0.02);
  }

  playCheck() {
    this._tone(520, 0.12, 'sine', 0.13);
    this._tone(660, 0.16, 'sine', 0.12, 0.09);
  }

  playHint() {
    this._tone(440, 0.11, 'sine', 0.10);
    this._tone(660, 0.16, 'sine', 0.10, 0.08);
  }

  playGameOver() {
    this._tone(392, 0.16, 'triangle', 0.13, 0);
    this._tone(523.25, 0.16, 'triangle', 0.13, 0.12);
    this._tone(659.25, 0.28, 'triangle', 0.15, 0.24);
  }

  playStar() {
    this._tone(587.33, 0.10, 'sine', 0.12, 0);
    this._tone(880, 0.18, 'sine', 0.12, 0.07);
  }

  playSuccess() {
    this._tone(523.25, 0.12, 'triangle', 0.13, 0);
    this._tone(659.25, 0.12, 'triangle', 0.13, 0.09);
    this._tone(783.99, 0.14, 'triangle', 0.13, 0.18);
    this._tone(1046.5, 0.26, 'triangle', 0.14, 0.27);
  }

  playGentleNudge() {
    this._tone(240, 0.09, 'sine', 0.10, 0);
    this._tone(200, 0.12, 'sine', 0.09, 0.08);
  }
}
