# PIXEL WILD: SURVIVAL 3D

Game sinh tồn thế giới mở dạng voxel (lấy cảm hứng từ PIXARK), chạy ngay trên trình duyệt.
**Phiên bản 0.3.0 – Giai đoạn 0 + 1 (nền móng) + nâng cấp đồ họa Giai đoạn B (vật liệu) và C (cây, thực vật, nhân vật, HUD).**
Lộ trình đồ họa: `docs/graphics/` (A phân tích, B vật liệu đã xong; C cây, D địa hình, E trời, F nước, G biome, H hang & môi trường đặc biệt, I ánh sáng & thời tiết, J tối ưu: chưa làm).

Công nghệ: Three.js · Vite · IndexedDB · Web Audio · JavaScript ES modules thuần (không framework UI).
Mục tiêu: PC Windows và trình duyệt Android.

## Trạng thái hiện tại

Người chơi có thể: mở game, tạo / vào thế giới thử nghiệm, thấy địa hình 3D, đi / chạy / nhảy / bơi,
xoay camera, phá 1 khối, đặt 1 khối, dùng điều khiển cảm ứng, mở / đóng menu, đổi góc nhìn thứ nhất / thứ ba,
lưu & tải thế giới, chỉnh đồ họa Thấp / Vừa / Cao.

Chưa có (thuộc các giai đoạn sau): đói / khát / oxy / nhiệt độ, kho đồ & chế tạo thật, sinh vật, xây dựng nâng cao,
chiến đấu, 9 biome còn lại, minimap, xuất / nhập save. Xem `docs/PHASE-0-1-REPORT.md`.

## Chạy trên máy

Yêu cầu: Node.js 20.19+ hoặc 22.12+.

```bash
npm install
npm run dev        # http://localhost:5173  (mở được từ điện thoại cùng Wi-Fi: http://<IP-máy>:5173)
npm run build      # xuất bản vào dist/
npm run preview    # chạy thử bản build, http://localhost:4173
npm test           # 133 unit test
```

## Chạy trên GitHub Pages ("GitHub web")

Dự án dùng đường dẫn tương đối (`base: './'`) nên chạy được dưới `https://<tên-user>.github.io/<tên-repo>/`.
Workflow tự động nằm ở `.github/workflows/deploy.yml`.

1. Tạo repo mới trên GitHub (ví dụ `pixel-wild`), giải nén ZIP và đẩy toàn bộ mã nguồn lên nhánh **main**
   (không cần đẩy `node_modules/` và `dist/`; `.gitignore` đã loại sẵn):
   ```bash
   git init -b main
   git add .
   git commit -m "Pixel Wild phase 0-1"
   git remote add origin https://github.com/<user>/<repo>.git
   git push -u origin main
   ```
   Hoặc dùng nút **Add file → Upload files** trên web GitHub (nhớ tải cả thư mục `.github`).
2. Vào **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Mở tab **Actions**, chờ workflow *Deploy to GitHub Pages* chạy xong (khoảng 1–2 phút).
4. Chơi tại `https://<tên-user>.github.io/<tên-repo>/`.

Ghi chú:
- GitHub Pages dùng HTTPS, cần thiết cho IndexedDB và khóa chuột (Pointer Lock).
- Workflow chạy `npm ci → npm test → npm run build → deploy`. Nếu unit test lỗi thì không deploy.
- **Workflow chưa được chạy thử trên GitHub** (môi trường phát triển không có quyền truy cập GitHub). Đã kiểm tra
  riêng việc bản build chạy đúng dưới đường dẫn con `/pixel-wild/` (`npm run test:e2e:subpath`).
  Phiên bản các GitHub Action (`checkout@v4`, `setup-node@v4`, `configure-pages@v5`, `upload-pages-artifact@v3`,
  `deploy-pages@v4`) lấy theo hiểu biết, chưa đối chiếu trực tiếp; nếu GitHub báo phiên bản cũ, chỉ cần nâng số v.

### Trang trắng trên GitHub Pages? (đã gặp thật)

Nguyên nhân thường gặp: GitHub Pages đang phục vụ **mã nguồn** (có thư mục `src/`) thay vì bản **đã build**. Trình duyệt không chạy
được mã nguồn Vite nên chỉ thấy trang trắng. Có 2 cách sửa, chọn một:

**Cách A – Tự động (GitHub Actions):** đảm bảo repo có `.github/workflows/deploy.yml`, rồi **Settings → Pages → Source: GitHub Actions**.

**Cách B – Upload bản đã build (không cần Actions, làm được ngay trên điện thoại):**
1. `npm run build:flat` (hoặc dùng sẵn gói `arkzu-site.zip`) → tạo thư mục `site/` chỉ gồm 4 file: `index.html`, `index-*.js`, `three-*.js`, `index-*.css`.
2. Vào repo → **Add file → Upload files**, chọn cả 4 file, upload vào **thư mục gốc** của repo (ghi đè `index.html` cũ), **Commit**.
   Khi build lại, tên file có mã khác nhau: hãy xóa các file `index-*.js` / `three-*.js` / `index-*.css` cũ.
3. **Settings → Pages → Source: Deploy from a branch → Branch: main, folder: /(root) → Save.**
4. Đợi 1–2 phút, mở lại địa chỉ Pages và tải lại trang cứng (xóa cache).

Nếu trang vẫn không chạy, game sẽ hiện thông báo "PIXEL WILD chưa khởi động được" thay vì trang trắng.

## Điều khiển

**PC:** `W A S D` / phím mũi tên di chuyển · `Shift` chạy · `Space` nhảy / bơi lên · chuột xoay camera (click để khóa chuột) ·
chuột trái (giữ) phá · chuột phải (giữ) đặt · chuột giữa chọn khối đang nhắm · `1–9` hoặc lăn chuột chọn ô ·
`V` đổi góc nhìn · `B` bảng chọn block (62 block, gán vào ô hotbar đang chọn) · `F3` thông tin debug · `Esc` menu tạm dừng. Toàn màn hình: **Settings → Toggle fullscreen**.
Bảng đầy đủ có trong game: **Menu → Controls**.

**Android / cảm ứng:** cần gạt ảo bên trái để di chuyển, kéo ngón ở vùng bên phải để xoay camera,
nút Nhảy (▲) / Chạy (») / Phá (⛏) / Đặt (▣) / Đổi góc nhìn (👁) / Tạm dừng (II), chạm vào thanh hotbar để chọn khối.
Android mặc định đồ họa Thấp và bật tự nhảy.

## Kiểm thử

| Loại | Lệnh | Kết quả đã chạy |
|---|---|---|
| Unit test | `npm test` | 133 / 133 đạt |
| E2E (Chrome headless, WebGL phần mềm) | `npm run build && npm run test:e2e` | 67 / 67 đạt |
| Đường dẫn con kiểu GitHub Pages | `npm run build && npm run test:e2e:subpath` | 6 / 6 đạt |
| Vật liệu / atlas (ảnh chụp thật từ game) | `npm run build && npm run test:e2e:materials` | 10 / 10 đạt |
| Bản build phẳng `site/` dưới `/arkzu/` | `npm run build:flat && npm run test:e2e:flat` | 6 / 6 đạt |
| Cây / thực vật (ảnh chụp thật) | `npm run build && npm run test:e2e:vegetation` | 12 / 12 đạt |
| Nhân vật + HUD (ảnh chụp thật) | `npm run build && npm run test:e2e:playerhud` | 4 / 4 đạt |

**Giới hạn trung thực:** E2E chạy bằng Chrome headless với bộ vẽ phần mềm (SwiftShader) và *giả lập* cảm ứng của Chrome.
**Chưa thử trên thiết bị Android thật** và chưa đo hiệu năng trên GPU thật. Xem `docs/TESTING.md`.

## Tài liệu

- `CHANGELOG.md` – lịch sử thay đổi
- `docs/ARCHITECTURE.md` – kiến trúc và các quyết định thiết kế
- `docs/TESTING.md` – danh sách kiểm thử và cách chạy
- `docs/PHASE-0-1-REPORT.md` – báo cáo bàn giao giai đoạn 0–1 và cách làm tiếp giai đoạn 2

## Cờ debug

`?debug` hiển thị `window.__PW__` (đối tượng Game) · `?nolock` bỏ yêu cầu khóa chuột (dùng cho test tự động).
