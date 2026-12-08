import { STORES, openDatabase } from './Database.js';
import { migrateSettings } from './SaveMigration.js';
import { WorldStorage } from './WorldStorage.js';

const SETTINGS_KEY = 'settings';
const META_KEY = 'meta';
const SETTINGS_DEBOUNCE_MS = 400;

/**
 * Facade over persistence for the rest of the game:
 *   settings   - load once, save debounced as the player drags sliders
 *   worlds     - list / load / save / delete (see WorldStorage)
 *   meta       - which world "Continue" should open
 */
export class SaveManager {
  /**
   * @param {{get:Function,put:Function,delete:Function,keys:Function,kind:string}} db
   * @param {{mobile?:boolean}} [opts]
   */
  constructor(db, { mobile = false } = {}) {
    this.db = db;
    this.mobile = mobile;
    this.worlds = new WorldStorage(db);
    this._settingsTimer = null;
    this._pendingSettings = null;
  }

  static async create(opts = {}) {
    const db = opts.db ?? (await openDatabase(opts.database));
    return new SaveManager(db, opts);
  }

  /** 'indexeddb' | 'localstorage' | 'memory' */
  get backend() {
    return this.db.kind;
  }

  get isPersistent() {
    return this.db.kind !== 'memory';
  }

  async loadSettings() {
    let raw;
    try {
      raw = await this.db.get(STORES.SETTINGS, SETTINGS_KEY);
    } catch (err) {
      console.warn('[SaveManager] could not read settings', err);
    }
    return migrateSettings(raw, { mobile: this.mobile });
  }

  /** Debounced; call as often as you like. */
  saveSettings(settings) {
    this._pendingSettings = { ...settings };
    if (this._settingsTimer) clearTimeout(this._settingsTimer);
    this._settingsTimer = setTimeout(() => {
      this.flushSettings();
    }, SETTINGS_DEBOUNCE_MS);
  }

  /** Writes any pending settings immediately. */
  async flushSettings() {
    if (this._settingsTimer) {
      clearTimeout(this._settingsTimer);
      this._settingsTimer = null;
    }
    if (!this._pendingSettings) return;
    const settings = this._pendingSettings;
    this._pendingSettings = null;
    try {
      await this.db.put(STORES.SETTINGS, SETTINGS_KEY, settings);
    } catch (err) {
      console.warn('[SaveManager] could not save settings', err);
    }
  }

  async getLastWorldId() {
    try {
      const meta = await this.db.get(STORES.SETTINGS, META_KEY);
      return meta && typeof meta.lastWorldId === 'string' ? meta.lastWorldId : null;
    } catch {
      return null;
    }
  }

  async setLastWorldId(id) {
    try {
      await this.db.put(STORES.SETTINGS, META_KEY, { lastWorldId: id });
    } catch (err) {
      console.warn('[SaveManager] could not store last world', err);
    }
  }

  /** The most recently played world that still loads, or null. */
  async getContinueWorld() {
    const lastId = await this.getLastWorldId();
    if (lastId) {
      const r = await this.worlds.load(lastId);
      if (r.ok) return r.world;
    }
    const all = await this.worlds.list();
    if (all.length === 0) return null;
    const r = await this.worlds.load(all[0].id);
    return r.ok ? r.world : null;
  }
}
