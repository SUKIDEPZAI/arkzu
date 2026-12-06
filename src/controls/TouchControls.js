// Điều khiển Android/cảm ứng: joystick ảo, kéo để xoay camera, các nút hành động.
export class TouchControls {
  constructor(input, bus) {
    this.input = input; this.bus = bus;
    this.root = document.getElementById('touch');
    this.joy = document.getElementById('joy');
    this.knob = document.getElementById('joy-knob');
    this.joyId = null; this.lookId = null; this.lastX = 0; this.lastY = 0;
    const R = () => this.joy.getBoundingClientRect().width / 2;

    this.joy.addEventListener('pointerdown', (e) => { this.joyId = e.pointerId; this.joy.setPointerCapture(e.pointerId); this.moveJoy(e, R()); });
    this.joy.addEventListener('pointermove', (e) => { if (e.pointerId === this.joyId) this.moveJoy(e, R()); });
    const endJoy = (e) => {
      if (e.pointerId !== this.joyId) return;
      this.joyId = null; input.touchMove.x = input.touchMove.y = 0; input.touchRun = false;
      this.knob.style.transform = 'translate(-50%,-50%)';
    };
    this.joy.addEventListener('pointerup', endJoy);
    this.joy.addEventListener('pointercancel', endJoy);

    // Kéo trên canvas = xoay camera
    input.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || !input.enabled || this.lookId !== null) return;
      this.lookId = e.pointerId; this.lastX = e.clientX; this.lastY = e.clientY;
      this.downT = performance.now(); this.moved = 0;
    });
    window.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookId) return;
      const dx = e.clientX - this.lastX, dy = e.clientY - this.lastY;
      this.lastX = e.clientX; this.lastY = e.clientY; this.moved += Math.abs(dx) + Math.abs(dy);
      input.addLook(dx * 1.6, dy * 1.6);
    });
    const endLook = (e) => { if (e.pointerId === this.lookId) this.lookId = null; };
    window.addEventListener('pointerup', endLook);
    window.addEventListener('pointercancel', endLook);

    const btn = (id, down, up) => {
      const el = document.getElementById(id);
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); down(); });
      if (up) { el.addEventListener('pointerup', up); el.addEventListener('pointerleave', up); el.addEventListener('pointercancel', up); }
    };
    btn('t-jump', () => { input.jumpHeldTouch = true; }, () => { input.jumpHeldTouch = false; });
    btn('t-break', () => bus.emit('action:break'));
    btn('t-place', () => bus.emit('action:place'));
    btn('t-view', () => bus.emit('action:toggleView'));
    btn('btn-menu', () => bus.emit('action:menu'));
  }
  moveJoy(e, r) {
    const rect = this.joy.getBoundingClientRect();
    let dx = (e.clientX - (rect.left + r)) / r, dy = (e.clientY - (rect.top + r)) / r;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    this.input.touchMove.x = Math.abs(dx) < 0.12 ? 0 : dx;
    this.input.touchMove.y = Math.abs(dy) < 0.12 ? 0 : -dy;
    this.input.touchRun = len > 0.92;
    this.knob.style.transform = `translate(calc(-50% + ${dx * r * 0.6}px), calc(-50% + ${dy * r * 0.6}px))`;
  }
  setVisible(v) { this.root.classList.toggle('hidden', !v); }
}
