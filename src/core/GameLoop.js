export class GameLoop {
  constructor(update, render) {
    this.update = update; this.render = render;
    this.running = false; this.last = 0; this.raf = 0;
    this.tick = this.tick.bind(this);
  }
  start() {
    if (this.running) return;
    this.running = true; this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  tick(now) {
    if (!this.running) return;
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    this.update(dt);
    this.render(dt);
    this.raf = requestAnimationFrame(this.tick);
  }
}
