export class Notifications {
  constructor(bus) {
    this.el = document.getElementById('toast'); this.timer = 0;
    bus.on('toast', (msg) => this.show(msg));
  }
  show(msg, ms = 1800) {
    this.el.textContent = msg; this.el.classList.add('show');
    clearTimeout(this.timer); this.timer = setTimeout(() => this.el.classList.remove('show'), ms);
  }
}
