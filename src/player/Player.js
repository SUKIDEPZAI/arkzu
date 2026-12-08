import { PLAYER } from '../core/Config.js';
import { AABBBody } from '../engine/Collision.js';
import { PlayerStats } from './PlayerStats.js';
import { PlayerInventory } from './PlayerInventory.js';

/**
 * Player data container: physical body, orientation, vitals and hotbar.
 * Behaviour lives in PlayerController (movement), PlayerInteraction (blocks)
 * and PlayerAnimation (model), so each can evolve independently.
 */
export class Player {
  /** @param {import('../core/EventBus.js').EventBus} [bus] */
  constructor(bus = null) {
    this.body = new AABBBody(PLAYER.width, PLAYER.height);
    this.stats = new PlayerStats();
    this.inventory = new PlayerInventory(bus);
    this.yaw = 0;
    this.pitch = 0;
    this.sprinting = false;
    /** 0..1 arm-swing animation trigger, set by interaction and decayed by the animator. */
    this.swing = 0;
    /** Position at the previous fixed step, for render interpolation. */
    this.prev = { x: 0, y: 0, z: 0 };
    this.spawn = { x: 0.5, y: 40, z: 0.5 };
  }

  get position() {
    return this.body.position;
  }

  /** Horizontal speed in blocks/second. */
  get speed() {
    return Math.hypot(this.body.velocity.x, this.body.velocity.z);
  }

  teleport(x, y, z) {
    const p = this.body.position;
    p.x = x;
    p.y = y;
    p.z = z;
    this.prev.x = x;
    this.prev.y = y;
    this.prev.z = z;
    const v = this.body.velocity;
    v.x = v.y = v.z = 0;
    this.body.onGround = false;
  }

  /** Eye position blended between the last two physics steps (alpha 0..1). */
  eyePosition(alpha, out) {
    const p = this.body.position;
    out.x = this.prev.x + (p.x - this.prev.x) * alpha;
    out.y = this.prev.y + (p.y - this.prev.y) * alpha + PLAYER.eyeHeight;
    out.z = this.prev.z + (p.z - this.prev.z) * alpha;
    return out;
  }

  /** Interpolated feet position. */
  feetPosition(alpha, out) {
    const p = this.body.position;
    out.x = this.prev.x + (p.x - this.prev.x) * alpha;
    out.y = this.prev.y + (p.y - this.prev.y) * alpha;
    out.z = this.prev.z + (p.z - this.prev.z) * alpha;
    return out;
  }

  respawn() {
    this.stats.reset();
    this.teleport(this.spawn.x, this.spawn.y, this.spawn.z);
  }

  serialize() {
    const p = this.body.position;
    return {
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: this.yaw,
      pitch: this.pitch,
      ...this.stats.serialize(),
    };
  }
}
