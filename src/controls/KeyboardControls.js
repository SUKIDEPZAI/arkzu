const KEY_AXES = {
  KeyW: ['z', 1],
  ArrowUp: ['z', 1],
  KeyS: ['z', -1],
  ArrowDown: ['z', -1],
  KeyD: ['x', 1],
  ArrowRight: ['x', 1],
  KeyA: ['x', -1],
  ArrowLeft: ['x', -1],
};

/** Keys that must not scroll/tab the page while playing. */
const SWALLOWED = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'F3']);

/**
 * Keyboard state + discrete key actions.
 *   WASD / arrows move, Space jump, Shift sprint, V toggle camera,
 *   1-9 hotbar, F3 debug info, Esc pause.
 * Held keys are always tracked (so releases are never missed), but actions are
 * only emitted while gameplay input is enabled.
 */
export class KeyboardControls {
  /**
   * @param {import('./InputManager.js').InputManager} input
   * @param {EventTarget} [target]
   */
  constructor(input, target = window) {
    this.input = input;
    this.target = target;
    this.down = new Set();
    this._onDown = (e) => this._keyDown(e);
    this._onUp = (e) => this._keyUp(e);
    this._onBlur = () => this.reset();
    target.addEventListener('keydown', this._onDown);
    target.addEventListener('keyup', this._onUp);
    window.addEventListener('blur', this._onBlur);
  }

  get moveX() {
    return this._axis('x');
  }

  get moveZ() {
    return this._axis('z');
  }

  _axis(name) {
    let v = 0;
    for (const code of this.down) {
      const a = KEY_AXES[code];
      if (a && a[0] === name) v += a[1];
    }
    return v < -1 ? -1 : v > 1 ? 1 : v;
  }

  get jump() {
    return this.down.has('Space');
  }

  get sprint() {
    return this.down.has('ShiftLeft') || this.down.has('ShiftRight');
  }

  _keyDown(e) {
    if (!this.input.enabled) return;
    if (SWALLOWED.has(e.code)) e.preventDefault();
    this.down.add(e.code);
    if (e.repeat) return;
    const bus = this.input.bus;
    switch (e.code) {
      case 'KeyV':
        bus.emit('input:toggle-view');
        break;
      case 'KeyB':
        bus.emit('input:blocks');
        break;
      case 'F3':
        bus.emit('input:toggle-debug');
        break;
      case 'Escape':
        bus.emit('input:pause');
        break;
      default:
        if (/^Digit[1-9]$/.test(e.code)) bus.emit('input:hotbar-select', { slot: Number(e.code.slice(5)) - 1 });
    }
  }

  _keyUp(e) {
    this.down.delete(e.code);
  }

  reset() {
    this.down.clear();
  }

  dispose() {
    this.target.removeEventListener('keydown', this._onDown);
    this.target.removeEventListener('keyup', this._onUp);
    window.removeEventListener('blur', this._onBlur);
  }
}
