// Định nghĩa khối theo dữ liệu. Thêm khối mới = thêm một dòng, không sửa engine.
export const BLOCK = Object.freeze({ AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, WOOD: 5, LEAVES: 6, PLANK: 7 });

export const BLOCK_DEFS = [
  { id: 0, name: 'Không khí', solid: false },
  { id: 1, name: 'Cỏ',   solid: true, top: 0x5fae3b, side: 0x7d9a3f, bottom: 0x6b4a2b },
  { id: 2, name: 'Đất',  solid: true, top: 0x6b4a2b, side: 0x6b4a2b, bottom: 0x6b4a2b },
  { id: 3, name: 'Đá',   solid: true, top: 0x8a8d91, side: 0x8a8d91, bottom: 0x8a8d91, unbreakableAtY0: true },
  { id: 4, name: 'Cát',  solid: true, top: 0xe3d391, side: 0xe3d391, bottom: 0xe3d391 },
  { id: 5, name: 'Gỗ',   solid: true, top: 0x8b6a3e, side: 0x6e4f2b, bottom: 0x8b6a3e },
  { id: 6, name: 'Lá',   solid: true, top: 0x3f8f35, side: 0x3f8f35, bottom: 0x3f8f35 },
  { id: 7, name: 'Ván',  solid: true, top: 0xc49a5a, side: 0xc49a5a, bottom: 0xc49a5a },
];

export const HOTBAR_DEFAULT = [BLOCK.GRASS, BLOCK.DIRT, BLOCK.STONE, BLOCK.SAND, BLOCK.WOOD, BLOCK.LEAVES, BLOCK.PLANK];

export function isSolid(id) { return BLOCK_DEFS[id]?.solid === true; }
export function blockName(id) { return BLOCK_DEFS[id]?.name ?? '?'; }
