/**
 * Block definitions (DATA). The ORDER of this list defines block ids, and ids are
 * stored in save files, so:
 *
 *   - ids 0..11 are FROZEN (they predate the graphics overhaul),
 *   - new blocks are only ever APPENDED,
 *   - never reorder, delete or reuse an entry (a unit test pins ids 0..11).
 *
 * Fields
 *   name/display   registry key / HUD label
 *   category       palette grouping (earth, stone, sand, wood, plants, ice, magic, volcanic, ore)
 *   tiles          tile name, or {top,bottom,side}; names come from data/tiles.js
 *   solid/opaque   physics / hidden-face culling
 *   group          render group (see Voxel.js)
 *   hardness       seconds-ish mining effort; -1 = unbreakable. Used by Phase 4 mining.
 *   tool           best tool: hand | pickaxe | axe | shovel          (Phase 4)
 *   sound          sound family, drives break/place/footstep audio   (live now)
 *   glow           the tile has an emissive layer (rendered via emissiveMap now)
 *   light          block-light level 0..15 for torch/crystal lighting (Phase I)
 *   roughness      0..1 PBR roughness for the High preset material    (Phase I)
 */
export const GROUP_SOLID = 0;
export const GROUP_CUTOUT = 1;
export const GROUP_LIQUID = 2;

const solid = (name, display, category, tiles, o = {}) => ({
  name,
  display,
  category,
  tiles,
  solid: true,
  opaque: true,
  group: GROUP_SOLID,
  hardness: 1.5,
  tool: 'pickaxe',
  sound: 'stone',
  roughness: 0.85,
  ...o,
});
const leaf = (name, display, tile, o = {}) => ({
  name,
  display,
  category: 'plants',
  tiles: tile,
  solid: true,
  opaque: false,
  group: GROUP_CUTOUT,
  cullSame: true,
  hardness: 0.2,
  tool: 'hand',
  sound: 'leaves',
  roughness: 0.9,
  ...o,
});
const log = (name, display, top, side, o = {}) =>
  solid(name, display, 'wood', { top, bottom: top, side }, { hardness: 2, tool: 'axe', sound: 'wood', roughness: 0.8, ...o });
const grassy = (name, display, top, side, o = {}) =>
  solid(name, display, 'earth', { top, bottom: 'dirt', side }, { hardness: 0.6, tool: 'shovel', sound: 'grass', roughness: 0.95, ...o });

export const BLOCK_DEFS = Object.freeze([
  // ---- 0..11: original blocks (FROZEN ids) --------------------------------------
  { name: 'air', display: 'Air', category: 'none', solid: false, opaque: false, group: GROUP_SOLID, tiles: null, hardness: 0, tool: 'hand', sound: 'none', roughness: 1 },
  grassy('grass', 'Grass Block', 'grass_top', 'grass_side'),
  solid('dirt', 'Dirt', 'earth', 'dirt', { hardness: 0.5, tool: 'shovel', sound: 'dirt', roughness: 0.95 }),
  solid('stone', 'Stone', 'stone', 'stone'),
  solid('sand', 'Sand', 'sand', 'sand', { hardness: 0.5, tool: 'shovel', sound: 'sand', roughness: 0.95 }),
  {
    name: 'water',
    display: 'Water',
    category: 'none',
    solid: false,
    opaque: false,
    group: GROUP_LIQUID,
    cullSame: true,
    tiles: 'water',
    breakable: false,
    placeable: false,
    hardness: -1,
    tool: 'hand',
    sound: 'liquid',
    roughness: 0.05,
  },
  log('log', 'Oak Log', 'log_top', 'log_side'),
  leaf('leaves', 'Oak Leaves', 'leaves'),
  solid('planks', 'Oak Planks', 'wood', 'planks', { hardness: 1.2, tool: 'axe', sound: 'wood', roughness: 0.8 }),
  solid('cobblestone', 'Cobblestone', 'stone', 'cobblestone', { hardness: 2 }),
  solid('brick', 'Bricks', 'stone', 'brick', { hardness: 2, roughness: 0.75 }),
  solid('bedrock', 'Bedrock', 'stone', 'bedrock', { breakable: false, placeable: false, hardness: -1 }),

  // ---- 12+: graphics overhaul (Phase B) ------------------------------------------
  // earth
  solid('mud', 'Mud', 'earth', 'mud', { hardness: 0.6, tool: 'shovel', sound: 'mud', roughness: 0.55 }),
  solid('clay', 'Clay', 'earth', 'clay', { hardness: 0.6, tool: 'shovel', sound: 'mud', roughness: 0.7 }),
  solid('peat', 'Peat', 'earth', 'peat', { hardness: 0.5, tool: 'shovel', sound: 'dirt', roughness: 1 }),
  solid('gravel', 'Gravel', 'earth', 'gravel', { hardness: 0.6, tool: 'shovel', sound: 'gravel', roughness: 0.95 }),
  grassy('podzol', 'Podzol', 'podzol_top', 'podzol_side'),
  grassy('snowy_grass', 'Snowy Grass', 'snow', 'snow_grass_side', { sound: 'snow' }),
  grassy('magic_grass', 'Magic Grass', 'magic_grass_top', 'magic_grass_side', { glow: true, light: 3 }),
  grassy('golden_grass', 'Golden Grass', 'golden_grass_top', 'golden_grass_side'),
  // stone
  solid('granite', 'Granite', 'stone', 'granite', { hardness: 1.8 }),
  solid('limestone', 'Limestone', 'stone', 'limestone', { hardness: 1.2, roughness: 0.9 }),
  solid('slate', 'Slate', 'stone', 'slate', { hardness: 1.8, roughness: 0.7 }),
  solid('basalt', 'Basalt', 'stone', 'basalt', { hardness: 2.2, roughness: 0.8 }),
  solid('mossy_stone', 'Mossy Stone', 'stone', 'mossy_stone', { hardness: 1.4 }),
  solid('mossy_cobblestone', 'Mossy Cobblestone', 'stone', 'mossy_cobblestone', { hardness: 1.8 }),
  solid('stone_bricks', 'Stone Bricks', 'stone', 'stone_bricks', { hardness: 2, roughness: 0.7 }),
  // sand
  solid('red_sand', 'Red Sand', 'sand', 'red_sand', { hardness: 0.5, tool: 'shovel', sound: 'sand', roughness: 0.95 }),
  solid('wet_sand', 'Wet Sand', 'sand', 'wet_sand', { hardness: 0.6, tool: 'shovel', sound: 'sand', roughness: 0.6 }),
  solid('sandstone', 'Sandstone', 'sand', { top: 'sandstone_top', bottom: 'sandstone_top', side: 'sandstone_side' }, { hardness: 1 }),
  solid('red_sandstone', 'Red Sandstone', 'sand', { top: 'red_sandstone_top', bottom: 'red_sandstone_top', side: 'red_sandstone_side' }, { hardness: 1 }),
  solid('terracotta', 'Terracotta', 'sand', 'terracotta', { hardness: 1.2, roughness: 0.8 }),
  // wood
  log('pine_log', 'Pine Log', 'pine_log_top', 'pine_log_side'),
  log('birch_log', 'Birch Log', 'birch_log_top', 'birch_log_side'),
  log('bamboo', 'Bamboo', 'bamboo_top', 'bamboo_side', { hardness: 1, roughness: 0.5 }),
  log('palm_log', 'Palm Log', 'palm_log_top', 'palm_log_side'),
  log('dead_log', 'Dead Log', 'dead_log_top', 'dead_log_side', { hardness: 1.5 }),
  log('magic_log', 'Magic Log', 'magic_log_top', 'magic_log_side', { glow: true, light: 3 }),
  log('golden_log', 'Golden Log', 'golden_log_top', 'golden_log_side'),
  solid('pine_planks', 'Pine Planks', 'wood', 'pine_planks', { hardness: 1.2, tool: 'axe', sound: 'wood', roughness: 0.8 }),
  solid('birch_planks', 'Birch Planks', 'wood', 'birch_planks', { hardness: 1.2, tool: 'axe', sound: 'wood', roughness: 0.8 }),
  // leaves
  leaf('pine_leaves', 'Pine Needles', 'pine_leaves'),
  leaf('birch_leaves', 'Birch Leaves', 'birch_leaves'),
  leaf('swamp_leaves', 'Swamp Leaves', 'swamp_leaves'),
  leaf('magic_leaves', 'Magic Leaves', 'magic_leaves', { glow: true, light: 3 }),
  leaf('golden_leaves', 'Golden Leaves', 'golden_leaves'),
  leaf('frozen_leaves', 'Frozen Leaves', 'frozen_leaves', { sound: 'snow' }),
  leaf('dark_leaves', 'Dark Leaves', 'dark_leaves'),
  // plants / fungi
  solid('moss', 'Moss Block', 'plants', 'moss', { hardness: 0.3, tool: 'hand', sound: 'grass', roughness: 1 }),
  solid('mushroom_block', 'Mushroom Block', 'plants', { top: 'mushroom_top', bottom: 'mushroom_side', side: 'mushroom_side' }, { hardness: 0.4, tool: 'axe', sound: 'grass', roughness: 0.9 }),
  // ice / snow
  solid('snow', 'Snow', 'ice', 'snow', { hardness: 0.3, tool: 'shovel', sound: 'snow', roughness: 0.95 }),
  solid('ice', 'Ice', 'ice', 'ice', { hardness: 0.6, sound: 'ice', roughness: 0.15 }),
  solid('frozen_stone', 'Frozen Stone', 'ice', 'frozen_stone', { hardness: 1.8, sound: 'ice', roughness: 0.5 }),
  solid('crystal_ice', 'Crystal Ice', 'ice', 'crystal_ice', { hardness: 1.2, sound: 'crystal', roughness: 0.1, glow: true, light: 6 }),
  // magic
  solid('magic_stone', 'Magic Stone', 'magic', 'magic_stone', { hardness: 2, glow: true, light: 3, roughness: 0.6 }),
  solid('glowing_crystal', 'Glowing Crystal', 'magic', 'glowing_crystal', { hardness: 1.5, sound: 'crystal', roughness: 0.1, glow: true, light: 12 }),
  solid('energy_block', 'Energy Block', 'magic', 'energy_block', { hardness: 3, sound: 'metal', roughness: 0.2, glow: true, light: 14 }),
  // volcanic
  solid('obsidian', 'Obsidian', 'volcanic', 'obsidian', { hardness: 12, sound: 'crystal', roughness: 0.05 }),
  solid('magma_rock', 'Magma Rock', 'volcanic', 'magma_rock', { hardness: 2.5, glow: true, light: 8, roughness: 0.7 }),
  solid('ash', 'Ash', 'volcanic', 'ash', { hardness: 0.4, tool: 'shovel', sound: 'sand', roughness: 1 }),
  solid('doom_rock', 'Doom Rock', 'volcanic', 'doom_rock', { hardness: 2.5, roughness: 0.8 }),
  // ores
  solid('coal_ore', 'Coal Ore', 'ore', 'coal_ore', { hardness: 3 }),
  solid('iron_ore', 'Iron Ore', 'ore', 'iron_ore', { hardness: 3.5 }),
  solid('gold_ore', 'Gold Ore', 'ore', 'gold_ore', { hardness: 3.5, sound: 'metal' }),
  solid('copper_ore', 'Copper Ore', 'ore', 'copper_ore', { hardness: 3, sound: 'metal' }),

  // ---- graphics phase C: vegetation blocks (appended; ids stay stable) ------------
  leaf('palm_leaves', 'Palm Fronds', 'palm_leaves'),
  solid('cactus', 'Cactus', 'plants', { top: 'cactus_top', bottom: 'cactus_top', side: 'cactus_side' }, { hardness: 0.4, tool: 'hand', sound: 'grass', roughness: 0.8 }),
]);

/** The ids that existed before the overhaul. A unit test pins this list. */
export const LEGACY_BLOCK_NAMES = Object.freeze([
  'air', 'grass', 'dirt', 'stone', 'sand', 'water', 'log', 'leaves', 'planks', 'cobblestone', 'brick', 'bedrock',
]);

export const TOOLS = Object.freeze(['hand', 'pickaxe', 'axe', 'shovel']);
export const SOUND_FAMILIES = Object.freeze([
  'none', 'grass', 'dirt', 'stone', 'sand', 'gravel', 'wood', 'leaves', 'snow', 'ice', 'crystal', 'metal', 'mud', 'liquid',
]);
export const CATEGORIES = Object.freeze(['earth', 'stone', 'sand', 'wood', 'plants', 'ice', 'magic', 'volcanic', 'ore']);
