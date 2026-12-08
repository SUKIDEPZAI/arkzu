import { KeyboardControls } from './KeyboardControls.js';
import { MouseControls } from './MouseControls.js';
import { TouchControls } from './TouchControls.js';

const MOUSE_RAD_PER_PX = 0.0022;
const TOUCH_RAD_PER_PX = 0.0048;

/**
 * Single input facade for gameplay code. Devices (keyboard, mouse, touch)
 * write into their own objects; this class merges them into one stream:
 *
 *   polled state  -> getMove(), jump, sprint, breakHeld, placeHeld, consumeLook()
 *   discrete events (via the EventBus):
 *     input:toggle-view   input:pause        input:toggle-debug
 *     input:hotbar-select {slot}   input:hotbar-scroll {delta}   input:pick
 *     input:pointerlock {locked}   input:pointerlock-error
 *
 * Gameplay code never talks to a device directly, so adding a gamepad later is
 * one more source merged here.
 */
export class InputManager {
  /**
   * @param {import('../core/EventBus.js').EventBus} bus
   * @param {HTMLCanvasElement} canvas
   * @param {HTMLElement} uiRoot
   */
  constructor(bus, canvas, uiRoot) {
    this.bus = bus;
    /** Gameplay input only flows while true (set by Game when state === playing). */
    this.enabled = false;
    this.settings = { mouseSensitivity: 1, touchSensitivity: 1, invertY: false };
    this._lookX = 0;
    this._lookY = 0;

    this.keyboard = new KeyboardControls(this);
    this.mouse = new MouseControls(this, canvas);
    this.touch = new TouchControls(this, uiRoot);
  }

  setEnabled(enabled) {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (!enabled) this.reset();
  }

  applySettings({ mouseSensitivity, touchSensitivity, invertY }) {
    if (mouseSensitivity !== undefined) this.settings.mouseSensitivity = mouseSensitivity;
    if (touchSensitivity !== undefined) this.settings.touchSensitivity = touchSensitivity;
    if (invertY !== undefined) this.settings.invertY = invertY;
  }

  /** Called by device handlers. dx/dy are raw device deltas; they are converted to radians here. */
  addLook(dx, dy, source) {
    const k =
      source === 'touch'
        ? TOUCH_RAD_PER_PX * this.settings.touchSensitivity
        : MOUSE_RAD_PER_PX * this.settings.mouseSensitivity;
    this._lookX += dx * k;
    this._lookY += dy * k * (this.settings.invertY ? -1 : 1);
  }

  /**
   * Returns and clears the look rotation accumulated since the last call (radians).
   * Positive x = mouse moved right, positive y = mouse moved down.
   */
  consumeLook(out = { x: 0, y: 0 }) {
    out.x = this._lookX;
    out.y = this._lookY;
    this._lookX = 0;
    this._lookY = 0;
    return out;
  }

  /** Movement intent: x = strafe right (+), z = forward (+), each -1..1, length clamped to 1. */
  getMove(out = { x: 0, z: 0 }) {
    if (!this.enabled) {
      out.x = 0;
      out.z = 0;
      return out;
    }
    let x = this.keyboard.moveX + this.touch.moveX;
    let z = this.keyboard.moveZ + this.touch.moveZ;
    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }
    out.x = x;
    out.z = z;
    return out;
  }

  get jump() {
    return this.enabled && (this.keyboard.jump || this.touch.jumpHeld);
  }

  get sprint() {
    return this.enabled && (this.keyboard.sprint || this.touch.sprint);
  }

  get breakHeld() {
    return this.enabled && (this.mouse.breakHeld || this.touch.breakHeld);
  }

  get placeHeld() {
    return this.enabled && (this.mouse.placeHeld || this.touch.placeHeld);
  }

  /**
   * True if break/place was pressed since the last call, even if it has already
   * been released again. Clears the latch. Lets quick taps survive low frame rates.
   */
  consumeBreakPress() {
    const pressed = this.enabled && (this.mouse.breakPressed || this.touch.breakPressed);
    this.mouse.breakPressed = false;
    this.touch.breakPressed = false;
    return pressed;
  }

  consumePlacePress() {
    const pressed = this.enabled && (this.mouse.placePressed || this.touch.placePressed);
    this.mouse.placePressed = false;
    this.touch.placePressed = false;
    return pressed;
  }

  reset() {
    this.keyboard.reset();
    this.mouse.reset();
    this.touch.reset();
    this._lookX = 0;
    this._lookY = 0;
  }

  dispose() {
    this.keyboard.dispose();
    this.mouse.dispose();
  }
}
