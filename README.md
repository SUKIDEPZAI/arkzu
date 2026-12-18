# ZÚ ARK: SURVIVAL 3D

Game: https://sukidepzai.github.io/arkzu/

## Deploy lên GitHub Pages

Dự án dùng **Vite + Three.js**. GitHub Pages phải nhận thư mục `dist/` sau khi build, không được publish trực tiếp thư mục mã nguồn.

1. Mở **Settings → Pages → Build and deployment**.
2. Chọn **Source: GitHub Actions**.
3. Giữ duy nhất workflow `.github/workflows/deploy.yml` để deploy Pages. Không bật workflow Jekyll hoặc Pages-from-branch song song.
4. Push commit lên nhánh `main`, hoặc mở **Actions → Deploy to GitHub Pages → Run workflow**.
5. Chỉ xem deploy hoàn tất khi cả hai job `build` và `deploy` đều xanh.

Workflow chuẩn thực hiện `npm ci` → `npm test` → `npm run build` → kiểm tra `dist/` → deploy `dist/`.

## Chạy ở máy local

Yêu cầu Node.js `20.19+` hoặc `22.12+`.

```bash
npm ci
npm test
npm run dev
```

Build production:

```bash
npm run build
npm run preview
```

`vite.config.js` dùng `base: './'` để các bundle được tham chiếu tương đối, tương thích URL dạng project site `/arkzu/` trên GitHub Pages.

## Xử lý trang báo “chưa khởi động được”

Màn hình này xuất hiện khi module game không được tải. Các nguyên nhân điển hình là publish mã nguồn thô thay vì `dist/`, hoặc asset JS/CSS bị 404. Kiểm tra run mới nhất của workflow **Deploy to GitHub Pages**, đặc biệt bước **Verify the Pages artifact**. Sau khi deploy xong, thử tải lại trang và xóa cache của trình duyệt nếu HTML cũ còn được lưu.
