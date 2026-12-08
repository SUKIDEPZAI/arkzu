import { h } from './dom.js';
import { BlockIds, BLOCKS } from '../world/Voxel.js';
import { HOTBAR_SLOTS } from '../player/PlayerInventory.js';
import { renderBlockIcon } from './BlockIcons.js';

/**
 * In-game overlay: crosshair, hotbar, health/stamina bars, target name,
 * FPS/position line and the underwater tint. The DOM is built once; update()
 * only writes values that changed, so it costs almost nothing per frame.
 */
export class HUD {
  /**
   * @param {{bus: import('../core/EventBus.js').EventBus, atlasCanvas: HTMLCanvasElement}} deps
   */
  constructor({ bus, atlasCanvas }) {
    this.bus = bus;
    this.atlasCanvas = atlasCanvas;
    this.iconCache = new Map();
    this.showFps = true;
    this.debug = false;
    this._last = {};

    this.info = h('div', { class: 'hud-info' });
    this.crosshair = h('div', { class: 'crosshair' }, h('i'), h('i'));
    this.targetEl = h('div', { class: 'hud-target' });
    this.hurtFlash = h('div', { class: 'hurt-flash' });
    this.waterTint = h('div', { class: 'water-tint' });

    this.healthFill = h('div', { class: 'bar-fill' });
    this.healthText = h('span', { class: 'bar-text' });
    this.staminaFill = h('div', { class: 'bar-fill' });
    this.bars = h(
      'div',
      { class: 'hud-bars' },
      h('div', { class: 'bar bar-health', title: 'Health' }, this.healthFill, this.healthText),
      h('div', { class: 'bar bar-stamina', title: 'Stamina' }, this.staminaFill),
    );

    this.slotEls = [];
    this.hotbar = h('div', { class: 'hotbar' });
    for (let i = 0; i < HOTBAR_SLOTS; i++) {
      const icon = h('img', { class: 'slot-icon', alt: '', draggable: 'false' });
      const slot = h(
        'button',
        {
          class: 'slot',
          type: 'button',
          tabindex: '-1',
          'aria-label': `Hotbar slot ${i + 1}`,
          onPointerDown: (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.bus.emit('input:hotbar-select', { slot: i });
          },
        },
        icon,
        h('span', { class: 'slot-key', text: String(i + 1) }),
      );
      this.slotEls.push({ slot, icon });
      this.hotbar.append(slot);
    }

    this.el = h(
      'div',
      { class: 'hud hidden' },
      this.waterTint,
      this.hurtFlash,
      this.info,
      this.crosshair,
      this.targetEl,
      this.bars,
      this.hotbar,
    );
  }

  setVisible(visible) {
    this.el.classList.toggle('hidden', !visible);
  }

  setShowFps(v) {
    this.showFps = v;
    this._last.info = null;
  }

  setDebug(v) {
    this.debug = v;
    this._last.info = null;
  }

  flashHurt() {
    this.hurtFlash.classList.remove('go');
    void this.hurtFlash.offsetWidth; // restart the CSS animation
    this.hurtFlash.classList.add('go');
  }

  _icon(name) {
    let url = this.iconCache.get(name);
    if (!url) {
      url = renderBlockIcon(this.atlasCanvas, BLOCKS[BlockIds[name]]);
      this.iconCache.set(name, url);
    }
    return url;
  }

  /** @param {string[]} names block names per slot @param {number} selected */
  setHotbar(names, selected) {
    names.forEach((name, i) => {
      const { slot, icon } = this.slotEls[i];
      if (icon.dataset.block !== name) {
        icon.src = this._icon(name);
        icon.dataset.block = name;
        slot.title = BLOCKS[BlockIds[name]].display;
      }
      slot.classList.toggle('selected', i === selected);
    });
  }

  /**
   * @param {object} s
   * @param {number} s.health @param {number} s.maxHealth
   * @param {number} s.stamina @param {number} s.maxStamina
   * @param {string|null} s.targetName
   * @param {boolean} s.underwater
   * @param {number} s.fps
   * @param {{x:number,y:number,z:number}} s.pos
   * @param {string} s.clock
   * @param {string} s.view
   * @param {{loaded:number, meshed:number, triangles:number}} s.chunks
   * @param {{drawCalls:number, triangles:number}} s.render
   */
  update(s) {
    const last = this._last;

    const hp = Math.round((s.health / s.maxHealth) * 100);
    if (hp !== last.hp) {
      last.hp = hp;
      this.healthFill.style.width = `${hp}%`;
      this.healthText.textContent = String(Math.ceil(s.health));
      this.bars.classList.toggle('low', hp <= 25);
    }
    const st = Math.round((s.stamina / s.maxStamina) * 100);
    if (st !== last.st) {
      last.st = st;
      this.staminaFill.style.width = `${st}%`;
    }
    if (s.targetName !== last.target) {
      last.target = s.targetName;
      this.targetEl.textContent = s.targetName ?? '';
    }
    if (s.underwater !== last.underwater) {
      last.underwater = s.underwater;
      this.waterTint.classList.toggle('on', s.underwater);
    }

    let text = '';
    if (this.showFps || this.debug) text = `${Math.round(s.fps)} FPS · ${s.clock}`;
    if (this.debug) {
      text +=
        `\nXYZ ${s.pos.x.toFixed(1)} ${s.pos.y.toFixed(1)} ${s.pos.z.toFixed(1)}` +
        `\nChunks ${s.chunks.meshed}/${s.chunks.loaded} · Draw ${s.render.drawCalls} · Tris ${Math.round(s.render.triangles / 1000)}k` +
        `\nView: ${s.view}`;
    }
    if (text !== last.info) {
      last.info = text;
      this.info.textContent = text;
      this.info.classList.toggle('hidden', text === '');
    }
  }
}
