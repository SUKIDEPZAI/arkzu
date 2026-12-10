/**
 * Static, data-driven configuration for the whole game.
 * Anything that may later be tuned, moddable or per-platform lives here
 * rather than being hard-coded in systems.
 */

export const GAME_NAME = 'PIXEL WILD: SURVIVAL 3D';
export const GAME_VERSION = '0.3.0';

/** Voxel world dimensions (blocks). Y is up. */
export const CHUNK_SIZE_X = 16;
export const CHUNK_SIZE_Z = 16;
export const CHUNK_HEIGHT = 64;
export const SEA_LEVEL = 20;

/** Simulation. */
export const FIXED_TIMESTEP = 1 / 60;
export const MAX_STEPS_PER_FRAME = 5;

/** Player physical constants (metres == blocks). */
export const PLAYER = Object.freeze({
  width: 0.6,
  height: 1.8,
  eyeHeight: 1.62,
  walkSpeed: 4.3,
  sprintSpeed: 6.6,
  waterSpeedFactor: 0.55,
  jumpVelocity: 9.0,
  swimUpSpeed: 3.2,
  gravity: 28,
  waterGravity: 6,
  terminalVelocity: 50,
  reach: 6,
  breakRepeat: 0.22,
  placeRepeat: 0.22,
  maxHealth: 100,
  maxStamina: 100,
  staminaDrain: 18, // per second while sprinting
  staminaRegen: 22, // per second otherwise
  staminaMinToSprint: 12,
  fallDamageThreshold: 4, // blocks of free fall before damage starts
  fallDamagePerBlock: 10,
  thirdPersonDistance: 4.2,
});

/** Graphics presets. `renderDistance` is measured in chunks. */
export const GRAPHICS_PRESETS = Object.freeze({
  low: {
    renderDistance: 3,
    shadows: false,
    pixelRatioCap: 1,
    anisotropy: 1,
    chunkBudgetMs: 4,
    maxChunkGenPerFrame: 1,
    maxChunkMeshPerFrame: 1,
    vegetation: { radius: 2, density: 0.5, wind: false, maxInstances: 5000 },
  },
  medium: {
    renderDistance: 5,
    shadows: false,
    pixelRatioCap: 1.5,
    anisotropy: 4,
    chunkBudgetMs: 6,
    maxChunkGenPerFrame: 2,
    maxChunkMeshPerFrame: 2,
    vegetation: { radius: 3, density: 0.85, wind: true, maxInstances: 12000 },
  },
  high: {
    renderDistance: 8,
    shadows: true,
    pixelRatioCap: 2,
    anisotropy: 8,
    chunkBudgetMs: 8,
    maxChunkGenPerFrame: 3,
    maxChunkMeshPerFrame: 3,
    vegetation: { radius: 5, density: 1, wind: true, maxInstances: 24000 },
  },
});

export const PRESET_NAMES = Object.freeze(['low', 'medium', 'high']);

export const RENDER_DISTANCE_MIN = 2;
export const RENDER_DISTANCE_MAX = 12;
export const FOV_MIN = 60;
export const FOV_MAX = 110;

/** Day/night cycle. */
export const DAY_LENGTH_SECONDS = 600;
export const START_TIME_OF_DAY = 0.3; // 0..1, 0.25 = sunrise, 0.5 = noon

/** Persistence. */
export const DB_NAME = 'pixel-wild';
export const DB_VERSION = 1;
export const SETTINGS_VERSION = 1;
export const WORLD_SAVE_VERSION = 2;
/** Terrain generator versions. A world keeps the generator it was created with, so edits stay valid. */
export const GEN_VERSION_LEGACY = 1; // single-style trees (Phase 1)
export const GEN_VERSION_CURRENT = 2; // Phase C: 26 tree variants + ground decor
export const AUTOSAVE_INTERVAL_SECONDS = 30;

/** Default seed used when a player has not typed one. */
export const DEFAULT_WORLD_NAME = 'Test World';

/** Hotbar: block ids are resolved by name in Voxel registry at runtime. */
export const DEFAULT_HOTBAR = Object.freeze([
  'grass',
  'dirt',
  'stone',
  'cobblestone',
  'planks',
  'log',
  'brick',
  'sand',
  'leaves',
]);

/** Detects a phone/tablet-like device (coarse pointer). Safe in Node. */
export function detectMobile() {
  if (typeof window === 'undefined') return false;
  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const touchPoints = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  return coarse && touchPoints;
}
