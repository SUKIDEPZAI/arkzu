# Báo cáo bàn giao – Giai đoạn 0 + 1 (v0.1.0)

## 1. Danh sách file
Mã nguồn: 53 file trong `src/` (core 6, engine 8, world 12, player 6, controls 5, save 5, ui 10, building 1, `main.js`).
Gốc dự án: `index.html`, `package.json`, `package-lock.json`, `vite.config.js`, `.gitignore`, `README.md`, `CHANGELOG.md`.
Tài liệu: `docs/ARCHITECTURE.md`, `docs/TESTING.md`, `docs/PHASE-0-1-REPORT.md`.
Kiểm thử: `tests/unit/*.test.js` (5 file, 88 test), `tests/e2e/smoke.mjs` (67 kiểm tra), `tests/e2e/subpath.mjs` (6 kiểm tra).
CI/CD: `.github/workflows/deploy.yml`.
Chi tiết từng file: xem bảng module trong `docs/ARCHITECTURE.md`; mã nguồn đầy đủ nằm trong ZIP.

## 2. Đã làm
Toàn bộ yêu cầu Giai đoạn 0 + 1: cấu trúc dự án, renderer / scene / camera / ánh sáng, game loop, input manager,
player controller, va chạm cơ bản, raycast, môi trường voxel thử nghiệm (địa hình sinh theo seed), HUD, menu chính,
điều khiển PC và cảm ứng Android, cấu hình đồ họa Thấp / Vừa / Cao, lưu cài đặt và thế giới.
Người chơi: mở game → tạo / vào thế giới → thấy địa hình 3D → đi / chạy / nhảy → xoay camera → phá 1 khối →
đặt 1 khối → dùng cảm ứng → mở / đóng menu → đổi góc nhìn thứ nhất / thứ ba.
Thêm: bơi, sát thương rơi, ngày đêm, âm thanh tổng hợp, sao lưu save, bản build chạy trên GitHub Pages.

## 3. Chưa làm (cố ý, thuộc giai đoạn sau)
Đói / khát / oxy / cân nặng / nhiệt độ · kho đồ & chế tạo thật (hiện chỉ hotbar sáng tạo) · sinh vật · chiến đấu · xây dựng nâng cao ·
9 biome còn lại · minimap · xuất / nhập save · greedy meshing · Web Worker mesh · vật cầm tay ở góc nhìn thứ nhất · tool / thời gian đào / vật phẩm rơi.
Không có nút giả: mọi nút trong UI đều có chức năng.

## 4. Lỗi đã tìm và sửa
1. Chunk rìa không bao giờ được mesh → loading có thể treo (sửa `_genOffsets`, có test hồi quy).
2. Mất `this` trong Physics → rơi xuyên thế giới (adapter trong `PlayerController`, có test hồi quy).
3. Click nhanh bị mất khi FPS thấp (click-latch).
4. Vùng cảm ứng che hotbar (nâng z-index HUD).
5. Một số sai lầm trong *test* (không phải lỗi game) đã sửa: kỳ vọng hotbar, tham số mặc định `openDatabase`, đếm cặp edit, số mặt mesher, nhiễm chéo cài đặt giữa desktop / phone.

Lỗi / hạn chế còn biết: chưa có greedy meshing nên tầm nhìn Cao (8 chunk) có thể nặng trên máy yếu; chưa kiểm trên thiết bị thật nên có thể còn lỗi bố cục / hiệu năng trên một số điện thoại.

## 5. Kết quả kiểm thử (đã chạy thật)
Unit 88/88 · E2E 67/67 · subpath 6/6 · build thành công. FPS quan sát được 22–43 dưới bộ vẽ phần mềm (không đại diện GPU thật).
**Chưa kiểm:** thiết bị Android thật, GPU thật, Firefox / Safari, Pointer Lock thật, workflow GitHub Actions trên GitHub.

## 6. Cách chạy
Xem `README.md` (máy cục bộ: `npm install`, `npm run dev`, `npm run build`; GitHub Pages: 4 bước).

## 7. Cách làm tiếp – Giai đoạn 2 (gợi ý, theo thứ tự)
1. Mở rộng `PlayerStats`: đói, khát, oxy, nhiệt độ + HUD tương ứng, lưu / nạp trong `migrateWorld` (tăng `WORLD_SAVE_VERSION`, giữ di trú cũ).
2. Thay `PlayerInventory` bằng kho đồ có số lượng; nối `block:broken` để rơi vật phẩm; giữ giao diện `select/scroll/serialize/restore`.
3. Thêm công cụ và thời gian đào tại điểm đánh dấu trong `PlayerInteraction.breakTarget()`.
4. Trước khi thêm nhiều nội dung: đo hiệu năng trên Android thật, rồi quyết định greedy meshing / Web Worker.
