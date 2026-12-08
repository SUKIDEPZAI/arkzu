import { h } from '../ui/dom.js';

const DEADZONE = 0.14;

/**
 * Floating virtual joystick: it appears wherever the thumb first lands inside
 * its zone, so players never have to hunt for a fixed stick. Tracks a single
 * pointer id, so a second finger (look, jump) never disturbs it.
 */
export class MobileJoystick {
  /**
   * @param {HTMLElement} zone  element that receives the touch
   * @param {{radius?:number}} [opts]
   */
  constructor(zone, { radius = 56 } = {}) {
    this.zone = zone;
    this.radius = radius;
    this.pointerId = null;
    /** Right is +x, forward (finger pushed up the screen) is +y. Range -1..1, deadzone applied. */
    this.x = 0;
    this.y = 0;
    this.magnitude = 0;
    this.originX = 0;
    this.originY = 0;

    this.knob = h('div', { class: 'joy-knob' });
    this.base = h('div', { class: 'joy-base' }, this.knob);
    zone.append(this.base);

    zone.addEventListener('pointerdown', (e) => this._down(e));
    zone.addEventListener('pointermove', (e) => this._move(e));
    zone.addEventListener('pointerup', (e) => this._up(e));
    zone.addEventListener('pointercancel', (e) => this._up(e));
    zone.addEventListener('lostpointercapture', (e) => this._up(e));
  }

  get active() {
    return this.pointerId !== null;
  }

  _down(e) {
    if (this.pointerId !== null) return;
    e.preventDefault();
    this.pointerId = e.pointerId;
    try {
      this.zone.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic events may lack an active pointer */
    }
    const rect = this.zone.getBoundingClientRect();
    // Keep the whole stick inside the zone.
    this.originX = Math.min(Math.max(e.clientX, rect.left + this.radius), rect.right - this.radius);
    this.originY = Math.min(Math.max(e.clientY, rect.top + this.radius), rect.bottom - this.radius);
    this.base.style.left = `${this.originX - rect.left}px`;
    this.base.style.top = `${this.originY - rect.top}px`;
    this.base.classList.add('active');
    this._update(e.clientX, e.clientY);
  }

  _move(e) {
    if (e.pointerId !== this.pointerId) return;
    e.preventDefault();
    this._update(e.clientX, e.clientY);
  }

  _up(e) {
    if (e.pointerId !== this.pointerId) return;
    this.reset();
  }

  _update(clientX, clientY) {
    let dx = (clientX - this.originX) / this.radius;
    let dy = (clientY - this.originY) / this.radius;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    const mag = Math.min(1, len);
    this.knob.style.transform = `translate(${dx * this.radius}px, ${dy * this.radius}px)`;
    if (mag < DEADZONE) {
      this.x = 0;
      this.y = 0;
      this.magnitude = 0;
      return;
    }
    // Rescale so the output ramps from 0 at the deadzone edge to 1 at full tilt.
    const scaled = (mag - DEADZONE) / (1 - DEADZONE);
    this.x = (dx / mag) * scaled;
    this.y = (-dy / mag) * scaled;
    this.magnitude = scaled;
  }

  reset() {
    this.pointerId = null;
    this.x = 0;
    this.y = 0;
    this.magnitude = 0;
    this.knob.style.transform = 'translate(0, 0)';
    this.base.classList.remove('active');
  }
}
