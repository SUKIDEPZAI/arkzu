import { h } from './dom.js';
import { buildControlsPanel } from './ControlsPanel.js';

/** Overlay shown while the game is paused. Every button is wired. */
export class PauseMenu {
  /** @param {import('./UIManager.js').UIManager} ui */
  constructor(ui) {
    const { actions } = ui;
    this.el = h(
      'div',
      { class: 'screen pause hidden' },
      h(
        'div',
        { class: 'menu-card compact' },
        h('h2', { class: 'screen-title', text: 'Paused' }),
        h(
          'nav',
          { class: 'menu-buttons' },
          h('button', { class: 'btn btn-primary', type: 'button', onClick: () => actions.resume() }, 'Resume'),
          h('button', { class: 'btn', type: 'button', onClick: () => ui.openBlockPalette() }, 'Blocks'),
          h('button', { class: 'btn', type: 'button', onClick: () => ui.openSettings() }, 'Settings'),
          h('button', { class: 'btn', type: 'button', onClick: () => ui.openDialog('Controls', buildControlsPanel()) }, 'Controls'),
          h('button', { class: 'btn', type: 'button', onClick: () => actions.saveNow() }, 'Save game'),
          h('button', { class: 'btn btn-quiet', type: 'button', onClick: () => actions.saveAndQuit() }, 'Save & quit to menu'),
        ),
      ),
    );
  }

  setVisible(visible) {
    this.el.classList.toggle('hidden', !visible);
  }
}
