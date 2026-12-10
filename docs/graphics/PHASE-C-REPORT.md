# Giai đoạn C – Cây, thực vật, nhân vật, HUD (v0.3.0)

## Yêu cầu và phạm vi trung thực
Yêu cầu: ≥ 20 biến thể cây, cỏ/hoa bằng InstancedMesh, ổn định theo seed, "theo hình dạng PIXARK", đồng thời làm lại khối / nhân vật / HUD "giống 100% PIXARK".

- **Giống 100% PIXARK là không làm được và không được làm**: tài nguyên của PIXARK có bản quyền, và tôi không xem được ảnh tham chiếu ở mức chi tiết.
  Mọi thứ ở đây là **thiết kế gốc, vẽ bằng code**, theo hướng chung "voxel pixel-art chunky". Đừng coi đây là bản sao.
- Việc "sửa lại tất cả ngoại hình khối" đã làm ở Giai đoạn B (atlas 105 tile); ở C chỉ thêm 2 block (`palm_leaves`, `cactus`).

## Đã làm
### Cây (≥ 20 biến thể)
- `src/world/vegetation/TreeGenerator.js`: **26 biến thể cây** + **5 vật trang trí mặt đất**, mỗi cái là hàm thuần của `(variant, seed)`.
  oak ×5 (round, cluster, tall, big, young), birch ×2, pine ×3, frozen pine, palm ×2, bamboo, dead ×2, swamp ×2 (willow, mangrove),
  magic ×2, golden ×2, dark ×2 (oak, spire), cactus ×2; decor: bush_round, bush_low, rock_small, rock_pile, fallen_log.
- Mỗi biến thể còn đổi hình theo seed (chiều cao, nhánh, tán…). Test: ≥ 20 biến thể, bán kính ≤ 7, chiều cao ≤ 22, tất định, khác nhau, **thân gỗ liền mặt-với-mặt (không có khúc gỗ lơ lửng)**.
- `data/vegetation.js`: 8 hồ sơ thực vật (grassland đang dùng; mountain, swamp, desert, magic, golden, frozen, dark cho Giai đoạn G). Test: mỗi biến thể cây có trong ít nhất một hồ sơ.
- `TerrainGenerator` (genVersion 2): mật độ theo hash, **quy tắc khoảng cách** (ứng viên có giá trị ưu tiên thấp nhất trong bán kính thắng), kiểm tra độ dốc,
  chọn biến thể theo trọng số / độ cao / bãi biển, không dựng cây bị cắt bởi trần thế giới. Cây băng qua biên chunk khớp hai phía (test).
- **Tương thích save**: save có thêm `genVersion`. World cũ (không có trường này) = 1 → vẫn dùng bộ sinh cây cũ, địa hình + chỉnh sửa của người chơi không đổi.
  World mới = 2. Save từ bản mới hơn bị từ chối thay vì hạ cấp âm thầm. `WORLD_SAVE_VERSION` 1 → 2.
- Chi phí sinh chunk (Node, đo thật): 0,42 → 0,63 ms/chunk.

### Cỏ / hoa / nấm / sậy (InstancedMesh)
- `PlantAtlas.js`: 16 tile pixel-art có alpha (3 loại cỏ, cỏ khô, dương xỉ, 5 màu hoa, 2 nấm, sậy có bông, bụi chết, cỏ tuyết, hoa ma thuật).
- `PlantScatter.js`: hàm thuần của (seed, voxel của chunk); plant mọc trên cỏ / podzol / rêu / cát gần nước (sậy). Không lưu vào save: đặt khối lên cây thì cây biến mất (e2e kiểm).
- `VegetationManager.js`: **một InstancedMesh duy nhất = một draw call** cho mọi loại cây nhỏ, một vật liệu, một geometry chữ thập, một texture; gió bằng `onBeforeCompile`
  (tắt ở preset Low); lọc theo khoảng cách + mật độ theo preset; mờ dần ở mép; xây lại tối đa 1 lần / 0,12 s.
- Preset: Low bán kính 2 chunk, mật độ 0,5, không gió, ≤ 5000 instance; Medium 3 / 0,85 / có gió / 12000; High 5 / 1 / có gió / 24000.
  E2E đo thật: low 504 < medium 1725 < high 3365 instance.

### Nhân vật
- `PlayerSkin.js`: skin 16×16 vẽ bằng code (mặt có mắt / lông mày / miệng, tóc, áo tunic xanh có dây buộc và thắt lưng, quần, ủng, ba lô).
  Mô hình đầu to hơn, thân rộng hơn, thêm ba lô. Đã chụp ảnh 4 góc (`c8-player-sheet.png`).

### HUD
- Khung hotbar gỗ pixel, ô đá vát cạnh, ô chọn viền vàng, thanh máu / thể lực chia đoạn có icon tim / tia chớp pixel, nhãn khối trong khung. Chỉ đổi giao diện, không đổi bố cục hay hành vi (CSS nối thêm, phạm vi chỉ lớp HUD).
- Menu chính / hộp thoại **chưa** đổi kiểu.

## Kiểm thử (đã chạy thật)
- `npm test`: **133 / 133** (19 test mới: biến thể, tất định, liên thông, hồ sơ, biên chunk, spawn, save genVersion, atlas cây, scatter, preset).
- `npm run test:e2e`: **67 / 67** (hồi quy); `test:e2e:materials`: **10 / 10**; `test:e2e:flat` (`/arkzu/`): **6 / 6**.
- `npm run test:e2e:vegetation`: **12 / 12**; `npm run test:e2e:playerhud`: **4 / 4**.
- Ảnh chụp thật (trong `tests/e2e/out/`): `c1` / `c2` đồng cỏ, `c3-row0..4` hàng cây, `c6-tree-catalogue.png` (31 biến thể), `c7` HUD, `c8-player-sheet.png`.

## Quan sát từ ảnh render thật
- Cỏ, hoa, sậy, nấm hiển thị đúng, có độ cao / màu khác nhau; cây có nhiều dáng rõ rệt (tròn, cao, thông tầng, cọ, xương xẩu, tán rủ, tím ma thuật, vàng).
- Đã sửa sau khi xem ảnh: thân cây dead / magic / palm / birch đôi từng có khối rời nhau (vẽ đường chéo) → đổi sang đường liên thông mặt; pine nhỏ quá giống cột → nới tán.
- Điểm yếu còn lại: cọ (`palm_curved`) trông giống cây keo hơn; bush / rock nhỏ; tán cây là các khối ellipsoid nên còn "tròn" hơn cây voxel thủ công.
- Ban đêm rất tối (hệ ánh sáng là Giai đoạn I), nên chưa đánh giá được cây phát sáng ban đêm trong ảnh mới.

## Chưa làm / chưa kiểm (nói rõ)
- **Giống 100% PIXARK**: không làm (bản quyền) và không đối chiếu được ảnh gốc.
- Chỉ có một biome (cỏ). Các hồ sơ cây khác (sa mạc, băng, đầm lầy…) mới là dữ liệu, chưa được bật cho tới Giai đoạn G.
- Dây leo, cây non mọc, hoa phát sáng thật (emissive cho tile cây) chưa làm; thực vật nhỏ không va chạm, không đập được.
- Hiệu năng trên GPU / Android thật: **chưa kiểm** (chỉ Chrome headless, bộ vẽ phần mềm, 13–19 FPS, không đại diện).
- GitHub Actions deploy vẫn chưa được chạy trên GitHub thật.

## Cách làm tiếp
Giai đoạn D (địa hình): thêm hàm cao độ mới sau `genVersion` 3 (đừng đổi hàm hiện tại); các hồ sơ thực vật khác nối vào biome ở Giai đoạn G (`biome.vegetation.profile`).
