import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE_URL = import.meta.env?.BASE_URL ?? './';
const CHARACTER_URL = `${BASE_URL}assets/player-character.glb`;

// The GLB supplied with this project is static geometry. The runtime creates a light-weight
// humanoid rig and binds the mesh to it so the original surface can be animated without
// requiring Blender or an external animation package at runtime.
const BONE_LAYOUT = [
  { name: 'root', parent: null, p: [0, 0, 0] },
  { name: 'pelvis', parent: 'root', p: [0, 0.79, 0] },
  { name: 'spine', parent: 'pelvis', p: [0, 0.18, 0] },
  { name: 'chest', parent: 'spine', p: [0, 0.20, 0] },
  { name: 'neck', parent: 'chest', p: [0, 0.20, 0] },
  { name: 'head', parent: 'neck', p: [0, 0.18, 0] },

  { name: 'shoulderL', parent: 'chest', p: [-0.145, 0.10, 0] },
  { name: 'upperArmL', parent: 'shoulderL', p: [-0.085, -0.13, 0] },
  { name: 'forearmL', parent: 'upperArmL', p: [-0.075, -0.17, 0] },
  { name: 'handL', parent: 'forearmL', p: [-0.02, -0.10, 0] },
  { name: 'shoulderR', parent: 'chest', p: [0.145, 0.10, 0] },
  { name: 'upperArmR', parent: 'shoulderR', p: [0.085, -0.13, 0] },
  { name: 'forearmR', parent: 'upperArmR', p: [0.075, -0.17, 0] },
  { name: 'handR', parent: 'forearmR', p: [0.02, -0.10, 0] },

  { name: 'thighL', parent: 'pelvis', p: [-0.105, -0.015, 0] },
  { name: 'shinL', parent: 'thighL', p: [0, -0.37, 0] },
  { name: 'footL', parent: 'shinL', p: [0, -0.31, -0.045] },
  { name: 'thighR', parent: 'pelvis', p: [0.105, -0.015, 0] },
  { name: 'shinR', parent: 'thighR', p: [0, -0.37, 0] },
  { name: 'footR', parent: 'shinR', p: [0, -0.31, -0.045] },
];

const SKIN_SEGMENTS = [
  ['pelvis', [0, 0.70, 0], [0, 0.91, 0]],
  ['spine', [0, 0.88, 0], [0, 1.15, 0]],
  ['chest', [0, 1.10, 0], [0, 1.37, 0]],
  ['neck', [0, 1.34, 0], [0, 1.55, 0]],
  ['head', [0, 1.49, 0], [0, 1.82, 0]],
  ['upperArmL', [-0.14, 1.29, 0], [-0.23, 1.09, 0]],
  ['forearmL', [-0.23, 1.09, 0], [-0.30, 0.88, 0]],
  ['handL', [-0.30, 0.88, 0], [-0.33, 0.74, 0]],
  ['upperArmR', [0.14, 1.29, 0], [0.23, 1.09, 0]],
  ['forearmR', [0.23, 1.09, 0], [0.30, 0.88, 0]],
  ['handR', [0.30, 0.88, 0], [0.33, 0.74, 0]],
  ['thighL', [-0.105, 0.79, 0], [-0.105, 0.40, 0]],
  ['shinL', [-0.105, 0.40, 0], [-0.105, 0.12, 0]],
  ['footL', [-0.105, 0.12, 0], [-0.105, 0.04, -0.15]],
  ['thighR', [0.105, 0.79, 0], [0.105, 0.40, 0]],
  ['shinR', [0.105, 0.40, 0], [0.105, 0.12, 0]],
  ['footR', [0.105, 0.12, 0], [0.105, 0.04, -0.15]],
];

const CLIP_BONES = BONE_LAYOUT.map((bone) => bone.name).filter((name) => name !== 'root');
const AXES = ['x', 'y', 'z'];
const TIMES = {
  idle: [0, 0.8, 1.6],
  walk: [0, 0.45, 0.9],
  run: [0, 0.32, 0.64],
  jump: [0, 0.22, 0.52],
  fall: [0, 0.55],
  attack: [0, 0.13, 0.27, 0.46, 0.62],
  hit: [0, 0.12, 0.30, 0.50],
};

function makeBones(group) {
  const bones = [];
  const byName = new Map();
  const absolute = new Map();

  for (const def of BONE_LAYOUT) {
    const bone = new THREE.Bone();
    bone.name = def.name;
    bone.position.set(...def.p);
    const parent = def.parent ? byName.get(def.parent) : group;
    parent.add(bone);
    byName.set(def.name, bone);
    const parentPosition = def.parent ? absolute.get(def.parent) : [0, 0, 0];
    absolute.set(def.name, [
      parentPosition[0] + def.p[0],
      parentPosition[1] + def.p[1],
      parentPosition[2] + def.p[2],
    ]);
    bones.push(bone);
  }

  return { bones, byName, absolute };
}

function distanceToSegmentSquared(px, py, pz, a, b) {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const abz = b[2] - a[2];
  const apx = px - a[0];
  const apy = py - a[1];
  const apz = pz - a[2];
  const lengthSq = abx * abx + aby * aby + abz * abz;
  const t = lengthSq > 1e-8
    ? THREE.MathUtils.clamp((apx * abx + apy * aby + apz * abz) / lengthSq, 0, 1)
    : 0;
  const dx = px - (a[0] + abx * t);
  const dy = py - (a[1] + aby * t);
  const dz = pz - (a[2] + abz * t);
  return dx * dx + dy * dy + dz * dz;
}

function bindSkinWeights(geometry, bones) {
  const position = geometry.getAttribute('position');
  const segments = SKIN_SEGMENTS.map(([name, a, b]) => ({
    boneIndex: bones.findIndex((bone) => bone.name === name),
    a,
    b,
  })).filter((segment) => segment.boneIndex >= 0);
  const indices = new Uint16Array(position.count * 4);
  const weights = new Float32Array(position.count * 4);
  const candidates = new Array(segments.length);

  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    for (let j = 0; j < segments.length; j++) {
      const segment = segments[j];
      candidates[j] = {
        index: segment.boneIndex,
        distance: distanceToSegmentSquared(x, y, z, segment.a, segment.b),
      };
    }
    candidates.sort((a, b) => a.distance - b.distance);
    let total = 0;
    for (let j = 0; j < 4; j++) {
      const candidate = candidates[j];
      // Smooth inverse-distance weights blend adjoining joints and avoid hard seams.
      const weight = 1 / Math.pow(Math.sqrt(candidate.distance) + 0.045, 3.2);
      indices[i * 4 + j] = candidate.index;
      weights[i * 4 + j] = weight;
      total += weight;
    }
    if (total > 0) {
      for (let j = 0; j < 4; j++) weights[i * 4 + j] /= total;
    }
  }

  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
}

function buildAnimationClips() {
  const clip = (name, pose) => {
    const times = TIMES[name];
    const tracks = [];
    for (const boneName of CLIP_BONES) {
      for (const axis of AXES) {
        const values = pose[boneName]?.[axis] ?? times.map(() => 0);
        tracks.push(new THREE.NumberKeyframeTrack(
          `${boneName}.rotation[${axis}]`,
          times,
          values,
        ));
      }
    }
    return new THREE.AnimationClip(name, times[times.length - 1], tracks);
  };

  return {
    idle: clip('idle', {
      spine: { z: [0, 0.012, 0] },
      chest: { x: [0, 0.012, 0] },
      head: { z: [0, -0.012, 0] },
      shoulderL: { z: [0, 0.012, 0] },
      shoulderR: { z: [0, -0.012, 0] },
    }),
    walk: clip('walk', {
      spine: { x: [0.025, -0.025, 0.025] },
      chest: { x: [0.025, -0.025, 0.025] },
      thighL: { x: [-0.48, 0.48, -0.48] },
      thighR: { x: [0.48, -0.48, 0.48] },
      shinL: { x: [0.10, 0.38, 0.10] },
      shinR: { x: [0.38, 0.10, 0.38] },
      upperArmL: { y: [0.38, -0.38, 0.38] },
      upperArmR: { y: [-0.38, 0.38, -0.38] },
      forearmL: { z: [-0.06, -0.10, -0.06] },
      forearmR: { z: [-0.06, -0.10, -0.06] },
    }),
    run: clip('run', {
      spine: { x: [0.12, 0.07, 0.12] },
      chest: { x: [0.10, 0.05, 0.10] },
      thighL: { x: [-0.82, 0.82, -0.82] },
      thighR: { x: [0.82, -0.82, 0.82] },
      shinL: { x: [0.12, 0.75, 0.12] },
      shinR: { x: [0.75, 0.12, 0.75] },
      upperArmL: { y: [0.68, -0.68, 0.68], z: [-0.12, 0.08, -0.12] },
      upperArmR: { y: [-0.68, 0.68, -0.68], z: [-0.12, 0.08, -0.12] },
      forearmL: { z: [-0.12, -0.24, -0.12] },
      forearmR: { z: [-0.12, -0.24, -0.12] },
    }),
    jump: clip('jump', {
      spine: { x: [-0.06, -0.12, -0.04] },
      chest: { x: [-0.06, -0.12, -0.04] },
      thighL: { x: [-0.15, -0.62, -0.35] },
      thighR: { x: [-0.15, -0.62, -0.35] },
      shinL: { x: [0.08, 0.35, 0.12] },
      shinR: { x: [0.08, 0.35, 0.12] },
      upperArmL: { y: [0.1, -0.55, -0.35], z: [0, -0.12, 0] },
      upperArmR: { y: [-0.1, 0.55, 0.35], z: [0, 0.12, 0] },
    }),
    fall: clip('fall', {
      spine: { x: [0.12, 0.12] },
      chest: { x: [0.10, 0.10] },
      thighL: { x: [-0.28, -0.28] },
      thighR: { x: [-0.28, -0.28] },
      upperArmL: { y: [0.32, 0.32], z: [-0.18, -0.18] },
      upperArmR: { y: [-0.32, -0.32], z: [0.18, 0.18] },
    }),
    attack: clip('attack', {
      spine: { x: [0, -0.08, 0.10, 0.04, 0] },
      chest: { x: [0, -0.12, 0.16, 0.05, 0] },
      upperArmR: { y: [0, 0.22, 0.72, 0.28, 0], z: [0, -0.78, 0.30, 0.12, 0] },
      forearmR: { z: [0, -0.25, -1.00, -0.25, 0] },
      handR: { z: [0, 0.08, 0.18, 0.04, 0] },
      upperArmL: { y: [0, -0.12, -0.22, -0.10, 0] },
    }),
    hit: clip('hit', {
      spine: { x: [0, 0.22, -0.05, 0] },
      chest: { x: [0, 0.24, -0.06, 0] },
      head: { x: [0, -0.18, 0.05, 0] },
      upperArmL: { z: [0, -0.22, 0.05, 0] },
      upperArmR: { z: [0, 0.22, -0.05, 0] },
    }),
  };
}

/**
 * Third-person player avatar. Loads the supplied GLB, builds a runtime skeleton, and
 * crossfades animation clips according to movement, jumping, mining and damage state.
 * The camera and physics still use the existing Player object and are not changed here.
 */
export class PlayerModel {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'playerModel';
    this.group.visible = false;
    // The exported character faces +Z; the game player convention faces -Z at yaw 0.
    this.yawOffset = Math.PI;
    this.mixer = null;
    this.actions = {};
    this.currentAction = null;
    this._swingWasActive = false;
    this._actionLock = 0;
    this._lockedAction = null;
    this._fallbackParts = null;
    this.loadError = null;
    this.ready = this._loadCharacter();
  }

  async _loadCharacter() {
    const loader = new GLTFLoader();
    try {
      const gltf = await new Promise((resolve, reject) => {
        loader.load(CHARACTER_URL, resolve, undefined, reject);
      });
      const sourceMesh = [];
      gltf.scene.traverse((object) => {
        if (object.isMesh && object.geometry?.getAttribute('position')) sourceMesh.push(object);
      });
      if (!sourceMesh.length) throw new Error('GLB không có mesh nhân vật hợp lệ.');

      // The preprocessed player asset contains one isolated humanoid from the supplied GLB.
      const source = sourceMesh[0];
      const geometry = source.geometry.clone();
      if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      const { bones } = makeBones(this.group);
      bindSkinWeights(geometry, bones);

      const material = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: Boolean(geometry.getAttribute('color')),
        roughness: 0.86,
        metalness: 0.02,
      });
      const mesh = new THREE.SkinnedMesh(geometry, material);
      mesh.name = 'survivorCharacterMesh';
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);

      this.group.updateMatrixWorld(true);
      const skeleton = new THREE.Skeleton(bones);
      skeleton.calculateInverses();
      mesh.bind(skeleton);
      mesh.normalizeSkinWeights();
      this.skeleton = skeleton;
      this.mesh = mesh;
      this.mixer = new THREE.AnimationMixer(this.group);
      const clips = buildAnimationClips();
      for (const [name, animationClip] of Object.entries(clips)) {
        const action = this.mixer.clipAction(animationClip);
        action.enabled = true;
        this.actions[name] = action;
      }
      this._setAction('idle', 0);
      return true;
    } catch (error) {
      this.loadError = error;
      console.error('[PlayerModel] Không tải được player-character.glb, chuyển sang model dự phòng:', error);
      this._buildFallback();
      return false;
    }
  }

  _buildFallback() {
    const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
    const skin = material(0xc99570);
    const hair = material(0x432d20);
    const shirt = material(0x317d76);
    const pants = material(0x806746);
    const pivotBox = (name, size, mat, x, y, z) => {
      const pivot = new THREE.Group();
      pivot.name = name;
      pivot.position.set(x, y, z);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
      mesh.position.y = -size[1] / 2;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      pivot.add(mesh);
      this.group.add(pivot);
      return pivot;
    };
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.60, 0.28), shirt);
    torso.position.y = 1.05;
    torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.42), skin);
    head.position.y = 1.57;
    head.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.13, 0.43), hair);
    cap.position.y = 1.80;
    cap.castShadow = true;
    this.group.add(torso, head, cap);
    this._fallbackParts = {
      armL: pivotBox('fallbackArmL', [0.20, 0.62, 0.20], shirt, -0.34, 1.32, 0),
      armR: pivotBox('fallbackArmR', [0.20, 0.62, 0.20], shirt, 0.34, 1.32, 0),
      legL: pivotBox('fallbackLegL', [0.23, 0.68, 0.23], pants, -0.13, 0.72, 0),
      legR: pivotBox('fallbackLegR', [0.23, 0.68, 0.23], pants, 0.13, 0.72, 0),
    };
  }

  _setAction(name, fade = 0.16, loop = true, forceRestart = false) {
    const next = this.actions[name];
    if (!next || (this.currentAction === next && !forceRestart)) return;
    const previous = this.currentAction;
    next.reset();
    next.enabled = true;
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    next.clampWhenFinished = !loop;
    if (fade > 0) next.fadeIn(fade);
    else next.setEffectiveWeight(1);
    next.play();
    if (previous && previous !== next) previous.fadeOut(fade);
    this.currentAction = next;
  }

  setVisible(visible) {
    this.group.visible = visible;
  }

  /** Trigger a one-shot reaction such as a damage flinch. */
  playAction(name, lockSeconds = 0.45) {
    if (!this.actions[name]) {
      this._lockedAction = name;
      this._actionLock = Math.max(this._actionLock, lockSeconds);
      return;
    }
    this._lockedAction = name;
    this._actionLock = Math.max(this._actionLock, lockSeconds);
    this._setAction(name, 0.06, false, true);
  }

  /** @param {number} dt seconds; @param {{x:number,y:number,z:number}} feet interpolated feet position; @param {import('./Player.js').Player} player */
  update(dt, feet, player) {
    this.group.position.set(feet.x, feet.y, feet.z);
    this.group.rotation.y = player.yaw + this.yawOffset;

    if (!this.mixer) {
      if (this._fallbackParts) {
        const moving = Math.min(1, player.speed / 3.5);
        const phase = performance.now() * 0.008 * (player.sprinting ? 1.5 : 1);
        const swing = Math.sin(phase) * moving;
        this._fallbackParts.legL.rotation.x = swing;
        this._fallbackParts.legR.rotation.x = -swing;
        this._fallbackParts.armL.rotation.x = -swing * 0.8;
        this._fallbackParts.armR.rotation.x = swing * 0.8;
      }
      player.swing = Math.max(0, player.swing - dt * 4);
      return;
    }

    if (player.swing > 0.7 && !this._swingWasActive) {
      this.playAction('attack', 0.54);
    }
    this._swingWasActive = player.swing > 0.05;
    player.swing = Math.max(0, player.swing - dt * 4);

    this._actionLock = Math.max(0, this._actionLock - dt);
    if (this._actionLock === 0) this._lockedAction = null;
    let desired = this._lockedAction || 'idle';
    const body = player.body;
    if (this._lockedAction) {
      desired = this._lockedAction;
    } else if (!body.onGround && !body.inWater) {
      desired = body.velocity.y > 0.15 ? 'jump' : 'fall';
    } else if (player.speed > 0.12) {
      desired = player.sprinting ? 'run' : 'walk';
    }

    // Jump is a one-shot pose; falling and locomotion loop until the state changes.
    this._setAction(desired, desired === 'attack' || desired === 'hit' ? 0.08 : 0.18, desired !== 'jump' && desired !== 'attack' && desired !== 'hit');
    this.mixer.update(dt);
  }

  dispose() {
    this.mixer?.stopAllAction();
    this.group.traverse((object) => {
      if (object.isMesh) {
        object.geometry?.dispose();
        if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
        else object.material?.dispose();
      }
    });
    this.group.clear();
  }
}
