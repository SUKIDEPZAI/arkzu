import { SEA_LEVEL } from '../core/Config.js';
import { SX, SY, SZ, voxelIndex } from './Chunk.js';
import { createNoise2D, fbm2D } from './Noise.js';
import { hash2DFloat } from './SeedGenerator.js';
import { BiomeManager } from './BiomeManager.js';
import { AIR, WATER, BEDROCK, BlockIds } from './Voxel.js';

const TREE_MARGIN = 2; // canopy radius: a tree rooted this far outside a chunk can still reach into it
const REGION_W = SX + TREE_MARGIN * 2;
const REGION_D = SZ + TREE_MARGIN * 2;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * Procedural terrain: a heightmap from layered noise, sand beaches, a water
 * table at SEA_LEVEL, and trees. Every function is a pure function of
 * (seed, world coordinates), so chunks generate independently and neighbouring
 * chunks always agree (including trees that straddle a chunk border).
 */
export class TerrainGenerator {
  /**
   * @param {number} seed uint32
   * @param {BiomeManager} [biomes]
   */
  constructor(seed, biomes = new BiomeManager(seed)) {
    this.seed = seed >>> 0;
    this.biomes = biomes;
    this._continental = createNoise2D(this.seed ^ 0x1a2b3c4d);
    this._hills = createNoise2D(this.seed ^ 0x5e6f7a8b);
    this._mountains = createNoise2D(this.seed ^ 0x9c0d1e2f);
  }

  /** Y of the highest solid terrain block at a world column. */
  getHeight(wx, wz) {
    const t = this.biomes.getBiomeAt(wx, wz).terrain;
    const c = fbm2D(this._continental, wx * 0.0045, wz * 0.0045, 3);
    const h = fbm2D(this._hills, wx * 0.025, wz * 0.025, 4);
    const m = fbm2D(this._mountains, wx * 0.009 + 311.7, wz * 0.009 - 127.3, 2);
    let height = t.baseHeight + c * t.continentalAmplitude + h * t.hillAmplitude;
    height += Math.max(0, m - t.mountainThreshold) * t.mountainAmplitude;
    return clamp(Math.round(height), 2, t.maxHeight);
  }

  /**
   * Trunk height (in blocks) of a tree rooted at this column, or 0 if none.
   * @param {number} groundHeight result of getHeight(wx, wz)
   */
  getTreeHeight(wx, wz, groundHeight) {
    const biome = this.biomes.getBiomeAt(wx, wz);
    const veg = biome.vegetation;
    const terrain = biome.terrain;
    if (groundHeight <= SEA_LEVEL + terrain.beachBand) return 0;
    if (groundHeight > veg.treeMaxGroundHeight || groundHeight > terrain.stoneLine) return 0;
    if (hash2DFloat(this.seed ^ 0x7ee5, wx, wz) >= veg.treeDensity) return 0;
    const span = veg.treeMaxHeight - veg.treeMinHeight + 1;
    return veg.treeMinHeight + Math.floor(hash2DFloat(this.seed ^ 0xabc1, wx, wz) * span);
  }

  /** Fills `chunk.voxels` and marks it generated. */
  generateChunk(chunk) {
    const voxels = chunk.voxels;
    voxels.fill(AIR);
    const ox = chunk.cx * SX;
    const oz = chunk.cz * SZ;

    // Heights for the chunk plus a margin so border trees can be stamped.
    const heights = new Int16Array(REGION_W * REGION_D);
    for (let rz = 0; rz < REGION_D; rz++) {
      for (let rx = 0; rx < REGION_W; rx++) {
        heights[rz * REGION_W + rx] = this.getHeight(ox + rx - TREE_MARGIN, oz + rz - TREE_MARGIN);
      }
    }

    // Terrain columns.
    for (let z = 0; z < SZ; z++) {
      for (let x = 0; x < SX; x++) {
        const wx = ox + x;
        const wz = oz + z;
        const biome = this.biomes.getBiomeAt(wx, wz);
        const surface = biome.surface;
        const terrain = biome.terrain;
        const h = heights[(z + TREE_MARGIN) * REGION_W + (x + TREE_MARGIN)];

        let topId;
        let fillerId;
        if (h <= SEA_LEVEL + terrain.beachBand) {
          topId = BlockIds[surface.beach];
          fillerId = BlockIds[surface.beach];
        } else if (h > terrain.stoneLine) {
          topId = BlockIds[surface.high];
          fillerId = BlockIds[surface.high];
        } else {
          topId = BlockIds[surface.top];
          fillerId = BlockIds[surface.filler];
        }
        const stoneId = BlockIds.stone;

        voxels[voxelIndex(x, 0, z)] = BEDROCK;
        for (let y = 1; y <= h; y++) {
          const depth = h - y;
          let id = stoneId;
          if (depth === 0) id = topId;
          else if (depth <= surface.fillerDepth) id = fillerId;
          voxels[voxelIndex(x, y, z)] = id;
        }
        for (let y = h + 1; y <= SEA_LEVEL; y++) voxels[voxelIndex(x, y, z)] = WATER;
      }
    }

    // Trees (including ones rooted in neighbouring chunks).
    for (let rz = 0; rz < REGION_D; rz++) {
      for (let rx = 0; rx < REGION_W; rx++) {
        const wx = ox + rx - TREE_MARGIN;
        const wz = oz + rz - TREE_MARGIN;
        const ground = heights[rz * REGION_W + rx];
        const trunk = this.getTreeHeight(wx, wz, ground);
        if (trunk > 0) this._stampTree(chunk, wx, ground, wz, trunk);
      }
    }

    chunk.recomputeTopY();
    chunk.generated = true;
    return chunk;
  }

  _stampTree(chunk, wx, groundY, wz, trunk) {
    const ox = chunk.cx * SX;
    const oz = chunk.cz * SZ;
    const logId = BlockIds.log;
    const leafId = BlockIds.leaves;
    const voxels = chunk.voxels;

    const put = (x, y, z, id, overwriteLeaves) => {
      const lx = x - ox;
      const lz = z - oz;
      if (lx < 0 || lx >= SX || lz < 0 || lz >= SZ || y < 1 || y >= SY) return;
      const i = voxelIndex(lx, y, lz);
      const cur = voxels[i];
      if (cur === AIR || (overwriteLeaves && cur === leafId)) voxels[i] = id;
    };

    const top = groundY + trunk;
    for (let dy = -2; dy <= 1; dy++) {
      const r = dy <= -1 ? 2 : 1;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const corner = Math.abs(dx) === r && Math.abs(dz) === r;
          if (corner && (r === 2 || dy === 1)) continue;
          if (dx === 0 && dz === 0 && dy <= 0) continue; // trunk space
          put(wx + dx, top + dy, wz + dz, leafId, false);
        }
      }
    }
    for (let y = groundY + 1; y <= top; y++) put(wx, y, wz, logId, true);
  }

  /**
   * Finds a safe dry-land column for a new player: above water, not too high,
   * and with no tree canopy overhead. Searches outward from the origin.
   * @returns {{x:number, y:number, z:number}} feet position
   */
  findSpawn() {
    const clear = (wx, wz) => {
      for (let dz = -3; dz <= 3; dz++) {
        for (let dx = -3; dx <= 3; dx++) {
          const g = this.getHeight(wx + dx, wz + dz);
          if (this.getTreeHeight(wx + dx, wz + dz, g) > 0) return false;
          if (g <= SEA_LEVEL + 1) return false; // keep spawn away from the shoreline
        }
      }
      return true;
    };
    for (let ring = 0; ring <= 96; ring++) {
      const r = ring * 2;
      for (let a = -r; a <= r; a += 2) {
        const candidates = r === 0 ? [[0, 0]] : [[a, -r], [a, r], [-r, a], [r, a]];
        for (const [wx, wz] of candidates) {
          const h = this.getHeight(wx, wz);
          if (h <= SEA_LEVEL + 1 || h > 40) continue;
          if (clear(wx, wz)) return { x: wx + 0.5, y: h + 1, z: wz + 0.5 };
        }
      }
    }
    const h = Math.max(this.getHeight(0, 0), SEA_LEVEL + 1);
    return { x: 0.5, y: h + 1, z: 0.5 };
  }
}
