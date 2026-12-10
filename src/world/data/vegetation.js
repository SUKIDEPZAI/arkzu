/**
 * Vegetation profiles (DATA). A biome points at one profile by id; the terrain
 * generator turns the profile into trees and ground decor. Only
 * `grassland` is used by the single biome shipped so far (Phase G adds the rest),
 * but every tree variant is referenced by at least one profile (a unit test
 * checks this) so no variant is dead code.
 *
 * entry: { v: variant id, w: weight, zone: 'land' | 'beach' | 'any',
 *          minGround?, maxGround? }   (ground = y of the surface block)
 */
export const VEGETATION_PROFILES = Object.freeze({
  grassland: {
    density: 0.0125, // chance per land column that a tree is rooted there
    beachDensity: 0.006,
    spacing: 4, // another candidate this close with a lower priority value wins
    trees: [
      { v: 'oak_round', w: 22, zone: 'land' },
      { v: 'oak_cluster', w: 14, zone: 'land' },
      { v: 'oak_tall', w: 9, zone: 'land' },
      { v: 'oak_big', w: 3, zone: 'land' },
      { v: 'oak_young', w: 10, zone: 'land' },
      { v: 'birch_slim', w: 9, zone: 'land' },
      { v: 'birch_double', w: 4, zone: 'land' },
      { v: 'pine_small', w: 5, zone: 'land', minGround: 28 },
      { v: 'pine_tall', w: 4, zone: 'land', minGround: 30 },
      { v: 'pine_fat', w: 2, zone: 'land', minGround: 30 },
      { v: 'dead_stump', w: 1.5, zone: 'land' },
      { v: 'palm_curved', w: 8, zone: 'beach' },
      { v: 'palm_tall', w: 4, zone: 'beach' },
    ],
    decor: {
      density: 0.03,
      entries: [
        { v: 'bush_round', w: 10 },
        { v: 'bush_low', w: 8 },
        { v: 'rock_small', w: 6 },
        { v: 'rock_pile', w: 2 },
        { v: 'fallen_log', w: 3 },
      ],
    },
  },
  mountain_woodland: {
    density: 0.02,
    beachDensity: 0,
    spacing: 3,
    trees: [
      { v: 'pine_small', w: 10, zone: 'land' },
      { v: 'pine_tall', w: 12, zone: 'land' },
      { v: 'pine_fat', w: 6, zone: 'land' },
      { v: 'birch_slim', w: 4, zone: 'land' },
      { v: 'dead_tree', w: 2, zone: 'land' },
    ],
    decor: { density: 0.03, entries: [{ v: 'rock_small', w: 8 }, { v: 'rock_pile', w: 5 }, { v: 'bush_low', w: 3 }] },
  },
  swamp: {
    density: 0.018,
    beachDensity: 0.012,
    spacing: 4,
    trees: [
      { v: 'swamp_willow', w: 10, zone: 'any' },
      { v: 'swamp_mangrove', w: 8, zone: 'any' },
      { v: 'dead_tree', w: 3, zone: 'land' },
    ],
    decor: { density: 0.04, entries: [{ v: 'bush_low', w: 6 }, { v: 'fallen_log', w: 4 }] },
  },
  desert: {
    density: 0.004,
    beachDensity: 0.003,
    spacing: 5,
    trees: [
      { v: 'cactus_single', w: 10, zone: 'any' },
      { v: 'cactus_branch', w: 8, zone: 'any' },
      { v: 'dead_tree', w: 3, zone: 'land' },
      { v: 'palm_tall', w: 2, zone: 'beach' },
    ],
    decor: { density: 0.015, entries: [{ v: 'rock_small', w: 6 }, { v: 'rock_pile', w: 2 }] },
  },
  magic_forest: {
    density: 0.02,
    beachDensity: 0.006,
    spacing: 3,
    trees: [
      { v: 'magic_twisted', w: 10, zone: 'land' },
      { v: 'magic_round', w: 12, zone: 'land' },
      { v: 'oak_tall', w: 2, zone: 'land' },
    ],
    decor: { density: 0.03, entries: [{ v: 'bush_round', w: 8 }, { v: 'fallen_log', w: 2 }] },
  },
  golden_realm: {
    density: 0.014,
    beachDensity: 0.004,
    spacing: 4,
    trees: [
      { v: 'golden_grand', w: 6, zone: 'land' },
      { v: 'golden_slim', w: 10, zone: 'land' },
      { v: 'birch_slim', w: 3, zone: 'land' },
    ],
    decor: { density: 0.02, entries: [{ v: 'bush_round', w: 6 }, { v: 'rock_small', w: 4 }] },
  },
  frozen_land: {
    density: 0.012,
    beachDensity: 0,
    spacing: 4,
    trees: [
      { v: 'frozen_pine', w: 14, zone: 'land' },
      { v: 'pine_small', w: 4, zone: 'land' },
      { v: 'dead_stump', w: 2, zone: 'land' },
    ],
    decor: { density: 0.015, entries: [{ v: 'rock_small', w: 6 }, { v: 'rock_pile', w: 2 }] },
  },
  dark_forest: {
    density: 0.03,
    beachDensity: 0.01,
    spacing: 3,
    trees: [
      { v: 'dark_oak', w: 12, zone: 'land' },
      { v: 'dark_spire', w: 10, zone: 'land' },
      { v: 'dead_tree', w: 4, zone: 'land' },
      { v: 'bamboo_clump', w: 3, zone: 'land' },
    ],
    decor: { density: 0.04, entries: [{ v: 'fallen_log', w: 5 }, { v: 'bush_low', w: 6 }, { v: 'rock_small', w: 3 }] },
  },
});

export const DEFAULT_VEGETATION_PROFILE = 'grassland';
