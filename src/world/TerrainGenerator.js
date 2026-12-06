import { CONFIG } from '../core/Config.js';
import { BLOCK } from './Voxel.js';
import { SeedGenerator } from './SeedGenerator.js';

const { sizeX: X, sizeY: Y, sizeZ: Z } = CONFIG.chunk;

// Địa hình thử nghiệm: heightmap fbm + cây. Biome/hang động thuộc Giai đoạn 2 và 9.
export class TerrainGenerator {
  constructor(seed) { this.noise = new SeedGenerator(seed); }

  heightAt(wx, wz) {
    const { baseHeight, amplitude } = CONFIG.world;
    const n = this.noise.fbm(wx * 0.012, wz * 0.012, 4);
    const ridge = Math.abs(this.noise.value(wx * 0.03, wz * 0.03) - 0.5) * 2;
    const h = baseHeight + (n - 0.5) * 2 * amplitude + ridge * 3;
    return Math.max(2, Math.min(Y - 12, Math.floor(h)));
  }

  generate(chunk) {
    const { seaLevel } = CONFIG.world;
    const ox = chunk.cx * X, oz = chunk.cz * Z;
    for (let x = 0; x < X; x++) {
      for (let z = 0; z < Z; z++) {
        const wx = ox + x, wz = oz + z;
        const h = this.heightAt(wx, wz);
        const beach = h <= seaLevel + 1;
        for (let y = 0; y <= h; y++) {
          let id = BLOCK.STONE;
          if (y === h) id = beach ? BLOCK.SAND : BLOCK.GRASS;
          else if (y >= h - 3) id = beach ? BLOCK.SAND : BLOCK.DIRT;
          chunk.set(x, y, z, id);
        }
        // Cây: chỉ đặt trong vùng an toàn của chunk để không tràn biên.
        if (!beach && x >= 2 && x < X - 2 && z >= 2 && z < Z - 2 && this.noise.random(wx, wz) > 0.985) {
          this.tree(chunk, x, h + 1, z);
        }
      }
    }
    chunk.generated = true;
    chunk.dirty = true;
  }

  tree(chunk, x, y, z) {
    const trunk = 4 + (this.noise.random(x + chunk.cx * 31, z + chunk.cz * 17) > 0.5 ? 1 : 0);
    for (let i = 0; i < trunk; i++) chunk.set(x, y + i, z, BLOCK.WOOD);
    const top = y + trunk;
    for (let dy = -1; dy <= 1; dy++) {
      const r = dy === 1 ? 1 : 2;
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
        if (Math.abs(dx) === r && Math.abs(dz) === r && dy !== 0) continue;
        if (top + dy >= Y) continue;
        if (chunk.get(x + dx, top + dy, z + dz) === BLOCK.AIR) chunk.set(x + dx, top + dy, z + dz, BLOCK.LEAVES);
      }
    }
  }
}
