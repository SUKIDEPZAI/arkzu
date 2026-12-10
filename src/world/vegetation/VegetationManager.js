import * as THREE from 'three';
import { CHUNK_SIZE_X, CHUNK_SIZE_Z } from '../../core/Config.js';
import { chunkKey } from '../Chunk.js';
import { scatterPlants, STRIDE } from './PlantScatter.js';
import { generatePlantPixels, PLANT_COLS, PLANT_ROWS } from './PlantAtlas.js';

/**
 * Draws every small plant in ONE InstancedMesh (one draw call, one shared material,
 * one shared cross-quad geometry, one texture). Per-chunk plant lists are computed when a
 * chunk is meshed and dropped when it unloads. Each rebuild packs the plants near the
 * viewer into the instance buffers, so distance culling and the density setting are a
 * simple filter and cost nothing on the GPU.
 *
 * Plants are visual only: not collidable, not targetable, not saved.
 */

export const DEFAULT_QUALITY = Object.freeze({ radius: 3, density: 1, wind: true, maxInstances: 14000 });

/** Two crossed vertical quads, 1 x 1, base at y = 0. Normals point up so plants light like the ground. */
function createCrossGeometry() {
  const g = new THREE.BufferGeometry();
  const h = 0.5;
  const positions = new Float32Array([
    -h, 0, 0, h, 0, 0, h, 1, 0, -h, 1, 0,
    0, 0, -h, 0, 0, h, 0, 1, h, 0, 1, -h,
  ]);
  const uvs = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1]);
  const normals = new Float32Array(8 * 3);
  for (let i = 0; i < 8; i++) normals[i * 3 + 1] = 1;
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  // Both windings with the same upward normal: lit identically from either side, no DoubleSide needed.
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6]);
  return g;
}

function createPlantTexture() {
  const { width, height, data } = generatePlantPixels();
  // DataTexture row 0 is the bottom, the pixel buffer is top-down: flip rows.
  const flipped = new Uint8Array(data.length);
  const row = width * 4;
  for (let y = 0; y < height; y++) flipped.set(data.subarray(y * row, (y + 1) * row), (height - 1 - y) * row);
  const tex = new THREE.DataTexture(flipped, width, height, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class VegetationManager {
  /**
   * @param {object} opts
   * @param {THREE.Object3D} opts.parent
   * @param {import('../ChunkManager.js').ChunkManager} opts.chunks
   * @param {number} opts.seed
   * @param {Partial<typeof DEFAULT_QUALITY>} [opts.quality]
   */
  constructor({ parent, chunks, seed, quality }) {
    this.parent = parent;
    this.chunks = chunks;
    this.seed = seed >>> 0;
    this.quality = { ...DEFAULT_QUALITY, ...quality };
    /** @type {Map<string, Float32Array>} */
    this.plants = new Map();
    this.time = 0;
    this._dirty = true;
    this._lastX = Infinity;
    this._lastZ = Infinity;
    this._sinceBuild = 1;
    this.count = 0;

    this.texture = createPlantTexture();
    this._timeU = { value: 0 };
    this._windU = { value: this.quality.wind ? 1 : 0 };
    this.material = new THREE.MeshLambertMaterial({
      map: this.texture,
      alphaTest: 0.5,
    });
    this.material.customProgramCacheKey = () => 'pw-plants-v1';
    this.material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this._timeU;
      shader.uniforms.uWind = this._windU;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aTile;\nuniform float uTime;\nuniform float uWind;')
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
#ifdef USE_MAP
  vMapUv = (uv + vec2(mod(aTile, ${PLANT_COLS}.0), ${PLANT_ROWS - 1}.0 - floor(aTile / ${PLANT_COLS}.0))) * ${(1 / PLANT_COLS).toFixed(4)};
#endif`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
#ifdef USE_INSTANCING
  float sway = position.y * position.y;
  float ph = instanceMatrix[3][0] * 0.55 + instanceMatrix[3][2] * 0.43;
  transformed.x += (sin(uTime * 1.7 + ph) + 0.5 * sin(uTime * 3.1 + ph * 1.7)) * 0.07 * sway * uWind;
  transformed.z += cos(uTime * 1.4 + ph * 1.3) * 0.05 * sway * uWind;
#endif`,
        );
    };

    this.geometry = createCrossGeometry();
    this._allocate(this.quality.maxInstances);

    this._unsubs = [
      chunks.addListener('meshed', (entry) => this._onMeshed(entry)),
      chunks.addListener('unloaded', (chunk) => this._onUnloaded(chunk)),
    ];
    // Chunks that were already meshed before we attached.
    for (const entry of chunks.entries.values()) if (entry.meshed) this._onMeshed(entry);
  }

  _allocate(max) {
    if (this.mesh) {
      this.parent.remove(this.mesh);
      this.mesh.dispose();
      this.geometry.deleteAttribute('aTile');
    }
    this.max = max;
    this._tileAttr = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    this._tileAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('aTile', this._tileAttr);
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, max);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.frustumCulled = false; // single draw call; per-instance distance filtering is done on the CPU
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.name = 'plants';
    this.mesh = mesh;
    this.parent.add(mesh);
    this._dirty = true;
  }

  setQuality(patch) {
    const q = { ...this.quality, ...patch };
    const realloc = q.maxInstances !== this.quality.maxInstances;
    this.quality = q;
    this._windU.value = q.wind ? 1 : 0;
    if (realloc) this._allocate(q.maxInstances);
    this._dirty = true;
  }

  _onMeshed(entry) {
    const { chunk } = entry;
    this.plants.set(chunkKey(chunk.cx, chunk.cz), scatterPlants(chunk, this.seed, (x, y, z) => this.chunks.getVoxel(x, y, z)));
    this._dirty = true;
  }

  _onUnloaded(chunk) {
    if (this.plants.delete(chunkKey(chunk.cx, chunk.cz))) this._dirty = true;
  }

  /** Total plants currently stored (before distance/density filtering). Used by tests/diagnostics. */
  get storedCount() {
    let n = 0;
    for (const a of this.plants.values()) n += a.length / STRIDE;
    return n;
  }

  /**
   * @param {number} dt seconds
   * @param {number} px viewer world x
   * @param {number} pz viewer world z
   */
  update(dt, px, pz) {
    this.time += dt;
    this._timeU.value = this.time;
    this._sinceBuild += dt;
    const moved = Math.abs(px - this._lastX) + Math.abs(pz - this._lastZ);
    if (this._dirty ? this._sinceBuild > 0.12 : moved > 6) this._rebuild(px, pz);
  }

  _rebuild(px, pz) {
    this._dirty = false;
    this._sinceBuild = 0;
    this._lastX = px;
    this._lastZ = pz;
    const { radius, density } = this.quality;
    const maxDist = radius * CHUNK_SIZE_X;
    const maxDist2 = maxDist * maxDist;
    const cx0 = Math.floor(px / CHUNK_SIZE_X);
    const cz0 = Math.floor(pz / CHUNK_SIZE_Z);
    const mesh = this.mesh;
    const matrices = mesh.instanceMatrix.array;
    const colors = mesh.instanceColor.array;
    const tiles = this._tileAttr.array;
    let n = 0;
    outer: for (let dz = -radius - 1; dz <= radius + 1; dz++) {
      for (let dx = -radius - 1; dx <= radius + 1; dx++) {
        const list = this.plants.get(chunkKey(cx0 + dx, cz0 + dz));
        if (!list) continue;
        for (let i = 0; i < list.length; i += STRIDE) {
          if (list[i + 8] >= density) continue;
          const x = list[i];
          const z = list[i + 2];
          const ddx = x - px;
          const ddz = z - pz;
          const d2 = ddx * ddx + ddz * ddz;
          if (d2 > maxDist2) continue;
          if (n >= this.max) break outer;
          // Thin out the far half of the radius so the meadow fades instead of ending in a hard edge.
          if (d2 > maxDist2 * 0.45 && list[i + 8] > density * (1 - (Math.sqrt(d2) / maxDist - 0.67) * 2.4)) continue;
          const w = list[i + 4];
          const hgt = list[i + 5];
          const yaw = list[i + 6];
          const c = Math.cos(yaw);
          const s = Math.sin(yaw);
          const m = n * 16;
          matrices[m] = c * w;
          matrices[m + 1] = 0;
          matrices[m + 2] = -s * w;
          matrices[m + 3] = 0;
          matrices[m + 4] = 0;
          matrices[m + 5] = hgt;
          matrices[m + 6] = 0;
          matrices[m + 7] = 0;
          matrices[m + 8] = s * w;
          matrices[m + 9] = 0;
          matrices[m + 10] = c * w;
          matrices[m + 11] = 0;
          matrices[m + 12] = x;
          matrices[m + 13] = list[i + 1];
          matrices[m + 14] = z;
          matrices[m + 15] = 1;
          const t = list[i + 7];
          const k = n * 3;
          colors[k] = 0.86 + t * 0.2;
          colors[k + 1] = 0.9 + t * 0.14;
          colors[k + 2] = 0.82 + t * 0.2;
          tiles[n] = list[i + 3];
          n++;
        }
      }
    }
    mesh.count = n;
    this.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    this._tileAttr.needsUpdate = true;
  }

  dispose() {
    for (const off of this._unsubs) off();
    this._unsubs = [];
    this.parent.remove(this.mesh);
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
    this.plants.clear();
  }
}
