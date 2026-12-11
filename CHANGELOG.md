# Changelog

Ghi lại các thay đổi đáng chú ý theo từng phiên bản. Định dạng dựa trên [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/), đánh số theo [Semantic Versioning](https://semver.org/).

## [3.2.3] - 2026-12-09

### Thêm
- Bổ sung hàng Bento thứ tư trên trang chủ với lộ trình 10 phút, 3 trò chơi nổi bật và góc phụ huynh.

## [3.0.6] - 2026-12-09

### Thay đổi
- **Tái định vị thuần luyện từ vựng**: gỡ bỏ hoàn toàn Phòng thi TOEIC/VSTEP, trang Kỹ năng cũ, dữ liệu âm thanh/công cụ duyệt đề cũ và gom gọn điều hướng còn 5 màn chính (`dashboard`, `learn`, `games`, `notebook`, `shop`).
- Chốt gọn dữ liệu từ vựng nền tảng gồm 2 cấp độ **Band 0–3.0** (Mẫu giáo & Lớp 1–2) và **Band 3.5–4.5** (Tiểu học Lớp 3–5) chia theo Chương (`src/config/chapters.ts`).
- Tái cấu trúc thư mục `src/components/` theo miền (`study/`, `learn/`, `games/`, `gamekit/`, `layout/`, `dashboard/`, `notebook/`, `modals/`, `three/`, `widgets/`) và hợp nhất toàn bộ component game vào `src/components/games/`.
- Bổ sung trung tâm Feature Flags (`src/config/features.ts`), mặc định tắt `PRO_ENABLED` và `AUTH_ENABLED` để ứng dụng chạy miễn phí 100%, offline thuần.

### Thêm
- **Học từ vựng v4 (`src/components/study/`)**: Flashcard nâng cấp, ôn hồi tưởng ngược (`ReverseRecallArena`), ghép câu (`SentenceBuilder`), cây gốc từ (`RootTreeExplorer`), mạng từ (`WordWebModal`), biểu đồ SRS và bộ dữ liệu làm giàu (`public/data/enrichment-band-*.json`, `roots-index.json`).
- **Trùm Cuối Tuần (Weekly Boss)**: giao diện đấu rồng (`ValleyDragonCanvas`, `TavernFrame`), vòng đặc biệt, chứng nhận, cơ chế local-first / outbox / realtime kèm migration SQL.
- **Pixel Arena & GameKit**: khung trò chơi dùng chung (`gamekit/`), giao diện Pixel Arena cho Sinh tồn vô tận / Chạy đường đua / Wordle, nâng cấp bản đồ Phiêu lưu 3D Voxel và bộ quản lý chất lượng đồ họa WebGL.

## [3.0.0] - 2026-12-04

### Thêm
- **Phòng thi TOEIC & VSTEP** (Nghe và Đọc): phát hành chính thức 4 đề đã duyệt — TOEIC đầy đủ (200 câu), TOEIC ngắn (50 câu), VSTEP đầy đủ (75 câu), VSTEP ngắn (20 câu) kèm âm thanh Kokoro TTS chạy offline.
- Giao diện VSTEP hoàn chỉnh: tổng quan đề, thang điểm 10 theo bậc 3–5, điều hướng theo phần, đánh số đoạn, chỉnh cỡ chữ.
- Mời làm đề ngắn ngay trong onboarding và biểu đồ tiến bộ theo thời gian ở Phòng thi.
- Công cụ lọc tự động trước khi duyệt đề (`tools/exam-check`: giải mù + Whisper) và trang duyệt (`tools/exam-review`).
- Phân quyền Free/Pro chính thức cho Phòng thi (Free làm đề ngắn và lượt luyện từng phần hằng ngày; Pro mở khoá đề đầy đủ).

### Thay đổi
- Cải thiện trình chạy đề, hiển thị bảng/bài đọc và cập nhật trang Nguồn dữ liệu và giấy phép (ghi công Kokoro-82M và ảnh CC0 Wikimedia Commons).
- Đồng bộ tiêu đề và mô tả ứng dụng Windows theo định vị luyện thi TOEIC & VSTEP.

## [2.6.0] - 2026-12-01 (bản test)
- Đề ngắn TOEIC (50 câu) và VSTEP (20 câu), có khoảng điểm ước lượng.
- Mời làm đề ngắn ngay trong onboarding; biểu đồ tiến bộ ở Phòng thi.

## [2.5.0] - 2026-11-30 (bản test)
- Đề đầy đủ TOEIC số 1 (200 câu, bản nháp), hiển thị bảng, trang duyệt hiện bài đọc.

## [2.4.0] - 2026-11-30 (bản test)
- Đề đầy đủ VSTEP số 1 (75 câu, bản nháp) và sửa lỗi Phòng thi.

## [2.3.1] - 2026-11-30 (bản test)
- Chọn bộ thi TOEIC/VSTEP trong hộp đổi mục tiêu.
- Làm tiếp bài đang dở, phân quyền Free/Pro, điểm mục tiêu, thẻ luyện thi ở Tổng quan.

## [2.2.0] - 2026-11-30 (bản test)
- "Tai thỏ", onboarding mới, Phòng thi TOEIC/VSTEP, trang Kỹ năng, logo MTD Studio.

## [2.0.1] - 2026-11-17
- Nâng số phiên bản để tránh trùng tên gói trên Partner Center.

## [2.0.0] - 2026-11-17
- Dữ liệu luyện thi, hồ sơ cho người học 2–20 tuổi, giải đấu, cửa hàng, widget nổi.

## [1.0.0] - 2026-11-17
- Phát hành đầu tiên: học từ vựng theo 4 cấp độ, 19 trò chơi, Bé học, tài khoản Supabase.
