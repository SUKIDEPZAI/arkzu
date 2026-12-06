# PIXEL WILD: SURVIVAL 3D — Giai đoạn 0 + 1 (v0.1.0)

Nền móng game voxel 3D chạy trên trình duyệt: Three.js + Vite + JavaScript ES Modules.

## Chạy
```
npm install
npm run dev      # http://localhost:5173 (đã bật --host để thử trên Android cùng mạng Wi-Fi)
npm run build    # xuất ra dist/
npm test         # kiểm tra import + test logic thuần (không cần trình duyệt)
```
Android: mở `http://<IP máy tính>:5173` trên Chrome. (Pointer Lock/WebGL chạy được trên localhost; truy cập qua IP có thể cần HTTPS cho một số tính năng — xem "Chưa kiểm chứng".)

## Đưa lên GitHub Pages (chơi trực tiếp trên PC và Android)
1. Tạo repo mới trên GitHub, giải nén ZIP và đẩy toàn bộ nội dung (gồm thư mục `.github`) lên nhánh `main`:
   ```
   git init && git add . && git commit -m "PIXEL WILD v0.1.0"
   git branch -M main
   git remote add origin https://github.com/<user>/<repo>.git
   git push -u origin main
   ```
2. Vào **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Mở tab **Actions**, chờ workflow "Deploy to GitHub Pages" xong (chạy `npm test` rồi `npm run build`).
4. Chơi tại `https://<user>.github.io/<repo>/`. Trang chạy HTTPS nên Android và Pointer Lock hoạt động đúng.

Nếu workflow đỏ, gửi mình log của bước bị lỗi.

## Điều khiển
PC: WASD, Shift chạy, Space nhảy, chuột trái phá, chuột phải đặt, 1–7/lăn chuột chọn khối, V đổi góc nhìn, Esc mở menu.
Cảm ứng: cần trái đi (đẩy hết cỡ = chạy), kéo vùng phải để xoay, nút Nhảy/Phá/Đặt/Góc nhìn, ☰ mở menu.

## Cấu trúc
```
src/core      Game, GameLoop, GameState, EventBus, Config
src/engine    Renderer, SceneManager, Camera, Lighting, Collision, Raycast
src/world     Chunk, ChunkManager, VoxelMesher, TerrainGenerator, SeedGenerator, Voxel (định nghĩa khối)
src/player    Player, PlayerController, PlayerInteraction, PlayerAnimation
src/controls  InputManager, TouchControls
src/ui        UIManager, MainMenu, HUD, SettingsUI, Notifications, styles.css
src/save      Database (IndexedDB), SettingsManager
scripts/      check-imports.mjs     tests/  run-tests.mjs
```
Xem `docs/ARCHITECTURE.md` và `CHANGELOG.md`.

## Đã làm
Chunk 16×16×64, streaming có ngân sách mỗi frame, dỡ chunk xa, mesh face-culling (1 mesh/chunk), frustum culling của Three.js, phá/đặt khối + dựng lại chunk (kể cả biên lân cận), DDA raycast, va chạm AABB, đi/chạy/nhảy, stamina, 1st/3rd person (camera né tường), mô hình người chơi có hoạt ảnh chân tay, HUD (HP, stamina, hotbar, tâm ngắm, tên khối đang nhắm, FPS/draw call), menu chính/tạm dừng, cài đặt đồ họa Low/Medium/High + FOV + độ nhạy lưu vào IndexedDB (có kiểm tra và phục hồi mặc định khi dữ liệu hỏng).

## Chưa làm (đúng lộ trình, không giả lập)
Greedy meshing/InstancedMesh/LOD/object pooling (Giai đoạn 13), minimap, hunger/thirst, nước, hang động, biome, lưu thế giới/Continue/Load, ngày–đêm, thời tiết, âm thanh, inventory/crafting, sinh vật, building, combat, multiplayer, modding. Nút "Thoát" bị bỏ vì trình duyệt không cho đóng tab bằng mã.
Health hiện cố định 100 (chưa có nguồn sát thương).

## Kiểm thử
Đã chạy thật: `npm test` phần import check (31 file) và 12 test logic thuần (noise/địa hình tái lập theo seed, mesher, winding, raycast, va chạm, validate settings) — đạt.
**Chưa kiểm chứng**: `npm install`, `npm run dev`, `npm run build`, render WebGL, điều khiển cảm ứng, hiệu năng, thiết bị Android thật. Môi trường tạo dự án không có mạng nên chưa cài được Three/Vite. Hãy chạy và gửi lại lỗi console nếu có; đó là bước đầu của Giai đoạn 2.
