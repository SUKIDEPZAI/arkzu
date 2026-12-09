import { h, clear } from './dom.js';
import { HUD } from './HUD.js';
import { MainMenu } from './MainMenu.js';
import { PauseMenu } from './PauseMenu.js';
import { SettingsPanel } from './SettingsPanel.js';
import { Notifications } from './Notifications.js';
import { BlockPalette } from './BlockPalette.js';

const TIPS = [
  'Hold left click (or the ⛏ button) to break blocks.',
  'Press V to switch between first and third person.',
  'Sprinting drains stamina - it recovers when you stop.',
  'Water slows you down; hold Jump to swim up.',
  'Middle click a block to copy it into your hotbar.',
  'Press B to open the block palette and pick any block for your hotbar.',
];

/**
 * Owns every DOM screen and overlay and decides which are visible:
 *   menu | loading | hud (+ pause overlay) , plus one modal dialog on top.
 * Talks to the game only through the `actions` object and the event bus.
 */
export class UIManager {
  /**
   * @param {object} deps
   * @param {HTMLElement} deps.root
   * @param {import('../core/EventBus.js').EventBus} deps.bus
   * @param {import('../core/AssetManager.js').AssetManager} deps.assets
   * @param {object} deps.actions game callbacks (see Game._buildActions)
   */
  constructor({ root, bus, assets, actions }) {
    this.root = root;
    this.bus = bus;
    this.actions = actions;
    this.notifications = new Notifications();
    this.hud = new HUD({ bus, atlasCanvas: assets.atlasCanvas });
    this.menu = new MainMenu(this);
    this.pause = new PauseMenu(this);
    this.settingsPanel = new SettingsPanel(actions);
    this.blockPalette = new BlockPalette(assets.atlasCanvas);

    this.loadingTitle = h('h2', { class: 'screen-title' });
    this.loadingFill = h('div', { class: 'bar-fill' });
    this.loadingTip = h('p', { class: 'muted' });
    this.loadingEl = h(
      'div',
      { class: 'screen loading hidden' },
      h('div', { class: 'menu-card compact' }, this.loadingTitle, h('div', { class: 'bar loading-bar' }, this.loadingFill), this.loadingTip),
    );

    this.dialogTitle = h('h2', { class: 'dialog-title' });
    this.dialogBody = h('div', { class: 'dialog-body' });
    this.dialogEl = h(
      'div',
      {
        class: 'dialog-backdrop hidden',
        onPointerDown: (e) => {
          if (e.target === this.dialogEl) this.closeDialog();
        },
      },
      h(
        'div',
        { class: 'dialog', role: 'dialog', 'aria-modal': 'true' },
        h('header', {}, this.dialogTitle, h('button', { class: 'dialog-close', type: 'button', 'aria-label': 'Close', onClick: () => this.closeDialog() }, '✕')),
        this.dialogBody,
      ),
    );

    root.append(this.hud.el, this.menu.el, this.loadingEl, this.pause.el, this.dialogEl, this.notifications.el);
    this._onKey = (e) => {
      if (e.code === 'Escape' && this.isDialogOpen) this.closeDialog();
    };
    window.addEventListener('keydown', this._onKey);
  }

  /** Marks the UI as touch-oriented so CSS can reposition the HUD. */
  setTouchMode(on) {
    this.root.classList.toggle('touch-ui', on);
  }

  // ---- screens -----------------------------------------------------------

  showMenu() {
    this.closeDialog();
    this.hud.setVisible(false);
    this.pause.setVisible(false);
    this.loadingEl.classList.add('hidden');
    this.menu.setVisible(true);
    this.menu.refresh();
  }

  showLoading(worldName) {
    this.closeDialog();
    this.menu.setVisible(false);
    this.pause.setVisible(false);
    this.hud.setVisible(false);
    this.loadingTitle.textContent = `Entering ${worldName}`;
    this.loadingFill.style.width = '0%';
    this.loadingTip.textContent = `Tip: ${TIPS[Math.floor(Math.random() * TIPS.length)]}`;
    this.loadingEl.classList.remove('hidden');
  }

  setLoadingProgress(fraction) {
    this.loadingFill.style.width = `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%`;
  }

  showHud() {
    this.closeDialog();
    this.menu.setVisible(false);
    this.loadingEl.classList.add('hidden');
    this.pause.setVisible(false);
    this.hud.setVisible(true);
  }

  showPause() {
    this.pause.setVisible(true);
  }

  hidePause() {
    this.closeDialog();
    this.pause.setVisible(false);
  }

  // ---- dialogs -----------------------------------------------------------

  get isDialogOpen() {
    return !this.dialogEl.classList.contains('hidden');
  }

  openDialog(title, content) {
    this.dialogTitle.textContent = title;
    clear(this.dialogBody).append(content);
    this.dialogEl.classList.remove('hidden');
  }

  closeDialog() {
    this.dialogEl.classList.add('hidden');
    clear(this.dialogBody);
  }

  openBlockPalette() {
    this.openDialog('Blocks', this.blockPalette.build(this.actions));
  }

  openSettings() {
    this.openDialog('Settings', this.settingsPanel.build());
  }

  showGoodbye() {
    this.openDialog(
      'Thanks for playing',
      h(
        'div',
        { class: 'form' },
        h('p', { text: 'Your progress is saved. Browsers do not let a page close itself, so you can close this tab or window now.' }),
        h('button', { class: 'btn btn-primary', type: 'button', onClick: () => this.closeDialog() }, 'Back to menu'),
      ),
    );
  }

  /** Replaces the whole UI with a blocking error (e.g. WebGL2 unavailable). */
  showFatal(title, message) {
    clear(this.root).append(
      h('div', { class: 'screen fatal' }, h('div', { class: 'menu-card compact' }, h('h2', { class: 'screen-title', text: title }), h('p', { text: message }))),
    );
  }

  dispose() {
    window.removeEventListener('keydown', this._onKey);
  }
}
