import * as THREE from 'three';

// Mô hình người chơi voxel (tạo một lần, tái dùng geometry/material).
const MAT = {
  skin: new THREE.MeshLambertMaterial({ color: 0xe0b48c }),
  shirt: new THREE.MeshLambertMaterial({ color: 0x3b7fd1 }),
  pants: new THREE.MeshLambertMaterial({ color: 0x3a3f5c }),
};

export class PlayerAnimation {
  constructor() {
    this.group = new THREE.Group();
    const box = (w, h, d, m, x, y, z, pivotTop = false) => {
      const g = new THREE.BoxGeometry(w, h, d);
      if (pivotTop) g.translate(0, -h / 2, 0);
      const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.castShadow = true;
      this.group.add(mesh); return mesh;
    };
    this.body = box(0.5, 0.7, 0.28, MAT.shirt, 0, 1.15, 0);
    this.head = box(0.45, 0.45, 0.45, MAT.skin, 0, 1.72, 0);
    this.armL = box(0.2, 0.7, 0.22, MAT.skin, -0.36, 1.5, 0, true);
    this.armR = box(0.2, 0.7, 0.22, MAT.skin, 0.36, 1.5, 0, true);
    this.legL = box(0.24, 0.8, 0.24, MAT.pants, -0.13, 0.8, 0, true);
    this.legR = box(0.24, 0.8, 0.24, MAT.pants, 0.13, 0.8, 0, true);
    this.phase = 0;
    this.group.visible = false;
  }
  update(dt, player) {
    this.group.position.set(player.pos.x, player.pos.y, player.pos.z);
    this.group.rotation.y = player.yaw;
    const moving = player.speed > 0.2 && player.onGround;
    this.phase += dt * player.speed * 1.8;
    const swing = moving ? Math.sin(this.phase) * 0.8 : 0;
    this.legL.rotation.x = swing; this.legR.rotation.x = -swing;
    this.armL.rotation.x = -swing; this.armR.rotation.x = swing;
    this.head.rotation.x = -player.pitch * 0.5;
  }
  setVisible(v) { this.group.visible = v; }
}
