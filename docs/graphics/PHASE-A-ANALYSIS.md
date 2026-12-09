# Giai đoạn A – Phân tích source & kiến trúc đồ họa mới

Cơ sở: mã nguồn v0.1.1 (khớp với repo `SUKIDEPZAI/arkzu`, nhánh `main`). Đã đọc: Voxel, TextureAtlas, AssetManager,
VoxelMesher, Chunk, ChunkManager, TerrainGenerator, BiomeManager + `data/biomes.js`, Lighting, DayNightCycle, SceneManager,
Renderer, Config, Save (migration/edits), UI (HUD, BlockIcons, Pause), Audio, 88 unit test + 67 e2e.

## 1. Hiện trạng (sự thật từ code)

| Hệ thống | Hiện có | Giới hạn cho mục tiêu PIXARK |
|---|---|---|
| Block registry (`Voxel.js`) | 12 block (id 0–11), dữ liệu: solid / opaque / group / tiles / breakable / placeable | Không có độ cứng, công cụ, âm thanh, phát sáng, danh mục. Mỗi mặt 1 tile cố định |
| Atlas (`TextureAtlas.js`) | 64×64, 13 tile 16 px, noise trắng; mip mặc định của GPU | Hết chỗ (16 ô). Mip mặc định làm tile "chảy" màu sang nhau ở xa. Không biến thể, không emissive |
| Mesher (`VoxelMesher.js`) | Cull mặt ẩn + AO đỉnh; 2 buffer / chunk (đặc+cutout, lỏng) | Không có biến thể tile theo vị trí; chưa có nhóm cho cây dạng chéo (cỏ, hoa) hay nước shader |
| Terrain | 1 heightmap fbm + 1 lớp "mountain"; `CHUNK_HEIGHT=64`, `SEA_LEVEL=20` | Không có sông, hang, vách, đảo nổi; trần 64 quá thấp cho núi cao + đảo nổi |
| Cây | Hard-code trong `TerrainGenerator._stampTree` (thân vuông + tán hộp), `TREE_MARGIN=2` | Phải thay bằng TreeGenerator, margin lớn hơn |
| Biome | `BiomeManager.getBiomeAt()` luôn trả `novice_grassland` | Cần nhiễu khí hậu 2D + blending |
| Ánh sáng | Hemisphere + 1 Directional (mặt trời / mặt trăng), bóng PCF tùy preset | Chưa có sáng theo block (đuốc, tinh thể) |
| Trời | `scene.background` = 1 màu + `Fog`; màu lấy từ `DayNightCycle` | Chưa có dome, mây, mặt trời / trăng / sao, thời tiết |
| Nước | Block `water` trong buffer lỏng, material trong suốt 0.72 | Chưa sóng, fresnel, bọt, thác, hiệu ứng dưới nước ngoài fog xanh |
| Lưu | Edit theo chunk dạng `[index,id,...]`; địa hình **sinh lại từ seed** | Đổi thuật toán địa hình sẽ làm lệch mọi world cũ (xem §3) |
| Preset | low / medium / high | Chưa có ULTRA, chưa có chất lượng nước / cây / hạt / thời tiết |

## 2. Quy tắc tương thích (cam kết cho cả 10 giai đoạn)

1. **ID block 0–11 đóng băng** (air, grass, dirt, stone, sand, water, log, leaves, planks, cobblestone, brick, bedrock).
   Block mới chỉ **nối thêm** từ id 12. Có unit test ghim danh sách này.
2. `sanitizeEdits` chấp nhận id `< BLOCKS.length`, nên save cũ nạp bình thường; id lạ bị loại có báo cáo (không crash).
3. `voxelIndex = (y*SZ+z)*SX+x` là y-major ⇒ **tăng `CHUNK_HEIGHT` giữ nguyên chỉ số edit cũ**. Cho phép nâng 64 → 128 ở giai đoạn D
   (cần cho núi và đảo nổi) mà không làm hỏng save.
4. **Địa hình là hàm của seed**, nên mỗi lần đổi generator phải có `genVersion` trong bản ghi world:
   save cũ (không có trường) = `genVersion 1` và **tiếp tục dùng generator cũ** (giữ nguyên file, chuyển thành `terrain/legacy`);
   world mới dùng generator mới. Không xóa code cũ. (Làm ở giai đoạn D, cùng bước nâng `WORLD_SAVE_VERSION` 1 → 2 và test di trú.)
5. Mọi hệ mới (cây, nước, trời, thời tiết) đọc dữ liệu từ biome record và chạy ở `update(dt)` của Game; Player/Collision/Raycast/Save không đổi API.

## 3. Kiến trúc đích (theo cấu trúc file của prompt)

```
src/world/
  data/            tiles.js (đặc tả tile + biến thể)  blocks.js (registry)  biomes.js (10 biome, giai đoạn G)
  TilePainter.js   công cụ vẽ pixel-art tuần hoàn (noise lặp liền mạch, ramp màu, mẫu quặng/vân/nứt)
  TextureAtlas.js  atlas 256×128 + bản đồ emissive + chuỗi mip an toàn
  terrain/         TerrainGenerator, HeightMap, CliffGenerator, ShorelineGenerator, TerrainErosion, legacy/   (D)
  vegetation/      TreeGenerator, GrassGenerator, FlowerGenerator, VegetationManager, VegetationRules         (C)
  atmosphere/      SkySystem, SkyShader, CloudSystem, FogSystem                                              (E)
  water/           WaterSystem, WaterShader, WaterSurface, Waterfall, Shoreline, Underwater                  (F)
```
Luồng dữ liệu: `Biome record` → (Terrain, Vegetation, Water, Sky, Weather, Audio) ; `DayNightCycle.state` + `Weather.state`
→ SkySystem / Lighting / FogSystem ; `ChunkManager` giữ nguyên vai trò streaming và gọi mesher.

Quyết định kỹ thuật chính:
- **Cây**: thân + cành là voxel (ổn định theo seed, cull được), tán lá là voxel cutout nhiều lớp; chi tiết nhỏ (cỏ, hoa, nấm, sậy) dùng `InstancedMesh`
  theo chunk gần người chơi, ẩn theo khoảng cách. Một material dùng chung, không tạo material theo chunk.
- **Nước**: giữ dữ liệu nước là block trong chunk (đúng yêu cầu "không mặt phẳng khổng lồ"); đổi material buffer lỏng sang ShaderMaterial
  (sóng bằng vertex shader, fresnel/độ sâu bằng fragment shader). Mặt nước hạ 0.1 block để có độ sâu thị giác; va chạm và lưu không đổi.
- **Trời**: dome shader bám theo camera (không skybox tĩnh), tham số lấy từ DayNightCycle + biome + thời tiết; mây = lớp quad shader nhiều tầng.
- **Hang**: nhiễu 3D + giun (worm) cắt trong stone, deterministic theo seed, sau bước heightmap.
- **Đảo nổi**: vùng khí hậu riêng ở Y 70–110 (cần `CHUNK_HEIGHT=128`), thân đảo là địa hình 3D thật (nhiễu 3D bị chặn bởi mặt nạ đĩa), không phải khối đơn.
- **Hiệu năng**: preset thêm `ultra`; các trường mới (`waterQuality`, `vegetationDistance`, `particleBudget`, `anisotropy`, `weatherQuality`).
  Android mặc định `low`.

## 4. Rủi ro đã nhận diện
- Hiệu năng thật trên Android chưa từng đo (chỉ có Chrome headless phần mềm) → mọi hiệu ứng nặng mặc định TẮT ở `low`, và báo cáo từng giai đoạn
  ghi rõ "chưa đo trên thiết bị thật".
- `TREE_MARGIN` tăng (cây to) làm chi phí sinh chunk tăng → cần cache chiều cao theo vùng khi làm giai đoạn C/D.
- Hạ tầng GitHub Pages: repo `arkzu` hiện có `index.html` **đã build** ở thư mục gốc (ghi đè `index.html` nguồn) nên `npm run dev` /
  Actions không build được từ repo này. Cần khôi phục `index.html` nguồn (có trong ZIP) và dùng Actions, hoặc giữ bản build ở nhánh / thư mục riêng.

## 5. Kế hoạch & tiêu chí hoàn thành từng giai đoạn
Mỗi giai đoạn: sửa code → `npm run build` → `npm test` → `npm run test:e2e` → ảnh chụp thật từ ứng dụng → báo cáo.

| GĐ | Nội dung | Tiêu chí chính |
|---|---|---|
| B | Block materials + atlas | ≥50 block, id cũ nguyên vẹn, biến thể tile, mip không chảy màu, emissive, bảng chọn block, âm thanh theo vật liệu |
| C | Cây / thực vật | ≥20 biến thể cây, ổn định theo seed qua biên chunk, InstancedMesh cho cỏ/hoa |
| D | Địa hình | `genVersion`, núi / vách / sông / hồ / bãi biển, chunk khớp, `CHUNK_HEIGHT=128` |
| E | Trời | Dome + mây + mặt trời / trăng / sao nối DayNightCycle |
| F | Nước | Shader sóng, bọt bờ, thác, dưới nước |
| G | Biome | 10 biome + blending |
| H | Hang, tuyết, đầm lầy, sa mạc, ma thuật, đảo nổi | |
| I | Ánh sáng, bóng, thời tiết | |
| J | Tối ưu, showcase, kiểm thử toàn diện | |
