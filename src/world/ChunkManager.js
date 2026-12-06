import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';
import { Chunk } from './Chunk.js';
import { TerrainGenerator } from './TerrainGenerator.js';
import { buildChunkMeshData } from './VoxelMesher.js';
import { BLOCK, BLOCK_DEFS } from './Voxel.js';

const { sizeX: X, sizeY: Y, sizeZ: Z } = CONFIG.chunk;
const key = (cx, cz) => `${cx},${cz}`;
const floorDiv = (a, b) => Math.floor(a / b);

export class ChunkManager {
  constructor(scene, seed) {
    this.scene = scene;
    this.chunks = new Map();
    this.generator = new TerrainGenerator(seed);
    this.seed = seed;
    this.renderDistance = 5;
    this.generateBudget = 2;
    this.meshBudget = 2;
    // Một material dùng chung cho mọi chunk — không tạo material mới trong game loop.
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.castShadows = false;
  }

  setGraphics(g) {
    this.renderDistance = g.renderDistance;
    this.generateBudget = g.generateBudget;
    this.meshBudget = g.meshBudget;
    this.castShadows = g.shadows;
    for (const c of this.chunks.values()) if (c.mesh) { c.mesh.castShadow = g.shadows; c.mesh.receiveShadow = g.shadows; }
    this.material.needsUpdate = true;
  }

  getChunk(cx, cz) { return this.chunks.get(key(cx, cz)); }

  getBlock(wx, wy, wz) {
    if (wy < 0) return BLOCK.STONE;
    if (wy >= Y) return BLOCK.AIR;
    const c = this.chunks.get(key(floorDiv(wx, X), floorDiv(wz, Z)));
    if (!c || !c.generated) return BLOCK.AIR;
    return c.get(wx - c.cx * X, wy, wz - c.cz * Z);
  }

  setBlock(wx, wy, wz, id) {
    if (wy < 0 || wy >= Y) return false;
    const cx = floorDiv(wx, X), cz = floorDiv(wz, Z);
    const c = this.chunks.get(key(cx, cz));
    if (!c || !c.generated) return false;
    const lx = wx - cx * X, lz = wz - cz * Z;
    if (c.get(lx, wy, lz) === id) return false;
    c.set(lx, wy, lz, id);
    this.rebuild(c);
    // Khối ở biên chunk ảnh hưởng mặt của chunk lân cận.
    if (lx === 0) this.rebuildAt(cx - 1, cz);
    if (lx === X - 1) this.rebuildAt(cx + 1, cz);
    if (lz === 0) this.rebuildAt(cx, cz - 1);
    if (lz === Z - 1) this.rebuildAt(cx, cz + 1);
    return true;
  }

  topSolidY(wx, wz) {
    for (let y = Y - 1; y >= 0; y--) if (BLOCK_DEFS[this.getBlock(wx, y, wz)]?.solid) return y;
    return 0;
  }

  rebuildAt(cx, cz) { const c = this.getChunk(cx, cz); if (c && c.generated) this.rebuild(c); }

  rebuild(chunk) {
    const data = buildChunkMeshData(chunk, (x, y, z) => this.getBlock(x, y, z));
    if (chunk.mesh) {
      this.scene.remove(chunk.mesh);
      chunk.mesh.geometry.dispose();
      chunk.mesh = null;
    }
    chunk.dirty = false;
    if (!data) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
    geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.position.set(chunk.cx * X, 0, chunk.cz * Z);
    mesh.castShadow = this.castShadows; mesh.receiveShadow = this.castShadows;
    this.scene.add(mesh);
    chunk.mesh = mesh;
  }

  ensureGenerated(cx, cz) {
    let c = this.getChunk(cx, cz);
    if (!c) { c = new Chunk(cx, cz); this.chunks.set(key(cx, cz), c); }
    if (!c.generated) {
      this.generator.generate(c);
      // Chunk lân cận đã dựng cần cập nhật mặt biên.
      for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const n = this.getChunk(cx + dx, cz + dz);
        if (n && n.generated) n.dirty = true;
      }
    }
    return c;
  }

  /** Tạo + dựng đồng bộ vùng quanh điểm (dùng khi spawn). */
  loadAroundSync(wx, wz, radius) {
    const pcx = floorDiv(wx, X), pcz = floorDiv(wz, Z);
    for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) this.ensureGenerated(pcx + dx, pcz + dz);
    for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) this.rebuild(this.getChunk(pcx + dx, pcz + dz));
  }

  /** Streaming: tải chunk gần, dỡ chunk xa, có ngân sách mỗi frame. */
  update(px, pz) {
    const pcx = floorDiv(px, X), pcz = floorDiv(pz, Z), R = this.renderDistance;
    let gen = this.generateBudget;
    const want = [];
    for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
      if (dx * dx + dz * dz > R * R + 1) continue;
      want.push([dx * dx + dz * dz, pcx + dx, pcz + dz]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, cx, cz] of want) {
      const c = this.getChunk(cx, cz);
      if (c && c.generated) continue;
      if (gen-- <= 0) break;
      this.ensureGenerated(cx, cz);
    }
    let mesh = this.meshBudget;
    for (const [, cx, cz] of want) {
      if (mesh <= 0) break;
      const c = this.getChunk(cx, cz);
      if (c && c.generated && c.dirty) { this.rebuild(c); mesh--; }
    }
    const unloadR = R + 2;
    for (const [k, c] of this.chunks) {
      if (Math.abs(c.cx - pcx) > unloadR || Math.abs(c.cz - pcz) > unloadR) {
        if (c.mesh) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); }
        this.chunks.delete(k);
      }
    }
  }

  dispose() {
    for (const c of this.chunks.values()) if (c.mesh) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); }
    this.chunks.clear();
    this.material.dispose();
  }
}
