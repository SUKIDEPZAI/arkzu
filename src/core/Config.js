// Cấu hình trung tâm. Mọi hằng số gameplay/engine nằm ở đây (data-driven).
export const CONFIG = {
  version: '0.1.0',
  chunk: { sizeX: 16, sizeY: 64, sizeZ: 16 },
  world: { seaLevel: 20, baseHeight: 24, amplitude: 14, defaultSeed: 1337 },
  player: {
    halfWidth: 0.3, height: 1.8, eyeHeight: 1.62,
    walkSpeed: 4.3, runSpeed: 7.0, jumpSpeed: 8.6, gravity: 26, terminalVelocity: 35,
    reach: 6, staminaMax: 100, staminaDrain: 20, staminaRegen: 14, staminaMinToRun: 10,
    healthMax: 100,
  },
  camera: { near: 0.1, far: 500, thirdPersonDistance: 4.5 },
  graphics: {
    low:    { renderDistance: 3, shadows: false, pixelRatio: 1,   generateBudget: 1, meshBudget: 1 },
    medium: { renderDistance: 5, shadows: false, pixelRatio: 1.5, generateBudget: 2, meshBudget: 2 },
    high:   { renderDistance: 7, shadows: true,  pixelRatio: 2,   generateBudget: 3, meshBudget: 3 },
  },
  defaults: { graphics: 'medium', fov: 75, sensitivity: 1.0 },
};
