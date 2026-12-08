# Kiến trúc & quyết định thiết kế (Giai đoạn 0–1)

## Sơ đồ module

| Module | Thư mục | Vai trò |
|---|---|---|
| CORE | `src/core` | `Game` (điều phối), `GameLoop`, `GameState`, `EventBus`, `Config`, `AssetManager` |
| ENGINE | `src/engine` | Renderer, scene, camera, ánh sáng, âm thanh, raycast DDA, va chạm AABB, vật lý |
| WORLD | `src/world` | Voxel, chunk, mesher, sinh địa hình, biome, ngày đêm, texture atlas, streaming |
| PLAYER | `src/player` | Player, điều khiển, tương tác phá/đặt, chỉ số, hotbar, mô hình nhân vật |
| BUILDING | `src/building` | `PlacementValidator` (luật đặt khối) |
| CONTROLS | `src/controls` | `InputManager` gộp bàn phím / chuột / cảm ứng |
| SAVE | `src/save` | IndexedDB, di trú dữ liệu, sao lưu, lưu thế giới / cài đặt |
| UI | `src/ui` | Menu, HUD, cài đặt, thông báo |
| INVENTORY / CREATURE / COMBAT / PROGRESSION | (chưa có) | Dành cho giai đoạn sau; chưa tạo file rỗng để tránh "tính năng giả" |

Giao tiếp giữa module qua `EventBus` (`input:*`, `block:*`, `player:*`, `hotbar:changed`...), không import chéo vòng.

## Quyết định chính

1. **Vanilla JS ES modules + Vite + Three.js** theo đúng yêu cầu; không framework UI.
2. **Chunk 16×64×16 bằng `Uint8Array`**, `SEA_LEVEL = 20`. Gọn bộ nhớ, truy cập nhanh.
3. **Mesher**: culling mặt ẩn + AO theo đỉnh (lật đường chéo quad để tránh artifact), một buffer gộp cho mỗi
   chunk và nhóm vẽ (đặc+cutout / chất lỏng). *Chưa* greedy meshing và chưa dùng Web Worker – hoãn sang giai đoạn tối ưu.
4. **Chỉ mesh khi đủ 8 chunk lân cận đã sinh** để AO / mặt biên đúng. Vì vậy vòng sinh phải rộng hơn vòng mesh
   (`_genOffsets`); đây là chỗ từng có lỗi (xem CHANGELOG).
5. **Địa hình tất định theo seed**; cây được "đóng dấu" xuyên biên chunk (lề 2). Chỉnh sửa của người chơi lưu theo chunk
   dạng mảng phẳng `[index,id,...]` và áp lại khi chunk được sinh lại → save nhỏ, không lưu toàn bộ khối.
6. **Vật lý bước cố định 60 Hz + nội suy khi vẽ** (`alpha`), va chạm AABB từng trục có chia nhỏ bước chống xuyên.
   `stepBody` dùng `world.isSolid` như hàm trần; `PlayerController` bọc world bằng adapter để không mất `this`.
7. **Input**: `InputManager` là facade; click được "chốt" (latch) để không mất khi FPS thấp.
8. **Lưu**: IndexedDB → dự phòng localStorage → bộ nhớ. Bản ghi có phiên bản; từ chối nạp save mới hơn bản game;
   sao lưu xoay vòng và tự khôi phục khi bản chính hỏng.
9. **Máy trạng thái game**: boot → menu → loading → playing ⇄ paused → menu.
10. **Đồ họa**: preset Thấp / Vừa / Cao (tầm nhìn 3 / 5 / 8 chunk, bóng, giới hạn pixel-ratio, ngân sách chunk).
    Android mặc định Thấp + tự nhảy.
11. **Triển khai tĩnh**: `base: './'` để chạy dưới đường dẫn con của GitHub Pages; không cần server.
12. **Không có asset ngoài**: texture sinh bằng code, âm thanh tổng hợp → không vấn đề bản quyền, bundle nhỏ.

## Điểm mở rộng cho giai đoạn sau
- `PlayerInteraction.breakTarget()` có chỗ đánh dấu cho công cụ / thời gian đào / vật phẩm rơi (sự kiện `block:broken`).
- `PlayerStats` chỉ có máu + thể lực; thêm đói / khát / oxy / nhiệt độ tại đây.
- `PlayerInventory` hiện là hotbar sáng tạo; kho đồ thật thay vào cùng giao diện `select/scroll/serialize/restore`.
- `data/biomes.js` + `BiomeManager` sẵn sàng thêm biome.
