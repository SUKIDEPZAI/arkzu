import { h, clear } from './dom.js';
import { GAME_NAME, GAME_VERSION, DEFAULT_WORLD_NAME } from '../core/Config.js';
import { randomWorldName } from '../world/SeedGenerator.js';
import { buildControlsPanel } from './ControlsPanel.js';

const formatDate = (ms) =>
  new Date(ms).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

/**
 * Title screen. Every button does something real:
 *   Play        quick-start a new random world
 *   Continue    reopen the last played world (hidden when there is none)
 *   New World   choose a name and seed
 *   Load World  pick or delete a saved world
 *   Settings / Controls
 *   Exit        save, then close the tab (or explain how, if the browser refuses)
 */
export class MainMenu {
  /** @param {import('./UIManager.js').UIManager} ui */
  constructor(ui) {
    this.ui = ui;
    const { actions } = ui;

    this.continueBtn = h('button', { class: 'btn btn-primary hidden', type: 'button', onClick: () => actions.continueGame() }, 'Continue');
    this.storageNote = h('p', { class: 'menu-note hidden' });

    this.el = h(
      'div',
      { class: 'screen menu hidden' },
      h(
        'div',
        { class: 'menu-card' },
        h('div', { class: 'logo' }, h('span', { class: 'logo-top', text: 'PIXEL WILD' }), h('span', { class: 'logo-sub', text: 'SURVIVAL 3D' })),
        h(
          'nav',
          { class: 'menu-buttons' },
          h('button', { class: 'btn btn-primary', type: 'button', onClick: () => actions.quickPlay() }, 'Play'),
          this.continueBtn,
          h('button', { class: 'btn', type: 'button', onClick: () => this.openNewWorld() }, 'New World'),
          h('button', { class: 'btn', type: 'button', onClick: () => this.openLoadWorld() }, 'Load World'),
          h('button', { class: 'btn', type: 'button', onClick: () => ui.openSettings() }, 'Settings'),
          h('button', { class: 'btn', type: 'button', onClick: () => ui.openDialog('Controls', buildControlsPanel()) }, 'Controls'),
          h('button', { class: 'btn btn-quiet', type: 'button', onClick: () => actions.exitApp() }, 'Exit'),
        ),
        this.storageNote,
        h('p', { class: 'menu-version', text: `${GAME_NAME} · v${GAME_VERSION} · Graphics overhaul B` }),
      ),
    );
  }

  setVisible(visible) {
    this.el.classList.toggle('hidden', !visible);
  }

  /** Re-checks what Continue should open and what storage is in use. */
  async refresh() {
    const { actions } = this.ui;
    try {
      const info = await actions.getContinueInfo();
      this.continueBtn.classList.toggle('hidden', !info);
      this.continueBtn.textContent = info ? `Continue · ${info.name}` : 'Continue';
    } catch {
      this.continueBtn.classList.add('hidden');
    }
    const storage = actions.getStorageInfo();
    const warn = !storage.persistent;
    this.storageNote.classList.toggle('hidden', !warn);
    this.storageNote.textContent = warn ? 'Saving is unavailable in this browser mode - progress will be lost when you close the page.' : '';
  }

  openNewWorld() {
    const { actions } = this.ui;
    const name = h('input', { type: 'text', maxlength: '40', value: randomWorldName(), 'aria-label': 'World name' });
    const seed = h('input', { type: 'text', maxlength: '32', placeholder: 'Leave empty for a random world', 'aria-label': 'Seed' });
    const submit = () => {
      this.ui.closeDialog();
      actions.newWorld({ name: name.value.trim() || DEFAULT_WORLD_NAME, seed: seed.value });
    };
    const form = h(
      'form',
      {
        class: 'form',
        onSubmit: (e) => {
          e.preventDefault();
          submit();
        },
      },
      h('label', {}, 'World name', name),
      h('label', {}, 'Seed', seed, h('small', { text: 'The same seed always generates the same terrain. Numbers or any text work.' })),
      h('button', { class: 'btn btn-primary', type: 'submit' }, 'Create world'),
    );
    this.ui.openDialog('New World', form);
    name.focus();
    name.select();
  }

  async openLoadWorld() {
    const { actions } = this.ui;
    const body = h('div', { class: 'world-list' }, h('p', { class: 'muted', text: 'Loading…' }));
    this.ui.openDialog('Load World', body);

    const render = async () => {
      let worlds = [];
      try {
        worlds = await actions.listWorlds();
      } catch {
        worlds = [];
      }
      clear(body);
      if (worlds.length === 0) {
        body.append(h('p', { class: 'muted', text: 'No saved worlds yet. Press Play or New World to start one.' }));
        return;
      }
      for (const w of worlds) {
        let confirming = false;
        const del = h('button', { class: 'btn btn-small btn-danger', type: 'button', text: 'Delete' });
        del.addEventListener('click', async () => {
          if (!confirming) {
            confirming = true;
            del.textContent = 'Really delete?';
            setTimeout(() => {
              confirming = false;
              del.textContent = 'Delete';
            }, 3000);
            return;
          }
          await actions.deleteWorld(w.id);
          render();
          this.refresh();
        });
        body.append(
          h(
            'div',
            { class: 'world-row' },
            h(
              'div',
              { class: 'world-info' },
              h('strong', { text: w.name }),
              h('small', { text: `Seed ${w.seed} · ${w.editCount} block edits · ${formatDate(w.updatedAt)}${w.recovered ? ' · restored from backup' : ''}` }),
            ),
            h(
              'div',
              { class: 'world-actions' },
              h('button', {
                class: 'btn btn-small btn-primary',
                type: 'button',
                text: 'Play',
                onClick: () => {
                  this.ui.closeDialog();
                  actions.loadWorld(w.id);
                },
              }),
              del,
            ),
          ),
        );
      }
    };
    render();
  }
}
