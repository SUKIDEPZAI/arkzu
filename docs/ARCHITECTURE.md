# Quyết định kiến trúc
1. **Event bus**: UI, input và Game giao tiếp qua `EventBus` (`action:*`, `menu:*`, `settings:changed`, `state:changed`) để module không phụ thuộc chéo.
2. **Logic thuần tách khỏi Three**: `Collision`, `Raycast`, `VoxelMesher`, `TerrainGenerator`, `SettingsManager.validate` không import Three → test được bằng Node. `ChunkManager` mới tạo `BufferGeometry`.
3. **Khối theo dữ liệu** (`Voxel.js`): thêm khối không cần sửa mesher/collision.
4. **Một material chung** cho mọi chunk (vertex color); highlight dùng một đối tượng tái sử dụng — không tạo Geometry/Material mới trong loop (chỉ khi chunk được dựng lại).
5. **Streaming có ngân sách**: `generateBudget`/`meshBudget` theo preset đồ họa.
6. **Settings**: IndexedDB, fallback bộ nhớ nếu không khả dụng, validate + kẹp giá trị khi nạp.
7. **Hạn chế đã biết**: chunk lân cận chưa tải được coi là không khí nên có thể thấy mặt biên tạm thời đến khi chunk kề tải xong (được đánh dấu dirty và dựng lại).
