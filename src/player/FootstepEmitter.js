/**
 * Emits 'player:step' ({id}) every STRIDE blocks walked on solid ground, with the
 * id of the block underfoot, so audio can play that material's footstep.
 * Pure logic (no audio, no DOM): the block lookup is injected.
 */
export const STRIDE = 2.2;

export class FootstepEmitter {
  /**
   * @param {import('../core/EventBus.js').EventBus} bus
   * @param {(x:number,y:number,z:number)=>number} getVoxel
   */
  constructor(bus, getVoxel) {
    this.bus = bus;
    this.getVoxel = getVoxel;
    this._distance = 0;
    this._lastX = null;
    this._lastZ = null;
  }

  reset() {
    this._distance = 0;
    this._lastX = null;
    this._lastZ = null;
  }

  /** Call once per physics step. @param {import('./Player.js').Player} player */
  update(player) {
    const b = player.body;
    const { x, y, z } = b.position;
    if (this._lastX === null) {
      this._lastX = x;
      this._lastZ = z;
      return;
    }
    const d = Math.hypot(x - this._lastX, z - this._lastZ);
    this._lastX = x;
    this._lastZ = z;
    if (!b.onGround || b.inWater || d > 2) {
      // Airborne, swimming or teleported: no footsteps, and restart the stride.
      if (d > 2) this._distance = 0;
      return;
    }
    this._distance += d;
    if (this._distance < STRIDE) return;
    this._distance -= STRIDE;
    const id = this.getVoxel(Math.floor(x), Math.floor(y - 0.1), Math.floor(z));
    if (id) this.bus.emit('player:step', { id });
  }
}
