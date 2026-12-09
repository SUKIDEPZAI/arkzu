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
    /** @type {THREE.DataTexture|null} glow layer, same layout as the atlas */
    this.emissiveAtlas = null;
    /** @type {HTMLCanvasElement|null} */
    this.atlasCanvas = null;
    /** @type {{opaque: THREE.Material, liquid: THREE.Material}|null} */
    this.materials = null;
  }

  init() {
    if (this.ready) return;
    const { texture, emissiveTexture, canvas } = createAtlasTexture();
    this.atlas = texture;
    this.emissiveAtlas = emissiveTexture;
    this.atlasCanvas = canvas;
    this.materials = {
      // alphaTest cuts out the holes in leaves while staying in the opaque pass.
      // emissiveMap adds the glow layer (crystals, magma, energy) on top of lighting.
      opaque: new THREE.MeshLambertMaterial({
        map: texture,
        vertexColors: true,
        alphaTest: 0.5,
        emissive: 0xffffff,
        emissiveMap: emissiveTexture,
        emissiveIntensity: 1,
      }),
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

  /** Anisotropic filtering keeps ground textures sharp at grazing angles. Clamped to what the GPU supports. */
  setAnisotropy(level, maxSupported = 1) {
    if (!this.ready) return;
    const a = Math.max(1, Math.min(level, maxSupported));
    for (const tex of [this.atlas, this.emissiveAtlas]) {
      if (tex.anisotropy !== a) {
        tex.anisotropy = a;
        tex.needsUpdate = true;
      }
    }
  }

  dispose() {
    if (!this.ready) return;
    this.emissiveAtlas.dispose();
    this.materials.opaque.dispose();
    this.materials.liquid.dispose();
    this.atlas.dispose();
    this.ready = false;
  }
}
