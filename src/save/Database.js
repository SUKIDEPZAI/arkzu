// IndexedDB wrapper. Nếu IndexedDB không dùng được, fallback bộ nhớ (không lưu bền) và báo qua `persistent`.
export class Database {
  constructor(name = 'pixel-wild', version = 1, stores = ['settings', 'worlds']) {
    this.name = name; this.version = version; this.stores = stores;
    this.db = null; this.memory = new Map(); this.persistent = false;
  }
  async open() {
    if (this.db || typeof indexedDB === 'undefined') return;
    try {
      this.db = await new Promise((resolve, reject) => {
        const req = indexedDB.open(this.name, this.version);
        req.onupgradeneeded = () => {
          for (const s of this.stores) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error('IndexedDB blocked'));
      });
      this.persistent = true;
    } catch (e) { console.warn('[Database] fallback bộ nhớ:', e); this.db = null; }
  }
  _tx(store, mode, fn) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
    });
  }
  async get(store, key) {
    if (!this.db) return this.memory.get(`${store}/${key}`);
    return this._tx(store, 'readonly', (s) => s.get(key));
  }
  async put(store, key, value) {
    if (!this.db) { this.memory.set(`${store}/${key}`, value); return; }
    await this._tx(store, 'readwrite', (s) => s.put(value, key));
  }
  async delete(store, key) {
    if (!this.db) { this.memory.delete(`${store}/${key}`); return; }
    await this._tx(store, 'readwrite', (s) => s.delete(key));
  }
}
