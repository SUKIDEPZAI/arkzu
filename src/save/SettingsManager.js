import { CONFIG } from '../core/Config.js';

const KEY = 'game-settings';
const VERSION = 1;

export class SettingsManager {
  constructor(db, bus) { this.db = db; this.bus = bus; this.values = { ...CONFIG.defaults }; }

  /** Kiểm tra dữ liệu trước khi dùng; dữ liệu hỏng → quay về mặc định. */
  static validate(raw) {
    const d = CONFIG.defaults, out = { ...d };
    if (!raw || typeof raw !== 'object' || raw.version !== VERSION || typeof raw.values !== 'object') return out;
    const v = raw.values;
    if (CONFIG.graphics[v.graphics]) out.graphics = v.graphics;
    if (Number.isFinite(v.fov)) out.fov = Math.min(100, Math.max(60, v.fov));
    if (Number.isFinite(v.sensitivity)) out.sensitivity = Math.min(2.5, Math.max(0.3, v.sensitivity));
    return out;
  }

  async load() {
    try { await this.db.open(); this.values = SettingsManager.validate(await this.db.get('settings', KEY)); }
    catch (e) { console.warn('[Settings] không đọc được, dùng mặc định', e); this.values = { ...CONFIG.defaults }; }
    this.bus.emit('settings:changed', this.values);
  }

  async set(patch) {
    this.values = SettingsManager.validate({ version: VERSION, values: { ...this.values, ...patch } });
    this.bus.emit('settings:changed', this.values);
    try { await this.db.put('settings', KEY, { version: VERSION, values: this.values }); }
    catch (e) { console.warn('[Settings] lưu thất bại', e); }
  }
}
