import {
  CHUNK_HEIGHT,
  DEFAULT_HOTBAR,
  FOV_MAX,
  FOV_MIN,
  GRAPHICS_PRESETS,
  PRESET_NAMES,
  RENDER_DISTANCE_MAX,
  RENDER_DISTANCE_MIN,
  SETTINGS_VERSION,
  START_TIME_OF_DAY,
  WORLD_SAVE_VERSION,
  GEN_VERSION_LEGACY,
  GEN_VERSION_CURRENT,
} from '../core/Config.js';
import { CHUNK_VOLUME } from '../world/Chunk.js';
import { BLOCKS, BlockIds } from '../world/Voxel.js';

/**
 * Validation + versioned migration for everything persisted.
 *
 * Rules:
 *  - Never trust stored data: every field is type-checked and clamped.
 *  - Recoverable damage (a bad field) is repaired with a default and reported.
 *  - Unrecoverable damage (no seed / not an object) returns ok:false so the
 *    caller can fall back to a backup.
 *  - A save from a NEWER game version is refused instead of silently
 *    downgraded, which could destroy data.
 */

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// ---------------------------------------------------------------- settings

/** Default settings. Phones start on Low/short range; PCs on Medium. */
export function defaultSettings({ mobile = false } = {}) {
  const preset = mobile ? 'low' : 'medium';
  const p = GRAPHICS_PRESETS[preset];
  return {
    version: SETTINGS_VERSION,
    preset,
    renderDistance: p.renderDistance,
    shadows: p.shadows,
    fov: 75,
    mouseSensitivity: 1,
    touchSensitivity: 1,
    invertY: false,
    masterVolume: 0.7,
    showFps: true,
    touchControls: 'auto', // 'auto' | 'on' | 'off'
    autoJump: mobile,
  };
}

/**
 * Returns a complete, valid settings object from anything that was stored.
 * Unknown keys are dropped; invalid values fall back to defaults.
 */
export function migrateSettings(raw, { mobile = false } = {}) {
  const d = defaultSettings({ mobile });
  if (!isObj(raw)) return d;
  const out = { ...d };
  if (PRESET_NAMES.includes(raw.preset)) out.preset = raw.preset;
  if (isNum(raw.renderDistance)) {
    out.renderDistance = clamp(Math.round(raw.renderDistance), RENDER_DISTANCE_MIN, RENDER_DISTANCE_MAX);
  } else {
    out.renderDistance = GRAPHICS_PRESETS[out.preset].renderDistance;
  }
  out.shadows = typeof raw.shadows === 'boolean' ? raw.shadows : GRAPHICS_PRESETS[out.preset].shadows;
  if (isNum(raw.fov)) out.fov = clamp(Math.round(raw.fov), FOV_MIN, FOV_MAX);
  if (isNum(raw.mouseSensitivity)) out.mouseSensitivity = clamp(raw.mouseSensitivity, 0.1, 5);
  if (isNum(raw.touchSensitivity)) out.touchSensitivity = clamp(raw.touchSensitivity, 0.1, 5);
  if (typeof raw.invertY === 'boolean') out.invertY = raw.invertY;
  if (isNum(raw.masterVolume)) out.masterVolume = clamp(raw.masterVolume, 0, 1);
  if (typeof raw.showFps === 'boolean') out.showFps = raw.showFps;
  if (['auto', 'on', 'off'].includes(raw.touchControls)) out.touchControls = raw.touchControls;
  if (typeof raw.autoJump === 'boolean') out.autoJump = raw.autoJump;
  out.version = SETTINGS_VERSION;
  return out;
}

// ------------------------------------------------------------------ worlds

const EDIT_KEY = /^-?\d+,-?\d+$/;

/** Keeps only well-formed edit entries: { "cx,cz": [index, id, index, id, ...] }. */
export function sanitizeEdits(raw) {
  const out = {};
  let dropped = 0;
  if (!isObj(raw)) return { edits: out, dropped: raw === undefined || raw === null ? 0 : 1 };
  for (const key of Object.keys(raw)) {
    const flat = raw[key];
    if (!EDIT_KEY.test(key) || !Array.isArray(flat)) {
      dropped++;
      continue;
    }
    const clean = [];
    for (let i = 0; i + 1 < flat.length; i += 2) {
      const index = flat[i];
      const id = flat[i + 1];
      if (Number.isInteger(index) && index >= 0 && index < CHUNK_VOLUME && Number.isInteger(id) && id >= 0 && id < BLOCKS.length) {
        clean.push(index, id);
      } else dropped++;
    }
    if (clean.length) out[key] = clean;
  }
  return { edits: out, dropped };
}

/**
 * Validates and normalises a stored world record.
 * @returns {{ok:true, world:object, repaired:string[]} | {ok:false, errors:string[]}}
 */
export function migrateWorld(raw) {
  if (!isObj(raw)) return { ok: false, errors: ['record is not an object'] };
  const errors = [];
  if (typeof raw.id !== 'string' || raw.id.length === 0 || raw.id.length > 80) errors.push('missing or invalid id');
  if (!isNum(raw.seed)) errors.push('missing or invalid seed');
  if (isNum(raw.version) && raw.version > WORLD_SAVE_VERSION) {
    errors.push(`saved by a newer game version (${raw.version} > ${WORLD_SAVE_VERSION})`);
  }
  if (isNum(raw.genVersion) && raw.genVersion > GEN_VERSION_CURRENT) {
    errors.push(`world uses a newer terrain generator (${raw.genVersion} > ${GEN_VERSION_CURRENT})`);
  }
  if (errors.length) return { ok: false, errors };

  const repaired = [];
  // A world saved before generator versions existed was made by the legacy generator;
  // regenerating it with a newer one would shift terrain features under the player's edits.
  const genVersion = Number.isInteger(raw.genVersion) && raw.genVersion >= GEN_VERSION_LEGACY ? raw.genVersion : GEN_VERSION_LEGACY;
  const now = Date.now();
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 48) : (repaired.push('name'), 'Unnamed World');
  const createdAt = isNum(raw.createdAt) ? raw.createdAt : (repaired.push('createdAt'), now);
  const updatedAt = isNum(raw.updatedAt) ? raw.updatedAt : (repaired.push('updatedAt'), createdAt);
  const time = isNum(raw.time) ? ((raw.time % 1) + 1) % 1 : (repaired.push('time'), START_TIME_OF_DAY);

  let player = null;
  if (isObj(raw.player) && isNum(raw.player.x) && isNum(raw.player.y) && isNum(raw.player.z)) {
    player = {
      x: raw.player.x,
      y: clamp(raw.player.y, 1, CHUNK_HEIGHT + 20),
      z: raw.player.z,
      yaw: isNum(raw.player.yaw) ? raw.player.yaw : 0,
      pitch: isNum(raw.player.pitch) ? clamp(raw.player.pitch, -1.55, 1.55) : 0,
      health: isNum(raw.player.health) ? raw.player.health : undefined,
      stamina: isNum(raw.player.stamina) ? raw.player.stamina : undefined,
    };
  } else if (raw.player !== undefined && raw.player !== null) {
    repaired.push('player');
  }

  let hotbar = DEFAULT_HOTBAR.slice();
  let selected = 0;
  if (Array.isArray(raw.hotbar) && raw.hotbar.length === DEFAULT_HOTBAR.length && raw.hotbar.every((n) => typeof n === 'string' && BlockIds[n] !== undefined && n !== 'air')) {
    hotbar = raw.hotbar.slice();
  } else if (raw.hotbar !== undefined) repaired.push('hotbar');
  if (Number.isInteger(raw.selected) && raw.selected >= 0 && raw.selected < hotbar.length) selected = raw.selected;

  const { edits, dropped } = sanitizeEdits(raw.edits);
  if (dropped > 0) repaired.push(`edits (${dropped} invalid entries dropped)`);

  return {
    ok: true,
    repaired,
    world: {
      id: raw.id,
      name,
      seed: raw.seed >>> 0,
      version: WORLD_SAVE_VERSION,
      genVersion,
      createdAt,
      updatedAt,
      time,
      player,
      hotbar,
      selected,
      edits,
    },
  };
}
