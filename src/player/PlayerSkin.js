import { mulberry32 } from '../world/SeedGenerator.js';

/**
 * Procedural 16 x 16 pixel-art "skin" textures for the player avatar (an original survivor
 * design: brown hair, teal tunic with a belt, tan trousers, leather boots, a canvas backpack).
 * Pure data (RGBA, row 0 = top), so it can be tested without a GPU.
 *
 * Face names: head_front / head_side / head_top / head_back / head_bottom, torso_front / torso_back /
 * torso_side / torso_top, arm_side / arm_end (skin hand) / arm_top, leg_side / leg_bottom, pack_front / pack_side.
 */
export const SKIN_SIZE = 16;

const hex = (n) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
const shade = (c, f) => [Math.max(0, Math.min(255, Math.round(c[0] * f))), Math.max(0, Math.min(255, Math.round(c[1] * f))), Math.max(0, Math.min(255, Math.round(c[2] * f)))];

export const PALETTE = Object.freeze({
  skin: hex(0xe8b98d),
  skinShade: hex(0xcb9a6e),
  hair: hex(0x5a3a22),
  hairLight: hex(0x7b5232),
  eyeWhite: hex(0xf5f5f0),
  eye: hex(0x2a5d8f),
  pupil: hex(0x14141c),
  brow: hex(0x3d2616),
  mouth: hex(0xa8575a),
  tunic: hex(0x2c8c88),
  tunicShade: hex(0x1f6b69),
  tunicLight: hex(0x3fb0a8),
  belt: hex(0x6b4423),
  buckle: hex(0xf2c14e),
  pants: hex(0x8a6a43),
  pantsShade: hex(0x6e5233),
  boot: hex(0x4a3020),
  bootLight: hex(0x6a4630),
  pack: hex(0x9b7b4e),
  packShade: hex(0x7a5d38),
  strap: hex(0x4b3420),
});

function canvas() {
  const px = new Uint8Array(SKIN_SIZE * SKIN_SIZE * 4);
  const api = {
    px,
    set(x, y, c) {
      if (x < 0 || x >= SKIN_SIZE || y < 0 || y >= SKIN_SIZE) return;
      const i = (y * SKIN_SIZE + x) * 4;
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
      px[i + 3] = 255;
    },
    rect(x, y, w, h, c) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) api.set(x + i, y + j, c);
    },
    /** Fill with a base colour plus light per-pixel noise so flat areas do not look like plastic. */
    fill(c, seed, amount = 0.07) {
      const r = mulberry32(seed);
      for (let y = 0; y < SKIN_SIZE; y++) for (let x = 0; x < SKIN_SIZE; x++) api.set(x, y, shade(c, 1 + (r() - 0.5) * 2 * amount));
    },
  };
  return api;
}

const P = PALETTE;

function headFront() {
  const t = canvas();
  t.fill(P.skin, 11, 0.04);
  // hair fringe with a little parting
  t.rect(0, 0, 16, 4, P.hair);
  t.rect(0, 4, 2, 3, P.hair);
  t.rect(14, 4, 2, 3, P.hair);
  for (const x of [3, 4, 7, 8, 11]) t.set(x, 4, P.hair);
  for (const x of [2, 6, 10, 13]) t.set(x, 1, P.hairLight);
  t.set(5, 2, P.hairLight);
  t.set(9, 2, P.hairLight);
  // eyes (2 x 2 white + iris) and brows
  for (const ex of [3, 10]) {
    t.rect(ex, 7, 3, 2, P.eyeWhite);
    t.rect(ex + (ex < 8 ? 1 : 0), 7, 2, 2, P.eye);
    t.set(ex + (ex < 8 ? 2 : 0), 8, P.pupil);
    t.rect(ex, 6, 3, 1, P.brow);
  }
  t.rect(7, 9, 2, 2, P.skinShade); // nose
  t.rect(6, 12, 4, 1, P.mouth);
  t.set(5, 11, P.skinShade);
  t.set(10, 11, P.skinShade);
  t.rect(0, 15, 16, 1, P.skinShade);
  return t.px;
}

function headSide() {
  const t = canvas();
  t.fill(P.skin, 12, 0.04);
  t.rect(0, 0, 16, 5, P.hair);
  t.rect(0, 5, 6, 5, P.hair);
  t.rect(0, 10, 3, 2, P.hair);
  t.set(6, 5, P.hair);
  for (const [x, y] of [[2, 1], [7, 2], [11, 3], [3, 7]]) t.set(x, y, P.hairLight);
  t.rect(9, 8, 2, 2, P.skinShade); // ear
  return t.px;
}

function headBack() {
  const t = canvas();
  t.fill(P.hair, 13, 0.08);
  for (const [x, y] of [[3, 2], [8, 4], [12, 7], [5, 9], [10, 11], [2, 13]]) t.set(x, y, P.hairLight);
  t.rect(0, 13, 16, 3, shade(P.hair, 0.85));
  return t.px;
}

function headTop() {
  const t = canvas();
  t.fill(P.hair, 14, 0.09);
  for (let x = 0; x < 16; x += 3) t.set(x, 7, P.hairLight);
  for (const [x, y] of [[4, 3], [9, 4], [12, 10], [6, 12]]) t.set(x, y, P.hairLight);
  t.rect(7, 0, 1, 5, shade(P.hair, 0.8)); // parting
  return t.px;
}

function headBottom() {
  const t = canvas();
  t.fill(P.skinShade, 15, 0.04);
  return t.px;
}

function torsoFront() {
  const t = canvas();
  t.fill(P.tunic, 21, 0.06);
  t.rect(5, 0, 6, 2, P.skinShade); // neck opening
  t.rect(4, 0, 1, 3, P.tunicLight);
  t.rect(11, 0, 1, 3, P.tunicLight);
  t.rect(7, 2, 2, 5, P.tunicShade); // lacing
  for (const y of [3, 5]) {
    t.set(6, y, P.tunicLight);
    t.set(9, y, P.tunicLight);
  }
  t.rect(0, 11, 16, 2, P.belt); // belt
  t.rect(7, 11, 2, 2, P.buckle);
  t.rect(0, 13, 16, 3, shade(P.tunic, 0.88));
  t.rect(1, 13, 3, 3, P.pantsShade); // pouch
  return t.px;
}

function torsoBack() {
  const t = canvas();
  t.fill(P.tunic, 22, 0.06);
  t.rect(0, 11, 16, 2, P.belt);
  t.rect(0, 13, 16, 3, shade(P.tunic, 0.88));
  t.rect(3, 0, 2, 11, P.strap);
  t.rect(11, 0, 2, 11, P.strap);
  return t.px;
}

function torsoSide() {
  const t = canvas();
  t.fill(P.tunic, 23, 0.06);
  t.rect(0, 11, 16, 2, P.belt);
  t.rect(0, 13, 16, 3, shade(P.tunic, 0.88));
  return t.px;
}

function torsoTop() {
  const t = canvas();
  t.fill(P.tunicShade, 24, 0.05);
  t.rect(5, 5, 6, 6, P.skinShade);
  return t.px;
}

function armSide() {
  const t = canvas();
  t.fill(P.tunic, 31, 0.06);
  t.rect(0, 0, 16, 2, P.tunicLight);
  t.rect(0, 9, 16, 2, P.tunicShade); // cuff
  t.rect(0, 11, 16, 5, P.skin); // forearm / hand
  t.rect(0, 15, 16, 1, P.skinShade);
  return t.px;
}

function armTop() {
  const t = canvas();
  t.fill(P.tunicLight, 32, 0.05);
  return t.px;
}

function armEnd() {
  const t = canvas();
  t.fill(P.skin, 33, 0.05);
  return t.px;
}

function legSide() {
  const t = canvas();
  t.fill(P.pants, 41, 0.07);
  t.rect(0, 0, 16, 2, P.pantsShade);
  t.rect(0, 10, 16, 1, P.pantsShade);
  t.rect(0, 11, 16, 5, P.boot); // boots
  t.rect(0, 11, 16, 1, P.bootLight);
  for (const [x, y] of [[3, 5], [10, 7], [6, 3]]) t.set(x, y, shade(P.pants, 1.12));
  return t.px;
}

function legBottom() {
  const t = canvas();
  t.fill(shade(P.boot, 0.8), 42, 0.06);
  return t.px;
}

function packFront() {
  const t = canvas();
  t.fill(P.pack, 51, 0.06);
  t.rect(0, 0, 16, 5, P.packShade); // flap
  t.rect(7, 3, 2, 3, P.buckle);
  t.rect(0, 8, 3, 8, P.packShade);
  t.rect(13, 8, 3, 8, P.packShade);
  return t.px;
}

function packSide() {
  const t = canvas();
  t.fill(P.pack, 52, 0.06);
  t.rect(0, 0, 16, 5, P.packShade);
  return t.px;
}

export function generateSkinFaces() {
  return {
    head_front: headFront(), head_side: headSide(), head_back: headBack(), head_top: headTop(), head_bottom: headBottom(),
    torso_front: torsoFront(), torso_back: torsoBack(), torso_side: torsoSide(), torso_top: torsoTop(),
    arm_side: armSide(), arm_top: armTop(), arm_end: armEnd(),
    leg_side: legSide(), leg_bottom: legBottom(),
    pack_front: packFront(), pack_side: packSide(),
  };
}
