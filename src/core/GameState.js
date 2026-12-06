export const STATE = Object.freeze({ MENU: 'menu', PLAYING: 'playing', PAUSED: 'paused' });

export class GameState {
  constructor(bus) { this.bus = bus; this.current = STATE.MENU; }
  set(next) {
    if (next === this.current) return;
    const prev = this.current;
    this.current = next;
    this.bus.emit('state:changed', { prev, next });
  }
  is(s) { return this.current === s; }
}
