import * as THREE from 'three';
import { PLAYER } from '../core/Config.js';
import { raycastVoxels } from './Raycast.js';

export const CameraModes = Object.freeze({ FIRST: 'first', THIRD: 'third' });

export const MAX_PITCH = Math.PI / 2 - 0.01;

/**
 * Unit look vector for a yaw/pitch pair. Yaw 0 looks toward -Z (the Three.js
 * camera default); positive yaw turns left; positive pitch looks up.
 */
export function lookDirection(yaw, pitch, out) {
  const cp = Math.cos(pitch);
  out.x = -Math.sin(yaw) * cp;
  out.y = Math.sin(pitch);
  out.z = -Math.cos(yaw) * cp;
  return out;
}

/**
 * First / third person camera. Third person pulls the camera back behind the
 * player and shortens the boom when terrain is in the way, so it never ends up
 * inside a wall.
 */
export class CameraController {
  constructor(aspect = 1) {
    this.camera = new THREE.PerspectiveCamera(75, aspect, 0.05, 400);
    this.camera.rotation.order = 'YXZ';
    this.mode = CameraModes.FIRST;
    this._dist = PLAYER.thirdPersonDistance;
    this._back = { x: 0, y: 0, z: 0 };
  }

  setFov(fov) {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  setAspect(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  setMode(mode) {
    this.mode = mode;
  }

  toggleMode() {
    this.mode = this.mode === CameraModes.FIRST ? CameraModes.THIRD : CameraModes.FIRST;
    return this.mode;
  }

  get isFirstPerson() {
    return this.mode === CameraModes.FIRST;
  }

  /**
   * @param {{x:number,y:number,z:number}} eye eye position of the player
   * @param {number} yaw
   * @param {number} pitch
   * @param {(x:number,y:number,z:number)=>boolean} isSolid
   * @param {number} [dt] seconds, smooths the boom length
   */
  update(eye, yaw, pitch, isSolid, dt = 1 / 60) {
    const cam = this.camera;
    cam.rotation.set(pitch, yaw, 0);
    if (this.mode === CameraModes.FIRST) {
      cam.position.set(eye.x, eye.y, eye.z);
      return;
    }
    const back = lookDirection(yaw, pitch, this._back);
    back.x = -back.x;
    back.y = -back.y;
    back.z = -back.z;
    const want = PLAYER.thirdPersonDistance;
    const hit = raycastVoxels(eye, back, want + 0.3, isSolid);
    const target = hit ? Math.max(0.35, hit.distance - 0.3) : want;
    // Snap in when blocked (avoid clipping), ease out when the way clears.
    this._dist = target < this._dist ? target : Math.min(target, this._dist + 12 * dt);
    cam.position.set(eye.x + back.x * this._dist, eye.y + back.y * this._dist, eye.z + back.z * this._dist);
  }
}
