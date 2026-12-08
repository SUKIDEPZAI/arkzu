import { h } from './dom.js';
import {
  FOV_MAX,
  FOV_MIN,
  GRAPHICS_PRESETS,
  PRESET_NAMES,
  RENDER_DISTANCE_MAX,
  RENDER_DISTANCE_MIN,
} from '../core/Config.js';

const PRESET_LABELS = { low: 'Low', medium: 'Medium', high: 'High' };

/**
 * Settings form. Every control writes through actions.updateSettings(), which
 * applies the change live (renderer, camera, input, audio) and saves it.
 * A fresh panel is built each time it opens so it always shows current values.
 */
export class SettingsPanel {
  /** @param {{getSettings:Function, updateSettings:Function, toggleFullscreen:Function}} actions */
  constructor(actions) {
    this.actions = actions;
  }

  build() {
    const { actions } = this;
    const syncers = [];
    const sync = () => syncers.forEach((fn) => fn(actions.getSettings()));

    const row = (label, control, hint) =>
      h('div', { class: 'setting-row' }, h('label', { class: 'setting-label' }, label, hint ? h('small', { text: hint }) : null), control);

    const range = ({ key, label, min, max, step, format, hint }) => {
      const value = h('span', { class: 'range-value' });
      const input = h('input', {
        type: 'range',
        min,
        max,
        step,
        'data-setting': key,
        onInput: (e) => {
          const v = Number(e.target.value);
          value.textContent = format(v);
          actions.updateSettings({ [key]: v });
        },
      });
      syncers.push((s) => {
        input.value = s[key];
        value.textContent = format(s[key]);
      });
      return row(label, h('div', { class: 'range-wrap' }, input, value), hint);
    };

    const toggle = ({ key, label, hint }) => {
      const input = h('input', {
        type: 'checkbox',
        'data-setting': key,
        onChange: (e) => actions.updateSettings({ [key]: e.target.checked }),
      });
      syncers.push((s) => {
        input.checked = !!s[key];
      });
      return row(label, h('label', { class: 'switch' }, input, h('span', { class: 'switch-track' })), hint);
    };

    // Preset buttons overwrite render distance + shadows with the preset's values.
    const presetButtons = PRESET_NAMES.map((name) =>
      h('button', {
        type: 'button',
        class: 'seg-btn',
        'data-preset': name,
        text: PRESET_LABELS[name],
        onClick: () => {
          const p = GRAPHICS_PRESETS[name];
          actions.updateSettings({ preset: name, renderDistance: p.renderDistance, shadows: p.shadows });
          sync();
        },
      }),
    );
    syncers.push((s) => presetButtons.forEach((b) => b.classList.toggle('on', b.dataset.preset === s.preset)));

    const touchSelect = h(
      'div',
      { class: 'seg' },
      ...[
        ['auto', 'Auto'],
        ['on', 'On'],
        ['off', 'Off'],
      ].map(([value, label]) =>
        h('button', {
          type: 'button',
          class: 'seg-btn',
          'data-touch': value,
          text: label,
          onClick: () => {
            actions.updateSettings({ touchControls: value });
            sync();
          },
        }),
      ),
    );
    syncers.push((s) =>
      [...touchSelect.children].forEach((b) => b.classList.toggle('on', b.dataset.touch === s.touchControls)),
    );

    const root = h(
      'div',
      { class: 'settings' },
      h('h3', { text: 'Graphics' }),
      row('Quality preset', h('div', { class: 'seg' }, presetButtons)),
      range({
        key: 'renderDistance',
        label: 'Render distance',
        min: RENDER_DISTANCE_MIN,
        max: RENDER_DISTANCE_MAX,
        step: 1,
        format: (v) => `${v} chunks`,
        hint: 'Higher looks farther but costs performance',
      }),
      toggle({ key: 'shadows', label: 'Shadows', hint: 'Sun shadows; heavy on phones' }),
      range({ key: 'fov', label: 'Field of view', min: FOV_MIN, max: FOV_MAX, step: 1, format: (v) => `${v}°` }),
      toggle({ key: 'showFps', label: 'Show FPS' }),
      h('h3', { text: 'Controls' }),
      range({ key: 'mouseSensitivity', label: 'Mouse sensitivity', min: 0.2, max: 3, step: 0.05, format: (v) => `${v.toFixed(2)}x` }),
      range({ key: 'touchSensitivity', label: 'Touch sensitivity', min: 0.2, max: 3, step: 0.05, format: (v) => `${v.toFixed(2)}x` }),
      toggle({ key: 'invertY', label: 'Invert Y axis' }),
      row('Touch controls', touchSelect, 'Auto shows them on phones and tablets'),
      toggle({ key: 'autoJump', label: 'Auto-jump', hint: 'Hop up one-block steps while walking' }),
      h('h3', { text: 'Audio & display' }),
      range({ key: 'masterVolume', label: 'Master volume', min: 0, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%` }),
      row(
        'Fullscreen',
        h('button', { type: 'button', class: 'btn btn-small', text: 'Toggle fullscreen', onClick: () => actions.toggleFullscreen() }),
      ),
    );
    sync();
    return root;
  }
}
