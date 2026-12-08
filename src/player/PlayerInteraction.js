import * as THREE from 'three';
import { PLAYER } from '../core/Config.js';
import { lookDirection } from '../engine/Camera.js';
import { raycastVoxels } from '../engine/Raycast.js';
import { AIR, BLOCKS, isLiquid } from '../world/Voxel.js';
import { PlacementResult, validatePlacement } from '../building/PlacementValidator.js';

/**
 * Aims at the block under the crosshair (a voxel ray from the eye), shows a
 * wireframe highlight, and breaks/places blocks while the input is held.
 *
 *   updateTarget(eye, yaw, pitch)  every rendered frame
 *   updateActions(dt)              every fixed step
 *
 * Phase 1 breaking is instant. Phase 4 adds tools, mining time and drops by
 * hooking the 'block:broken' event / a hardness check at the marked spot.
 */
export class PlayerInteraction {
  /**
   * @param {object} deps
   * @param {import('./Player.js').Player} deps.player
   * @param {import('../controls/InputManager.js').InputManager} deps.input
   * @param {import('../world/ChunkManager.js').ChunkManager} deps.chunks
   * @param {import('../core/EventBus.js').EventBus} deps.bus
   * @param {THREE.Object3D} deps.parent node that receives the highlight mesh
   */
  constructor({ player, input, chunks, bus, parent }) {
    this.player = player;
    this.input = input;
    this.chunks = chunks;
    this.bus = bus;
    /** @type {null | ReturnType<typeof raycastVoxels>} */
    this.target = null;
    this.targetBlockId = AIR;
    this._dir = { x: 0, y: 0, z: 0 };
    this._breakTimer = 0;
    this._placeTimer = 0;
    this._solidForRay = (x, y, z) => {
      const id = chunks.getVoxel(x, y, z);
      return id !== AIR && !isLiquid(id);
    };

    // One shared geometry/material for the lifetime of the interaction.
    this._edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004));
    this._lineMat = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.65 });
    this.highlight = new THREE.LineSegments(this._edges, this._lineMat);
    this.highlight.visible = false;
    this.highlight.frustumCulled = false;
    parent.add(this.highlight);
    this._parent = parent;
  }

  /** Re-aim. Cheap (<= ~20 voxel steps), so it runs every frame. */
  updateTarget(eye, yaw, pitch) {
    lookDirection(yaw, pitch, this._dir);
    const hit = raycastVoxels(eye, this._dir, PLAYER.reach, this._solidForRay);
    this.target = hit && hit.distance > 0 ? hit : null;
    if (this.target) {
      this.targetBlockId = this.chunks.getVoxel(this.target.x, this.target.y, this.target.z);
      this.highlight.position.set(this.target.x + 0.5, this.target.y + 0.5, this.target.z + 0.5);
      this.highlight.visible = true;
    } else {
      this.targetBlockId = AIR;
      this.highlight.visible = false;
    }
  }

  get targetName() {
    return this.target ? BLOCKS[this.targetBlockId]?.display ?? null : null;
  }

  updateActions(dt) {
    this._breakTimer = Math.max(0, this._breakTimer - dt);
    this._placeTimer = Math.max(0, this._placeTimer - dt);

    // A press that was released before this step still counts as one action.
    const breakPressed = this.input.consumeBreakPress();
    const placePressed = this.input.consumePlacePress();

    if (this.input.breakHeld || breakPressed) {
      if ((this._breakTimer === 0 || breakPressed) && this.breakTarget()) this._breakTimer = PLAYER.breakRepeat;
    } else {
      this._breakTimer = 0;
    }

    if (this.input.placeHeld || placePressed) {
      if ((this._placeTimer === 0 || placePressed) && this.placeBlock()) this._placeTimer = PLAYER.placeRepeat;
    } else {
      this._placeTimer = 0;
    }
  }

  /** @returns {boolean} true if a block was removed */
  breakTarget() {
    const t = this.target;
    if (!t) return false;
    const id = this.chunks.getVoxel(t.x, t.y, t.z);
    const def = BLOCKS[id];
    this.player.swing = 1;
    if (!def || !def.breakable) {
      this.bus.emit('block:denied', { x: t.x, y: t.y, z: t.z, id, reason: 'unbreakable' });
      return false;
    }
    if (!this.chunks.setVoxel(t.x, t.y, t.z, AIR)) return false;
    this.bus.emit('block:broken', { x: t.x, y: t.y, z: t.z, id });
    return true;
  }

  /** @returns {boolean} true if a block was placed */
  placeBlock() {
    const t = this.target;
    if (!t) return false;
    const id = this.player.inventory.selectedBlockId;
    const result = validatePlacement(this.chunks, t.px, t.py, t.pz, id, [this.player.body]);
    this.player.swing = 1;
    if (result !== PlacementResult.OK) {
      this.bus.emit('block:denied', { x: t.px, y: t.py, z: t.pz, id, reason: result });
      return false;
    }
    if (!this.chunks.setVoxel(t.px, t.py, t.pz, id)) return false;
    this.bus.emit('block:placed', { x: t.px, y: t.py, z: t.pz, id });
    return true;
  }

  /** Middle-click: copy the targeted block into the hotbar. */
  pickTarget() {
    if (!this.target) return false;
    const def = BLOCKS[this.targetBlockId];
    return def ? this.player.inventory.pickBlock(def.name) : false;
  }

  dispose() {
    this._parent.remove(this.highlight);
    this._edges.dispose();
    this._lineMat.dispose();
  }
}
