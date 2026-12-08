import { WORLD_SAVE_VERSION } from '../core/Config.js';
import { STORES } from './Database.js';
import { BackupManager } from './BackupManager.js';
import { migrateWorld } from './SaveMigration.js';

/**
 * CRUD for world saves with validation on both sides:
 *  - save() refuses to write a record that would not load again;
 *  - load() validates, and on failure silently recovers from the backup.
 */
export class WorldStorage {
  /**
   * @param {{get:Function,put:Function,delete:Function,keys:Function}} db
   * @param {BackupManager} [backups]
   */
  constructor(db, backups = new BackupManager(db)) {
    this.db = db;
    this.backups = backups;
  }

  /** Summaries of all loadable worlds, newest first. Corrupt ones are skipped. */
  async list() {
    const ids = await this.db.keys(STORES.WORLDS);
    const out = [];
    for (const id of ids) {
      const result = await this.load(String(id));
      if (!result.ok) continue;
      const w = result.world;
      out.push({
        id: w.id,
        name: w.name,
        seed: w.seed,
        createdAt: w.createdAt,
        updatedAt: w.updatedAt,
        editCount: Object.values(w.edits).reduce((n, flat) => n + flat.length / 2, 0),
        recovered: result.recovered,
      });
    }
    out.sort((a, b) => b.updatedAt - a.updatedAt);
    return out;
  }

  /**
   * @returns {Promise<{ok:true, world:object, recovered:boolean, repaired:string[]} | {ok:false, errors:string[]}>}
   */
  async load(id) {
    let raw;
    try {
      raw = await this.db.get(STORES.WORLDS, id);
    } catch (err) {
      raw = undefined;
      console.warn('[WorldStorage] read failed', err);
    }
    if (raw !== undefined) {
      const primary = migrateWorld(raw);
      if (primary.ok) return { ok: true, world: primary.world, recovered: false, repaired: primary.repaired };
      console.warn(`[WorldStorage] world ${id} is invalid:`, primary.errors);
    }
    // Primary missing/corrupt: try the rolling backup.
    try {
      const backup = await this.backups.read(id);
      if (backup) {
        const recovered = migrateWorld(backup);
        if (recovered.ok) return { ok: true, world: recovered.world, recovered: true, repaired: recovered.repaired };
      }
    } catch (err) {
      console.warn('[WorldStorage] backup read failed', err);
    }
    return { ok: false, errors: [raw === undefined ? 'world not found' : 'world data is corrupt and no backup is available'] };
  }

  /** Validates, backs up the previous good record, then writes. @returns {Promise<object>} the stored record */
  async save(world) {
    const record = { ...world, version: WORLD_SAVE_VERSION, updatedAt: Date.now() };
    const check = migrateWorld(record);
    if (!check.ok) throw new Error(`Refusing to save invalid world: ${check.errors.join('; ')}`);

    try {
      const previous = await this.db.get(STORES.WORLDS, record.id);
      if (previous !== undefined && migrateWorld(previous).ok) {
        await this.backups.maybeBackup(record.id, previous);
      }
    } catch (err) {
      // A failed backup must never block saving the player's progress.
      console.warn('[WorldStorage] backup failed', err);
    }
    await this.db.put(STORES.WORLDS, record.id, record);
    return record;
  }

  async delete(id) {
    await this.db.delete(STORES.WORLDS, id);
    await this.backups.remove(id).catch(() => {});
  }
}
