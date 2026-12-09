/**
 * Web Audio wrapper. All sounds are synthesised (no audio files), created on
 * demand from short noise/oscillator bursts. Browsers only allow audio after a
 * user gesture, so call unlock() from a click/touch handler.
 */
/** Per sound family: filtered-noise burst (+ optional tone). Keys match SOUND_FAMILIES in data/blocks.js. */
const SOUND_PROFILES = {
  none: null,
  stone: { freq: 700, q: 0.8, duration: 0.14, gain: 0.55 },
  dirt: { freq: 380, q: 0.7, duration: 0.13, gain: 0.5 },
  grass: { freq: 1400, q: 0.5, duration: 0.12, gain: 0.4 },
  sand: { freq: 1800, q: 0.4, duration: 0.16, gain: 0.4 },
  gravel: { freq: 900, q: 0.3, duration: 0.15, gain: 0.5 },
  wood: { freq: 520, q: 1.6, duration: 0.12, gain: 0.5, tone: { from: 180, to: 120, duration: 0.08, gain: 0.25, type: 'triangle' } },
  leaves: { freq: 2400, q: 0.4, duration: 0.1, gain: 0.3 },
  snow: { freq: 3000, q: 0.3, duration: 0.12, gain: 0.3 },
  ice: { freq: 2600, q: 2.5, duration: 0.1, gain: 0.35, tone: { from: 1400, to: 900, duration: 0.12, gain: 0.15, type: 'sine' } },
  crystal: { freq: 3500, q: 3, duration: 0.12, gain: 0.25, tone: { from: 1800, to: 1200, duration: 0.25, gain: 0.2, type: 'sine' } },
  metal: { freq: 2500, q: 3, duration: 0.1, gain: 0.3, tone: { from: 900, to: 500, duration: 0.18, gain: 0.2, type: 'triangle' } },
  mud: { freq: 250, q: 0.6, duration: 0.18, gain: 0.5 },
  liquid: { freq: 500, q: 0.4, duration: 0.15, gain: 0.35 },
};

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.7;
    this._noise = null;
  }

  get available() {
    return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
  }

  /** Create/resume the AudioContext. Safe to call repeatedly. */
  unlock() {
    if (!this.available) return;
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
      } catch {
        return;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      const length = Math.floor(this.ctx.sampleRate * 0.5);
      this._noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this._noise.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setVolume(v) {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.master) this.master.gain.value = this.volume;
  }

  _ready() {
    return this.ctx && this.ctx.state === 'running' && this.volume > 0;
  }

  _noiseBurst({ freq, q = 1, duration, gain }) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.2, duration + 0.02);
  }

  _tone({ from, to, duration, gain, type = 'sine' }) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  /**
   * Material sound: one profile per sound family (see data/blocks.js). A profile is
   * a filtered noise burst, optionally with a short pitched tone for hard / ringing materials.
   */
  _material(family, { gain = 1, pitch = 1, duration = 1 } = {}) {
    const p = SOUND_PROFILES[family] ?? SOUND_PROFILES.stone;
    if (!p) return; // 'none'
    this._noiseBurst({
      freq: p.freq * pitch * (0.9 + Math.random() * 0.2),
      q: p.q,
      duration: p.duration * duration,
      gain: p.gain * gain,
    });
    if (p.tone) this._tone({ from: p.tone.from * pitch, to: p.tone.to * pitch, duration: p.tone.duration * duration, gain: p.tone.gain * gain, type: p.tone.type });
  }

  playBreak(family = 'stone') {
    if (!this._ready()) return;
    this._material(family);
  }

  playPlace(family = 'stone') {
    if (!this._ready()) return;
    this._material(family, { gain: 0.7, pitch: 0.7, duration: 0.8 });
    this._tone({ from: 170, to: 70, duration: 0.07, gain: 0.25, type: 'triangle' });
  }

  playStep(family = 'stone') {
    if (!this._ready()) return;
    this._material(family, { gain: 0.35, pitch: 0.85, duration: 0.55 });
  }

  playLand() {
    if (!this._ready()) return;
    this._noiseBurst({ freq: 220, q: 0.7, duration: 0.1, gain: 0.35 });
  }

  playHurt() {
    if (!this._ready()) return;
    this._tone({ from: 260, to: 90, duration: 0.2, gain: 0.5, type: 'sawtooth' });
  }

  dispose() {
    if (this.ctx) this.ctx.close().catch(() => {});
    this.ctx = null;
  }
}
