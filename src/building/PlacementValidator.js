import { CHUNK_HEIGHT } from '../core/Config.js';
import { AIR, BLOCKS, isLiquid } from '../world/Voxel.js';
import { voxelIntersectsBody } from '../engine/Collision.js';

export const PlacementResult = Object.freeze({
  OK: 'ok',
  OUT_OF_WORLD: 'out_of_world',
  OCCUPIED: 'occupied',
  BLOCKED_BY_BODY: 'blocked_by_body',
  NOT_PLACEABLE: 'not_placeable',
  NOT_LOADED: 'not_loaded',
});

/**
 * Decides whether a block may be placed at a voxel position. Kept separate from
 * the interaction code because Phase 5 reuses it for building pieces.
 *
 * @param {{getVoxel:(x:number,y:number,z:number)=>number, getChunk?:Function}} world
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} blockId
 * @param {import('../engine/Collision.js').AABBBody[]} [bodies] bodies the block must not overlap
 * @returns {string} one of PlacementResult
 */
export function validatePlacement(world, x, y, z, blockId, bodies = []) {
  const def = BLOCKS[blockId];
  if (!def || blockId === AIR || !def.placeable) return PlacementResult.NOT_PLACEABLE;
  if (y < 1 || y >= CHUNK_HEIGHT) return PlacementResult.OUT_OF_WORLD;
  const existing = world.getVoxel(x, y, z);
  // Air and water can be built over; anything else is occupied.
  if (existing !== AIR && !isLiquid(existing)) return PlacementResult.OCCUPIED;
  if (def.solid) {
    for (const body of bodies) {
      if (voxelIntersectsBody(body, x, y, z)) return PlacementResult.BLOCKED_BY_BODY;
    }
  }
  return PlacementResult.OK;
}
