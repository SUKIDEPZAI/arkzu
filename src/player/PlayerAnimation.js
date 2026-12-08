import * as THREE from 'three';

// Shared by every model instance: created once, never inside the game loop.
const SKIN = new THREE.MeshLambertMaterial({ color: 0xe0b48a });
const SHIRT = new THREE.MeshLambertMaterial({ color: 0x2f7fa8 });
const PANTS = new THREE.MeshLambertMaterial({ color: 0x3b3f66 });
const EYE = new THREE.MeshBasicMaterial({ color: 0x1a1a22 });

/** Box whose pivot is at its top-centre, so limbs rotate from the joint. */
function limb(w, h, d, material) {
  const geometry = new THREE.BoxGeometry(w, h, d);
  geometry.translate(0, -h / 2, 0);
  return new THREE.Mesh(geometry, material);
}

/**
 * Blocky 3D player avatar, visible in third person. Built from six boxes with
 * joint pivots; walking, sprinting and the mining swing are procedural.
 * The model faces -Z at yaw 0, matching the camera convention.
 */
export class PlayerModel {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'playerModel';
    this._geometries = [];

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.26), SHIRT);
    torso.position.y = 1.05;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), SKIN);
    head.position.y = 1.64;
    const eyeGeo = new THREE.BoxGeometry(0.09, 0.07, 0.02);
    const eyeL = new THREE.Mesh(eyeGeo, EYE);
    const eyeR = new THREE.Mesh(eyeGeo, EYE);
    eyeL.position.set(-0.1, 0.02, -0.235);
    eyeR.position.set(0.1, 0.02, -0.235);
    head.add(eyeL, eyeR);

    this.headPivot = new THREE.Group();
    this.headPivot.position.set(0, 1.42, 0);
    head.position.set(0, 0.22, 0);
    this.headPivot.add(head);

    this.armL = limb(0.2, 0.7, 0.22, SKIN);
    this.armR = limb(0.2, 0.7, 0.22, SKIN);
    this.armL.position.set(-0.36, 1.4, 0);
    this.armR.position.set(0.36, 1.4, 0);
    this.legL = limb(0.24, 0.7, 0.24, PANTS);
    this.legR = limb(0.24, 0.7, 0.24, PANTS);
    this.legL.position.set(-0.13, 0.7, 0);
    this.legR.position.set(0.13, 0.7, 0);

    this.group.add(torso, this.headPivot, this.armL, this.armR, this.legL, this.legR);
    this._phase = 0;
    this._swing = 0;
    this.group.visible = false;
    this._owned = [torso.geometry, head.geometry, eyeGeo, this.armL.geometry, this.armR.geometry, this.legL.geometry, this.legR.geometry];
  }

  setVisible(visible) {
    this.group.visible = visible;
  }

  /**
   * @param {number} dt seconds (frame time)
   * @param {{x:number,y:number,z:number}} feet interpolated feet position
   * @param {import('./Player.js').Player} player
   */
  update(dt, feet, player) {
    if (!this.group.visible) {
      // Still decay the swing so it does not replay when the model reappears.
      player.swing = Math.max(0, player.swing - dt * 4);
      return;
    }
    this.group.position.set(feet.x, feet.y, feet.z);
    this.group.rotation.y = player.yaw;
    this.headPivot.rotation.x = player.pitch * 0.8;

    const speed = player.speed;
    this._phase += dt * speed * (player.sprinting ? 2.1 : 1.8);
    const amp = Math.min(1, speed / 4.3) * (player.sprinting ? 1.1 : 0.85);
    const s = Math.sin(this._phase) * amp;
    this.legL.rotation.x = s;
    this.legR.rotation.x = -s;
    this.armL.rotation.x = -s * 0.9;
    this.armR.rotation.x = s * 0.9;

    if (player.swing > 0) {
      const t = 1 - player.swing; // 0 -> 1 across the swing
      this.armR.rotation.x = -Math.sin(t * Math.PI) * 1.9 + player.pitch * 0.5;
      player.swing = Math.max(0, player.swing - dt * 4);
    }
    // Lean slightly when sprinting.
    this.group.rotation.x = 0;
  }

  dispose() {
    for (const g of this._owned) g.dispose();
  }
}
