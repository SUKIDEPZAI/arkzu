import { BLOCK_DEFS } from '../world/Voxel.js';
import { CONFIG } from '../core/Config.js';

const hex = (n) => '#' + n.toString(16).padStart(6, '0');

export class HUD {
  constructor(bus, player) {
    this.bus = bus; this.player = player;
    this.root = document.getElementById('hud');
    this.hp = document.getElementById('bar-health');
    this.sp = document.getElementById('bar-stamina');
    this.prompt = document.getElementById('prompt');
    this.debug = document.getElementById('debug');
    this.hotbarEl = document.getElementById('hotbar');
    this.slots = [];
    this.last = { hp: -1, sp: -1, prompt: null };
    this.buildHotbar();
    bus.on('hotbar:changed', () => this.refreshHotbar());
  }
  buildHotbar() {
    this.hotbarEl.innerHTML = '';
    this.slots = this.player.hotbar.map((id, i) => {
      const s = document.createElement('div'); s.className = 'slot';
      s.title = BLOCK_DEFS[id].name;
      s.innerHTML = `<b style="background:${hex(BLOCK_DEFS[id].top)}"></b><small>${i + 1}</small>`;
      s.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.bus.emit('action:hotbar', i); });
      this.hotbarEl.appendChild(s); return s;
    });
    this.refreshHotbar();
  }
  refreshHotbar() { this.slots.forEach((s, i) => s.classList.toggle('sel', i === this.player.selected)); }
  setVisible(v) { this.root.classList.toggle('hidden', !v); }
  update(promptText, fps, extra) {
    const hp = Math.round((this.player.health / CONFIG.player.healthMax) * 100);
    const sp = Math.round((this.player.stamina / CONFIG.player.staminaMax) * 100);
    if (hp !== this.last.hp) { this.hp.style.width = hp + '%'; this.last.hp = hp; }
    if (sp !== this.last.sp) { this.sp.style.width = sp + '%'; this.last.sp = sp; }
    if (promptText !== this.last.prompt) { this.prompt.textContent = promptText; this.last.prompt = promptText; }
    this.debug.textContent = `${fps} FPS · ${extra}`;
  }
}
