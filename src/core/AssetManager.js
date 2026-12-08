import * as THREE from 'three';
import { createAtlasTexture } from '../world/TextureAtlas.js';

/**
 * Owns GPU-side shared assets: the block texture atlas and the two chunk
 * materials. Chunks share these, so every chunk costs geometry only - never a
 * new Material or Texture (a hard rule of the performance plan).
 *
 * Phase 1 assets are procedural. Later phases register loaders here (models,
 * audio, creature textures) behind the same init()/dispose() lifecycle.
 */
export class AssetManager {
  constructor() {
    this.ready = false;
    /** @type {THREE.CanvasTexture|null} */
    this.atlas = null;
    /** @type {HTMLCanvasElement|null} */
    this.atlasCanvas = null;
    /** @type {{opaque: THREE.Material, liquid: THREE.Material}|null} */
    this.materials = null;
  }

  init() {
    if (this.ready) return;
    const { texture, canvas } = createAtlasTexture();
    this.atlas = texture;
    this.atlasCanvas = canvas;
    this.materials = {
      // alphaTest cuts out the holes in leaves while staying in the opaque pass.
      opaque: new THREE.MeshLambertMaterial({ map: texture, vertexColors: true, alphaTest: 0.5 }),
      liquid: new THREE.MeshLambertMaterial({
        map: texture,
        vertexColors: true,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    };
    this.ready = true;
  }

  dispose() {
    if (!this.ready) return;
    this.materials.opaque.dispose();
    this.materials.liquid.dispose();
    this.atlas.dispose();
    this.ready = false;
  }
}
