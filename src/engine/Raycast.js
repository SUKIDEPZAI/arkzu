/**
 * Voxel ray traversal (Amanatides & Woo DDA). Visits each cell the ray crosses
 * in order, so it never skips thin geometry and runs in O(distance).
 *
 * @param {{x:number,y:number,z:number}} origin
 * @param {{x:number,y:number,z:number}} direction  need not be normalised
 * @param {number} maxDistance
 * @param {(x:number,y:number,z:number) => boolean} isSolid  true for cells that stop the ray
 * @returns {null | {
 *   x:number, y:number, z:number,          // the cell that was hit
 *   nx:number, ny:number, nz:number,       // outward normal of the face that was entered
 *   px:number, py:number, pz:number,       // the cell in front of the face (where a block would be placed)
 *   distance:number
 * }}
 */
export function raycastVoxels(origin, direction, maxDistance, isSolid) {
  let dx = direction.x;
  let dy = direction.y;
  let dz = direction.z;
  const len = Math.hypot(dx, dy, dz);
  if (len === 0) return null;
  dx /= len;
  dy /= len;
  dz /= len;

  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);

  if (isSolid(x, y, z)) {
    // Origin is inside a solid cell: report it with a zero normal.
    return { x, y, z, nx: 0, ny: 0, nz: 0, px: x, py: y, pz: z, distance: 0 };
  }

  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  const stepZ = dz > 0 ? 1 : -1;
  const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : Infinity;
  let tMaxX = dx > 0 ? (x + 1 - origin.x) / dx : dx < 0 ? (origin.x - x) / -dx : Infinity;
  let tMaxY = dy > 0 ? (y + 1 - origin.y) / dy : dy < 0 ? (origin.y - y) / -dy : Infinity;
  let tMaxZ = dz > 0 ? (z + 1 - origin.z) / dz : dz < 0 ? (origin.z - z) / -dz : Infinity;

  let px = x;
  let py = y;
  let pz = z;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  let t = 0;

  // Hard iteration cap as a safety net against degenerate input (NaN etc.).
  const maxSteps = Math.ceil(maxDistance * 3) + 4;
  for (let i = 0; i < maxSteps; i++) {
    if (tMaxX <= tMaxY && tMaxX <= tMaxZ) {
      t = tMaxX;
      tMaxX += tDeltaX;
      px = x;
      py = y;
      pz = z;
      x += stepX;
      nx = -stepX;
      ny = 0;
      nz = 0;
    } else if (tMaxY <= tMaxZ) {
      t = tMaxY;
      tMaxY += tDeltaY;
      px = x;
      py = y;
      pz = z;
      y += stepY;
      nx = 0;
      ny = -stepY;
      nz = 0;
    } else {
      t = tMaxZ;
      tMaxZ += tDeltaZ;
      px = x;
      py = y;
      pz = z;
      z += stepZ;
      nx = 0;
      ny = 0;
      nz = -stepZ;
    }
    if (t > maxDistance) return null;
    if (isSolid(x, y, z)) return { x, y, z, nx, ny, nz, px, py, pz, distance: t };
  }
  return null;
}
