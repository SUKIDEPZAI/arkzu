import { SX, SZ, SY, voxelIndex } from '../Chunk.js';
import { AIR, WATER, BlockIds } from '../Voxel.js';
import { SEA_LEVEL } from '../../core/Config.js';
import { hash2D } from '../SeedGenerator.js';
import { plantTile } from './PlantAtlas.js';

/**
 * Decides where small plants (grass, flowers, ferns, mushrooms, reeds ...) grow.
 * A pure function of (seed, the chunk's voxels): the same chunk always scatters the
 * same plants, so they are stable across reloads. Plants are NOT stored in saves; when a
 * player digs the ground or builds over it, the chunk is re-scattered and the plants
 * follow the voxels.
 *
 * Output is a flat Float32Array, `STRIDE` floats per plant:
 *   x, y, z (world, base of the plant), tile, width, height, yaw, tint (0..1), rank (0..1)
 * `rank` is an independent uniform value: a graphics preset keeps plants with rank < density,
 * which thins the meadow without changing where the remaining plants stand.
 */
export const STRIDE = 9;

const T = (n) => plantTile(n);

/** What grows on which ground block. Weights are relative; `density` is the chance per column. */
const GROUND = {};
const grassMix = [
  [T('grass_short'), 38, 0.7, 0.55], [T('grass_tall'), 20, 0.85, 1.0], [T('grass_tuft'), 16, 0.95, 0.45],
  [T('fern'), 3, 0.95, 0.9],
  [T('flower_red'), 3, 0.7, 0.7], [T('flower_yellow'), 3.5, 0.7, 0.7], [T('flower_blue'), 2.5, 0.7, 0.7],
  [T('flower_white'), 3, 0.7, 0.7], [T('flower_pink'), 2.5, 0.7, 0.7],
];
GROUND[BlockIds.grass] = { density: 0.62, mix: grassMix };
GROUND[BlockIds.snowy_grass] = { density: 0.25, mix: [[T('snow_tuft'), 1, 0.8, 0.5]] };
GROUND[BlockIds.magic_grass] = { density: 0.5, mix: [[T('grass_short'), 4, 0.7, 0.55], [T('magic_flower'), 3, 0.8, 0.85], [T('fern'), 1, 0.95, 0.9]] };
GROUND[BlockIds.golden_grass] = { density: 0.55, mix: [[T('grass_dry'), 5, 0.8, 0.6], [T('grass_tall'), 2, 0.85, 1.0], [T('flower_yellow'), 1, 0.7, 0.7]] };
GROUND[BlockIds.podzol] = { density: 0.5, mix: [[T('fern'), 6, 0.95, 0.9], [T('mushroom_red'), 2, 0.6, 0.5], [T('mushroom_brown'), 3, 0.6, 0.5], [T('grass_short'), 2, 0.7, 0.55]] };
GROUND[BlockIds.moss] = { density: 0.45, mix: [[T('mushroom_brown'), 3, 0.6, 0.5], [T('fern'), 3, 0.95, 0.9], [T('mushroom_red'), 1, 0.6, 0.5]] };
GROUND[BlockIds.dirt] = { density: 0.04, mix: [[T('grass_dry'), 1, 0.7, 0.5]] };
GROUND[BlockIds.sand] = { density: 0, mix: [], reedDensity: 0.4 };
GROUND[BlockIds.red_sand] = { density: 0.008, mix: [[T('dead_bush'), 1, 0.8, 0.7]], reedDensity: 0 };

for (const g of Object.values(GROUND)) {
  g.total = g.mix.reduce((n, m) => n + m[1], 0);
}

// Blocks a plant can be hidden under without the column being "closed": canopy and wood.
const CANOPY = new Set(
  Object.keys(BlockIds)
    .filter((n) => n === 'leaves' || n.endsWith('_leaves') || n === 'log' || n.endsWith('_log') || n === 'bamboo' || n === 'cactus')
    .map((n) => BlockIds[n]),
);

const REED_TILE = T('reed');

const unit = (h, shift) => ((h >>> shift) & 0xff) / 256;

/**
 * @param {import('../Chunk.js').Chunk} chunk
 * @param {number} seed world seed
 * @param {(x:number,y:number,z:number)=>number} getVoxel world voxel lookup (used for water next to sand)
 * @returns {Float32Array}
 */
export function scatterPlants(chunk, seed, getVoxel) {
  const out = [];
  const voxels = chunk.voxels;
  const ox = chunk.cx * SX;
  const oz = chunk.cz * SZ;
  const top = Math.min(SY - 2, chunk.topY);

  for (let z = 0; z < SZ; z++) {
    for (let x = 0; x < SX; x++) {
      // Find the first ground-like block from the top, looking through canopy.
      let gy = -1;
      let ground = null;
      for (let y = top; y >= 1; y--) {
        const id = voxels[voxelIndex(x, y, z)];
        if (id === AIR || CANOPY.has(id)) continue;
        const g = GROUND[id];
        if (g && voxels[voxelIndex(x, y + 1, z)] === AIR) {
          gy = y;
          ground = g;
        }
        break; // solid, liquid or unplantable: the column ends here
      }
      if (!ground) continue;

      const wx = ox + x;
      const wz = oz + z;
      const h1 = hash2D(seed ^ 0x9145, wx, wz);
      const h2 = hash2D(seed ^ 0x2f1b, wx, wz);

      let tile;
      let wScale;
      let hScale;
      let chance;
      if (ground.reedDensity && gy >= SEA_LEVEL && gy <= SEA_LEVEL + 1) {
        let nearWater = false;
        for (let dz = -2; dz <= 2 && !nearWater; dz++) {
          for (let dx = -2; dx <= 2; dx++) {
            if (getVoxel(wx + dx, SEA_LEVEL, wz + dz) === WATER) {
              nearWater = true;
              break;
            }
          }
        }
        if (!nearWater) continue;
        tile = REED_TILE;
        wScale = 0.9;
        hScale = 1.55 + unit(h2, 8) * 0.7;
        chance = ground.reedDensity;
      } else {
        if (!ground.mix.length) continue;
        let r = unit(h2, 0) * ground.total * (256 / 255);
        let pick = ground.mix[ground.mix.length - 1];
        for (const m of ground.mix) {
          if (r < m[1]) {
            pick = m;
            break;
          }
          r -= m[1];
        }
        [tile, , wScale, hScale] = pick;
        hScale *= 0.8 + unit(h2, 8) * 0.45;
        chance = ground.density;
      }
      if (unit(h1, 0) + (((h1 >>> 8) & 0xff) / 65536) >= chance) continue;

      const jitterX = (unit(h1, 16) - 0.5) * 0.7;
      const jitterZ = (unit(h1, 24) - 0.5) * 0.7;
      out.push(
        wx + 0.5 + jitterX,
        gy + 1,
        wz + 0.5 + jitterZ,
        tile,
        wScale * (0.85 + unit(h2, 16) * 0.3),
        hScale,
        unit(h2, 24) * Math.PI,
        unit((h1 ^ Math.imul(h2, 0x9e3779b1)) >>> 0, 12),
        ((h1 ^ (h2 >>> 3)) & 0xffff) / 65536,
      );
    }
  }
  return new Float32Array(out);
}
