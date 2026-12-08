/**
 * Axis-aligned bounding box collision against the voxel grid.
 *
 * Bodies are described by a "feet-centre" position, a width (x/z extent) and a
 * height. Movement is resolved one axis at a time in sub-steps no larger than
 * MAX_STEP, so a fast body can never tunnel through a one-block wall.
 */

const EPS = 1e-7;
const SKIN = 1e-4; // gap left between a body and the surface it rests against
const MAX_STEP = 0.4;

export class AABBBody {
  constructor(width = 0.6, height = 1.8) {
    this.width = width;
    this.height = height;
    this.position = { x: 0, y: 0, z: 0 }; // feet centre
    this.velocity = { x: 0, y: 0, z: 0 };
    this.onGround = false;
    this.inWater = false;
    this.headInWater = false;
    this.hitCeiling = false;
  }

  get halfWidth() {
    return this.width / 2;
  }
}

/**
 * Moves `body` by `delta` along one axis, stopping at solid voxels.
 * @param {AABBBody} body
 * @param {'x'|'y'|'z'} axis
 * @param {number} delta
 * @param {(x:number,y:number,z:number)=>boolean} isSolid
 * @returns {boolean} true if movement was blocked
 */
export function moveAxis(body, axis, delta, isSolid) {
  if (delta === 0) return false;
  const p = body.position;
  const hw = body.halfWidth;
  const h = body.height;
  let remaining = delta;

  while (Math.abs(remaining) > 1e-9) {
    const step = Math.sign(remaining) * Math.min(Math.abs(remaining), MAX_STEP);
    remaining -= step;
    p[axis] += step;

    const x0 = Math.floor(p.x - hw + EPS);
    const x1 = Math.floor(p.x + hw - EPS);
    const y0 = Math.floor(p.y + EPS);
    const y1 = Math.floor(p.y + h - EPS);
    const z0 = Math.floor(p.z - hw + EPS);
    const z1 = Math.floor(p.z + hw - EPS);

    let limit = null; // the tightest position this body may occupy on `axis`
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          if (!isSolid(x, y, z)) continue;
          let candidate;
          if (axis === 'x') candidate = step > 0 ? x - hw - SKIN : x + 1 + hw + SKIN;
          else if (axis === 'y') candidate = step > 0 ? y - h - SKIN : y + 1 + SKIN;
          else candidate = step > 0 ? z - hw - SKIN : z + 1 + hw + SKIN;
          if (limit === null || (step > 0 ? candidate < limit : candidate > limit)) limit = candidate;
        }
      }
    }
    if (limit !== null) {
      p[axis] = limit;
      return true;
    }
  }
  return false;
}

/** True if the body's box overlaps any solid voxel. */
export function overlapsSolid(body, isSolid) {
  const p = body.position;
  const hw = body.halfWidth;
  for (let y = Math.floor(p.y + EPS); y <= Math.floor(p.y + body.height - EPS); y++) {
    for (let z = Math.floor(p.z - hw + EPS); z <= Math.floor(p.z + hw - EPS); z++) {
      for (let x = Math.floor(p.x - hw + EPS); x <= Math.floor(p.x + hw - EPS); x++) {
        if (isSolid(x, y, z)) return true;
      }
    }
  }
  return false;
}

/** True if the unit voxel (vx, vy, vz) intersects the body's box. */
export function voxelIntersectsBody(body, vx, vy, vz) {
  const p = body.position;
  const hw = body.halfWidth;
  return (
    vx < p.x + hw - EPS &&
    vx + 1 > p.x - hw + EPS &&
    vy < p.y + body.height - EPS &&
    vy + 1 > p.y + EPS &&
    vz < p.z + hw - EPS &&
    vz + 1 > p.z - hw + EPS
  );
}
