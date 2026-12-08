# Changelog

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

### Lỗi đã sửa trong quá trình làm
- Chunk ở rìa không bao giờ được mesh (thiếu hàng xóm chéo) → màn hình loading có thể treo. Đã sửa `_genOffsets` + test.
- Mất `this` khi Physics gọi `world.isSolid` → người chơi rơi xuyên thế giới. Đã thêm adapter + test hồi quy.
- Click nhanh bị mất khi FPS thấp → thêm click-latch cho chuột và cảm ứng.
- Vùng cảm ứng che mất hotbar → nâng z-index của HUD.
