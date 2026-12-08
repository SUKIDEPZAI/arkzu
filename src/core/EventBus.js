/**
 * Minimal synchronous publish/subscribe bus used to decouple systems.
 * Listener errors are isolated so one bad subscriber cannot break the game loop.
 */
export class EventBus {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this._listeners = new Map();
  }

  /**
   * @param {string} event
   * @param {Function} handler
   * @returns {() => void} unsubscribe function
   */
  on(event, handler) {
    let set = this._listeners.get(event);
    if (!set) {
      set = new Set();
      this._listeners.set(event, set);
    }
    set.add(handler);
    return () => this.off(event, handler);
  }

  once(event, handler) {
    const off = this.on(event, (...args) => {
      off();
      handler(...args);
    });
    return off;
  }

  off(event, handler) {
    const set = this._listeners.get(event);
    if (!set) return;
    set.delete(handler);
    if (set.size === 0) this._listeners.delete(event);
  }

  emit(event, payload) {
    const set = this._listeners.get(event);
    if (!set) return;
    // Copy so handlers may unsubscribe while we iterate.
    for (const handler of [...set]) {
      try {
        handler(payload, event);
      } catch (err) {
        console.error(`[EventBus] handler for "${event}" threw`, err);
      }
    }
  }

  listenerCount(event) {
    return this._listeners.get(event)?.size ?? 0;
  }

  clear() {
    this._listeners.clear();
  }
}
