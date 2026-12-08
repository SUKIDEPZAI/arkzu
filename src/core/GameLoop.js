import { FIXED_TIMESTEP, MAX_STEPS_PER_FRAME } from './Config.js';

/**
 * Fixed-timestep simulation with a variable-rate render callback.
 * Physics/gameplay run at 60 Hz regardless of display refresh rate; rendering
 * happens once per animation frame. A cap on catch-up steps prevents the
 * "spiral of death" after a tab was in the background.
 */
export class GameLoop {
  /**
   * @param {{update:(dt:number)=>void, render:(frameDt:number)=>void}} handlers
   * @param {{step?:number, maxSteps?:number, raf?:Function, caf?:Function, now?:()=>number}} [opts]
   */
  constructor(handlers, opts = {}) {
    this.handlers = handlers;
    this.step = opts.step ?? FIXED_TIMESTEP;
    this.maxSteps = opts.maxSteps ?? MAX_STEPS_PER_FRAME;
    this._raf = opts.raf ?? ((cb) => requestAnimationFrame(cb));
    this._caf = opts.caf ?? ((id) => cancelAnimationFrame(id));
    this._now = opts.now ?? (() => performance.now());
    this.running = false;
    this.accumulator = 0;
    this.lastTime = 0;
    this.frameId = 0;
    this.fps = 0;
    this._fpsFrames = 0;
    this._fpsTime = 0;
    this._tick = this._tick.bind(this);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = this._now();
    this.accumulator = 0;
    this.frameId = this._raf(this._tick);
  }

  stop() {
    this.running = false;
    if (this.frameId) this._caf(this.frameId);
    this.frameId = 0;
  }

  /** Advance the simulation by an explicit amount of time (used by tests). */
  advance(frameDt) {
    // Clamp huge frame gaps (tab switch, breakpoint).
    this.accumulator += Math.min(frameDt, 0.25);
    let steps = 0;
    while (this.accumulator >= this.step && steps < this.maxSteps) {
      this.handlers.update(this.step);
      this.accumulator -= this.step;
      steps++;
    }
    // If we hit the cap, drop the backlog instead of carrying it forever.
    if (steps === this.maxSteps && this.accumulator > this.step) this.accumulator = 0;
    // alpha = how far we are into the next fixed step; used to interpolate
    // rendering so motion stays smooth on 90/120/144 Hz displays.
    this.handlers.render(frameDt, this.accumulator / this.step);
    return steps;
  }

  _tick() {
    if (!this.running) return;
    const now = this._now();
    const frameDt = (now - this.lastTime) / 1000;
    this.lastTime = now;

    this._fpsFrames++;
    this._fpsTime += frameDt;
    if (this._fpsTime >= 0.5) {
      this.fps = this._fpsFrames / this._fpsTime;
      this._fpsFrames = 0;
      this._fpsTime = 0;
    }

    try {
      this.advance(frameDt);
    } catch (err) {
      // Keep the loop alive; the error is reported but doesn't freeze the page.
      console.error('[GameLoop] frame error', err);
    }
    this.frameId = this._raf(this._tick);
  }
}
