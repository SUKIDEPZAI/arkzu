export class MainMenu {
  constructor(bus) {
    this.bus = bus;
    this.root = document.getElementById('menu');
    this.screens = {
      main: document.getElementById('screen-main'),
      settings: document.getElementById('screen-settings'),
      controls: document.getElementById('screen-controls'),
    };
    this.resumeBtn = document.getElementById('m-resume');
    document.getElementById('m-play').addEventListener('click', () => bus.emit('menu:play'));
    document.getElementById('m-newseed').addEventListener('click', () => bus.emit('menu:newSeed'));
    this.resumeBtn.addEventListener('click', () => bus.emit('menu:resume'));
    document.getElementById('m-settings').addEventListener('click', () => this.show('settings'));
    document.getElementById('m-controls').addEventListener('click', () => this.show('controls'));
    this.root.querySelectorAll('.back').forEach((b) => b.addEventListener('click', () => this.show('main')));
  }
  show(name) { for (const [k, el] of Object.entries(this.screens)) el.classList.toggle('hidden', k !== name); }
  open(canResume) { this.resumeBtn.classList.toggle('hidden', !canResume); this.show('main'); this.root.classList.remove('hidden'); }
  close() { this.root.classList.add('hidden'); }
}
