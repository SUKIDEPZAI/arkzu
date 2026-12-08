import * as THREE from 'three';

const WATER_FOG = new THREE.Color(0x1d4f8a);

/**
 * Owns the THREE.Scene and its top-level groups so systems attach to a
 * well-known node instead of the raw scene.
 *   worldRoot  - voxel chunk meshes
 *   entityRoot - player model, block highlight, later creatures/buildings
 */
export class SceneManager {
  constructor() {
    this.scene = new THREE.Scene();
    this.worldRoot = new THREE.Group();
    this.worldRoot.name = 'worldRoot';
    this.entityRoot = new THREE.Group();
    this.entityRoot.name = 'entityRoot';
    this.scene.add(this.worldRoot, this.entityRoot);

    this.scene.background = new THREE.Color(0x87b8e8);
    this.fog = new THREE.Fog(0xbcd9f2, 30, 100);
    this.scene.fog = this.fog;
    this._baseNear = 30;
    this._baseFar = 100;
    this._tmp = new THREE.Color();
  }

  /** Fog hides the edge of the streamed world, so it follows the render distance. */
  setViewDistance(chunks) {
    const far = Math.max(28, chunks * 16 - 4);
    this._baseFar = far;
    this._baseNear = far * 0.5;
  }

  /**
   * @param {{skyColor:THREE.Color, fogColor:THREE.Color, daylight:number}} state from DayNightCycle
   * @param {boolean} underwater
   */
  applySky(state, underwater = false) {
    if (underwater) {
      const k = 0.3 + 0.7 * state.daylight;
      this._tmp.copy(WATER_FOG).multiplyScalar(k);
      this.scene.background.copy(this._tmp);
      this.fog.color.copy(this._tmp);
      this.fog.near = 0.2;
      this.fog.far = 22;
    } else {
      this.scene.background.copy(state.skyColor);
      this.fog.color.copy(state.fogColor);
      this.fog.near = this._baseNear;
      this.fog.far = this._baseFar;
    }
  }
}
