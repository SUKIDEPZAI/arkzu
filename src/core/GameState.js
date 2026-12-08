/**
 * High-level game state machine.
 *
 *   boot -> menu -> loading -> playing <-> paused -> menu
 *
 * Only the transitions listed in TRANSITIONS are allowed; anything else throws,
 * which surfaces logic errors early instead of leaving the UI in a limbo state.
 */

export const GameStates = Object.freeze({
  BOOT: 'boot',
  MENU: 'menu',
  LOADING: 'loading',
  PLAYING: 'playing',
  PAUSED: 'paused',
});

const TRANSITIONS = {
  [GameStates.BOOT]: [GameStates.MENU],
  [GameStates.MENU]: [GameStates.LOADING],
  [GameStates.LOADING]: [GameStates.PLAYING, GameStates.MENU],
  [GameStates.PLAYING]: [GameStates.PAUSED, GameStates.MENU],
  [GameStates.PAUSED]: [GameStates.PLAYING, GameStates.MENU],
};

export class GameState {
  /** @param {import('./EventBus.js').EventBus} bus */
  constructor(bus) {
    this.bus = bus;
    this.current = GameStates.BOOT;
    this.previous = null;
  }

  is(state) {
    return this.current === state;
  }

  canTransition(to) {
    return (TRANSITIONS[this.current] ?? []).includes(to);
  }

  /** @returns {boolean} true when a change happened. */
  set(to) {
    if (to === this.current) return false;
    if (!this.canTransition(to)) {
      throw new Error(`Illegal game state transition: ${this.current} -> ${to}`);
    }
    this.previous = this.current;
    this.current = to;
    this.bus.emit('state:changed', { from: this.previous, to });
    return true;
  }
}
