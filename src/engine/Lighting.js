import * as THREE from 'three';

const SHADOW_HALF_EXTENT = 48;
const SHADOW_DISTANCE = 90;
const SHADOW_SNAP = 4; // blocks; keeps the shadow frustum from shimmering as the player walks

/**
 * Hemisphere ambient + one directional light (sun by day, moon by night).
 * Colours/intensities come from DayNightCycle; shadows are an optional preset feature.
 */
export class Lighting {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.hemi = new THREE.HemisphereLight(0xbfdfff, 0x6d5f4a, 1.4);
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.0);
    this.sun.castShadow = false;
    const sh = this.sun.shadow;
    sh.mapSize.set(2048, 2048);
    sh.camera.near = 1;
    sh.camera.far = SHADOW_DISTANCE * 2.4;
    sh.camera.left = -SHADOW_HALF_EXTENT;
    sh.camera.right = SHADOW_HALF_EXTENT;
    sh.camera.top = SHADOW_HALF_EXTENT;
    sh.camera.bottom = -SHADOW_HALF_EXTENT;
    sh.bias = -0.0004;
    sh.normalBias = 0.04;
    scene.add(this.hemi, this.sun, this.sun.target);
  }

  setShadows(enabled) {
    this.sun.castShadow = enabled;
  }

  /**
   * @param {import('../world/DayNightCycle.js').DayNightCycle['state']} state
   * @param {number} fx focus position (usually the player)
   * @param {number} fy
   * @param {number} fz
   */
  update(state, fx, fy, fz) {
    this.hemi.color.copy(state.hemiSky);
    this.hemi.groundColor.copy(state.hemiGround);
    this.hemi.intensity = state.hemiIntensity;
    this.sun.color.copy(state.lightColor);
    this.sun.intensity = state.lightIntensity;

    const tx = Math.round(fx / SHADOW_SNAP) * SHADOW_SNAP;
    const ty = Math.round(fy / SHADOW_SNAP) * SHADOW_SNAP;
    const tz = Math.round(fz / SHADOW_SNAP) * SHADOW_SNAP;
    this.sun.target.position.set(tx, ty, tz);
    this.sun.position.set(
      tx + state.lightDir.x * SHADOW_DISTANCE,
      ty + state.lightDir.y * SHADOW_DISTANCE,
      tz + state.lightDir.z * SHADOW_DISTANCE,
    );
    this.sun.target.updateMatrixWorld();
  }
}
