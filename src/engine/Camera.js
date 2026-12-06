import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';
import { castRay } from './Raycast.js';

const _dir = new THREE.Vector3(), _back = new THREE.Vector3();

export class CameraRig {
  constructor(world) {
    this.world = world;
    this.camera = new THREE.PerspectiveCamera(75, 1, CONFIG.camera.near, CONFIG.camera.far);
    this.camera.rotation.order = 'YXZ';
    this.thirdPerson = false;
    this.eye = new THREE.Vector3();
  }
  setFov(f) { this.camera.fov = f; this.camera.updateProjectionMatrix(); }
  setAspect(a) { this.camera.aspect = a; this.camera.updateProjectionMatrix(); }
  /** Hướng nhìn chuẩn hoá của người chơi. */
  lookDir(player, out = _dir) {
    const cp = Math.cos(player.pitch);
    return out.set(-Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp);
  }
  update(player) {
    this.eye.set(player.pos.x, player.pos.y + CONFIG.player.eyeHeight, player.pos.z);
    this.camera.rotation.set(player.pitch, player.yaw, 0);
    if (!this.thirdPerson) { this.camera.position.copy(this.eye); return; }
    this.lookDir(player, _back).multiplyScalar(-1);
    const max = CONFIG.camera.thirdPersonDistance;
    const hit = castRay((x, y, z) => this.world.getBlock(x, y, z), this.eye, _back, max);
    const dist = hit ? Math.max(0.4, hit.dist - 0.3) : max;
    this.camera.position.copy(this.eye).addScaledVector(_back, dist);
  }
}
