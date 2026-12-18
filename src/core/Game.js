import { EventBus } from './EventBus.js';
import { GameState, GameStates } from './GameState.js';
import { GameLoop } from './GameLoop.js';
import { AssetManager } from './AssetManager.js';
import {
  AUTOSAVE_INTERVAL_SECONDS,
  CHUNK_HEIGHT,
  DEFAULT_WORLD_NAME,
  GEN_VERSION_CURRENT,
  GEN_VERSION_LEGACY,
  GRAPHICS_PRESETS,
  START_TIME_OF_DAY,
  detectMobile,
} from './Config.js';
import { Renderer } from '../engine/Renderer.js';
import { SceneManager } from '../engine/SceneManager.js';
import { CameraController, CameraModes } from '../engine/Camera.js';
import { Lighting } from '../engine/Lighting.js';
import { AudioManager } from '../engine/AudioManager.js';
import { overlapsSolid } from '../engine/Collision.js';
import { InputManager } from '../controls/InputManager.js';
import { TerrainGenerator } from '../world/TerrainGenerator.js';
import { VegetationManager } from '../world/vegetation/VegetationManager.js';
import { buildTree, TREE_VARIANTS, buildDecor, DECOR_VARIANTS } from '../world/vegetation/TreeGenerator.js';
import { ChunkManager } from '../world/ChunkManager.js';
import { DayNightCycle } from '../world/DayNightCycle.js';
import { randomWorldName, seedFromInput } from '../world/SeedGenerator.js';
import { Player } from '../player/Player.js';
import { FootstepEmitter } from '../player/FootstepEmitter.js';
import { BLOCKS, BlockIds, AIR } from '../world/Voxel.js';
import { PlayerController } from '../player/PlayerController.js';
import { PlayerInteraction } from '../player/PlayerInteraction.js';
import { PlayerModel } from '../player/PlayerAnimation.js';
import { SaveManager } from '../save/SaveManager.js';
import { migrateSettings } from '../save/SaveMigration.js';
import { UIManager } from '../ui/UIManager.js';

const BACKDROP_SEED = 0x5eed1234;
const LOAD_TIMEOUT_MS = 45000;
const LOAD_BUDGET = { budgetMs: 14, maxGen: 8, maxMesh: 4 };

const makeWorldId = () => `w${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

/**
 * Top-level orchestrator. Creates every subsystem, owns the world "session"
 * (terrain generator + chunk manager + clock + player) and drives the state
 * machine  boot -> menu -> loading -> playing <-> paused -> menu.
 *
 * Systems never reference each other directly when they can use the EventBus;
 * Game is the only place that knows about all of them.
 */
export class Game {
  /**
   * @param {object} opts
   * @param {HTMLCanvasElement} opts.canvas
   * @param {HTMLElement} opts.uiRoot
   * @param {boolean} [opts.debug]       expose window.__PW__ for tests and tinkering
   * @param {boolean} [opts.requireLock] require Pointer Lock for mouse look (disable only for automated tests)
   */
  constructor({ canvas, uiRoot, debug = false, requireLock = true }) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;
    this.debug = debug;
    this.requireLock = requireLock;

    this.session = null;
    this.player = null;
    this.controller = null;
    this.footsteps = null;
    this.interaction = null;
    this.useTouch = false;
    this._backdropAngle = 0;
    this._loadingSince = 0;
    this._autosaveTimer = 0;
    this._saveChain = Promise.resolve();
    this._eye = { x: 0, y: 0, z: 0 };
    this._feet = { x: 0, y: 0, z: 0 };
    this._isSolid = (x, y, z) => (this.session ? this.session.chunks.isSolid(x, y, z) : false);
  }

  async init() {
    this.bus = new EventBus();
    this.state = new GameState(this.bus);
    this.mobile = detectMobile();

    this.save = await SaveManager.create({ mobile: this.mobile });
    this.settings = await this.save.loadSettings();

    try {
      this.renderer = new Renderer(this.canvas);
    } catch (err) {
      const e = new Error('WEBGL_UNAVAILABLE');
      e.cause = err;
      throw e;
    }
    this.assets = new AssetManager();
    this.assets.init();
    this.sceneManager = new SceneManager();
    this.lighting = new Lighting(this.sceneManager.scene);
    this.cameraCtl = new CameraController(1);
    this.audio = new AudioManager();
    this.input = new InputManager(this.bus, this.canvas, this.uiRoot);
    this.input.mouse.requireLock = this.requireLock;
    this.model = new PlayerModel();
    this.sceneManager.entityRoot.add(this.model.group);
    this.ui = new UIManager({ root: this.uiRoot, bus: this.bus, assets: this.assets, actions: this._buildActions() });
    this.loop = new GameLoop({
      update: (dt) => this._update(dt),
      render: (dt, alpha) => this._render(dt, alpha),
    });

    this._bindEvents();
    this.applySettings();
    this.showMenu();
    this.loop.start();
    if (this.debug) window.__PW__ = this;
  }

  // ------------------------------------------------------------- settings

  get preset() {
    return GRAPHICS_PRESETS[this.settings.preset];
  }

  _budget() {
    const p = this.preset;
    return { budgetMs: p.chunkBudgetMs, maxGen: p.maxChunkGenPerFrame, maxMesh: p.maxChunkMeshPerFrame };
  }

  _effectiveRenderDistance() {
    const rd = this.settings.renderDistance;
    return this.session?.backdrop ? Math.min(rd, 4) : rd;
  }

  /** Applies this.settings everywhere. Safe to call at any time. */
  applySettings() {
    const s = this.settings;
    this.renderer.setPixelRatioCap(this.preset.pixelRatioCap);
    this.cameraCtl.setAspect(this.renderer.aspect);
    this.cameraCtl.setFov(s.fov);
    this.assets.setAnisotropy(this.preset.anisotropy ?? 1, this.renderer.three.capabilities.getMaxAnisotropy());
    this.lighting.setShadows(s.shadows);
    this.renderer.setShadows(s.shadows, this.sceneManager.scene);
    this.sceneManager.setViewDistance(this._effectiveRenderDistance());
    this.audio.setVolume(s.masterVolume);
    this.input.applySettings(s);
    if (this.session) {
      this.session.chunks.setRenderDistance(this._effectiveRenderDistance());
      this.session.chunks.setBudget(this._budget());
      this.session.chunks.setShadows(s.shadows);
      this.session.vegetation.setQuality(this._vegetationQuality(this.session.backdrop));
    }
    if (this.controller) this.controller.autoJump = s.autoJump;
    this.ui.hud.setShowFps(s.showFps);
    this.useTouch = s.touchControls === 'on' || (s.touchControls === 'auto' && this.mobile);
    this.ui.setTouchMode(this.useTouch);
    this._syncTouchVisibility();
  }

  updateSettings(patch) {
    this.settings = migrateSettings({ ...this.settings, ...patch }, { mobile: this.mobile });
    this.applySettings();
    this.save.saveSettings(this.settings);
    return this.settings;
  }

  _syncTouchVisibility() {
    this.input.touch.setVisible(this.useTouch && this.state.is(GameStates.PLAYING));
  }

  toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen();
        return;
      }
      const request = document.documentElement.requestFullscreen?.();
      if (request && typeof request.then === 'function') {
        request
          .then(() => screen.orientation?.lock?.('landscape'))
          .catch(() => {});
      }
    } catch {
      this.ui.notifications.show('Fullscreen is not available here.', { type: 'warn' });
    }
  }

  // --------------------------------------------------------------- actions

  _buildActions() {
    const notify = (text, opts) => this.ui.notifications.show(text, opts);
    return {
      getSettings: () => this.settings,
      getInventory: () => this.player?.inventory ?? null,
      assignBlock: (name) => this.assignBlock(name),
      updateSettings: (patch) => this.updateSettings(patch),
      toggleFullscreen: () => this.toggleFullscreen(),
      getStorageInfo: () => ({ backend: this.save.backend, persistent: this.save.isPersistent }),
      quickPlay: () => this.startWorld({ name: randomWorldName(), seed: seedFromInput('') }),
      newWorld: ({ name, seed }) => this.startWorld({ name, seed: seedFromInput(seed) }),
      continueGame: async () => {
        const world = await this.save.getContinueWorld();
        if (!world) return notify('No saved world to continue.', { type: 'warn' });
        this.startWorld({ saved: world });
      },
      getContinueInfo: async () => {
        const world = await this.save.getContinueWorld();
        return world ? { id: world.id, name: world.name } : null;
      },
      listWorlds: () => this.save.worlds.list(),
      loadWorld: async (id) => {
        const result = await this.save.worlds.load(id);
        if (!result.ok) return notify(`Could not load that world: ${result.errors[0]}`, { type: 'error', duration: 4500 });
        if (result.recovered) notify('The save was damaged - restored from backup.', { type: 'warn', duration: 4500 });
        this.startWorld({ saved: result.world });
      },
      deleteWorld: async (id) => {
        await this.save.worlds.delete(id);
        notify('World deleted.');
      },
      resume: () => this.resume(),
      saveNow: () => this.saveWorld({ announce: true }),
      saveAndQuit: async () => {
        await this.saveWorld();
        this.showMenu();
      },
      exitApp: () => this.exitApp(),
    };
  }

  async exitApp() {
    await this.save.flushSettings();
    try {
      window.close();
    } catch {
      /* browsers refuse for pages not opened by script */
    }
    setTimeout(() => this.ui.showGoodbye(), 150);
  }

  // --------------------------------------------------------------- sessions

  _createSession(seed, backdrop, genVersion = GEN_VERSION_CURRENT) {
    const generator = new TerrainGenerator(seed, undefined, { genVersion });
    const chunks = new ChunkManager({
      parent: this.sceneManager.worldRoot,
      generator,
      materials: this.assets.materials,
      renderDistance: backdrop ? Math.min(this.settings.renderDistance, 4) : this.settings.renderDistance,
      budget: this._budget(),
      shadows: this.settings.shadows,
    });
    const daynight = new DayNightCycle({ time: backdrop ? 0.36 : START_TIME_OF_DAY });
    daynight.paused = backdrop;
    const vegetation = new VegetationManager({
      parent: this.sceneManager.worldRoot,
      chunks,
      seed,
      quality: this._vegetationQuality(backdrop),
    });
    return { id: null, name: '', seed, genVersion: generator.genVersion, createdAt: Date.now(), generator, chunks, vegetation, daynight, backdrop, center: null };
  }

  /** Plant draw distance / density / wind from the graphics preset (never beyond the meshed area). */
  _vegetationQuality(backdrop = false) {
    const q = this.preset.vegetation;
    const rd = backdrop ? Math.min(this.settings.renderDistance, 4) : this._effectiveRenderDistance();
    return { ...q, radius: Math.max(1, Math.min(q.radius, rd - 1)) };
  }

  _disposeSession() {
    if (!this.session) return;
    this.session.vegetation.dispose();
    this.session.chunks.dispose();
    this.session = null;
  }

  _leaveWorld() {
    this.interaction?.dispose();
    this.interaction = null;
    this.controller = null;
    this.player = null;
    this.model.setVisible(false);
    this.input.setEnabled(false);
    this.input.mouse.release();
    this._disposeSession();
  }

  /** Back to the title screen with a slowly orbiting 3D backdrop. */
  showMenu() {
    this._leaveWorld();
    if (!this.state.is(GameStates.MENU)) this.state.set(GameStates.MENU);
    this._syncTouchVisibility();
    const session = this._createSession(BACKDROP_SEED, true);
    const cx = 8;
    const cz = 8;
    session.center = { x: cx, y: Math.max(session.generator.getHeight(cx, cz), 22), z: cz };
    this.session = session;
    this._backdropAngle = 0;
    this.sceneManager.setViewDistance(this._effectiveRenderDistance());
    this.ui.showMenu();
  }

  /**
   * Starts a brand-new world ({name, seed}) or resumes a saved one ({saved}).
   * Shows a loading screen until the chunks around the spawn are ready.
   */
  startWorld({ name = DEFAULT_WORLD_NAME, seed = 0, saved = null }) {
    if (!this.state.is(GameStates.MENU)) return;
    this.audio.unlock();
    this._leaveWorld();
    this.state.set(GameStates.LOADING);

    const record = saved ?? {
      id: makeWorldId(),
      name: name || DEFAULT_WORLD_NAME,
      seed,
      genVersion: GEN_VERSION_CURRENT,
      createdAt: Date.now(),
      time: START_TIME_OF_DAY,
      player: null,
      edits: {},
    };

    const session = this._createSession(record.seed, false, record.genVersion ?? GEN_VERSION_LEGACY);
    session.id = record.id;
    session.name = record.name;
    session.createdAt = record.createdAt;
    session.chunks.loadEdits(record.edits);
    session.daynight.setTime(record.time ?? START_TIME_OF_DAY);
    this.session = session;
    this.sceneManager.setViewDistance(this._effectiveRenderDistance());

    const player = new Player(this.bus);
    player.spawn = session.generator.findSpawn();
    if (record.player) {
      player.teleport(record.player.x, record.player.y, record.player.z);
      player.yaw = record.player.yaw ?? 0;
      player.pitch = record.player.pitch ?? 0;
      player.stats.restore(record.player);
    } else {
      player.teleport(player.spawn.x, player.spawn.y, player.spawn.z);
    }
    player.inventory.restore({ hotbar: record.hotbar, selected: record.selected });
    this.player = player;

    this.controller = new PlayerController(player, this.input, session.chunks, this.bus);
    this.footsteps = new FootstepEmitter(this.bus, (x, y, z) => session.chunks.getVoxel(x, y, z));
    this.controller.autoJump = this.settings.autoJump;
    this.interaction = new PlayerInteraction({
      player,
      input: this.input,
      chunks: session.chunks,
      bus: this.bus,
      parent: this.sceneManager.entityRoot,
    });

    this._loadingSince = performance.now();
    this.ui.showLoading(record.name);
    this.ui.hud.setHotbar(player.inventory.slots, player.inventory.selected);
  }

  _beginPlay() {
    this._unstick();
    this.state.set(GameStates.PLAYING);
    this.cameraCtl.setMode(CameraModes.FIRST);
    this.input.setEnabled(true);
    this.ui.showHud();
    this._syncTouchVisibility();
    this._autosaveTimer = 0;
    this.footsteps.reset();
    if (!this.useTouch) this.input.mouse.request();
    // Write the record straight away so "Continue" can find a brand-new world.
    this.saveWorld();
  }

  /** If the saved position is inside terrain (edited ground, etc.), lift the player out. */
  _unstick() {
    const body = this.player.body;
    let guard = 0;
    while (overlapsSolid(body, this._isSolid) && guard++ < 70) body.position.y += 1;
    this.player.prev.y = body.position.y;
    this.controller.resetFall();
  }

  /** Pauses and opens the creative block palette (B key / pause menu). */
  openBlockPalette() {
    if (!this.player) return;
    if (this.state.is(GameStates.PLAYING)) this.pause();
    if (this.state.is(GameStates.PAUSED)) this.ui.openBlockPalette();
  }

  /** Puts a block into the selected hotbar slot. */
  assignBlock(name) {
    const inv = this.player?.inventory;
    if (!inv || !inv.setSlot(inv.selected, name)) return;
    this.ui.notifications.show(`Slot ${inv.selected + 1}: ${BLOCKS[BlockIds[name]].display}`, { duration: 1200 });
  }

  /**
   * Debug only (?debug): builds a floating platform with a wall of every placeable block in
   * front of the player (facing -Z) so the materials can be inspected / screenshotted.
   * These are normal edits (saved with the world): use it only in a throw-away world.
   * @returns {number} number of blocks placed in the wall
   */
  debugPlaceGallery() {
    const p = this.player;
    const c = this.session.chunks;
    const cx = Math.floor(p.position.x);
    const cz = Math.floor(p.position.z);
    const floorY = 55;
    const stone = BlockIds.stone;
    for (let dx = -8; dx <= 8; dx++) for (let dz = -8; dz <= 3; dz++) c.setVoxel(cx + dx, floorY, cz + dz, stone);
    for (let dx = -8; dx <= 8; dx++) for (let dz = -9; dz <= 3; dz++) for (let y = floorY + 1; y <= floorY + 8; y++) c.setVoxel(cx + dx, y, cz + dz, AIR);
    const list = BLOCKS.filter((b) => b.placeable && b.tiles);
    const cols = 12;
    list.forEach((b, i) => {
      c.setVoxel(cx - cols / 2 + (i % cols), floorY + 1 + Math.floor(i / cols), cz - 7, b.id);
    });
    p.teleport(cx + 0.5, floorY + 1, cz + 0.5);
    p.prev.x = p.position.x;
    p.prev.y = p.position.y;
    p.prev.z = p.position.z;
    p.yaw = 0;
    p.pitch = -0.08;
    this.controller.resetFall();
    return list.length;
  }

  /** Debug only: put the player at a position and look direction (used by screenshot tests). */
  debugTeleport({ x, y, z, yaw = 0, pitch = 0 }) {
    const p = this.player;
    p.teleport(x, y, z);
    p.prev.x = p.position.x;
    p.prev.y = p.position.y;
    p.prev.z = p.position.z;
    p.yaw = yaw;
    p.pitch = pitch;
    this.controller.resetFall();
  }

  /**
   * Debug only: a clean grass platform with ONE tree/decor variant on it and the player standing
   * back from it looking at it. Used to take a catalogue picture of every variant.
   * @returns {{id:string, height:number, radius:number}}
   */
  debugSingleTree(id, seed = 1) {
    const c = this.session.chunks;
    const ti = TREE_VARIANTS.findIndex((v) => v.id === id);
    const di = DECOR_VARIANTS.findIndex((v) => v.id === id);
    if (ti < 0 && di < 0) throw new Error(`unknown variant ${id}`);
    const built = ti >= 0 ? buildTree(ti, seed) : buildDecor(di, seed);
    const floorY = 34;
    const cx = this._showcaseCenter?.x ?? Math.floor(this.player.position.x) + 20;
    const cz = this._showcaseCenter?.z ?? Math.floor(this.player.position.z) + 20;
    this._showcaseCenter = { x: cx, z: cz };
    for (let x = -14; x <= 14; x++) {
      for (let z = -20; z <= 14; z++) {
        for (let y = floorY + 1; y < CHUNK_HEIGHT - 1; y++) c.setVoxel(cx + x, y, cz + z, AIR);
        c.setVoxel(cx + x, floorY - 1, cz + z, BlockIds.dirt);
        c.setVoxel(cx + x, floorY, cz + z, BlockIds.grass);
      }
    }
    const v = built.voxels;
    let height = 0;
    for (let k = 0; k < v.length; k += 5) {
      const y = floorY + v[k + 1];
      if (y >= CHUNK_HEIGHT - 1) continue;
      height = Math.max(height, v[k + 1]);
      const cur = c.getVoxel(cx + v[k], y, cz + v[k + 2]);
      if (cur === AIR) c.setVoxel(cx + v[k], y, cz + v[k + 2], v[k + 3]);
    }
    const dist = Math.max(10, Math.min(18, height * 0.9 + 6));
    this.debugTeleport({ x: cx + 0.5, y: floorY + 1, z: cz - dist, yaw: Math.PI, pitch: Math.atan((Math.max(2, height / 2) - 1.6) / dist) });
    return { id, height, radius: built.radius };
  }

  /**
   * Debug only: builds a flat grass platform in the sky and plants every tree and
   * decor variant on it in a grid, then puts the player in front of it.
   * @returns {{trees:number, decor:number, origin:{x:number,y:number,z:number}, cell:number, cols:number, rows:number}}
   */
  debugTreeShowcase({ seed = 1 } = {}) {
    const p = this.player;
    const c = this.session.chunks;
    const cell = 13;
    const cols = 7;
    const rows = 5;
    const ox = Math.floor(p.position.x) - Math.floor((cols * cell) / 2);
    const oz = Math.floor(p.position.z) + 8;
    const floorY = 34;
    for (let x = 0; x < cols * cell; x++) {
      for (let z = 0; z < rows * cell; z++) {
        for (let y = floorY + 1; y < 63; y++) c.setVoxel(ox + x, y, oz + z, AIR);
        c.setVoxel(ox + x, floorY - 1, oz + z, BlockIds.dirt);
        c.setVoxel(ox + x, floorY, oz + z, BlockIds.grass);
      }
    }
    const all = [
      ...TREE_VARIANTS.map((v, i) => ({ build: () => buildTree(i, seed * 7919 + i), id: v.id })),
      ...DECOR_VARIANTS.map((v, i) => ({ build: () => buildDecor(i, seed * 104729 + i), id: v.id })),
    ];
    all.forEach((item, i) => {
      const gx = i % cols;
      const gz = Math.floor(i / cols);
      const rx = ox + gx * cell + Math.floor(cell / 2);
      const rz = oz + gz * cell + Math.floor(cell / 2);
      const { voxels } = item.build();
      for (let k = 0; k < voxels.length; k += 5) {
        const x = rx + voxels[k];
        const y = floorY + voxels[k + 1];
        const z = rz + voxels[k + 2];
        if (y >= CHUNK_HEIGHT - 1) continue;
        const cur = c.getVoxel(x, y, z);
        if (cur === AIR || (voxels[k + 4] === 1 && cur !== BlockIds.grass)) c.setVoxel(x, y, z, voxels[k + 3]);
      }
    });
    // One small stone tower per row, on the left of the grid, to look along each row from.
    const towers = [];
    for (let r = 0; r < rows; r++) {
      const tx = ox - 5;
      const tz = oz + r * cell + Math.floor(cell / 2);
      for (let dx = 0; dx < 2; dx++) for (let dz = 0; dz < 2; dz++) for (let y = floorY; y <= floorY + 5; y++) c.setVoxel(tx + dx, y, tz + dz, BlockIds.stone);
      towers.push({ x: tx + 1, y: floorY + 6, z: tz + 1 });
    }
    const t0 = towers[0];
    this.debugTeleport({ ...t0, yaw: -Math.PI / 2, pitch: -0.12 });
    return { trees: TREE_VARIANTS.length, decor: DECOR_VARIANTS.length, ids: all.map((a) => a.id), origin: { x: ox, y: floorY, z: oz }, cell, cols, rows, towers };
  }

  pause() {
    if (!this.state.is(GameStates.PLAYING)) return;
    this.state.set(GameStates.PAUSED);
    this.input.setEnabled(false);
    this.input.mouse.release();
    this._syncTouchVisibility();
    this.ui.showPause();
    this.saveWorld();
  }

  resume() {
    if (!this.state.is(GameStates.PAUSED)) return;
    this.ui.hidePause();
    this.state.set(GameStates.PLAYING);
    this.input.setEnabled(true);
    this._syncTouchVisibility();
    if (!this.useTouch) this.input.mouse.request();
  }

  // ------------------------------------------------------------------- save

  /** Serialises the current world and writes it. Calls are queued so they never overlap. */
  saveWorld({ announce = false } = {}) {
    const s = this.session;
    if (!s || s.backdrop || !this.player) return Promise.resolve(false);
    const record = {
      id: s.id,
      name: s.name,
      seed: s.seed,
      genVersion: s.genVersion,
      createdAt: s.createdAt,
      time: s.daynight.time,
      player: this.player.serialize(),
      ...this.player.inventory.serialize(),
      edits: s.chunks.serializeEdits(),
    };
    this._saveChain = this._saveChain
      .then(async () => {
        await this.save.worlds.save(record);
        await this.save.setLastWorldId(record.id);
        if (announce) this.ui.notifications.show('Game saved.', { type: 'good' });
        return true;
      })
      .catch((err) => {
        console.error('[Game] save failed', err);
        this.ui.notifications.show('Could not save the game.', { type: 'error', duration: 4000 });
        return false;
      });
    return this._saveChain;
  }

  // ----------------------------------------------------------------- events

  _bindEvents() {
    const bus = this.bus;
    const playing = () => this.state.is(GameStates.PLAYING);

    bus.on('input:pause', () => this.pause());
    bus.on('input:toggle-view', () => {
      if (playing()) this.cameraCtl.toggleMode();
    });
    bus.on('input:toggle-debug', () => {
      this._debugOverlay = !this._debugOverlay;
      this.ui.hud.setDebug(this._debugOverlay);
    });
    bus.on('input:hotbar-select', ({ slot }) => {
      if (playing()) this.player.inventory.select(slot);
    });
    bus.on('input:hotbar-scroll', ({ delta }) => {
      if (playing()) this.player.inventory.scroll(delta);
    });
    bus.on('input:pick', () => {
      if (playing()) this.interaction.pickTarget();
    });
    bus.on('hotbar:changed', ({ slots, selected }) => this.ui.hud.setHotbar(slots, selected));

    const lockLost = () => {
      if (playing() && !this.useTouch && this.requireLock) this.pause();
    };
    bus.on('input:pointerlock', ({ locked }) => {
      if (!locked) lockLost();
    });
    bus.on('input:pointerlock-error', lockLost);

    bus.on('block:broken', ({ id }) => this.audio.playBreak(BLOCKS[id]?.sound));
    bus.on('block:placed', ({ id }) => this.audio.playPlace(BLOCKS[id]?.sound));
    bus.on('player:step', ({ id }) => this.audio.playStep(BLOCKS[id]?.sound));
    bus.on('input:blocks', () => this.openBlockPalette());
    bus.on('block:denied', ({ reason }) => {
      if (reason === 'unbreakable') this.ui.notifications.show("That block can't be broken.", { type: 'warn', duration: 1400 });
    });
    bus.on('player:landed', () => this.audio.playLand());
    bus.on('player:hurt', () => {
      this.model.playAction('hit', 0.5);
      this.audio.playHurt();
      this.ui.hud.flashHurt();
    });
    bus.on('player:died', () => {
      if (!this.player) return;
      this.player.respawn();
      this.controller.resetFall();
      this.ui.notifications.show('You died - respawned at the starting point.', { type: 'warn', duration: 3500 });
    });
    bus.on('state:changed', () => this._syncTouchVisibility());

    const resize = () => {
      this.renderer.resize();
      this.cameraCtl.setAspect(this.renderer.aspect);
    };
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);

    // Browsers only allow audio after a gesture; unlocking on every pointerdown is cheap.
    window.addEventListener('pointerdown', () => this.audio.unlock(), { passive: true });
    window.addEventListener('keydown', () => this.audio.unlock(), { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (playing()) this.pause();
        this.save.flushSettings();
      }
    });
    window.addEventListener('pagehide', () => {
      this.saveWorld();
      this.save.flushSettings();
    });
  }

  // ------------------------------------------------------------------- loop

  /** Fixed 60 Hz simulation step. */
  _update(dt) {
    if (!this.state.is(GameStates.PLAYING)) return;
    this.controller.update(dt);
    this.footsteps.update(this.player);
    this.interaction.updateActions(dt);
    this.session.daynight.update(dt);
    this._autosaveTimer += dt;
    if (this._autosaveTimer >= AUTOSAVE_INTERVAL_SECONDS) {
      this._autosaveTimer = 0;
      this.saveWorld();
    }
  }

  /** Per-frame work: camera, streaming, lighting, HUD and the draw call. */
  _render(dt, alpha) {
    if (!this.session) return;
    const st = this.state.current;
    if (st === GameStates.PLAYING) this._renderPlaying(dt, alpha);
    else if (st === GameStates.MENU) this._renderBackdrop(dt);
    else if (st === GameStates.LOADING) {
      this._renderLoading();
      return; // nothing worth drawing behind the loading screen
    }
    // PAUSED re-draws the frozen scene.
    this.renderer.render(this.sceneManager.scene, this.cameraCtl.camera);
  }

  _renderBackdrop(dt) {
    const s = this.session;
    const c = s.center;
    this._backdropAngle += dt * 0.06;
    const cam = this.cameraCtl.camera;
    cam.position.set(c.x + Math.cos(this._backdropAngle) * 30, c.y + 16, c.z + Math.sin(this._backdropAngle) * 30);
    cam.lookAt(c.x, c.y + 2, c.z);
    s.chunks.update(c.x, c.z);
    s.vegetation.update(dt, c.x, c.z);
    const sky = s.daynight.state;
    this.lighting.update(sky, c.x, c.y, c.z);
    this.sceneManager.applySky(sky, false);
  }

  _renderLoading() {
    const s = this.session;
    const p = this.player.position;
    s.chunks.update(p.x, p.z, LOAD_BUDGET);
    const radius = Math.min(s.chunks.renderDistance, 3);
    this.ui.setLoadingProgress(s.chunks.areaProgress(p.x, p.z, radius));
    if (s.chunks.isAreaReady(p.x, p.z, radius)) {
      this._beginPlay();
    } else if (performance.now() - this._loadingSince > LOAD_TIMEOUT_MS) {
      this.ui.notifications.show('Loading the world took too long. Try a lower render distance.', { type: 'error', duration: 5000 });
      this.showMenu();
    }
  }

  _renderPlaying(dt, alpha) {
    const s = this.session;
    const p = this.player;
    const eye = this._eye;
    const feet = this._feet;

    this.controller.applyLook();
    p.eyePosition(alpha, eye);
    p.feetPosition(alpha, feet);
    this.cameraCtl.update(eye, p.yaw, p.pitch, this._isSolid, dt);
    this.interaction.updateTarget(eye, p.yaw, p.pitch);
    this.model.setVisible(!this.cameraCtl.isFirstPerson);
    this.model.update(dt, feet, p);

    s.chunks.update(p.position.x, p.position.z);
    s.vegetation.update(dt, p.position.x, p.position.z);
    const sky = s.daynight.state;
    this.lighting.update(sky, p.position.x, p.position.y, p.position.z);
    const cp = this.cameraCtl.camera.position;
    const underwater = s.chunks.isLiquid(Math.floor(cp.x), Math.floor(cp.y), Math.floor(cp.z));
    this.sceneManager.applySky(sky, underwater);

    this.ui.hud.update({
      health: p.stats.health,
      maxHealth: p.stats.maxHealth,
      stamina: p.stats.stamina,
      maxStamina: p.stats.maxStamina,
      targetName: this.interaction.targetName,
      underwater,
      fps: this.loop.fps,
      pos: p.position,
      clock: s.daynight.clockText,
      view: this.cameraCtl.mode,
      chunks: s.chunks.stats,
      render: this.renderer.stats,
    });
  }

  /** Snapshot used by automated tests and the debug console. */
  getDebugState() {
    const p = this.player;
    return {
      state: this.state.current,
      mode: this.cameraCtl.mode,
      backend: this.save.backend,
      touch: this.useTouch,
      fps: this.loop.fps,
      world: this.session ? { id: this.session.id, name: this.session.name, seed: this.session.seed, ...this.session.chunks.stats } : null,
      player: p
        ? {
            x: p.position.x,
            y: p.position.y,
            z: p.position.z,
            yaw: p.yaw,
            pitch: p.pitch,
            onGround: p.body.onGround,
            health: p.stats.health,
            stamina: p.stats.stamina,
            selected: p.inventory.selectedName,
          }
        : null,
      target: this.interaction?.target ?? null,
    };
  }
}
