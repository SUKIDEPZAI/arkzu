import * as THREE from 'three';

export class Renderer {
  constructor(canvas) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.gl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.gl.setClearColor(0x9fd2ff);
    window.addEventListener('resize', () => this.resize());
  }
  applyGraphics(g) {
    this.gl.setPixelRatio(Math.min(g.pixelRatio, window.devicePixelRatio || 1));
    this.gl.shadowMap.enabled = g.shadows;
    this.resize();
  }
  resize() {
    this.gl.setSize(window.innerWidth, window.innerHeight, false);
    this.onResize?.(window.innerWidth / window.innerHeight);
  }
  render(scene, camera) { this.gl.render(scene, camera); }
}
