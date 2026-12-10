/**
 * Texture tile specifications (DATA). One entry per tile; `variants` > 1 paints
 * that many look-alike tiles that the mesher picks between by block position,
 * so large flat areas do not show a visible repeating pattern.
 *
 * `kind` + `cfg` are interpreted by TilePainter.js. Colour ramps run dark -> light.
 * Tile ORDER is the atlas order; append new tiles at the end to keep earlier
 * artwork where it is (block ids never depend on tile order).
 */
const t = (name, variants, kind, cfg) => Object.freeze({ name, variants, kind, cfg });

// Shared palettes -----------------------------------------------------------
const DIRT = [0x5b3a22, 0x6e4629, 0x80532f, 0x925f36, 0xa36d3e];
const GRASS = [0x3f8f2e, 0x4ea53a, 0x5bb843, 0x6cc84e, 0x82d95c];
const STONE = [0x6b6e75, 0x7a7d84, 0x898c93, 0x989ba2, 0xa8abb1];
const SAND = [0xd9c58a, 0xe4d198, 0xeedba5, 0xf4e4b4, 0xfaedc4];
const RED_SAND = [0xb5562f, 0xc2623a, 0xcf6f44, 0xdc7d4f, 0xe58b5c];
const OAK_BARK = [0x4a3018, 0x5a3b1e, 0x6b4726, 0x7c5430, 0x8d6338];
const OAK_WOOD = [0xa9783f, 0xb98a4d, 0xc99b5c, 0xd8ac6e];
const SNOW = [0xc9d8ea, 0xdce8f5, 0xeaf2fa, 0xf5f9fd, 0xffffff];

export const TILE_SPECS = Object.freeze([
  // --- original 12 blocks (artwork upgraded, ids unchanged) -------------------
  t('grass_top', 3, 'grassTop', { ramp: GRASS }),
  t('grass_side', 2, 'sideFringe', { base: DIRT, fringe: GRASS, depth: [3, 5] }),
  t('dirt', 3, 'noise', { ramp: DIRT, dark: [0x47301b, 6], light: [0xb08a62, 3] }),
  t('stone', 3, 'noise', { ramp: STONE, dark: [0x55585e, 8] }),
  t('sand', 2, 'noise', { ramp: SAND, gain: 1.8, dark: [0xc9b377, 5] }),
  t('water', 1, 'water', { ramp: [0x2a5fc0, 0x3470d2, 0x3f82e0, 0x4f93ea, 0x6aa8f2], sparkle: 0xcfe6ff }),
  t('log_top', 1, 'rings', { wood: OAK_WOOD, bark: [0x4f3419, 0x5d3e1f, 0x6c4a26] }),
  t('log_side', 2, 'bark', { ramp: OAK_BARK }),
  t('leaves', 2, 'leaves', { ramp: [0x2f7a2a, 0x3b8f33, 0x49a43c, 0x5bb948, 0x73cf58] }),
  t('planks', 2, 'planks', { ramp: [0xa97b45, 0xb98a52, 0xc89960, 0xd8a96f] }),
  t('cobblestone', 2, 'cobble', { ramp: [0x6a6d73, 0x7b7e85, 0x8c8f96, 0x9da0a7], mortar: [0x3d3f44, 0x4a4c52] }),
  t('brick', 1, 'bricks', { ramp: [0x9e3f2b, 0xb34a33, 0xc5573c, 0xd36546], mortar: [0xb8b2a0, 0xc9c3b1] }),
  t('bedrock', 2, 'bedrock', { ramp: [0x2b2b30, 0x35353b, 0x404046, 0x4b4b52] }),

  // --- earth -------------------------------------------------------------------
  t('mud', 2, 'noise', { ramp: [0x3e2c1d, 0x4b3623, 0x58402a, 0x664b31], light: [0x7a5c3c, 4], dark: [0x2e2015, 5] }),
  t('clay', 1, 'noise', { ramp: [0x8d8a96, 0x9b97a3, 0xa8a4b0, 0xb5b1bd], gain: 1.4 }),
  t('peat', 2, 'strata', { ramp: [0x2c2118, 0x372a1e, 0x433326, 0x503d2d], rows: 2, bandWeight: 0.5 }),
  t('gravel', 2, 'cobble', { ramp: [0x6f6c69, 0x84807c, 0x9a9691, 0xb0aca6, 0x5e5b59], cells: 5, mortarWidth: 0 }),
  t('podzol_top', 1, 'noise', { ramp: [0x4a3a20, 0x5a4626, 0x6a542c, 0x7b6434], dark: [0x2f3d1c, 8], light: [0x8c6f3c, 5] }),
  t('podzol_side', 1, 'sideFringe', { base: DIRT, fringe: [0x4a3a20, 0x5a4626, 0x6a542c, 0x7b6434], depth: [3, 5] }),
  t('snow_grass_side', 1, 'sideFringe', { base: DIRT, fringe: SNOW, depth: [4, 6], drip: 0.5 }),
  t('magic_grass_top', 1, 'grassTop', { ramp: [0x2f8f8a, 0x3aa59b, 0x4bbcab, 0x66d4bd, 0x8aebd0], sparks: [0xc8fff2, 3] }),
  t('magic_grass_side', 1, 'sideFringe', { base: DIRT, fringe: [0x2f8f8a, 0x3aa59b, 0x4bbcab, 0x66d4bd], depth: [3, 5], sparks: [0xc8fff2, 1] }),
  t('golden_grass_top', 1, 'grassTop', { ramp: [0xb8902a, 0xcba235, 0xdcb443, 0xeac655, 0xf6dc78] }),
  t('golden_grass_side', 1, 'sideFringe', { base: DIRT, fringe: [0xb8902a, 0xcba235, 0xdcb443, 0xeac655], depth: [3, 5] }),

  // --- stone family ------------------------------------------------------------
  t('granite', 2, 'noise', { ramp: [0x8a6a60, 0x9c7b6f, 0xad8b7e, 0xbe9c8e], dark: [0x5e463e, 9], light: [0xd8c2b6, 6] }),
  t('limestone', 2, 'noise', { ramp: [0xcfc6a8, 0xd9d1b6, 0xe2dbc3, 0xece6d1], gain: 1.5, dark: [0xb0a888, 6] }),
  t('slate', 2, 'strata', { ramp: [0x3f4752, 0x49525e, 0x545e6b, 0x606b79], rows: 4, bandWeight: 0.55, wobble: 0 }),
  t('basalt', 2, 'bark', { ramp: [0x26282d, 0x2f3238, 0x383c43, 0x444850] }),
  t('mossy_stone', 2, 'noise', { ramp: STONE, dark: [0x55585e, 6], moss: { ramp: [0x2f7a2a, 0x3b8f33, 0x49a43c], amount: 0.42 } }),
  t('mossy_cobblestone', 1, 'cobble', { ramp: [0x6a6d73, 0x7b7e85, 0x8c8f96, 0x9da0a7], mortar: [0x3d3f44, 0x4a4c52], moss: { ramp: [0x2f7a2a, 0x3b8f33, 0x49a43c], amount: 0.4 } }),
  t('stone_bricks', 1, 'bricks', { ramp: [0x80838a, 0x8f9299, 0x9ea1a8, 0xaeb1b7], mortar: [0x4a4c52, 0x55575d] }),

  // --- sand --------------------------------------------------------------------
  t('red_sand', 2, 'noise', { ramp: RED_SAND, gain: 1.8, dark: [0xa04a28, 5] }),
  t('wet_sand', 1, 'noise', { ramp: [0xa89560, 0xb5a16b, 0xc1ad76, 0xcdb981], gain: 1.6, dark: [0x8a784c, 6] }),
  t('sandstone_top', 1, 'noise', { ramp: [0xdcc88e, 0xe4d298, 0xecdba3, 0xf2e4ae], gain: 1.4 }),
  t('sandstone_side', 1, 'strata', { ramp: [0xcdb678, 0xd7c086, 0xe0cb94, 0xe9d6a3], rows: 2, bandWeight: 0.5 }),
  t('red_sandstone_top', 1, 'noise', { ramp: [0xb85a30, 0xc4663a, 0xd0723f, 0xdb7e48], gain: 1.4 }),
  t('red_sandstone_side', 1, 'strata', { ramp: [0xa44d28, 0xb25a30, 0xc06838, 0xce7640], rows: 2, bandWeight: 0.5 }),
  t('terracotta', 1, 'strata', { ramp: [0x8f4a35, 0xa65a40, 0xbd6c4b, 0xd3825a, 0xc9a07a], rows: 2, bandWeight: 0.85, wobble: 0 }),

  // --- wood --------------------------------------------------------------------
  t('pine_log_side', 1, 'bark', { ramp: [0x3a2a1c, 0x46341f, 0x543f27, 0x62492f] }),
  t('pine_log_top', 1, 'rings', { wood: [0x9b7a4a, 0xab8a56, 0xbb9a63, 0xcaaa72], bark: [0x3a2a1c, 0x46341f, 0x543f27] }),
  t('birch_log_side', 1, 'birchBark', { ramp: [0xcfcdc4, 0xdad8cf, 0xe6e4dc, 0xf1f0ea], dash: 0x2e2e2c }),
  t('birch_log_top', 1, 'rings', { wood: [0xd9c79a, 0xe4d3a8, 0xeedcb5, 0xf5e6c3], bark: [0xb8b6ad, 0xcfcdc4, 0xdad8cf] }),
  t('bamboo_side', 1, 'bamboo', { ramp: [0x3f7a2a, 0x4f9334, 0x62ab40, 0x7cc455, 0x99dc72] }),
  t('bamboo_top', 1, 'rings', { wood: [0xa8c96a, 0xb8d87a, 0xc8e58c, 0xd8f0a2], bark: [0x3f7a2a, 0x4f9334, 0x62ab40] }),
  t('palm_log_side', 1, 'strata', { ramp: [0x8a6a42, 0x9b7a4e, 0xac8a5a, 0xbd9b68], rows: 2, bandWeight: 0.8, wobble: 0 }),
  t('palm_log_top', 1, 'rings', { wood: OAK_WOOD, bark: [0x7a5c38, 0x8a6a42, 0x9b7a4e] }),
  t('dead_log_side', 1, 'bark', { ramp: [0x4a4642, 0x5a554f, 0x6b6660, 0x7d7871, 0x8e8982] }),
  t('dead_log_top', 1, 'rings', { wood: [0x8a8277, 0x9b9387, 0xaaa296, 0xbab2a6], bark: [0x4a4642, 0x5a554f, 0x6b6660] }),
  t('magic_log_side', 1, 'bark', { ramp: [0x3a2850, 0x48315f, 0x573b70, 0x684783], sparks: [0xe0b8ff, 3] }),
  t('magic_log_top', 1, 'rings', { wood: [0xb48ad8, 0xc49ae6, 0xd4acf0, 0xe2c0f8], bark: [0x3a2850, 0x48315f, 0x573b70], sparks: [0xf0d8ff, 2] }),
  t('golden_log_side', 1, 'bark', { ramp: [0x8a6414, 0x9d7519, 0xb2881f, 0xc89c28, 0xdcb232] }),
  t('golden_log_top', 1, 'rings', { wood: [0xe8c860, 0xf2d672, 0xf8e286, 0xfdeb9c], bark: [0x8a6414, 0x9d7519, 0xb2881f] }),
  t('pine_planks', 1, 'planks', { ramp: [0x8f6b3e, 0x9e784a, 0xad8656, 0xbc9564] }),
  t('birch_planks', 1, 'planks', { ramp: [0xcdb98a, 0xd8c596, 0xe2d0a3, 0xecdbb1] }),

  // --- leaves ------------------------------------------------------------------
  t('pine_leaves', 1, 'leaves', { ramp: [0x1f5a3a, 0x286c45, 0x328052, 0x3f9662, 0x55ad76], hole: 0.3 }),
  t('birch_leaves', 1, 'leaves', { ramp: [0x5d9a2e, 0x6fb03a, 0x84c648, 0x9bd95a, 0xb4e872] }),
  t('swamp_leaves', 1, 'leaves', { ramp: [0x2a4a22, 0x335a28, 0x3d6a2f, 0x497c37, 0x5a8f44], hole: 0.22 }),
  t('magic_leaves', 1, 'leaves', { ramp: [0x8a3c9e, 0xa046b6, 0xb858cc, 0xcd70df, 0xe290f0], sparks: [0xffe0ff, 3] }),
  t('golden_leaves', 1, 'leaves', { ramp: [0xc8962a, 0xdaa835, 0xeabb44, 0xf6cf58, 0xfde078] }),
  t('frozen_leaves', 1, 'leaves', { ramp: [0x7fa8c4, 0x93bbd4, 0xa9cde3, 0xc2dff0, 0xe0f2fb], hole: 0.3 }),
  t('dark_leaves', 1, 'leaves', { ramp: [0x14331c, 0x1a4024, 0x214e2c, 0x2a5e36, 0x356f41], hole: 0.2 }),

  // --- plants / fungi ----------------------------------------------------------
  t('moss', 2, 'moss', { ramp: [0x2c6a26, 0x39802f, 0x479838, 0x58ae44, 0x6cc457] }),
  t('mushroom_top', 1, 'mushroomTop', { ramp: [0x9e2d2d, 0xb53838, 0xc94545, 0xdb5656], spot: 0xf3ecdc }),
  t('mushroom_side', 1, 'mushroomSide', { ramp: [0xcfc4a8, 0xdbd0b4, 0xe6dcc2, 0xf0e8d0], cap: 0xb53838 }),

  // --- ice / snow --------------------------------------------------------------
  t('snow', 2, 'noise', { ramp: SNOW, gain: 1.4, light: [0xffffff, 6] }),
  t('ice', 2, 'ice', { ramp: [0x78b4e6, 0x8cc4f0, 0xa2d4f8, 0xbce4fc, 0xdaf3ff], light: [0xffffff, 3] }),
  t('frozen_stone', 1, 'noise', { ramp: [0x7d8fa3, 0x8c9fb3, 0x9cb0c4, 0xadc1d4], light: [0xeaf6ff, 8] }),
  t('crystal_ice', 1, 'crystal', { ramp: [0x2d6fb0, 0x3e86c8, 0x57a0de, 0x7ebcf0, 0xb4e0ff], glow: 0x8fd0ff, strength: 0.55 }),

  // --- magic -------------------------------------------------------------------
  t('magic_stone', 1, 'noise', { ramp: [0x4a3a78, 0x56458a, 0x63519d, 0x7160b0], gain: 1.8, sparks: [0xb9f0ff, 5] }),
  t('glowing_crystal', 1, 'crystal', { ramp: [0x5a2a9a, 0x7a3dc4, 0xa05af0, 0xc88aff, 0xf0c8ff], glow: 0xc07cff, strength: 0.95 }),
  t('energy_block', 1, 'energy', { ramp: [0x0f2a3a, 0x145066, 0x1f8ea8, 0x4ad8f0, 0xe6ffff], glow: 0x4adcff }),

  // --- volcanic ----------------------------------------------------------------
  t('obsidian', 1, 'obsidian', { ramp: [0x120a1e, 0x1b0f2c, 0x26163c, 0x3a2358, 0x7a5aa8] }),
  t('magma_rock', 2, 'magma', { rock: [0x2a1a18, 0x35221e, 0x412a24, 0x4e332b], lava: [0xc43a10, 0xe0560f, 0xf5780f, 0xffa020, 0xffd060] }),
  t('ash', 1, 'noise', { ramp: [0x4a4a4e, 0x58585d, 0x67676c, 0x77777c], dark: [0x2c2c30, 8], light: [0x9a9aa0, 5] }),
  t('doom_rock', 1, 'noise', { ramp: [0x2a1218, 0x351820, 0x421e28, 0x522632], dark: [0x160a0e, 8], light: [0x7a2a30, 4] }),

  // --- ores --------------------------------------------------------------------
  t('coal_ore', 1, 'ore', { base: STONE, ore: { dark: 0x0e0e10, mid: 0x1c1c20, light: 0x3a3a42 }, blobs: 6 }),
  t('iron_ore', 1, 'ore', { base: STONE, ore: { dark: 0x9a6a50, mid: 0xc98f6c, light: 0xe8b895 }, blobs: 5 }),
  t('gold_ore', 1, 'ore', { base: STONE, ore: { dark: 0xc89a14, mid: 0xf0c828, light: 0xfff07a }, blobs: 5 }),
  t('copper_ore', 1, 'ore', { base: STONE, ore: { dark: 0x3f8f6a, mid: 0xd0762c, light: 0xf0a460 }, blobs: 5 }),

  // --- vegetation additions (graphics phase C) ---------------------------------
  t('palm_leaves', 1, 'leaves', { ramp: [0x3f8a2a, 0x52a336, 0x68bb43, 0x82d457, 0xa2e873], hole: 0.34 }),
  t('cactus_side', 1, 'cactus', { ramp: [0x2f7a3a, 0x3a9146, 0x48a854, 0x5bc065], spine: 0xf2ecc4 }),
  t('cactus_top', 1, 'rings', { wood: [0x5bc065, 0x6fd079, 0x84e08d, 0x9cf0a2], bark: [0x2f7a3a, 0x3a9146, 0x48a854] }),
]);
