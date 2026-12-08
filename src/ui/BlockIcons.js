import { ATLAS_COLS, TILE_PIXELS } from '../world/Voxel.js';

const SIZE = 32;

/**
 * Draws an isometric block icon (top + two sides) straight from the texture
 * atlas, so the hotbar always matches the in-world artwork.
 * @param {HTMLCanvasElement} atlasCanvas
 * @param {import('../world/Voxel.js').BlockDef} block
 * @returns {string} PNG data URL
 */
export function renderBlockIcon(atlasCanvas, block) {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  if (!block.tiles) return canvas.toDataURL('image/png');

  const S = TILE_PIXELS;
  const face = (tile, a, b, c, d, e, f, shade) => {
    const sx = (tile % ATLAS_COLS) * S;
    const sy = Math.floor(tile / ATLAS_COLS) * S;
    ctx.save();
    ctx.setTransform(a, b, c, d, e, f);
    ctx.drawImage(atlasCanvas, sx, sy, S, S, 0, 0, S, S);
    if (shade > 0) {
      ctx.fillStyle = `rgba(0,0,0,${shade})`;
      ctx.fillRect(0, 0, S, S);
    }
    ctx.restore();
  };

  // Each call maps the 16x16 tile onto one face of an isometric cube.
  face(block.tiles.side, 14 / 16, 7 / 16, 0, 14 / 16, 2, 9, 0.22); // left face
  face(block.tiles.side, 14 / 16, -7 / 16, 0, 14 / 16, 16, 16, 0.42); // right face
  face(block.tiles.top, 14 / 16, 7 / 16, -14 / 16, 7 / 16, 16, 2, 0); // top face
  return canvas.toDataURL('image/png');
}
