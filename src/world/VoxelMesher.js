import { SX, SY, SZ, voxelIndex } from './Chunk.js';
import {
  AIR,
  BEDROCK,
  OPAQUE,
  GROUP,
  CULL_SAME,
  BLOCKS,
  GROUP_LIQUID,
  TILE_NAMES,
  TILE_TOP,
  TILE_BOTTOM,
  TILE_SIDE,
  VAR_TOP,
  VAR_BOTTOM,
  VAR_SIDE,
  tileUV,
} from './Voxel.js';

/**
 * Converts a chunk's voxel data into renderable geometry.
 *
 * Technique: hidden-face culling (a face is only emitted when the neighbouring
 * voxel does not occlude it), one merged buffer per chunk and render group (so
 * a chunk costs at most two draw calls), and per-vertex ambient occlusion.
 * Greedy quad merging is intentionally NOT used yet: it conflicts with the
 * per-vertex AO and the texture atlas, and is scheduled for the optimisation
 * phase (see docs/ARCHITECTURE.md).
 *
 * This module is pure (typed arrays in, typed arrays out) so it is unit-tested
 * in Node and can later be moved into a Web Worker unchanged.
 */

/** Face table. Corners wind counter-clockwise when seen from outside. */
const FACES = [
  { dir: [1, 0, 0], kind: 'side', corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { dir: [-1, 0, 0], kind: 'side', corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { dir: [0, 1, 0], kind: 'top', corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { dir: [0, -1, 0], kind: 'bottom', corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { dir: [0, 0, 1], kind: 'side', corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { dir: [0, 0, -1], kind: 'side', corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

const CORNER_UV = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

/** Brightness for ambient-occlusion levels 0 (fully pinched) .. 3 (open). */
const AO_CURVE = [0.5, 0.68, 0.84, 1.0];

/**
 * For every face and corner, the three voxel offsets (relative to the block)
 * that decide ambient occlusion: two edge neighbours and the diagonal one,
 * all in the layer just outside the face.
 */
const AO_OFFSETS = FACES.map((face) => {
  const axes = [0, 1, 2].filter((a) => face.dir[a] === 0); // tangent axes
  return face.corners.map((c) => {
    const s1 = [face.dir[0], face.dir[1], face.dir[2]];
    const s2 = [face.dir[0], face.dir[1], face.dir[2]];
    const co = [face.dir[0], face.dir[1], face.dir[2]];
    const sa = c[axes[0]] === 1 ? 1 : -1;
    const sb = c[axes[1]] === 1 ? 1 : -1;
    s1[axes[0]] += sa;
    s2[axes[1]] += sb;
    co[axes[0]] += sa;
    co[axes[1]] += sb;
    return [s1, s2, co];
  });
});

/** UV rectangle of every atlas slot, computed once. */
const UV_TABLE = TILE_NAMES.map((_, i) => tileUV(i));

/** 1 for blocks that have artwork (everything except air). */
const HAS_TILES = new Uint8Array(256);
for (const b of BLOCKS) HAS_TILES[b.id] = b.tiles ? 1 : 0;

/**
 * Deterministic per-face hash of world coordinates. It picks which look-alike
 * tile variant a face uses, so a field of stone is not one repeating stamp, and
 * the choice never changes when a chunk is re-meshed or reloaded.
 */
export function variantHash(x, y, z, face) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1597334677) ^ Math.imul(face + 1, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

function createBuffers() {
  return { positions: [], normals: [], uvs: [], colors: [], indices: [], vertexCount: 0 };
}

function finalize(buf) {
  if (buf.vertexCount === 0) return null;
  const IndexArray = buf.vertexCount > 65535 ? Uint32Array : Uint16Array;
  return {
    positions: new Float32Array(buf.positions),
    normals: new Float32Array(buf.normals),
    uvs: new Float32Array(buf.uvs),
    colors: new Float32Array(buf.colors),
    indices: IndexArray.from(buf.indices),
    vertexCount: buf.vertexCount,
    indexCount: buf.indices.length,
  };
}

/**
 * Builds a voxel sampler addressed in chunk-local coordinates that may spill
 * into the 8 neighbouring chunks.
 */
function makeSampler(chunk, getNeighborChunk) {
  const nb = new Array(9).fill(null);
  nb[4] = chunk;
  if (getNeighborChunk) {
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        nb[(dz + 1) * 3 + (dx + 1)] = getNeighborChunk(chunk.cx + dx, chunk.cz + dz) ?? null;
      }
    }
  }
  return function sample(x, y, z) {
    if (y < 0) return BEDROCK; // the world floor hides bottom faces
    if (y >= SY) return AIR;
    const dx = x < 0 ? -1 : x >= SX ? 1 : 0;
    const dz = z < 0 ? -1 : z >= SZ ? 1 : 0;
    const c = nb[(dz + 1) * 3 + (dx + 1)];
    if (!c) return AIR;
    return c.voxels[voxelIndex(x - dx * SX, y, z - dz * SZ)];
  };
}

function faceVisible(id, neighborId) {
  if (neighborId === AIR) return true;
  if (OPAQUE[neighborId]) return false;
  if (neighborId === id && CULL_SAME[id]) return false;
  return true;
}

/**
 * @param {import('./Chunk.js').Chunk} chunk
 * @param {(cx:number, cz:number) => (import('./Chunk.js').Chunk|null)} [getNeighborChunk]
 * @returns {{opaque: object|null, liquid: object|null, minY: number, maxY: number, faceCount: number}}
 */
export function buildChunkMesh(chunk, getNeighborChunk) {
  const sample = makeSampler(chunk, getNeighborChunk);
  const solidBuf = createBuffers();
  const liquidBuf = createBuffers();
  const voxels = chunk.voxels;
  const top = Math.min(SY - 1, chunk.topY);
  const worldX = chunk.cx * SX;
  const worldZ = chunk.cz * SZ;

  let minY = SY;
  let maxY = 0;
  let faceCount = 0;

  for (let y = 0; y <= top; y++) {
    for (let z = 0; z < SZ; z++) {
      for (let x = 0; x < SX; x++) {
        const id = voxels[voxelIndex(x, y, z)];
        if (id === AIR) continue;
        const isLiquid = GROUP[id] === GROUP_LIQUID;
        const buf = isLiquid ? liquidBuf : solidBuf;
        if (!HAS_TILES[id]) continue;

        for (let f = 0; f < 6; f++) {
          const face = FACES[f];
          const d = face.dir;
          if (!faceVisible(id, sample(x + d[0], y + d[1], z + d[2]))) continue;

          // Ambient occlusion per corner (skipped for liquids).
          let ao0 = 3;
          let ao1 = 3;
          let ao2 = 3;
          let ao3 = 3;
          const shade = [1, 1, 1, 1];
          if (!isLiquid) {
            const offs = AO_OFFSETS[f];
            const ao = [0, 0, 0, 0];
            for (let k = 0; k < 4; k++) {
              const o = offs[k];
              const s1 = OPAQUE[sample(x + o[0][0], y + o[0][1], z + o[0][2])];
              const s2 = OPAQUE[sample(x + o[1][0], y + o[1][1], z + o[1][2])];
              const c = OPAQUE[sample(x + o[2][0], y + o[2][1], z + o[2][2])];
              ao[k] = s1 && s2 ? 0 : 3 - (s1 + s2 + c);
              shade[k] = AO_CURVE[ao[k]];
            }
            ao0 = ao[0];
            ao1 = ao[1];
            ao2 = ao[2];
            ao3 = ao[3];
          }

          let tile;
          let count;
          if (face.kind === 'top') {
            tile = TILE_TOP[id];
            count = VAR_TOP[id];
          } else if (face.kind === 'bottom') {
            tile = TILE_BOTTOM[id];
            count = VAR_BOTTOM[id];
          } else {
            tile = TILE_SIDE[id];
            count = VAR_SIDE[id];
          }
          if (count > 1) tile += variantHash(worldX + x, y, worldZ + z, f) % count;
          const [u0, v0, u1, v1] = UV_TABLE[tile];
          const base = buf.vertexCount;
          for (let k = 0; k < 4; k++) {
            const c = face.corners[k];
            buf.positions.push(x + c[0], y + c[1], z + c[2]);
            buf.normals.push(d[0], d[1], d[2]);
            buf.uvs.push(CORNER_UV[k][0] ? u1 : u0, CORNER_UV[k][1] ? v1 : v0);
            const s = shade[k];
            buf.colors.push(s, s, s);
          }
          // Split the quad along the diagonal that joins the two brighter corners
          // so AO gradients do not smear across the wrong diagonal.
          if (ao0 + ao2 > ao1 + ao3) {
            buf.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
          } else {
            buf.indices.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
          }
          buf.vertexCount += 4;
          faceCount++;
          if (y < minY) minY = y;
          if (y + 1 > maxY) maxY = y + 1;
        }
      }
    }
  }

  return {
    opaque: finalize(solidBuf),
    liquid: finalize(liquidBuf),
    minY: faceCount ? minY : 0,
    maxY: faceCount ? maxY : 0,
    faceCount,
  };
}
