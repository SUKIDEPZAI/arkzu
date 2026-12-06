import * as THREE from 'three';

export class Lighting {
  constructor(scene) {
    this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x5a4a38, 0.75);
    this.sun = new THREE.DirectionalLight(0xfff1d0, 1.0);
    this.sun.position.set(40, 80, 25);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const c = this.sun.shadow.camera;
    c.left = -45; c.right = 45; c.top = 45; c.bottom = -45; c.near = 1; c.far = 220;
    this.sun.shadow.bias = -0.0006;
    this.offset = new THREE.Vector3(40, 80, 25);
    scene.add(this.hemi, this.sun, this.sun.target);
  }
  setShadows(on) { this.sun.castShadow = on; }
  update(p) {
    this.sun.target.position.set(p.x, p.y, p.z);
    this.sun.position.set(p.x + this.offset.x, p.y + this.offset.y, p.z + this.offset.z);
  }
}
