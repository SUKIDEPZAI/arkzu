import { isSolid } from '../world/Voxel.js';

const EPS = 1e-4;

/** AABB (chân tại x,y,z; half-width hw; cao h) có chạm khối đặc không. */
export function collides(getBlock, x, y, z, hw, h) {
  const x0 = Math.floor(x - hw), x1 = Math.floor(x + hw);
  const y0 = Math.floor(y), y1 = Math.floor(y + h);
  const z0 = Math.floor(z - hw), z1 = Math.floor(z + hw);
  for (let by = y0; by <= y1; by++) for (let bz = z0; bz <= z1; bz++) for (let bx = x0; bx <= x1; bx++)
    if (isSolid(getBlock(bx, by, bz))) return true;
  return false;
}

/** Di chuyển theo từng trục, snap vào mặt khối. Trả về {onGround}. Sửa pos & vel tại chỗ. */
export function moveWithCollision(getBlock, pos, vel, dt, hw, h) {
  let onGround = false;
  const steps = Math.max(1, Math.ceil(dt / 0.02));
  const sdt = dt / steps;
  for (let i = 0; i < steps; i++) {
    // X
    let nx = pos.x + vel.x * sdt;
    if (collides(getBlock, nx, pos.y, pos.z, hw, h)) {
      nx = vel.x > 0 ? Math.floor(nx + hw) - hw - EPS : Math.floor(nx - hw) + 1 + hw + EPS;
      vel.x = 0;
    }
    pos.x = nx;
    // Z
    let nz = pos.z + vel.z * sdt;
    if (collides(getBlock, pos.x, pos.y, nz, hw, h)) {
      nz = vel.z > 0 ? Math.floor(nz + hw) - hw - EPS : Math.floor(nz - hw) + 1 + hw + EPS;
      vel.z = 0;
    }
    pos.z = nz;
    // Y
    let ny = pos.y + vel.y * sdt;
    if (collides(getBlock, pos.x, ny, pos.z, hw, h)) {
      if (vel.y < 0) { ny = Math.floor(ny) + 1 + EPS; onGround = true; }
      else ny = Math.floor(ny + h) - h - EPS;
      vel.y = 0;
    }
    pos.y = ny;
  }
  return { onGround };
}

export function boxOverlapsBlock(pos, hw, h, bx, by, bz) {
  return pos.x + hw > bx && pos.x - hw < bx + 1 && pos.y + h > by && pos.y < by + 1 && pos.z + hw > bz && pos.z - hw < bz + 1;
}
