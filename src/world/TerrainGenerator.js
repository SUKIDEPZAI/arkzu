import { SEA_LEVEL, GEN_VERSION_CURRENT, GEN_VERSION_LEGACY } from '../core/Config.js';
import { SX, SY, SZ, voxelIndex } from './Chunk.js';
import { createNoise2D, fbm2D } from './Noise.js';
import { hash2D, hash2DFloat } from './SeedGenerator.js';
import { BiomeManager } from './BiomeManager.js';
import { AIR, WATER, BEDROCK, BlockIds } from './Voxel.js';
import { VEGETATION_PROFILES, DEFAULT_VEGETATION_PROFILE } from './data/vegetation.js';
import { MAX_TREE_RADIUS, buildTree, buildDecor, treeVariantIndex, decorVariantIndex } from './vegetation/TreeGenerator.js';

/** genVersion 2: trees reach MAX_TREE_RADIUS; one extra ring is needed for the slope test at the rim. */
const TREE_MARGIN_V2 = MAX_TREE_RADIUS;
const SCAN_MARGIN_V2 = MAX_TREE_RADIUS + 1;

const LEAF_IDS = new Set(Object.keys(BlockIds).filter((n) => n === 'leaves' || n.endsWith('_leaves')).map((n) => BlockIds[n]));

/** Profiles with their variant ids resolved to indices once. */
const PROFILES = Object.fromEntries(
  Object.entries(VEGETATION_PROFILES).map(([id, p]) => {
    const trees = p.trees.map((e) => ({ ...e, index: treeVariantIndex(e.v) }));
    const decor = { density: p.decor.density, entries: p.decor.entries.map((e) => ({ ...e, index: decorVariantIndex(e.v) })) };
    return [id, { ...p, trees, decor, maxDensity: Math.max(p.density, p.beachDensity), totalW: 0 }];
  }),
);

const TREE_MARGIN = 2; // legacy (genVersion 1) canopy radius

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
  constructor(seed, biomes = new BiomeManager(seed), { genVersion = GEN_VERSION_CURRENT } = {}) {
    this.seed = seed >>> 0;
    this.genVersion = genVersion === GEN_VERSION_LEGACY ? GEN_VERSION_LEGACY : GEN_VERSION_CURRENT;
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
    if (this.genVersion >= GEN_VERSION_CURRENT) {
      const root = this._treeRoot(wx, wz, (x, z) => (x === wx && z === wz ? groundHeight : this.getHeight(x, z)));
      return root ? buildTree(root.index, root.seed).height : 0;
    }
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
    const v2 = this.genVersion >= GEN_VERSION_CURRENT;
    const M = v2 ? SCAN_MARGIN_V2 : TREE_MARGIN;
    const REGION_W = SX + M * 2;
    const REGION_D = SZ + M * 2;
    const heights = new Int16Array(REGION_W * REGION_D);
    for (let rz = 0; rz < REGION_D; rz++) {
      for (let rx = 0; rx < REGION_W; rx++) {
        heights[rz * REGION_W + rx] = this.getHeight(ox + rx - M, oz + rz - M);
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
        const h = heights[(z + M) * REGION_W + (x + M)];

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

    if (v2) this._stampVegetation(chunk, heights, M, REGION_W, REGION_D);
    else {
      // Legacy trees (genVersion 1): one fixed shape, kept so old worlds do not change.
      for (let rz = 0; rz < REGION_D; rz++) {
        for (let rx = 0; rx < REGION_W; rx++) {
          const wx = ox + rx - M;
          const wz = oz + rz - M;
          const ground = heights[rz * REGION_W + rx];
          const trunk = this.getTreeHeight(wx, wz, ground);
          if (trunk > 0) this._stampTree(chunk, wx, ground, wz, trunk);
        }
      }
    }

    chunk.recomputeTopY();
    chunk.generated = true;
    return chunk;
  }

  // ------------------------------------------------- genVersion 2 vegetation

  _profileAt(wx, wz) {
    const biome = this.biomes.getBiomeAt(wx, wz);
    return { biome, profile: PROFILES[biome.vegetation.profile] ?? PROFILES[DEFAULT_VEGETATION_PROFILE] };
  }

  /**
   * Decides whether a tree is rooted at this column. A pure function of
   * (seed, wx, wz) and terrain heights, so every chunk reaching this column
   * agrees. `hOf(x, z)` returns the ground height.
   * @returns {{index:number, seed:number, ground:number} | null}
   */
  _treeRoot(wx, wz, hOf) {
    const { biome, profile } = this._profileAt(wx, wz);
    const p = hash2DFloat(this.seed ^ 0x7ee5, wx, wz);
    if (p >= profile.maxDensity) return null; // cheap early-out: almost every column ends here
    const terrain = biome.terrain;
    const ground = hOf(wx, wz);
    if (ground <= SEA_LEVEL) return null;
    if (ground > biome.vegetation.treeMaxGroundHeight || ground > terrain.stoneLine) return null;
    const beach = ground <= SEA_LEVEL + terrain.beachBand + 1;
    if (p >= (beach ? profile.beachDensity : profile.density)) return null;
    if (Math.abs(hOf(wx + 1, wz) - ground) > 2 || Math.abs(hOf(wx - 1, wz) - ground) > 2) return null;
    if (Math.abs(hOf(wx, wz + 1) - ground) > 2 || Math.abs(hOf(wx, wz - 1) - ground) > 2) return null;

    // Spacing: the candidate with the lowest priority value in its neighbourhood wins.
    const sp = profile.spacing;
    for (let dz = -sp; dz <= sp; dz++) {
      for (let dx = -sp; dx <= sp; dx++) {
        if ((dx === 0 && dz === 0) || dx * dx + dz * dz > sp * sp) continue;
        const q = hash2DFloat(this.seed ^ 0x7ee5, wx + dx, wz + dz);
        if (q < p && q < profile.maxDensity) return null;
      }
    }

    let total = 0;
    const eligible = [];
    for (const e of profile.trees) {
      if (e.zone !== 'any' && e.zone !== (beach ? 'beach' : 'land')) continue;
      if (e.minGround !== undefined && ground < e.minGround) continue;
      if (e.maxGround !== undefined && ground > e.maxGround) continue;
      eligible.push(e);
      total += e.w;
    }
    if (!eligible.length) return null;
    let r = hash2DFloat(this.seed ^ 0xabc1, wx, wz) * total;
    let pick = eligible[eligible.length - 1];
    for (const e of eligible) {
      if (r < e.w) {
        pick = e;
        break;
      }
      r -= e.w;
    }
    return { index: pick.index, seed: hash2D(this.seed ^ 0x51ed, wx, wz), ground };
  }

  /** Small ground props (bushes, rocks, fallen logs) rooted at this column, or null. */
  _decorRoot(wx, wz, hOf) {
    const { biome, profile } = this._profileAt(wx, wz);
    if (hash2DFloat(this.seed ^ 0xdec0, wx, wz) >= profile.decor.density) return null;
    const terrain = biome.terrain;
    const ground = hOf(wx, wz);
    if (ground <= SEA_LEVEL + terrain.beachBand || ground > terrain.stoneLine) return null;
    if (Math.abs(hOf(wx + 1, wz) - ground) > 2 || Math.abs(hOf(wx - 1, wz) - ground) > 2) return null;
    if (Math.abs(hOf(wx, wz + 1) - ground) > 2 || Math.abs(hOf(wx, wz - 1) - ground) > 2) return null;
    const entries = profile.decor.entries;
    let total = 0;
    for (const e of entries) total += e.w;
    let r = hash2DFloat(this.seed ^ 0xdec1, wx, wz) * total;
    let pick = entries[entries.length - 1];
    for (const e of entries) {
      if (r < e.w) {
        pick = e;
        break;
      }
      r -= e.w;
    }
    return { index: pick.index, seed: hash2D(this.seed ^ 0xdec2, wx, wz), ground };
  }

  /** Writes a variant's voxels into the chunk. Trees: logs may replace leaves. Decor: air only. */
  _stampVoxels(chunk, wx, ground, wz, voxelsList, decor) {
    const ox = chunk.cx * SX;
    const oz = chunk.cz * SZ;
    const voxels = chunk.voxels;
    for (let i = 0; i < voxelsList.length; i += 5) {
      const lx = wx + voxelsList[i] - ox;
      const y = ground + voxelsList[i + 1];
      const lz = wz + voxelsList[i + 2] - oz;
      if (lx < 0 || lx >= SX || lz < 0 || lz >= SZ || y < 1 || y >= SY) continue;
      const idx = voxelIndex(lx, y, lz);
      const cur = voxels[idx];
      if (cur === AIR || (!decor && voxelsList[i + 4] === 1 && LEAF_IDS.has(cur))) voxels[idx] = voxelsList[i + 3];
    }
  }

  _stampVegetation(chunk, heights, M, W, D) {
    const ox = chunk.cx * SX;
    const oz = chunk.cz * SZ;
    const hOf = (x, z) => {
      const rx = x - ox + M;
      const rz = z - oz + M;
      return rx >= 0 && rx < W && rz >= 0 && rz < D ? heights[rz * W + rx] : this.getHeight(x, z);
    };
    const trees = [];
    for (let rz = 1; rz < D - 1; rz++) {
      for (let rx = 1; rx < W - 1; rx++) {
        const wx = ox + rx - M;
        const wz = oz + rz - M;
        const root = this._treeRoot(wx, wz, hOf);
        if (!root) continue;
        const built = buildTree(root.index, root.seed);
        if (root.ground + built.height >= SY - 1) continue; // would be cut off by the world ceiling
        trees.push({ wx, wz, ground: root.ground, built });
      }
    }
    for (const t of trees) this._stampVoxels(chunk, t.wx, t.ground, t.wz, t.built.voxels, false);

    // Ground decor only needs a small margin (its radius is <= 3).
    const dm = M - 4;
    for (let rz = dm; rz < D - dm; rz++) {
      for (let rx = dm; rx < W - dm; rx++) {
        const wx = ox + rx - M;
        const wz = oz + rz - M;
        const root = this._decorRoot(wx, wz, hOf);
        if (!root) continue;
        this._stampVoxels(chunk, wx, root.ground, wz, buildDecor(root.index, root.seed).voxels, true);
      }
    }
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
