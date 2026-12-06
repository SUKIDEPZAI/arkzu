import { CONFIG } from '../core/Config.js';
import { BLOCK_DEFS, isSolid } from './Voxel.js';

const { sizeX: X, sizeY: Y, sizeZ: Z } = CONFIG.chunk;

// Face-culling mesher: chỉ phát sinh mặt tiếp giáp khối không đặc. Một mesh cho cả chunk.
const FACES = [
  { dir: [-1, 0, 0], shade: 0.78, key: 'side',   c: [[0,1,0],[0,0,0],[0,1,1],[0,0,1]] },
  { dir: [ 1, 0, 0], shade: 0.78, key: 'side',   c: [[1,1,1],[1,0,1],[1,1,0],[1,0,0]] },
  { dir: [ 0,-1, 0], shade: 0.5,  key: 'bottom', c: [[1,0,1],[0,0,1],[1,0,0],[0,0,0]] },
  { dir: [ 0, 1, 0], shade: 1.0,  key: 'top',    c: [[0,1,1],[1,1,1],[0,1,0],[1,1,0]] },
  { dir: [ 0, 0,-1], shade: 0.68, key: 'side',   c: [[1,0,0],[0,0,0],[1,1,0],[0,1,0]] },
  { dir: [ 0, 0, 1], shade: 0.68, key: 'side',   c: [[0,0,1],[1,0,1],[0,1,1],[1,1,1]] },
];

function jitter(x, y, z) {
  let h = (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);
  h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13;
  return 0.94 + ((h >>> 0) % 1000) / 1000 * 0.12;
}

/** @param getBlock (wx,wy,wz)=>id (toạ độ thế giới). Trả về mảng thuần, hoặc null nếu rỗng. */
export function buildChunkMeshData(chunk, getBlock) {
  const positions = [], normals = [], colors = [], indices = [];
  const ox = chunk.cx * X, oz = chunk.cz * Z;
  for (let y = 0; y < Y; y++) for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) {
    const id = chunk.get(x, y, z);
    if (id === 0) continue;
    const def = BLOCK_DEFS[id];
    const wx = ox + x, wz = oz + z;
    for (const f of FACES) {
      if (isSolid(getBlock(wx + f.dir[0], y + f.dir[1], wz + f.dir[2]))) continue;
      const hex = def[f.key];
      const k = f.shade * jitter(wx, y, wz);
      const r = ((hex >> 16) & 255) / 255 * k, g = ((hex >> 8) & 255) / 255 * k, b = (hex & 255) / 255 * k;
      const ndx = positions.length / 3;
      for (const c of f.c) {
        positions.push(x + c[0], y + c[1], z + c[2]);
        normals.push(f.dir[0], f.dir[1], f.dir[2]);
        colors.push(r, g, b);
      }
      indices.push(ndx, ndx + 1, ndx + 2, ndx + 2, ndx + 1, ndx + 3);
    }
  }
  if (!indices.length) return null;
  return {
    positions: new Float32Array(positions), normals: new Float32Array(normals),
    colors: new Float32Array(colors), indices: new Uint32Array(indices),
  };
}
