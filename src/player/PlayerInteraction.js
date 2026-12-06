import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';
import { BLOCK, blockName } from '../world/Voxel.js';
import { castRay } from '../engine/Raycast.js';
import { boxOverlapsBlock } from '../engine/Collision.js';

const _o = new THREE.Vector3(), _d = new THREE.Vector3();

export class PlayerInteraction {
  constructor(scene, cameraRig, world, player, bus) {
    this.cameraRig = cameraRig; this.world = world; this.player = player; this.bus = bus;
    this.target = null;
    // Một khung highlight dùng lại, không tạo mới mỗi frame.
    const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002));
    this.box = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x000000 }));
    this.box.visible = false;
    scene.add(this.box);
    this.scene = scene;
  }
  update() {
    const rig = this.cameraRig;
    rig.lookDir(this.player, _d);
    _o.set(this.player.pos.x, this.player.pos.y + CONFIG.player.eyeHeight, this.player.pos.z);
    this.target = castRay((x, y, z) => this.world.getBlock(x, y, z), _o, _d, CONFIG.player.reach);
    if (this.target) {
      this.box.visible = true;
      this.box.position.set(this.target.x + 0.5, this.target.y + 0.5, this.target.z + 0.5);
    } else this.box.visible = false;
  }
  promptText() { return this.target ? blockName(this.target.id) : ''; }
  breakBlock() {
    const t = this.target; if (!t) return false;
    if (t.y === 0) { this.bus.emit('toast', 'Không thể phá lớp đáy thế giới'); return false; }
    return this.world.setBlock(t.x, t.y, t.z, BLOCK.AIR);
  }
  placeBlock() {
    const t = this.target; if (!t || (t.nx === 0 && t.ny === 0 && t.nz === 0)) return false;
    const x = t.x + t.nx, y = t.y + t.ny, z = t.z + t.nz;
    if (y < 0 || y >= CONFIG.chunk.sizeY) return false;
    if (boxOverlapsBlock(this.player.pos, CONFIG.player.halfWidth, CONFIG.player.height, x, y, z)) return false;
    if (this.world.getBlock(x, y, z) !== BLOCK.AIR) return false;
    return this.world.setBlock(x, y, z, this.player.selectedBlock);
  }
  dispose() { this.scene.remove(this.box); this.box.geometry.dispose(); this.box.material.dispose(); }
}
