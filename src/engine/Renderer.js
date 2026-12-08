import * as THREE from 'three';

/**
 * Thin owner of the THREE.WebGLRenderer: canvas sizing, device-pixel-ratio cap
 * (the main mobile performance lever), shadow toggling and the render call.
 */
export class Renderer {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    this.canvas = canvas;
    // Throws when WebGL2 is unavailable; Game.init() turns that into a friendly message.
    this.three = new THREE.WebGLRenderer({
      canvas,
      antialias: false, // pixel-art look + big saving on mobile GPUs
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.three.setClearColor(0x87b8e8, 1);
    this.three.shadowMap.enabled = false;
    this.three.shadowMap.type = THREE.PCFShadowMap;
    this.pixelRatioCap = 1.5;
    this.width = 1;
    this.height = 1;
  }

  setPixelRatioCap(cap) {
    this.pixelRatioCap = cap;
    this.resize();
  }

  /** Call on window resize / orientation change. */
  resize() {
    const w = Math.max(1, Math.floor(window.innerWidth));
    const h = Math.max(1, Math.floor(window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, this.pixelRatioCap);
    this.three.setPixelRatio(dpr);
    this.three.setSize(w, h, false); // CSS controls the displayed size
    this.width = w;
    this.height = h;
    return { width: w, height: h };
  }

  get aspect() {
    return this.width / this.height;
  }

  /** Enables/disables shadow maps and forces affected materials to recompile. */
  setShadows(enabled, scene) {
    if (this.three.shadowMap.enabled === enabled) return;
    this.three.shadowMap.enabled = enabled;
    scene.traverse((o) => {
      const m = o.material;
      if (!m) return;
      if (Array.isArray(m)) for (const x of m) x.needsUpdate = true;
      else m.needsUpdate = true;
    });
  }

  render(scene, camera) {
    this.three.render(scene, camera);
  }

  /** Per-frame render stats (draw calls, triangles) for the debug overlay. */
  get stats() {
    const r = this.three.info.render;
    return { drawCalls: r.calls, triangles: r.triangles };
  }

  dispose() {
    this.three.dispose();
  }
}
