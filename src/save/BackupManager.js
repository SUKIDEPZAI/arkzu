import { STORES } from './Database.js';

/**
 * Keeps one rolling backup per world, so a corrupted or half-written save can
 * be recovered. The backup holds the PREVIOUS good record and is refreshed at
 * most every `minIntervalMs`, so a rapid series of autosaves cannot overwrite
 * the last good copy with the corrupted one.
 */
export class BackupManager {
  /**
   * @param {{get:Function,put:Function,delete:Function}} db
   * @param {{minIntervalMs?:number, now?:()=>number}} [opts]
   */
  constructor(db, { minIntervalMs = 5 * 60 * 1000, now = () => Date.now() } = {}) {
    this.db = db;
    this.minIntervalMs = minIntervalMs;
    this.now = now;
  }

  /** Stores `record` as the backup unless a recent one exists. @returns {Promise<boolean>} */
  async maybeBackup(id, record) {
    const existing = await this.db.get(STORES.BACKUPS, id);
    if (existing && typeof existing.backedUpAt === 'number' && this.now() - existing.backedUpAt < this.minIntervalMs) {
      return false;
    }
    await this.db.put(STORES.BACKUPS, id, { backedUpAt: this.now(), record });
    return true;
  }

  /** @returns {Promise<object|null>} the backed-up raw record */
  async read(id) {
    const entry = await this.db.get(STORES.BACKUPS, id);
    return entry && typeof entry === 'object' ? entry.record ?? null : null;
  }

  remove(id) {
    return this.db.delete(STORES.BACKUPS, id);
  }
}
