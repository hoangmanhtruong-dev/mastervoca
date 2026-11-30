# Công cụ làm đề: giọng đọc và trang duyệt

Quy trình đầy đủ: [docs/v3/03-content-pipeline.md](../../docs/v3/03-content-pipeline.md).

## Cài một lần (PowerShell, tại thư mục `tools/tts`)
```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install torch --index-url https://download.pytorch.org/whl/cpu
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```
Lần chạy đầu tải mô hình Kokoro-82M (khoảng 330 MB) từ kho chính thức `hexgrad/Kokoro-82M` vào `tools/tts/.cache`. Thư mục `.venv` và `.cache` không được commit.

## Tạo âm thanh cho một đề
```powershell
tools\tts\.venv\Scripts\python.exe tools\tts\exam_tts.py public\exams\toeic\pilot-01\paper.json
# sửa kịch bản vài nhóm câu thì chỉ tạo lại các nhóm đó:
tools\tts\.venv\Scripts\python.exe tools\tts\exam_tts.py public\exams\toeic\pilot-01\paper.json --only g-l2-03 g-l3-02
```
Giọng theo vai (đổi trong `VOICES` ở `exam_tts.py`): người dẫn `am_michael`, nữ Mỹ `af_heart` và `af_bella`, nam Mỹ `am_adam`, nữ Anh `bf_emma`, nam Anh `bm_george`.

## Kiểm tra tự động
`npm test` chạy `test/exam-content.test.ts` cho mọi đề trong `public/exams`: số lựa chọn, đáp án, từ vựng có thật, kịch bản khớp câu hỏi, vị trí đáp án và độ dài lựa chọn không lộ đáp án, đề đã phát hành thì mọi câu phải Đạt.

## Duyệt đề
```powershell
node tools\exam-review\server.mjs
```
Mở http://localhost:4317. Bật "Làm thử trước khi xem đáp án": nghe, chọn như thí sinh, rồi mới xem đáp án và giải thích. Phím 1 = Đạt, 2 = Cần sửa, 3 = Bỏ, → = bỏ qua, Space = phát hoặc dừng. Kết quả và số giây duyệt từng câu được ghi vào `paper.json`.

## Giấy phép
Kokoro-82M dùng giấy phép Apache-2.0. Model card ghi một phần dữ liệu huấn luyện dùng giấy phép CC BY; kiểm tra yêu cầu ghi công trước khi phát hành và thêm vào trang "Nguồn dữ liệu và giấy phép" của app.
