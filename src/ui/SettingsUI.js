export class SettingsUI {
  constructor(settings) {
    this.settings = settings;
    this.g = document.getElementById('s-graphics');
    this.fov = document.getElementById('s-fov'); this.oFov = document.getElementById('o-fov');
    this.sens = document.getElementById('s-sens'); this.oSens = document.getElementById('o-sens');
    this.g.addEventListener('change', () => settings.set({ graphics: this.g.value }));
    this.fov.addEventListener('input', () => settings.set({ fov: Number(this.fov.value) }));
    this.sens.addEventListener('input', () => settings.set({ sensitivity: Number(this.sens.value) }));
    settings.bus.on('settings:changed', (v) => this.sync(v));
    this.sync(settings.values);
  }
  sync(v) {
    this.g.value = v.graphics; this.fov.value = v.fov; this.sens.value = v.sensitivity;
    this.oFov.textContent = v.fov; this.oSens.textContent = v.sensitivity.toFixed(1);
  }
}
