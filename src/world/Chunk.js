import { CONFIG } from '../core/Config.js';
const { sizeX: X, sizeY: Y, sizeZ: Z } = CONFIG.chunk;

export class Chunk {
  constructor(cx, cz) {
    this.cx = cx; this.cz = cz;
    this.data = new Uint8Array(X * Y * Z);
    this.dirty = true;      // cần dựng lại mesh
    this.generated = false;
    this.mesh = null;
  }
  static index(x, y, z) { return (y * Z + z) * X + x; }
  get(x, y, z) { return this.data[Chunk.index(x, y, z)]; }
  set(x, y, z, id) { this.data[Chunk.index(x, y, z)] = id; }
}
