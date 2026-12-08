import { BIOMES, DEFAULT_BIOME_ID } from './data/biomes.js';

/**
 * Resolves which biome applies at a world column. Phase 1 has a single biome;
 * the interface (world x/z in, biome record out) is what later climate-noise
 * based biome selection will implement without touching the terrain generator.
 */
export class BiomeManager {
  constructor(seed, biomes = BIOMES) {
    this.seed = seed;
    this.biomes = biomes;
  }

  /** @returns {typeof BIOMES[keyof typeof BIOMES]} */
  getBiomeAt(_wx, _wz) {
    return this.biomes[DEFAULT_BIOME_ID];
  }

  getById(id) {
    return this.biomes[id] ?? null;
  }
}
