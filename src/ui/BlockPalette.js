import { h } from './dom.js';
import { BLOCKS } from '../world/Voxel.js';
import { CATEGORIES } from '../world/data/blocks.js';
import { renderBlockIcon } from './BlockIcons.js';

const CATEGORY_TITLES = {
  earth: 'Earth',
  stone: 'Stone',
  sand: 'Sand',
  wood: 'Wood',
  plants: 'Plants',
  ice: 'Ice & Snow',
  magic: 'Magic',
  volcanic: 'Volcanic',
  ore: 'Ores',
};

/**
 * Creative block picker: every placeable block, grouped by category. Clicking a
 * block puts it into the currently selected hotbar slot. This is how the new
 * materials can be used (and inspected) before the survival inventory exists.
 */
export class BlockPalette {
  /** @param {HTMLCanvasElement} atlasCanvas */
  constructor(atlasCanvas) {
    this.atlasCanvas = atlasCanvas;
    this._icons = new Map();
  }

  _icon(block) {
    let url = this._icons.get(block.id);
    if (!url) {
      url = renderBlockIcon(this.atlasCanvas, block);
      this._icons.set(block.id, url);
    }
    return url;
  }

  /**
   * @param {{getInventory:()=>import('../player/PlayerInventory.js').PlayerInventory|null, assignBlock:(name:string)=>void}} actions
   */
  build(actions) {
    const inv = actions.getInventory();
    const hint = h('p', { class: 'muted', text: '' });
    const refreshHint = () => {
      hint.textContent = inv ? `Click a block to put it in hotbar slot ${inv.selected + 1} (currently: ${BLOCKS.find((b) => b.name === inv.slots[inv.selected])?.display ?? '-'}).` : '';
    };
    refreshHint();

    const sections = CATEGORIES.map((cat) => {
      const blocks = BLOCKS.filter((b) => b.category === cat && b.placeable && b.tiles);
      if (!blocks.length) return null;
      return h(
        'section',
        { class: 'palette-section' },
        h('h3', { text: CATEGORY_TITLES[cat] ?? cat }),
        h(
          'div',
          { class: 'palette-grid' },
          blocks.map((b) =>
            h(
              'button',
              {
                type: 'button',
                class: 'palette-block',
                title: b.display,
                'aria-label': b.display,
                dataset: { block: b.name },
                onClick: () => {
                  actions.assignBlock(b.name);
                  refreshHint();
                },
              },
              h('img', { src: this._icon(b), alt: '', draggable: 'false' }),
              h('span', { text: b.display }),
            ),
          ),
        ),
      );
    });
    return h('div', { class: 'palette' }, hint, sections);
  }
}
