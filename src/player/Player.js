import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';
import { HOTBAR_DEFAULT } from '../world/Voxel.js';

export class Player {
  constructor() {
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.onGround = false; this.running = false; this.speed = 0;
    this.health = CONFIG.player.healthMax;
    this.stamina = CONFIG.player.staminaMax;
    this.hotbar = [...HOTBAR_DEFAULT];
    this.selected = 0;
  }
  get selectedBlock() { return this.hotbar[this.selected]; }
  teleport(x, y, z) { this.pos.set(x, y, z); this.vel.set(0, 0, 0); }
}
