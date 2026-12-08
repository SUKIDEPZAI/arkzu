import { DEFAULT_HOTBAR } from '../core/Config.js';
import { BLOCKS, BlockIds } from '../world/Voxel.js';

export const HOTBAR_SLOTS = 9;

const isPlaceable = (name) => {
  const id = BlockIds[name];
  return id !== undefined && BLOCKS[id].placeable && name !== 'air';
};

/**
 * Phase 1: a creative-style hotbar - nine slots, each naming a block type with
 * an unlimited supply. Phase 4 replaces the unlimited supply with real item
 * stacks (Inventory/Item/ItemManager) while keeping this selection API, which
 * the HUD and interaction code already use.
 */
export class PlayerInventory {
  /** @param {import('../core/EventBus.js').EventBus} [bus] */
  constructor(bus = null) {
    this.bus = bus;
    this.slots = DEFAULT_HOTBAR.slice(0, HOTBAR_SLOTS);
    this.selected = 0;
  }

  get selectedName() {
    return this.slots[this.selected];
  }

  get selectedBlockId() {
    return BlockIds[this.selectedName] ?? 0;
  }

  _changed() {
    this.bus?.emit('hotbar:changed', { slots: this.slots, selected: this.selected });
  }

  select(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.slots.length) return false;
    this.selected = index;
    this._changed();
    return true;
  }

  scroll(delta) {
    const n = this.slots.length;
    this.selected = (((this.selected + delta) % n) + n) % n;
    this._changed();
  }

  setSlot(index, blockName) {
    if (index < 0 || index >= this.slots.length || !isPlaceable(blockName)) return false;
    this.slots[index] = blockName;
    this._changed();
    return true;
  }

  /** Middle-click: select the slot already holding this block, else overwrite the current slot. */
  pickBlock(blockName) {
    if (!isPlaceable(blockName)) return false;
    const existing = this.slots.indexOf(blockName);
    if (existing >= 0) this.selected = existing;
    else this.slots[this.selected] = blockName;
    this._changed();
    return true;
  }

  serialize() {
    return { hotbar: this.slots.slice(), selected: this.selected };
  }

  restore(data) {
    if (!data) return;
    if (Array.isArray(data.hotbar) && data.hotbar.length === this.slots.length && data.hotbar.every(isPlaceable)) {
      this.slots = data.hotbar.slice();
    }
    if (Number.isInteger(data.selected) && data.selected >= 0 && data.selected < this.slots.length) {
      this.selected = data.selected;
    }
    this._changed();
  }
}
