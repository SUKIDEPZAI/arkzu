// Hợp nhất bàn phím, chuột và cảm ứng thành một giao diện đầu vào duy nhất.
export class InputManager {
  constructor(canvas, bus) {
    this.canvas = canvas; this.bus = bus;
    this.keys = new Set();
    this.lookX = 0; this.lookY = 0;
    this.jumpQueued = false; this.jumpHeldTouch = false;
    this.touchMove = { x: 0, y: 0 }; this.touchRun = false;
    this.enabled = false;
    this.isTouch = (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window;

    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('mousemove', (e) => {
      if (this.enabled && document.pointerLockElement === canvas) { this.lookX += e.movementX; this.lookY += e.movementY; }
    });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled || document.pointerLockElement !== canvas) return;
      if (e.button === 0) bus.emit('action:break');
      else if (e.button === 2) bus.emit('action:place');
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('wheel', (e) => {
      if (this.enabled) bus.emit('action:hotbarDelta', Math.sign(e.deltaY));
    }, { passive: true });
    document.addEventListener('pointerlockchange', () => bus.emit('input:lock', document.pointerLockElement === canvas));
  }
  onKey(e, down) {
    if (down) this.keys.add(e.code); else this.keys.delete(e.code);
    if (!down || !this.enabled || e.repeat) return;
    if (e.code === 'Space') this.jumpQueued = true;
    else if (e.code === 'KeyV') this.bus.emit('action:toggleView');
    else if (/^Digit[1-9]$/.test(e.code)) this.bus.emit('action:hotbar', Number(e.code.slice(5)) - 1);
  }
  requestLock() {
    if (this.isTouch) return;
    try { const r = this.canvas.requestPointerLock?.(); r?.catch?.(() => {}); } catch { /* người dùng chưa cho phép */ }
  }
  exitLock() { if (document.pointerLockElement) document.exitPointerLock(); }
  setEnabled(v) { this.enabled = v; if (!v) { this.keys.clear(); this.lookX = this.lookY = 0; this.touchMove.x = this.touchMove.y = 0; this.touchRun = false; } }
  addLook(dx, dy) { this.lookX += dx; this.lookY += dy; }
  consumeLook() { const l = { x: this.lookX, y: this.lookY }; this.lookX = this.lookY = 0; return l; }
  consumeJump() { const j = this.jumpQueued || this.keys.has('Space') || this.jumpHeldTouch; this.jumpQueued = false; return j; }
  isRunning() { return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchRun; }
  getMove() {
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    return { x: x + this.touchMove.x, y: y + this.touchMove.y };
  }
}
