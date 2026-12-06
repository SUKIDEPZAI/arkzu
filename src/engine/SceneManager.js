import * as THREE from 'three';

export class SceneManager {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9fd2ff);
    this.scene.fog = new THREE.Fog(0x9fd2ff, 30, 100);
  }
  setFogDistance(far) { this.scene.fog.near = far * 0.35; this.scene.fog.far = far; }
}
