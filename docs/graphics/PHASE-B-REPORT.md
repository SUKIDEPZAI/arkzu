# Giai đoạn B – Block Materials & Texture Atlas: báo cáo bàn giao (v0.2.0)

## File mới
`src/world/data/tiles.js` · `src/world/data/blocks.js` · `src/world/TilePainter.js` · `src/player/FootstepEmitter.js` · `src/ui/BlockPalette.js` ·
`tests/unit/materials.test.js` · `tests/unit/footsteps.test.js` · `tests/e2e/materials.mjs` · `docs/graphics/PHASE-A-ANALYSIS.md` · `docs/graphics/PHASE-B-REPORT.md`

## File sửa
`src/world/Voxel.js` (registry đọc từ data/, bảng tra phẳng cho biến thể tile) · `src/world/TextureAtlas.js` (atlas 256×128, emissive, mip an toàn) ·
`src/world/VoxelMesher.js` (chọn biến thể theo toạ độ) · `src/core/AssetManager.js` (emissiveMap, dị hướng) · `src/core/Config.js` (preset `anisotropy`, version) ·
`src/core/Game.js` (âm thanh vật liệu, bước chân, bảng chọn block, gallery debug) · `src/engine/AudioManager.js` (14 họ âm) ·
`src/controls/KeyboardControls.js` (phím B) · `src/ui/{UIManager,PauseMenu,ControlsPanel,MainMenu}.js`, `src/ui/styles.css` ·
`tests/unit/world.test.js` (kích thước atlas mới) · `package.json`, `README.md`, `CHANGELOG.md`

Không xóa chức năng cũ: mọi export cũ của `Voxel.js` còn nguyên (`TILE_NAMES`, `tileUV`, `BLOCKS`, `BlockIds`, bảng SOLID/OPAQUE/GROUP…).

## Đã làm so với yêu cầu mục 5 của prompt
| Yêu cầu | Kết quả |
|---|---|
| 50–80 block | 64 block + air (test ép 50–80) |
| Mặt trên / dưới / bên | Có (grass, sandstone, log, mushroom…) |
| Nhiều biến thể texture | Có: stone, dirt, cỏ, cát, v.v. có 2–3 biến thể, chọn theo toạ độ |
| Texture theo biome | Mới ở mức **vật liệu theo biome** (snowy / magic / golden grass, red sand, podzol, frozen / dark leaves…). Gán vào biome là Giai đoạn G |
| Pixel-art chi tiết | Có; noise tuần hoàn (test kiểm không lộ đường nối), quặng, vân, nứt, tinh thể |
| Mipmap | Có, 4 mức, test chứng minh không chảy màu giữa tile |
| Dị hướng | Có, theo preset, giới hạn theo GPU |
| Emissive | Có (bản đồ phát sáng, đã chụp ảnh ban đêm) |
| Solidity, Transparency | Có (solid / opaque / group cutout) |
| Hardness, Mining Tool | Lưu trong dữ liệu; chưa dùng (đào mỏ là Phase 4 gameplay) |
| Footstep / Break sound | Có và đang chạy (14 họ âm, bước chân theo khối dưới chân) |
| Normal map | **Chưa** (vật liệu Lambert không dùng; để Giai đoạn I) |
| Roughness | Lưu trong dữ liệu; chưa dùng (Giai đoạn I, material PBR cho High) |
| Lava, kính/băng trong suốt | **Chưa**: lava cần material chất lỏng riêng + sát thương; trong suốt cần nhóm render thứ 3 |

## Kiểm thử (đã chạy thật)
- `npm test`: **114 / 114** (26 test mới: ghim id cũ, 50–80 block, dữ liệu vật liệu hợp lệ, biến thể khác nhau, tile liền mạch, emissive, mip không chảy màu,
  alpha-mip, mesher chọn biến thể ổn định, save cũ + id mới, hotbar, bước chân).
- `npm run test:e2e` (hồi quy chức năng cũ): **67 / 67**.
- `npm run test:e2e:materials`: **10 / 10**; ảnh chụp thật từ game trong `tests/e2e/out/` (`b1` ban ngày, `b2` ban đêm, `b3` cận cảnh, `b4` bảng chọn block).
- `npm run build` thành công.

## Đánh giá hình ảnh (quan sát từ ảnh render thật, không phải suy đoán)
- Ban ngày: 62 block đều hiện đúng, mỗi nhóm nhận ra được (cỏ vàng, cỏ ma thuật, băng, magma, obsidian, quặng…); cận cảnh thấy rõ pixel-art, không bị kéo giãn.
- Ban đêm: chỉ tinh thể, năng lượng và các vết magma phát sáng, đúng ý.
- Địa hình thế giới thật vẫn là một biome cỏ với cây khối: **chưa đạt phong cách PIXARK ở cấp cảnh quan**; đó là việc của Giai đoạn C–G.
- Chưa đánh giá được: hiệu năng trên GPU / Android thật (chỉ chạy Chrome headless, bộ vẽ phần mềm, 19–33 FPS); không đo được chi phí GPU của emissive map.

## Cách làm tiếp: Giai đoạn C (Vegetation & Trees)
1. Tạo `src/world/vegetation/{TreeGenerator,VegetationRules,GrassGenerator,FlowerGenerator,VegetationManager}.js`.
2. Thay `TerrainGenerator._stampTree` bằng gọi TreeGenerator; tăng `TREE_MARGIN` theo bán kính tán lớn nhất; giữ hàm cũ làm "cây legacy" cho world cũ.
3. Cây dùng các block mới (pine_log + pine_leaves, birch, palm_log, dead_log, magic/golden/frozen…); mọi lựa chọn là hàm của (seed, wx, wz).
4. Cỏ / hoa / nấm / sậy: `InstancedMesh` theo chunk gần người chơi, một material dùng chung.
5. Bắt buộc có test: ổn định qua biên chunk, ổn định khi unload / reload, không xuyên địa hình, ≥ 20 biến thể.
