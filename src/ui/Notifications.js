import { h } from './dom.js';

const MAX_VISIBLE = 4;

/** Short-lived toast messages ("Game saved", "You died", errors). */
export class Notifications {
  constructor() {
    this.el = h('div', { class: 'toasts', 'aria-live': 'polite' });
  }

  /**
   * @param {string} text
   * @param {{type?:'info'|'good'|'warn'|'error', duration?:number}} [opts]
   */
  show(text, { type = 'info', duration = 2600 } = {}) {
    const toast = h('div', { class: `toast toast-${type}`, text });
    this.el.append(toast);
    while (this.el.children.length > MAX_VISIBLE) this.el.firstChild.remove();
    // Next frame so the CSS transition runs.
    requestAnimationFrame(() => toast.classList.add('in'));
    setTimeout(() => {
      toast.classList.remove('in');
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }
}
