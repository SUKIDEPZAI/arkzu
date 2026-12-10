import * as THREE from 'three';
import { CHUNK_SIZE_X, CHUNK_SIZE_Z } from '../core/Config.js';
import { Chunk, SX, SZ, SY, CHUNK_VOLUME, chunkKey, voxelIndex } from './Chunk.js';
import { buildChunkMesh } from './VoxelMesher.js';
import { AIR, SOLID, GROUP, GROUP_LIQUID } from './Voxel.js';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * Owns every loaded chunk: streams them in/out around the player under a
 * per-frame time budget, builds and replaces their meshes, and records every
 * player edit so unloaded chunks regenerate with the same modifications.
 *
 * It is also the world's query interface (getVoxel / setVoxel / isSolid ...),
 * which physics, raycasting and gameplay code use.
 */
export class ChunkManager {
  /**
   * @param {object} opts
   * @param {THREE.Object3D} opts.parent            scene node that receives chunk meshes
   * @param {import('./TerrainGenerator.js').TerrainGenerator} opts.generator
   * @param {{opaque: THREE.Material, liquid: THREE.Material}} opts.materials
   * @param {number} [opts.renderDistance]          meshed radius in chunks
   * @param {{budgetMs:number,maxGen:number,maxMesh:number}} [opts.budget]
   * @param {boolean} [opts.shadows]
   */
  constructor({ parent, generator, materials, renderDistance = 5, budget, shadows = false }) {
    this.parent = parent;
    this.generator = generator;
    this.materials = materials;
    this.renderDistance = renderDistance;
    this.budget = budget ?? { budgetMs: 6, maxGen: 2, maxMesh: 2 };
    this.shadows = shadows;

    /** @type {Map<string, {chunk: Chunk, opaqueMesh: THREE.Mesh|null, liquidMesh: THREE.Mesh|null, dirty: boolean, meshed: boolean, triangles: number}>} */
    this.entries = new Map();
    /** Player edits that survive unloading: chunkKey -> Map(voxelIndex -> id). */
    this.edits = new Map();
    this._priorityDirty = new Set();
    this._lastCx = Infinity;
    this._lastCz = Infinity;
    /** @type {Map<number, {dx:number,dz:number,d2:number}[]>} */
    this._offsetCache = new Map();
    /** @type {Map<number, {dx:number,dz:number,d2:number}[]>} */
    this._genCache = new Map();
    /** Listeners for 'meshed' (entry) and 'unloaded' (chunk); used by systems that decorate chunks. */
    this._listeners = { meshed: new Set(), unloaded: new Set() };
    this.stats = { loaded: 0, meshed: 0, triangles: 0, generatedTotal: 0, meshedTotal: 0 };
  }

  /** @returns {() => void} unsubscribe */
  addListener(type, fn) {
    const set = this._listeners[type];
    if (!set) throw new Error(`Unknown chunk event: ${type}`);
    set.add(fn);
    return () => set.delete(fn);
  }

  _emit(type, arg) {
    for (const fn of this._listeners[type]) fn(arg);
  }

  // ---------------------------------------------------------------- queries

  getChunk(cx, cz) {
    return this.entries.get(chunkKey(cx, cz))?.chunk ?? null;
  }

  /** Voxel id at a world position. Unloaded chunks read as air. */
  getVoxel(x, y, z) {
    if (y < 0 || y >= SY) return AIR;
    const cx = Math.floor(x / SX);
    const cz = Math.floor(z / SZ);
    const entry = this.entries.get(chunkKey(cx, cz));
    if (!entry) return AIR;
    return entry.chunk.voxels[voxelIndex(x - cx * SX, y, z - cz * SZ)];
  }

  /**
   * Collision query. The world floor (y < 0) is solid, the sky is open, and a
   * column that is not loaded counts as solid so nobody falls through the world
   * while terrain is still streaming in.
   */
  isSolid(x, y, z) {
    if (y < 0) return true;
    if (y >= SY) return false;
    const cx = Math.floor(x / SX);
    const cz = Math.floor(z / SZ);
    const entry = this.entries.get(chunkKey(cx, cz));
    if (!entry) return true;
    return SOLID[entry.chunk.voxels[voxelIndex(x - cx * SX, y, z - cz * SZ)]] === 1;
  }

  isLiquid(x, y, z) {
    const id = this.getVoxel(x, y, z);
    return id !== AIR && GROUP[id] === GROUP_LIQUID;
  }

  /**
   * Changes a voxel, records the edit and schedules priority re-meshing of the
   * chunk and any neighbour whose border or ambient occlusion it touches.
   * @returns {boolean} false if the position is outside the world or not loaded
   */
  setVoxel(x, y, z, id) {
    if (y < 0 || y >= SY) return false;
    const cx = Math.floor(x / SX);
    const cz = Math.floor(z / SZ);
    const key = chunkKey(cx, cz);
    const entry = this.entries.get(key);
    if (!entry) return false;
    const lx = x - cx * SX;
    const lz = z - cz * SZ;
    const index = voxelIndex(lx, y, lz);
    if (entry.chunk.voxels[index] === id) return true;
    entry.chunk.set(lx, y, lz, id);

    let edits = this.edits.get(key);
    if (!edits) {
      edits = new Map();
      this.edits.set(key, edits);
    }
    edits.set(index, id);

    // Re-mesh this chunk and every neighbour that samples this voxel.
    const mx = lx === 0 ? -1 : lx === SX - 1 ? 1 : 0;
    const mz = lz === 0 ? -1 : lz === SZ - 1 ? 1 : 0;
    this._markDirty(cx, cz, true);
    if (mx) this._markDirty(cx + mx, cz, true);
    if (mz) this._markDirty(cx, cz + mz, true);
    if (mx && mz) this._markDirty(cx + mx, cz + mz, true);
    return true;
  }

  _markDirty(cx, cz, priority) {
    const key = chunkKey(cx, cz);
    const entry = this.entries.get(key);
    if (!entry || !entry.chunk.generated) return;
    entry.dirty = true;
    if (priority) this._priorityDirty.add(key);
  }

  // ------------------------------------------------------------ persistence

  /** Compact JSON-friendly form of all edits: { "cx,cz": [index, id, index, id, ...] }. */
  serializeEdits() {
    const out = {};
    for (const [key, map] of this.edits) {
      if (map.size === 0) continue;
      const flat = [];
      for (const [index, id] of map) flat.push(index, id);
      out[key] = flat;
    }
    return out;
  }

  /** Replaces the edit set (call before chunks load). Invalid entries are ignored. */
  loadEdits(data) {
    this.edits.clear();
    if (!data || typeof data !== 'object') return;
    for (const key of Object.keys(data)) {
      const flat = data[key];
      if (!/^-?\d+,-?\d+$/.test(key) || !Array.isArray(flat)) continue;
      const map = new Map();
      for (let i = 0; i + 1 < flat.length; i += 2) {
        const index = flat[i];
        const id = flat[i + 1];
        if (Number.isInteger(index) && index >= 0 && index < CHUNK_VOLUME && Number.isInteger(id) && id >= 0 && id < 256) {
          map.set(index, id);
        }
      }
      if (map.size) this.edits.set(key, map);
    }
  }

  _applyEdits(chunk) {
    const edits = this.edits.get(chunkKey(chunk.cx, chunk.cz));
    if (!edits) return;
    for (const [index, id] of edits) chunk.voxels[index] = id;
    chunk.recomputeTopY();
  }

  // -------------------------------------------------------------- streaming

  setRenderDistance(r) {
    this.renderDistance = Math.max(1, Math.floor(r));
    this._lastCx = Infinity; // force re-evaluation
  }

  setBudget(budget) {
    this.budget = budget;
  }

  setShadows(enabled) {
    this.shadows = enabled;
    for (const e of this.entries.values()) {
      if (e.opaqueMesh) {
        e.opaqueMesh.castShadow = enabled;
        e.opaqueMesh.receiveShadow = enabled;
      }
    }
  }

  /** Chunk offsets within radius, nearest first (cached per radius). */
  _offsets(radius) {
    let list = this._offsetCache.get(radius);
    if (list) return list;
    list = [];
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const d2 = dx * dx + dz * dz;
        if (d2 <= radius * radius + radius) list.push({ dx, dz, d2 });
      }
    }
    list.sort((a, b) => a.d2 - b.d2);
    this._offsetCache.set(radius, list);
    return list;
  }

  /**
   * Every chunk that must exist so the meshed disc can be built: the disc itself
   * plus the ring of neighbours each meshed chunk samples at its borders.
   * (A plain "radius + 1" circle is NOT enough - it misses the diagonal
   * neighbours of chunks at the disc's edge, which then never get meshed.)
   */
  _genOffsets(radius) {
    let list = this._genCache.get(radius);
    if (list) return list;
    const seen = new Map();
    for (const { dx, dz } of this._offsets(radius)) {
      for (let oz = -1; oz <= 1; oz++) {
        for (let ox = -1; ox <= 1; ox++) {
          const x = dx + ox;
          const z = dz + oz;
          const key = `${x},${z}`;
          if (!seen.has(key)) seen.set(key, { dx: x, dz: z, d2: x * x + z * z });
        }
      }
    }
    list = [...seen.values()].sort((a, b) => a.d2 - b.d2);
    this._genCache.set(radius, list);
    return list;
  }

  /**
   * Streams chunks for a viewer at world position (px, pz). Generates the meshed
   * disc plus its neighbour ring and meshes the chunks within renderDistance (a
   * chunk is only meshed once all 8 neighbours exist, so borders are culled
   * correctly), then unloads far chunks. Work is limited by a time budget so
   * frames stay smooth.
   * @param {{budgetMs?:number,maxGen?:number,maxMesh?:number}} [override]
   */
  update(px, pz, override) {
    const cx = Math.floor(px / CHUNK_SIZE_X);
    const cz = Math.floor(pz / CHUNK_SIZE_Z);
    const { budgetMs, maxGen, maxMesh } = { ...this.budget, ...override };
    const start = now();
    const overBudget = () => now() - start > budgetMs;

    // 1) Edited chunks first: instant feedback when digging/placing.
    if (this._priorityDirty.size) {
      let n = 0;
      for (const key of this._priorityDirty) {
        const entry = this.entries.get(key);
        this._priorityDirty.delete(key);
        if (!entry) continue;
        if (this._canMesh(entry.chunk)) this._mesh(entry);
        if (++n >= 6) break;
      }
    }

    const radius = this.renderDistance;
    const gen = this._genOffsets(radius);

    // 2) Generate missing chunks, nearest first.
    let generated = 0;
    for (const { dx, dz } of gen) {
      const key = chunkKey(cx + dx, cz + dz);
      if (this.entries.has(key)) continue;
      const chunk = new Chunk(cx + dx, cz + dz);
      this.generator.generateChunk(chunk);
      this._applyEdits(chunk);
      this.entries.set(key, { chunk, opaqueMesh: null, liquidMesh: null, dirty: true, meshed: false, triangles: 0 });
      this.stats.generatedTotal++;
      generated++;
      if (generated >= maxGen || overBudget()) break;
    }

    // 3) Mesh chunks inside the render radius whose neighbourhood is ready.
    let meshed = 0;
    const meshOffsets = this._offsets(radius);
    for (const { dx, dz } of meshOffsets) {
      const entry = this.entries.get(chunkKey(cx + dx, cz + dz));
      if (!entry || !entry.dirty || !this._canMesh(entry.chunk)) continue;
      this._mesh(entry);
      meshed++;
      if (meshed >= maxMesh || overBudget()) break;
    }

    // 4) Unload chunks that are well outside the generation radius.
    if (cx !== this._lastCx || cz !== this._lastCz) {
      this._lastCx = cx;
      this._lastCz = cz;
      const limit = (radius + 3) * (radius + 3); // generated ring reaches ~radius+1.5; keep a margin
      for (const [key, entry] of this.entries) {
        const dx = entry.chunk.cx - cx;
        const dz = entry.chunk.cz - cz;
        if (dx * dx + dz * dz > limit) this._unload(key, entry);
      }
    }

    this._refreshStats();
  }

  _canMesh(chunk) {
    if (!chunk.generated) return false;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const n = this.entries.get(chunkKey(chunk.cx + dx, chunk.cz + dz));
        if (!n || !n.chunk.generated) return false;
      }
    }
    return true;
  }

  _mesh(entry) {
    const { chunk } = entry;
    const result = buildChunkMesh(chunk, (cx, cz) => this.entries.get(chunkKey(cx, cz))?.chunk ?? null);
    entry.opaqueMesh = this._applyGeometry(entry.opaqueMesh, result.opaque, chunk, result, this.materials.opaque, false);
    entry.liquidMesh = this._applyGeometry(entry.liquidMesh, result.liquid, chunk, result, this.materials.liquid, true);
    entry.triangles = ((result.opaque?.indexCount ?? 0) + (result.liquid?.indexCount ?? 0)) / 3;
    entry.dirty = false;
    entry.meshed = true;
    this.stats.meshedTotal++;
    this._emit('meshed', entry);
  }

  _applyGeometry(mesh, data, chunk, result, material, isLiquid) {
    if (!data) {
      if (mesh) {
        this.parent.remove(mesh);
        mesh.geometry.dispose();
      }
      return null;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2));
    geometry.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
    geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
    // Tight bounds from the mesher keep frustum culling accurate.
    const midY = (result.minY + result.maxY) / 2;
    const halfY = (result.maxY - result.minY) / 2 + 1;
    geometry.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(SX / 2, midY, SZ / 2),
      Math.sqrt((SX / 2) ** 2 + (SZ / 2) ** 2 + halfY ** 2) + 1,
    );
    geometry.boundingBox = new THREE.Box3(
      new THREE.Vector3(0, result.minY, 0),
      new THREE.Vector3(SX, result.maxY, SZ),
    );

    if (mesh) {
      mesh.geometry.dispose();
      mesh.geometry = geometry;
      return mesh;
    }
    const m = new THREE.Mesh(geometry, material);
    m.position.set(chunk.cx * SX, 0, chunk.cz * SZ);
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    m.castShadow = !isLiquid && this.shadows;
    m.receiveShadow = !isLiquid && this.shadows;
    if (isLiquid) m.renderOrder = 1;
    m.userData.chunk = chunkKey(chunk.cx, chunk.cz);
    this.parent.add(m);
    return m;
  }

  _unload(key, entry) {
    for (const mesh of [entry.opaqueMesh, entry.liquidMesh]) {
      if (!mesh) continue;
      this.parent.remove(mesh);
      mesh.geometry.dispose();
    }
    this._priorityDirty.delete(key);
    this.entries.delete(key);
    this._emit('unloaded', entry.chunk);
  }

  _refreshStats() {
    let meshed = 0;
    let triangles = 0;
    for (const e of this.entries.values()) {
      if (e.meshed) meshed++;
      triangles += e.triangles;
    }
    this.stats.loaded = this.entries.size;
    this.stats.meshed = meshed;
    this.stats.triangles = triangles;
  }

  /** True when every chunk within `radius` (default: render distance) is meshed. */
  isAreaReady(px, pz, radius = this.renderDistance) {
    const cx = Math.floor(px / CHUNK_SIZE_X);
    const cz = Math.floor(pz / CHUNK_SIZE_Z);
    for (const { dx, dz } of this._offsets(radius)) {
      const e = this.entries.get(chunkKey(cx + dx, cz + dz));
      if (!e || !e.meshed) return false;
    }
    return true;
  }

  /** 0..1 fraction of the chunks within `radius` that are meshed. */
  areaProgress(px, pz, radius = this.renderDistance) {
    const cx = Math.floor(px / CHUNK_SIZE_X);
    const cz = Math.floor(pz / CHUNK_SIZE_Z);
    const offsets = this._offsets(radius);
    let ready = 0;
    for (const { dx, dz } of offsets) {
      if (this.entries.get(chunkKey(cx + dx, cz + dz))?.meshed) ready++;
    }
    return ready / offsets.length;
  }

  dispose() {
    for (const [key, entry] of [...this.entries]) this._unload(key, entry);
    this.entries.clear();
    this._priorityDirty.clear();
  }
}
