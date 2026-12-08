/**
 * Web Audio wrapper. All sounds are synthesised (no audio files), created on
 * demand from short noise/oscillator bursts. Browsers only allow audio after a
 * user gesture, so call unlock() from a click/touch handler.
 */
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

  playBreak() {
    if (!this._ready()) return;
    this._noiseBurst({ freq: 700 + Math.random() * 300, q: 0.8, duration: 0.14, gain: 0.55 });
  }

  playPlace() {
    if (!this._ready()) return;
    this._tone({ from: 170, to: 70, duration: 0.09, gain: 0.5, type: 'triangle' });
    this._noiseBurst({ freq: 400, q: 1, duration: 0.05, gain: 0.2 });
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
