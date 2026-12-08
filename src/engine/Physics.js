import { moveAxis } from './Collision.js';

/**
 * Integrates one body for one fixed timestep: gravity (reduced in water),
 * terminal velocity, then collision-resolved movement on each axis.
 *
 * Horizontal velocity is set by whoever controls the body (player input, AI);
 * this function only owns the vertical axis and the collision response.
 *
 * @param {import('./Collision.js').AABBBody} body
 * @param {number} dt seconds
 * @param {{isSolid:Function,isLiquid:Function}} world
 * @param {{gravity:number,waterGravity:number,terminalVelocity:number}} params
 * @returns {{landed:boolean, impactSpeed:number}}
 */
export function stepBody(body, dt, world, params) {
  const p = body.position;
  const v = body.velocity;

  body.inWater = world.isLiquid(Math.floor(p.x), Math.floor(p.y + 0.4), Math.floor(p.z));
  body.headInWater = world.isLiquid(Math.floor(p.x), Math.floor(p.y + body.height - 0.18), Math.floor(p.z));

  const g = body.inWater ? params.waterGravity : params.gravity;
  v.y -= g * dt;
  if (body.inWater) {
    // Water drag: sink slowly, damp horizontal speed.
    v.y = Math.max(v.y, -3.2);
    const drag = Math.max(0, 1 - 3 * dt);
    v.x *= drag;
    v.z *= drag;
  }
  if (v.y < -params.terminalVelocity) v.y = -params.terminalVelocity;

  // NOTE: `world.isSolid` is used as a bare function here, so `world` must supply
  // functions that do not depend on `this` (PlayerController wraps ChunkManager for that).
  const isSolid = world.isSolid;
  moveAxis(body, 'x', v.x * dt, isSolid) && (v.x = 0);
  moveAxis(body, 'z', v.z * dt, isSolid) && (v.z = 0);

  const wasFalling = v.y < 0;
  const impactSpeed = -v.y;
  const blockedY = moveAxis(body, 'y', v.y * dt, isSolid);
  let landed = false;
  body.hitCeiling = false;
  if (blockedY) {
    if (wasFalling) {
      body.onGround = true;
      landed = true;
    } else {
      body.hitCeiling = true;
    }
    v.y = 0;
  } else {
    body.onGround = false;
  }
  return { landed, impactSpeed: landed ? impactSpeed : 0 };
}
