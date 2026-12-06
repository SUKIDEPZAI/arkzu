import { CONFIG } from '../core/Config.js';
import { moveWithCollision } from '../engine/Collision.js';

const P = CONFIG.player;

export class PlayerController {
  constructor(player, input, world, settings) {
    this.player = player; this.input = input; this.world = world; this.settings = settings;
  }
  update(dt) {
    const p = this.player, inp = this.input;
    // Nhìn
    const look = inp.consumeLook();
    const sens = 0.0022 * this.settings.values.sensitivity;
    p.yaw -= look.x * sens;
    p.pitch = Math.max(-1.5, Math.min(1.5, p.pitch - look.y * sens));
    // Di chuyển theo hướng nhìn
    const mv = inp.getMove();
    const len = Math.hypot(mv.x, mv.y);
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    let wx = 0, wz = 0;
    if (len > 0.01) {
      const k = len > 1 ? 1 / len : 1;
      const fx = mv.y * k, rx = mv.x * k;
      wx = -sin * fx + cos * rx;
      wz = -cos * fx - sin * rx;
    }
    const moving = len > 0.01;
    const wantRun = inp.isRunning() && moving;
    p.running = wantRun && p.stamina > (p.running ? 0 : P.staminaMinToRun);
    const speed = p.running ? P.runSpeed : P.walkSpeed;
    const accel = p.onGround ? 14 : 4;
    const t = Math.min(1, accel * dt);
    p.vel.x += (wx * speed - p.vel.x) * t;
    p.vel.z += (wz * speed - p.vel.z) * t;
    // Nhảy + trọng lực
    if (inp.consumeJump() && p.onGround) { p.vel.y = P.jumpSpeed; p.onGround = false; }
    p.vel.y = Math.max(-P.terminalVelocity, p.vel.y - P.gravity * dt);
    const res = moveWithCollision((x, y, z) => this.world.getBlock(x, y, z), p.pos, p.vel, dt, P.halfWidth, P.height);
    p.onGround = res.onGround;
    p.speed = Math.hypot(p.vel.x, p.vel.z);
    // Stamina
    if (p.running && p.speed > 1) p.stamina = Math.max(0, p.stamina - P.staminaDrain * dt);
    else p.stamina = Math.min(P.staminaMax, p.stamina + P.staminaRegen * dt);
    if (p.pos.y < -20) { // rơi khỏi thế giới → hồi sinh trên mặt đất
      const sy = this.world.topSolidY(Math.floor(p.pos.x), Math.floor(p.pos.z)) + 1.5;
      p.teleport(p.pos.x, sy, p.pos.z);
    }
  }
}
