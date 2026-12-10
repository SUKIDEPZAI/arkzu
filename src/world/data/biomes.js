/**
 * Biome definitions are DATA. Phase 1 ships a single biome so the terrain
 * generator is already driven by a biome record; Phase 9 adds the other nine
 * (Grassland, Mountain Woodland, Swamp, Desert, Magic Forest, Golden Realm,
 * Frozen Land, Dark Forest, Doom Lands) by adding entries here, plus the
 * per-biome vegetation/resources/creatures/weather/audio fields.
 *
 * Block fields reference block names from Voxel.js.
 */
export const BIOMES = Object.freeze({
  novice_grassland: Object.freeze({
    id: 'novice_grassland',
    name: 'Novice Grassland',
    difficulty: 1,
    terrain: Object.freeze({
      baseHeight: 22,
      continentalAmplitude: 9,
      hillAmplitude: 5,
      mountainThreshold: 0.15,
      mountainAmplitude: 45,
      maxHeight: 54,
      beachBand: 1, // blocks above sea level that still count as beach
      stoneLine: 46, // above this the surface is bare stone
    }),
    surface: Object.freeze({
      top: 'grass',
      filler: 'dirt',
      fillerDepth: 3,
      beach: 'sand',
      high: 'stone',
    }),
    vegetation: Object.freeze({
      profile: 'grassland', // Phase C: see data/vegetation.js
      treeDensity: 0.016, // chance per grass column
      treeMinHeight: 4,
      treeMaxHeight: 6,
      treeMaxGroundHeight: 44,
    }),
  }),
});

export const DEFAULT_BIOME_ID = 'novice_grassland';
