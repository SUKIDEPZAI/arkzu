import { h } from '../ui/dom.js';
import { MobileJoystick } from './MobileJoystick.js';

/**
 * On-screen controls for phones/tablets:
 *   left zone  - floating joystick (push fully to sprint)
 *   right zone - drag to look
 *   buttons    - Jump (hold), Break (hold), Place (hold), Sprint toggle, View, Pause
 * Everything is multi-touch safe: each control tracks its own pointer id.
 */
export class TouchControls {
  /**
   * @param {import('./InputManager.js').InputManager} input
   * @param {HTMLElement} root
   */
  constructor(input, root) {
    this.input = input;
    this.visible = false;
    this.jumpHeld = false;
    this.breakHeld = false;
    this.placeHeld = false;
    this.breakPressed = false;
    this.placePressed = false;
    this.sprintToggled = false;
    this._lookPointer = null;
    this._lookX = 0;
    this._lookY = 0;

    const leftZone = h('div', { class: 'touch-zone touch-zone-left' });
    const lookZone = h('div', { class: 'touch-zone touch-zone-look' });
    this.joystick = new MobileJoystick(leftZone);
    this._bindLook(lookZone);

    this.jumpBtn = this._holdButton('touch-btn touch-jump', '▲', 'Jump', (v) => (this.jumpHeld = v));
    this.breakBtn = this._holdButton('touch-btn touch-break', '⛏', 'Break', (v) => {
      this.breakHeld = v;
      if (v) this.breakPressed = true;
    });
    this.placeBtn = this._holdButton('touch-btn touch-place', '▣', 'Place', (v) => {
      this.placeHeld = v;
      if (v) this.placePressed = true;
    });
    this.sprintBtn = this._tapButton('touch-btn touch-sprint', '»', 'Sprint', () => {
      this.sprintToggled = !this.sprintToggled;
      this.sprintBtn.classList.toggle('on', this.sprintToggled);
    });
    this.viewBtn = this._tapButton('touch-btn touch-small touch-view', '👁', 'Change view', () =>
      input.bus.emit('input:toggle-view'),
    );
    this.pauseBtn = this._tapButton('touch-btn touch-small touch-pause', 'II', 'Pause', () =>
      input.bus.emit('input:pause'),
    );

    this.el = h(
      'div',
      { class: 'touch-controls hidden' },
      leftZone,
      lookZone,
      this.jumpBtn,
      this.breakBtn,
      this.placeBtn,
      this.sprintBtn,
      this.viewBtn,
      this.pauseBtn,
    );
    root.append(this.el);
  }

  get moveX() {
    return this.joystick.x;
  }

  get moveZ() {
    return this.joystick.y;
  }

  /** Pushing the stick all the way, or the toggle, means sprint. */
  get sprint() {
    return this.sprintToggled || this.joystick.magnitude > 0.96;
  }

  setVisible(visible) {
    this.visible = visible;
    this.el.classList.toggle('hidden', !visible);
    if (!visible) this.reset();
  }

  _bindLook(zone) {
    zone.addEventListener('pointerdown', (e) => {
      if (this._lookPointer !== null) return;
      e.preventDefault();
      this._lookPointer = e.pointerId;
      this._lookX = e.clientX;
      this._lookY = e.clientY;
      try {
        zone.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this._lookPointer) return;
      e.preventDefault();
      if (this.input.enabled) this.input.addLook(e.clientX - this._lookX, e.clientY - this._lookY, 'touch');
      this._lookX = e.clientX;
      this._lookY = e.clientY;
    });
    const end = (e) => {
      if (e.pointerId === this._lookPointer) this._lookPointer = null;
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
    zone.addEventListener('lostpointercapture', end);
  }

  _holdButton(cls, label, aria, setHeld) {
    let pointer = null;
    const btn = h('button', { class: cls, type: 'button', 'aria-label': aria }, label);
    const release = (e) => {
      if (pointer === null || (e && e.pointerId !== pointer)) return;
      pointer = null;
      setHeld(false);
      btn.classList.remove('down');
    };
    btn.addEventListener('pointerdown', (e) => {
      if (pointer !== null) return;
      e.preventDefault();
      pointer = e.pointerId;
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      setHeld(true);
      btn.classList.add('down');
    });
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    return btn;
  }

  _tapButton(cls, label, aria, onTap) {
    const btn = h('button', { class: cls, type: 'button', 'aria-label': aria }, label);
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.classList.add('down');
      onTap();
    });
    const up = () => btn.classList.remove('down');
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    return btn;
  }

  reset() {
    this.joystick.reset();
    this.jumpHeld = false;
    this.breakHeld = false;
    this.placeHeld = false;
    this.breakPressed = false;
    this.placePressed = false;
    this.sprintToggled = false;
    this._lookPointer = null;
    this.sprintBtn?.classList.remove('on');
    for (const b of [this.jumpBtn, this.breakBtn, this.placeBtn]) b?.classList.remove('down');
  }
}
