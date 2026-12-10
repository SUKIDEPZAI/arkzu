# Changelog

## 0.3.0 – Nâng cấp đồ họa, Giai đoạn C: cây, thực vật, nhân vật, HUD (2026-12-10)

### Thêm / đổi
- **26 biến thể cây** + 5 vật trang trí mặt đất (bụi, đá, khúc gỗ đổ), tất định theo seed, thân gỗ liền khối (`src/world/vegetation/TreeGenerator.js`).
- Sinh cây mới (genVersion 2): mật độ + quy tắc khoảng cách + kiểm tra độ dốc + chọn biến thể theo trọng số; 8 hồ sơ thực vật dạng dữ liệu (`data/vegetation.js`).
- **Tương thích save**: save có `genVersion`; world cũ giữ bộ sinh cây cũ; `WORLD_SAVE_VERSION` = 2; save từ bản mới hơn bị từ chối.
- **Cỏ / hoa / dương xỉ / nấm / sậy bằng một InstancedMesh** (1 draw call), atlas cây 16 tile vẽ bằng code, gió, lọc theo preset (Low/Medium/High).
- 2 block mới (nối cuối registry): `palm_leaves`, `cactus`. ChunkManager có sự kiện `meshed` / `unloaded`.
- Nhân vật có skin pixel-art (mặt, tóc, áo, ba lô). HUD kiểu khung gỗ pixel, thanh máu / thể lực chia đoạn có icon.
- Debug (`?debug`): `debugTreeShowcase()`, `debugSingleTree(id)`, `debugTeleport()`.
- Test mới: 19 unit test (133 tổng), `test:e2e:vegetation`, `test:e2e:playerhud`.

### Không làm (nói rõ)
- Không thể "giống 100% PIXARK" (bản quyền); đây là thiết kế gốc. Chỉ một biome; chưa kiểm GPU / Android thật. Chi tiết: `docs/graphics/PHASE-C-REPORT.md`.

## 0.2.0 – Nâng cấp đồ họa, Giai đoạn B: block materials & texture atlas (2026-12-09)

### Thêm / đổi
- Block: 12 → 65 định nghĩa (64 block + air). **ID 0–11 giữ nguyên** (test ghim), block mới nối từ id 12. Save cũ nạp bình thường.
  Nhóm: Earth (mud, clay, peat, gravel, podzol, snowy / magic / golden grass), Stone (granite, limestone, slate, basalt, mossy, stone bricks),
  Sand (red / wet sand, sandstone, red sandstone, terracotta), Wood (pine / birch / palm / dead / magic / golden log, bamboo, planks),
  Leaves (pine, birch, swamp, magic, golden, frozen, dark), Plants (moss, mushroom), Ice (snow, ice, frozen stone, crystal ice),
  Magic (magic stone, glowing crystal, energy block), Volcanic (obsidian, magma rock, ash, doom rock), Ores (coal, iron, gold, copper).
- Dữ liệu vật liệu mỗi block: category, hardness, tool, sound, glow, light, roughness, mặt trên / dưới / bên riêng.
- Atlas 64×64 → 256×128, 105 tile pixel-art vẽ bằng code (`TilePainter.js`, noise tuần hoàn nên không lộ đường nối); nhiều biến thể mỗi tile,
  chọn theo toạ độ thế giới (ổn định khi tải lại / mesh lại).
- Mipmap an toàn (4 mức, không chảy màu giữa các tile), lọc dị hướng theo preset (1 / 4 / 8, giới hạn theo GPU).
- Lớp phát sáng (emissive map): tinh thể, magma, năng lượng… vẫn sáng trong đêm tối.
- Âm thanh theo vật liệu (14 họ âm) cho phá / đặt khối; tiếng bước chân theo khối dưới chân (`FootstepEmitter`).
- Bảng chọn block (phím `B` hoặc Pause → Blocks) để gán block vào ô hotbar.
- Debug (`?debug`): `__PW__.debugPlaceGallery()` dựng bức tường 62 block để kiểm tra / chụp ảnh.

### Test ổn định hơn
- E2E nhánh điện thoại dùng seed cố định (trước đây seed ngẫu nhiên khiến test thỉnh thoảng lỗi do spawn sát vách đá). Chạy lặp 8 lần: 67/67 mỗi lần.

### Chưa làm trong B (nói rõ)
- Lava (cần material chất lỏng + sát thương → giai đoạn F/H), kính / băng trong suốt (cần nhóm render thứ 3), normal map (Lambert không dùng),
  tint theo biome (giai đoạn G), nhận roughness / light vào shader (giai đoạn I), hardness / tool vào đào mỏ (Phase 4 gameplay).
- Địa hình / cây / nước / trời chưa đổi: các block mới chưa xuất hiện tự nhiên trong thế giới (chỉ đặt tay qua bảng chọn) cho tới Giai đoạn C–G.

## 0.1.0 – Giai đoạn 0 + 1 (2026-12-08)

### Thêm mới
- Cấu trúc dự án, Vite, Three.js r0.187, `npm install / dev / build` hoạt động.
- Engine voxel: chunk 16×64×16, culling mặt ẩn, ambient occlusion theo đỉnh, một buffer gộp cho mỗi chunk,
  texture atlas tạo bằng code, streaming chunk theo ngân sách thời gian, dỡ chunk xa.
- Địa hình tất định theo seed (Perlin + fbm), biome `novice_grassland`, nước, cát, cây, tìm điểm spawn.
- Người chơi: đi / chạy / nhảy / bơi, va chạm AABB, vật lý bước cố định 60 Hz có nội suy, sát thương rơi,
  tự nhảy (cảm ứng), camera góc nhìn thứ nhất / thứ ba, nhân vật khối.
- Tương tác: raycast DDA, viền khối đang nhắm, phá / đặt khối, kiểm tra vị trí đặt, hotbar 9 ô.
- Điều khiển: bàn phím + chuột (Pointer Lock) và cảm ứng (cần gạt ảo, vùng xoay, nút giữ).
- Chu kỳ ngày đêm, ánh sáng, sương mù, hiệu ứng dưới nước, âm thanh tổng hợp bằng Web Audio.
- UI: menu chính, tạm dừng, cài đặt, bảng điều khiển, HUD, thông báo.
- Lưu: IndexedDB (dự phòng localStorage, rồi bộ nhớ), kiểm tra / di trú dữ liệu, sao lưu xoay vòng và khôi phục,
  tự lưu mỗi 30 giây.
- Cấu hình đồ họa Thấp / Vừa / Cao.
- Kiểm thử: 88 unit test, 67 kiểm tra E2E.

### GitHub Pages
- `.github/workflows/deploy.yml` (test → build → deploy), `.gitignore`.
- `tests/e2e/subpath.mjs`: kiểm tra bản build chạy dưới `/pixel-wild/`.

### Sửa sau phản hồi từ GitHub Pages thật
- Trang trắng tại `…github.io/arkzu/`: Pages đang phục vụ mã nguồn chưa build. Đã tái hiện trong test (phục vụ mã nguồn dưới `/arkzu/` → không vào được menu).
- Thêm `npm run build:flat` (thư mục `site/`, 4 file ở cấp ngoài cùng, upload được qua web GitHub trên điện thoại) và `test:e2e:flat`.
- Nếu script game không khởi động, hiện thông báo hướng dẫn thay vì trang trắng.

### Lỗi đã sửa trong quá trình làm
- Chunk ở rìa không bao giờ được mesh (thiếu hàng xóm chéo) → màn hình loading có thể treo. Đã sửa `_genOffsets` + test.
- Mất `this` khi Physics gọi `world.isSolid` → người chơi rơi xuyên thế giới. Đã thêm adapter + test hồi quy.
- Click nhanh bị mất khi FPS thấp → thêm click-latch cho chuột và cảm ứng.
- Vùng cảm ứng che mất hotbar → nâng z-index của HUD.
