import { isSolid } from '../world/Voxel.js';

/** Voxel DDA (Amanatides–Woo). Trả {x,y,z,nx,ny,nz,dist,id} hoặc null. dir phải chuẩn hoá. */
export function castRay(getBlock, o, d, maxDist) {
  let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
  const sx = d.x > 0 ? 1 : -1, sy = d.y > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1;
  const tdx = d.x !== 0 ? Math.abs(1 / d.x) : Infinity;
  const tdy = d.y !== 0 ? Math.abs(1 / d.y) : Infinity;
  const tdz = d.z !== 0 ? Math.abs(1 / d.z) : Infinity;
  let tx = d.x > 0 ? (x + 1 - o.x) * tdx : d.x < 0 ? (o.x - x) * tdx : Infinity;
  let ty = d.y > 0 ? (y + 1 - o.y) * tdy : d.y < 0 ? (o.y - y) * tdy : Infinity;
  let tz = d.z > 0 ? (z + 1 - o.z) * tdz : d.z < 0 ? (o.z - z) * tdz : Infinity;
  let nx = 0, ny = 0, nz = 0, t = 0;
  for (;;) {
    const id = getBlock(x, y, z);
    if (isSolid(id)) return { x, y, z, nx, ny, nz, dist: t, id };
    if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; nx = -sx; ny = 0; nz = 0; }
    else if (ty < tz)       { y += sy; t = ty; ty += tdy; nx = 0; ny = -sy; nz = 0; }
    else                    { z += sz; t = tz; tz += tdz; nx = 0; ny = 0; nz = -sz; }
    if (t > maxDist) return null;
  }
}
