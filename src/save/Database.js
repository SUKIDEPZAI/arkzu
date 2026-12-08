import { DB_NAME, DB_VERSION } from '../core/Config.js';

export const STORES = Object.freeze({
  SETTINGS: 'settings',
  WORLDS: 'worlds',
  BACKUPS: 'backups',
});
const STORE_LIST = Object.values(STORES);

const promisify = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });

/**
 * Storage backends share one tiny async interface so the rest of the save
 * system does not care where bytes live:
 *   get(store, key) -> value | undefined
 *   put(store, key, value)
 *   delete(store, key)
 *   keys(store) -> string[]
 *   kind -> 'indexeddb' | 'localstorage' | 'memory'
 */

/** Primary backend. Out-of-line keys; values are structured-cloned objects. */
export class IndexedDBBackend {
  /** @param {IDBDatabase} db */
  constructor(db) {
    this.db = db;
    this.kind = 'indexeddb';
  }

  static open(name = DB_NAME, version = DB_VERSION, factory = globalThis.indexedDB) {
    return new Promise((resolve, reject) => {
      if (!factory) {
        reject(new Error('IndexedDB is not available'));
        return;
      }
      let request;
      try {
        request = factory.open(name, version);
      } catch (err) {
        reject(err);
        return;
      }
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const store of STORE_LIST) {
          if (!db.objectStoreNames.contains(store)) db.createObjectStore(store);
        }
      };
      request.onsuccess = () => resolve(new IndexedDBBackend(request.result));
      request.onerror = () => reject(request.error ?? new Error('Could not open IndexedDB'));
      request.onblocked = () => reject(new Error('IndexedDB open was blocked'));
    });
  }

  async get(store, key) {
    const tx = this.db.transaction(store, 'readonly');
    return promisify(tx.objectStore(store).get(key));
  }

  put(store, key, value) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(store, 'readwrite');
      tx.objectStore(store).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write aborted'));
    });
  }

  delete(store, key) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB delete failed'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB delete aborted'));
    });
  }

  async keys(store) {
    const tx = this.db.transaction(store, 'readonly');
    return promisify(tx.objectStore(store).getAllKeys());
  }

  close() {
    this.db.close();
  }
}

/** Fallback when IndexedDB is blocked (some private modes, locked-down webviews). */
export class LocalStorageBackend {
  constructor(storage = globalThis.localStorage, prefix = 'pixelwild') {
    this.storage = storage;
    this.prefix = prefix;
    this.kind = 'localstorage';
  }

  _k(store, key) {
    return `${this.prefix}:${store}:${key}`;
  }

  async get(store, key) {
    const raw = this.storage.getItem(this._k(store, key));
    if (raw === null) return undefined;
    try {
      return JSON.parse(raw);
    } catch {
      return undefined;
    }
  }

  async put(store, key, value) {
    this.storage.setItem(this._k(store, key), JSON.stringify(value));
  }

  async delete(store, key) {
    this.storage.removeItem(this._k(store, key));
  }

  async keys(store) {
    const start = `${this.prefix}:${store}:`;
    const out = [];
    for (let i = 0; i < this.storage.length; i++) {
      const k = this.storage.key(i);
      if (k && k.startsWith(start)) out.push(k.slice(start.length));
    }
    return out;
  }
}

/** Last resort: works, but nothing survives a reload. The UI warns about it. */
export class MemoryBackend {
  constructor() {
    this.kind = 'memory';
    this.data = new Map();
  }

  async get(store, key) {
    const v = this.data.get(`${store}\u0000${key}`);
    return v === undefined ? undefined : structuredClone(v);
  }

  async put(store, key, value) {
    this.data.set(`${store}\u0000${key}`, structuredClone(value));
  }

  async delete(store, key) {
    this.data.delete(`${store}\u0000${key}`);
  }

  async keys(store) {
    const start = `${store}\u0000`;
    return [...this.data.keys()].filter((k) => k.startsWith(start)).map((k) => k.slice(start.length));
  }
}

/**
 * Opens the best available backend: IndexedDB, then localStorage, then memory.
 * Never throws - the game must still start when storage is unavailable.
 */
export async function openDatabase({
  name = DB_NAME,
  version = DB_VERSION,
  idb = globalThis.indexedDB,
  storage = globalThis.localStorage,
} = {}) {
  try {
    return await IndexedDBBackend.open(name, version, idb);
  } catch (err) {
    console.warn('[Database] IndexedDB unavailable, falling back:', err?.message ?? err);
  }
  try {
    if (storage) {
      const probe = '__pw_probe__';
      storage.setItem(probe, '1');
      storage.removeItem(probe);
      return new LocalStorageBackend(storage);
    }
  } catch (err) {
    console.warn('[Database] localStorage unavailable:', err?.message ?? err);
  }
  return new MemoryBackend();
}
