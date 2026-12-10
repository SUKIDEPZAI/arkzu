import * as THREE from 'three';
import { generateSkinFaces, SKIN_SIZE } from './PlayerSkin.js';

/**
 * Textured materials shared by every model instance (built once, on first use, so importing this
 * module does not need a GPU). Each face is a 16 x 16 pixel-art texture drawn in code.
 */
let SKIN_MATERIALS = null;
function skinMaterials() {
  if (SKIN_MATERIALS) return SKIN_MATERIALS;
  const faces = generateSkinFaces();
  const mats = {};
  for (const [name, px] of Object.entries(faces)) {
    // DataTexture row 0 is the bottom; the pixel data is top-down, so flip rows.
    const flipped = new Uint8Array(px.length);
    const row = SKIN_SIZE * 4;
    for (let y = 0; y < SKIN_SIZE; y++) flipped.set(px.subarray(y * row, (y + 1) * row), (SKIN_SIZE - 1 - y) * row);
    const tex = new THREE.DataTexture(flipped, SKIN_SIZE, SKIN_SIZE, THREE.RGBAFormat);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    mats[name] = new THREE.MeshLambertMaterial({ map: tex });
  }
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z. The model faces -Z, so -Z is the FRONT.
  const box = (side, top, bottom, front, back) => [mats[side], mats[side], mats[top], mats[bottom], mats[back], mats[front]];
  SKIN_MATERIALS = {
    all: Object.values(mats),
    head: box('head_side', 'head_top', 'head_bottom', 'head_front', 'head_back'),
    torso: box('torso_side', 'torso_top', 'torso_side', 'torso_front', 'torso_back'),
    arm: box('arm_side', 'arm_top', 'arm_end', 'arm_side', 'arm_side'),
    leg: box('leg_side', 'leg_side', 'leg_bottom', 'leg_side', 'leg_side'),
    pack: box('pack_side', 'pack_side', 'pack_side', 'pack_front', 'pack_front'),
  };
  return SKIN_MATERIALS;
}

/** Box whose pivot is at its top-centre, so limbs rotate from the joint. */
function limb(w, h, d, material) {
  const geometry = new THREE.BoxGeometry(w, h, d);
  geometry.translate(0, -h / 2, 0);
  return new THREE.Mesh(geometry, material);
}

/**
 * Blocky 3D player avatar, visible in third person. Built from boxes with
 * joint pivots; walking, sprinting and the mining swing are procedural.
 * The model faces -Z at yaw 0, matching the camera convention.
 */
export class PlayerModel {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'playerModel';
    this._geometries = [];

    const M = skinMaterials();
    // Chunky proportions: a big head, short broad torso, thick limbs. Total height is ~1.85 blocks.
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.66, 0.3), M.torso);
    torso.position.y = 1.03;
    const headGeo = new THREE.BoxGeometry(0.56, 0.56, 0.56);
    const head = new THREE.Mesh(headGeo, M.head);

    this.headPivot = new THREE.Group();
    this.headPivot.position.set(0, 1.36, 0);
    head.position.set(0, 0.28, 0);
    this.headPivot.add(head);

    this.armL = limb(0.24, 0.66, 0.26, M.arm);
    this.armR = limb(0.24, 0.66, 0.26, M.arm);
    this.armL.position.set(-0.4, 1.34, 0);
    this.armR.position.set(0.4, 1.34, 0);
    this.legL = limb(0.27, 0.7, 0.27, M.leg);
    this.legR = limb(0.27, 0.7, 0.27, M.leg);
    this.legL.position.set(-0.14, 0.7, 0);
    this.legR.position.set(0.14, 0.7, 0);

    // A small backpack on the back (+Z side).
    const packGeo = new THREE.BoxGeometry(0.4, 0.46, 0.18);
    const pack = new THREE.Mesh(packGeo, M.pack);
    pack.position.set(0, 1.04, 0.24);

    this.group.add(torso, pack, this.headPivot, this.armL, this.armR, this.legL, this.legR);
    /** Debug/screenshots only: turn the avatar relative to the view (0 = facing away from the camera). */
    this.yawOffset = 0;
    this._phase = 0;
    this._swing = 0;
    this.group.visible = false;
    // Geometries are per instance; the textured materials are shared and live for the whole session.
    this._owned = [torso.geometry, headGeo, packGeo, this.armL.geometry, this.armR.geometry, this.legL.geometry, this.legR.geometry];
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
    this.group.rotation.y = player.yaw + this.yawOffset;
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
