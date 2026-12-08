import { CHUNK_SIZE_X, CHUNK_SIZE_Z, CHUNK_HEIGHT } from '../core/Config.js';
import { AIR } from './Voxel.js';

export const SX = CHUNK_SIZE_X;
export const SZ = CHUNK_SIZE_Z;
export const SY = CHUNK_HEIGHT;
export const CHUNK_VOLUME = SX * SY * SZ;

/** Index of local voxel (x, y, z): layers of y, rows of z, columns of x. */
export const voxelIndex = (x, y, z) => (y * SZ + z) * SX + x;

export const chunkKey = (cx, cz) => `${cx},${cz}`;

/** World block coordinate -> chunk coordinate (correct for negatives). */
export const toChunkCoord = (w, size) => Math.floor(w / size);

/** Inverse of voxelIndex. */
export function indexToLocal(index) {
  const x = index % SX;
  const z = Math.floor(index / SX) % SZ;
  const y = Math.floor(index / (SX * SZ));
  return { x, y, z };
}

/**
 * A 16 x 64 x 16 column of voxels. Pure data - no rendering objects - so it can
 * be generated, saved and tested without WebGL.
 */
export class Chunk {
  constructor(cx, cz) {
    this.cx = cx;
    this.cz = cz;
    this.voxels = new Uint8Array(CHUNK_VOLUME);
    /** Highest y that may contain a non-air voxel; lets the mesher skip empty sky. */
    this.topY = 0;
    /** True once terrain generation finished. */
    this.generated = false;
  }

  get worldX() {
    return this.cx * SX;
  }

  get worldZ() {
    return this.cz * SZ;
  }

  get(x, y, z) {
    if (y < 0 || y >= SY || x < 0 || x >= SX || z < 0 || z >= SZ) return AIR;
    return this.voxels[voxelIndex(x, y, z)];
  }

  set(x, y, z, id) {
    if (y < 0 || y >= SY || x < 0 || x >= SX || z < 0 || z >= SZ) return false;
    this.voxels[voxelIndex(x, y, z)] = id;
    if (id !== AIR && y > this.topY) this.topY = y;
    return true;
  }

  /** Recompute topY from scratch (after bulk writes or loading). */
  recomputeTopY() {
    const v = this.voxels;
    for (let y = SY - 1; y >= 0; y--) {
      const base = y * SZ * SX;
      for (let i = 0; i < SZ * SX; i++) {
        if (v[base + i] !== AIR) {
          this.topY = y;
          return y;
        }
      }
    }
    this.topY = 0;
    return 0;
  }
}
