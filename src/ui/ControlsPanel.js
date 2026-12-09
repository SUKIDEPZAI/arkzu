import { h } from './dom.js';

const KEYBOARD = [
  ['W A S D / Arrows', 'Move'],
  ['Mouse', 'Look around'],
  ['Space', 'Jump / swim up'],
  ['Shift', 'Sprint (uses stamina)'],
  ['Left click (hold)', 'Break block'],
  ['Right click (hold)', 'Place block'],
  ['Middle click', 'Pick block into hotbar'],
  ['1 - 9 / Mouse wheel', 'Choose hotbar slot'],
  ['V', 'Switch first / third person'],
  ['B', 'Block palette (choose blocks for the hotbar)'],
  ['F3', 'Debug information'],
  ['Esc', 'Pause menu'],
];

const TOUCH = [
  ['Left thumb (drag)', 'Move - push fully to sprint'],
  ['Right side (drag)', 'Look around'],
  ['▲ button', 'Jump / swim up'],
  ['⛏ button (hold)', 'Break block'],
  ['▣ button (hold)', 'Place block'],
  ['» button', 'Toggle sprint'],
  ['👁 button', 'Switch first / third person'],
  ['Hotbar (tap)', 'Choose block'],
  ['II button', 'Pause menu (has the Blocks palette)'],
];

const table = (title, rows) =>
  h(
    'section',
    { class: 'controls-section' },
    h('h3', { text: title }),
    h('table', { class: 'controls-table' }, ...rows.map(([k, v]) => h('tr', {}, h('th', {}, h('kbd', { text: k })), h('td', { text: v })))),
  );

/** Static reference of all bindings (PC and touch). */
export function buildControlsPanel() {
  return h('div', { class: 'controls-panel' }, table('Keyboard & mouse (PC)', KEYBOARD), table('Touch (Android / tablets)', TOUCH));
}
