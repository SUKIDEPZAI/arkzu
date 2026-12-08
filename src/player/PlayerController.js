import { PLAYER } from '../core/Config.js';
import { MAX_PITCH } from '../engine/Camera.js';
import { stepBody } from '../engine/Physics.js';

const GROUND_ACCEL = 60;
const AIR_ACCEL = 14;
const WATER_ACCEL = 20;
const AUTO_JUMP_COOLDOWN = 0.25;

const approach = (value, target, maxDelta) => {
  if (value < target) return Math.min(value + maxDelta, target);
  return Math.max(value - maxDelta, target);
};

/**
 * Turns input into player movement: walking, sprinting (stamina-limited),
 * jumping, swimming, optional auto-jump for touch, fall damage and landing.
 *
 *   applyLook()   once per rendered frame (instant, low-latency camera)
 *   update(dt)    once per fixed physics step
 */
export class PlayerController {
  /**
   * @param {import('./Player.js').Player} player
   * @param {import('../controls/InputManager.js').InputManager} input
   * @param {{isSolid:Function,isLiquid:Function}} world
   * @param {import('../core/EventBus.js').EventBus} bus
   */
  constructor(player, input, world, bus) {
    this.player = player;
    this.input = input;
    // Physics passes these around as bare functions, so never hand it a class
    // instance's methods directly (they would lose `this`). One adapter, built once.
    this.world = {
      isSolid: (x, y, z) => world.isSolid(x, y, z),
      isLiquid: (x, y, z) => world.isLiquid(x, y, z),
    };
    this.bus = bus;
    this.autoJump = false;
    this._move = { x: 0, z: 0 };
    this._look = { x: 0, y: 0 };
    this._fallStartY = player.position.y;
    this._autoJumpCooldown = 0;
  }

  /** Call after teleporting/respawning so the move is not counted as a fall. */
  resetFall() {
    this._fallStartY = this.player.position.y;
  }

  applyLook() {
    const p = this.player;
    this.input.consumeLook(this._look);
    if (this._look.x === 0 && this._look.y === 0) return;
    p.yaw -= this._look.x;
    p.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, p.pitch - this._look.y));
    // Keep yaw bounded so float precision never degrades over long sessions.
    if (p.yaw > Math.PI * 2 || p.yaw < -Math.PI * 2) p.yaw %= Math.PI * 2;
  }

  update(dt) {
    const player = this.player;
    const body = player.body;
    const pos = body.position;
    const vel = body.velocity;

    player.prev.x = pos.x;
    player.prev.y = pos.y;
    player.prev.z = pos.z;

    const move = this.input.getMove(this._move);
    const moveLen = Math.hypot(move.x, move.z);
    const moving = moveLen > 0.05;

    player.sprinting = moving && this.input.sprint && player.stats.canSprint() && !body.inWater;
    let speed = player.sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    if (body.inWater) speed *= PLAYER.waterSpeedFactor;

    // Forward = (-sin yaw, -cos yaw); right = (cos yaw, -sin yaw).
    const sinY = Math.sin(player.yaw);
    const cosY = Math.cos(player.yaw);
    const wishX = -sinY * move.z + cosY * move.x;
    const wishZ = -cosY * move.z - sinY * move.x;
    const accel = (body.inWater ? WATER_ACCEL : body.onGround ? GROUND_ACCEL : AIR_ACCEL) * dt;
    vel.x = approach(vel.x, wishX * speed, accel);
    vel.z = approach(vel.z, wishZ * speed, accel);

    // Vertical intent.
    this._autoJumpCooldown = Math.max(0, this._autoJumpCooldown - dt);
    if (this.input.jump) {
      if (body.inWater) {
        vel.y = Math.min(PLAYER.swimUpSpeed, vel.y + 24 * dt);
      } else if (body.onGround) {
        vel.y = PLAYER.jumpVelocity;
        body.onGround = false;
      }
    } else if (this.autoJump && moving && body.onGround && this._autoJumpCooldown === 0 && this._blockedByStep(wishX, wishZ)) {
      vel.y = PLAYER.jumpVelocity;
      body.onGround = false;
      this._autoJumpCooldown = AUTO_JUMP_COOLDOWN;
    }

    const result = stepBody(body, dt, this.world, PLAYER);

    // Fall damage: distance fallen from the highest point since last on solid ground.
    if (result.landed) {
      const fell = this._fallStartY - pos.y;
      if (!body.inWater && fell > PLAYER.fallDamageThreshold) {
        const dmg = Math.ceil((fell - PLAYER.fallDamageThreshold) * PLAYER.fallDamagePerBlock);
        player.stats.damage(dmg);
        this.bus.emit('player:hurt', { amount: dmg, cause: 'fall' });
      } else if (result.impactSpeed > 8) {
        this.bus.emit('player:landed', { speed: result.impactSpeed });
      }
    }
    if (body.onGround || body.inWater) this._fallStartY = pos.y;
    else this._fallStartY = Math.max(this._fallStartY, pos.y);

    player.stats.update(dt, player.sprinting);
    if (player.stats.dead) this.bus.emit('player:died');
  }

  /** True when a one-block ledge is directly ahead and there is room to hop onto it. */
  _blockedByStep(wishX, wishZ) {
    const len = Math.hypot(wishX, wishZ);
    if (len < 0.01) return false;
    const pos = this.player.body.position;
    const reach = this.player.body.halfWidth + 0.2;
    const ax = pos.x + (wishX / len) * reach;
    const az = pos.z + (wishZ / len) * reach;
    const fy = Math.floor(pos.y + 0.05);
    const bx = Math.floor(ax);
    const bz = Math.floor(az);
    const w = this.world;
    return w.isSolid(bx, fy, bz) && !w.isSolid(bx, fy + 1, bz) && !w.isSolid(bx, fy + 2, bz) && !w.isSolid(Math.floor(pos.x), fy + 3, Math.floor(pos.z));
  }
}
