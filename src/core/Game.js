import { CONFIG } from './Config.js';
import { EventBus } from './EventBus.js';
import { GameState, STATE } from './GameState.js';
import { GameLoop } from './GameLoop.js';
import { Database } from '../save/Database.js';
import { SettingsManager } from '../save/SettingsManager.js';
import { Renderer } from '../engine/Renderer.js';
import { SceneManager } from '../engine/SceneManager.js';
import { Lighting } from '../engine/Lighting.js';
import { CameraRig } from '../engine/Camera.js';
import { ChunkManager } from '../world/ChunkManager.js';
import { Player } from '../player/Player.js';
import { PlayerController } from '../player/PlayerController.js';
import { PlayerInteraction } from '../player/PlayerInteraction.js';
import { PlayerAnimation } from '../player/PlayerAnimation.js';
import { InputManager } from '../controls/InputManager.js';
import { TouchControls } from '../controls/TouchControls.js';
import { UIManager } from '../ui/UIManager.js';

export class Game {
  constructor() {
    this.bus = new EventBus();
    this.state = new GameState(this.bus);
    this.db = new Database();
    this.settings = new SettingsManager(this.db, this.bus);
    this.world = null; this.controller = null; this.interaction = null;
    this.fps = 0; this.frames = 0; this.fpsT = 0;
  }

  async init() {
    const canvas = document.getElementById('game');
    this.renderer = new Renderer(canvas);
    this.sceneManager = new SceneManager();
    this.scene = this.sceneManager.scene;
    this.lighting = new Lighting(this.scene);
    this.cameraRig = new CameraRig(null);
    this.renderer.onResize = (a) => this.cameraRig.setAspect(a);
    this.player = new Player();
    this.anim = new PlayerAnimation();
    this.scene.add(this.anim.group);

    this.input = new InputManager(canvas, this.bus);
    document.body.classList.toggle('is-touch', this.input.isTouch);
    this.touch = new TouchControls(this.input, this.bus);

    await this.settings.load();
    this.ui = new UIManager(this.bus, this.player, this.settings);
    this.bind();
    this.applySettings(this.settings.values);
    this.renderer.resize();

    this.loop = new GameLoop((dt) => this.update(dt), () => this.renderer.render(this.scene, this.cameraRig.camera));
    this.loop.start();
    this.ui.menu.open(false);
  }

  bind() {
    const b = this.bus;
    b.on('settings:changed', (v) => this.applySettings(v));
    b.on('menu:play', () => this.startWorld(CONFIG.world.defaultSeed));
    b.on('menu:newSeed', () => this.startWorld((Math.random() * 1e9) | 0));
    b.on('menu:resume', () => this.resume());
    b.on('action:menu', () => this.pause());
    b.on('action:break', () => { if (this.state.is(STATE.PLAYING)) this.interaction?.breakBlock(); });
    b.on('action:place', () => { if (this.state.is(STATE.PLAYING)) this.interaction?.placeBlock(); });
    b.on('action:toggleView', () => this.toggleView());
    b.on('action:hotbar', (i) => this.selectSlot(i));
    b.on('action:hotbarDelta', (d) => this.selectSlot((this.player.selected + d + this.player.hotbar.length) % this.player.hotbar.length));
    b.on('input:lock', (locked) => { if (!locked && this.state.is(STATE.PLAYING) && !this.input.isTouch) this.pause(); });
    b.on('state:changed', ({ next }) => {
      const playing = next === STATE.PLAYING;
      this.input.setEnabled(playing);
      this.ui.hud.setVisible(playing);
      this.touch.setVisible(playing && this.input.isTouch);
    });
  }

  applySettings(v) {
    const g = CONFIG.graphics[v.graphics];
    this.gfx = g;
    this.renderer.applyGraphics(g);
    this.lighting.setShadows(g.shadows);
    this.sceneManager.setFogDistance(g.renderDistance * CONFIG.chunk.sizeX * 0.95);
    this.cameraRig.setFov(v.fov);
    this.world?.setGraphics(g);
  }

  startWorld(seed) {
    this.teardownWorld();
    this.world = new ChunkManager(this.scene, seed);
    this.world.setGraphics(this.gfx);
    this.cameraRig.world = this.world;
    this.controller = new PlayerController(this.player, this.input, this.world, this.settings);
    this.interaction = new PlayerInteraction(this.scene, this.cameraRig, this.world, this.player, this.bus);
    const sx = 8, sz = 8;
    this.world.loadAroundSync(sx, sz, 2);
    this.player.teleport(sx + 0.5, this.world.topSolidY(sx, sz) + 1.01, sz + 0.5);
    this.player.yaw = 0; this.player.pitch = -0.15; this.player.stamina = CONFIG.player.staminaMax;
    this.ui.menu.close();
    this.state.set(STATE.PLAYING);
    this.input.requestLock();
    this.bus.emit('toast', `Thế giới seed ${seed}`);
  }

  teardownWorld() {
    this.interaction?.dispose(); this.interaction = null;
    this.world?.dispose(); this.world = null;
  }

  pause() {
    if (!this.state.is(STATE.PLAYING)) return;
    this.state.set(STATE.PAUSED);
    this.input.exitLock();
    this.ui.menu.open(true);
  }
  resume() {
    if (!this.world) return;
    this.ui.menu.close();
    this.state.set(STATE.PLAYING);
    this.input.requestLock();
  }
  toggleView() {
    if (!this.state.is(STATE.PLAYING)) return;
    this.cameraRig.thirdPerson = !this.cameraRig.thirdPerson;
    this.anim.setVisible(this.cameraRig.thirdPerson);
    this.bus.emit('toast', this.cameraRig.thirdPerson ? 'Góc nhìn thứ ba' : 'Góc nhìn thứ nhất');
  }
  selectSlot(i) {
    if (!this.state.is(STATE.PLAYING) || i < 0 || i >= this.player.hotbar.length) return;
    this.player.selected = i; this.bus.emit('hotbar:changed');
  }

  update(dt) {
    if (!this.state.is(STATE.PLAYING) || !this.world) return;
    this.controller.update(dt);
    this.world.update(this.player.pos.x, this.player.pos.z);
    this.cameraRig.update(this.player);
    this.interaction.update();
    this.lighting.update(this.player.pos);
    this.anim.update(dt, this.player);
    this.frames++; this.fpsT += dt;
    if (this.fpsT >= 0.5) { this.fps = Math.round(this.frames / this.fpsT); this.frames = 0; this.fpsT = 0; }
    this.ui.hud.update(this.interaction.promptText(), this.fps,
      `chunk ${this.world.chunks.size} · ${this.renderer.gl.info.render.calls} draw`);
  }
}
