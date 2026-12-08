const MAX_MOVEMENT = 250; // ignore the occasional bogus huge delta some browsers emit

/**
 * Mouse look (Pointer Lock), mining/placing buttons and hotbar scrolling.
 *   Left = break, Right = place, Middle = pick block, Wheel = hotbar.
 */
export class MouseControls {
  /**
   * @param {import('./InputManager.js').InputManager} input
   * @param {HTMLCanvasElement} canvas
   */
  constructor(input, canvas) {
    this.input = input;
    this.canvas = canvas;
    this.breakHeld = false;
    this.placeHeld = false;
    this.breakPressed = false;
    this.placePressed = false;
    /**
     * When false, the pointer does not have to be locked for the mouse to work.
     * Used by automated tests (headless browsers cannot lock the pointer) and
     * available as a fallback; normal play keeps it true.
     */
    this.requireLock = true;

    this._onDown = (e) => this._mouseDown(e);
    this._onUp = (e) => this._mouseUp(e);
    this._onMove = (e) => this._mouseMove(e);
    this._onWheel = (e) => this._wheel(e);
    this._onLockChange = () => this._lockChange();
    this._onLockError = () => input.bus.emit('input:pointerlock-error');
    this._onContext = (e) => e.preventDefault();

    canvas.addEventListener('mousedown', this._onDown);
    window.addEventListener('mouseup', this._onUp);
    document.addEventListener('mousemove', this._onMove);
    canvas.addEventListener('wheel', this._onWheel, { passive: false });
    canvas.addEventListener('contextmenu', this._onContext);
    document.addEventListener('pointerlockchange', this._onLockChange);
    document.addEventListener('pointerlockerror', this._onLockError);
  }

  get locked() {
    return document.pointerLockElement === this.canvas;
  }

  get active() {
    return !this.requireLock || this.locked;
  }

  /** Must be called from a user gesture (click/key) to succeed. */
  request() {
    if (this.locked || !this.canvas.requestPointerLock) return;
    try {
      const result = this.canvas.requestPointerLock();
      if (result && typeof result.catch === 'function') {
        result.catch(() => this.input.bus.emit('input:pointerlock-error'));
      }
    } catch {
      this.input.bus.emit('input:pointerlock-error');
    }
  }

  release() {
    if (this.locked) document.exitPointerLock();
  }

  _mouseDown(e) {
    if (!this.input.enabled) return;
    if (!this.active) {
      // First click on the game captures the mouse instead of acting.
      this.request();
      return;
    }
    e.preventDefault();
    // *Pressed latches survive until the game loop reads them, so a click that is
    // released before the next frame (low FPS) is still honoured.
    if (e.button === 0) {
      this.breakHeld = true;
      this.breakPressed = true;
    } else if (e.button === 2) {
      this.placeHeld = true;
      this.placePressed = true;
    } else if (e.button === 1) this.input.bus.emit('input:pick');
  }

  _mouseUp(e) {
    if (e.button === 0) this.breakHeld = false;
    else if (e.button === 2) this.placeHeld = false;
  }

  _mouseMove(e) {
    if (!this.input.enabled || !this.locked) return;
    const dx = Math.max(-MAX_MOVEMENT, Math.min(MAX_MOVEMENT, e.movementX || 0));
    const dy = Math.max(-MAX_MOVEMENT, Math.min(MAX_MOVEMENT, e.movementY || 0));
    this.input.addLook(dx, dy, 'mouse');
  }

  _wheel(e) {
    if (!this.input.enabled) return;
    e.preventDefault();
    if (e.deltaY !== 0) this.input.bus.emit('input:hotbar-scroll', { delta: Math.sign(e.deltaY) });
  }

  _lockChange() {
    const locked = this.locked;
    if (!locked) {
      this.breakHeld = false;
      this.placeHeld = false;
    }
    this.input.bus.emit('input:pointerlock', { locked });
  }

  reset() {
    this.breakHeld = false;
    this.placeHeld = false;
    this.breakPressed = false;
    this.placePressed = false;
  }

  dispose() {
    this.canvas.removeEventListener('mousedown', this._onDown);
    window.removeEventListener('mouseup', this._onUp);
    document.removeEventListener('mousemove', this._onMove);
    this.canvas.removeEventListener('wheel', this._onWheel);
    this.canvas.removeEventListener('contextmenu', this._onContext);
    document.removeEventListener('pointerlockchange', this._onLockChange);
    document.removeEventListener('pointerlockerror', this._onLockError);
  }
}
