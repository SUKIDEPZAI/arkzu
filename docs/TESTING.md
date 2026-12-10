# Kiểm thử

## Đã chạy thật (2026-12-08)
| Bộ | Lệnh | Kết quả |
|---|---|---|
| Unit (node:test) | `npm test` | 133 / 133 đạt |
| E2E desktop + giả lập điện thoại | `npm run build && npm run test:e2e` | 67 / 67 đạt |
| Vật liệu / atlas (đồ họa B) | `npm run build && npm run test:e2e:materials` | 10 / 10 đạt |
| Đường dẫn con (GitHub Pages) | `npm run build && npm run test:e2e:subpath` | 6 / 6 đạt |
| Cây / thực vật (đồ họa C) | `npm run build && npm run test:e2e:vegetation` | 12 / 12 đạt |
| Nhân vật + HUD (đồ họa C) | `npm run build && npm run test:e2e:playerhud` | 4 / 4 đạt |
| Build production | `npm run build` | thành công (JS ~91 kB, three ~535 kB, gzip tổng ~160 kB) |

## Unit test (88) bao gồm
- EventBus, GameState, GameLoop (bước cố định, chống vòng xoáy);
- raycast DDA, va chạm AABB, vật lý, `lookDirection`, `PlacementValidator`;
- voxel registry, noise, seed, texture atlas, chunk, sinh địa hình tất định (cây xuyên biên chunk, spawn), mesher (số mặt, AO, nước, biên chunk),
  ChunkManager (streaming mọi bán kính 1–6 kể cả tọa độ âm, chỉnh sửa, dỡ chunk, re-mesh hàng xóm), chu kỳ ngày đêm;
- save: IndexedDB giả (fake-indexeddb), localStorage / bộ nhớ, di trú & sửa dữ liệu, sao lưu / khôi phục, từ chối save mới hơn;
- player: chỉ số, hotbar, bộ điều khiển (hướng, chạy, nhảy, sát thương rơi, tự nhảy, thế giới dạng class).

## E2E (67 kiểm tra) bao gồm
- Menu & cài đặt: các nút menu, Continue ẩn khi chưa có save, IndexedDB đang dùng, nền 3D, bảng Controls, preset Cao / Thấp, thanh FOV.
- Vào game: màn hình loading, HUD, đứng trên mặt đất, chunk streaming, hotbar 9 ô.
- Chơi: nhảy, đi tới theo hướng nhìn, chạy tốn thể lực, ngắm khối, phá khối (cả click rất ngắn), đặt khối, từ chối đặt vào chỗ đứng,
  chọn ô bằng phím 3 và chạm, đổi góc nhìn bằng `V`, `F3`, `Esc` tạm dừng / tiếp tục, rơi 12 khối bị sát thương.
- Lưu: Save & quit → Continue, tải lại trang: cài đặt, thế giới, vị trí, khối đã đặt / đã phá còn nguyên; Load World; xóa thế giới có xác nhận.
- Cảm ứng (giả lập điện thoại): nhận diện thiết bị, nút không tràn màn hình / không chồng nhau, cần gạt di chuyển và dừng khi thả,
  kéo xoay camera, nút phá / đặt / nhảy / đổi góc nhìn / tạm dừng.
- Không có lỗi trang hay `console.error`.
Ảnh chụp lưu ở `tests/e2e/out/` (không đưa vào git). Xoay camera bằng chuột (Pointer Lock) chưa được E2E kiểm trực tiếp
(chỉ cảm ứng); phần logic xoay được unit test.

## Giới hạn – KHÔNG được hiểu là đã kiểm
- Chưa thử trên **thiết bị Android thật**. Cảm ứng chỉ được kiểm bằng giả lập của Chrome.
- Chrome headless dùng **bộ vẽ phần mềm** (SwiftShader): FPS đo được (22–43) không đại diện cho GPU thật.
- Chưa thử trên Firefox / Safari / Edge.
- Chưa thử Pointer Lock thật (E2E dùng `?nolock`).
- Workflow GitHub Actions **chưa chạy trên GitHub**.

## Danh sách kiểm tay nên làm trên thiết bị thật
1. Mở game trên Chrome Android: menu hiện, chạm được các nút.
2. Vào thế giới: cần gạt di chuyển, kéo xoay camera, nhảy, chạy.
3. Phá / đặt khối bằng nút; đổi khối bằng chạm hotbar.
4. Xoay màn hình ngang / dọc; thoát và vào lại → thế giới được lưu.
5. Đo FPS ở Thấp / Vừa / Cao (bật `F3` trên PC, hoặc FPS góc trái trên HUD).
6. PC: Pointer Lock bằng click vào canvas, `Esc` thoát khóa chuột và mở menu.
