---
name: agy-delegate
description: Lên plan rồi giao việc code cho Antigravity CLI (agy) qua thẻ việc docs/tasks/*.md và tools/agy-run.ps1, sau đó kiểm tra kết quả. Dùng khi người dùng bảo "giao cho agy/antigravity làm".
---

# Quy trình: Claude lên plan, Antigravity code

**QUY TẮC CỐ ĐỊNH của người dùng (áp dụng cho MỌI yêu cầu):** Claude chỉ suy nghĩ, lên plan, review. TOÀN BỘ việc viết/sửa code giao cho agy model `gemini-3.8-flash-high` (đặt trong `model:` của thẻ việc; không dùng Opus của agy). Claude không tự code tính năng; chỉ tự làm thẻ việc, kiểm tra, ảnh chụp và thêm chuỗi dịch vào `src/i18n/en.ts`. Flash làm sai thì viết thẻ sửa lỗi giao lại; thất bại nhiều lần thì hỏi người dùng.

Vai trò: Claude = lên plan, viết thẻ việc, kiểm tra, sửa lỗi nhỏ, hợp nhất. Agy = viết code theo thẻ việc.

## Các bước
1. **Plan**: chia việc thành các thẻ nhỏ, mỗi thẻ có TẬP FILE RIÊNG. Hai thẻ không được cùng sửa một file. Không giao `src/i18n/en.ts`, `src/app/page.tsx`, `package.json` cho agy (file dùng chung: Claude tự sửa sau khi gom chuỗi dịch).
2. **Thẻ việc**: copy `docs/tasks/_TEMPLATE.md` thành `docs/tasks/NNN-ten.md`. Điền `files:` (phạm vi được sửa), bối cảnh đầy đủ (agy không biết cuộc trò chuyện), file mẫu để bắt chước, ràng buộc và tiêu chí xong.
3. **Kiểm tra thẻ**: `powershell -File tools/agy-run.ps1 -Task docs/tasks/NNN-ten.md -DryRun`.
4. **Giao việc** (chạy nền, có thể mất vài phút; trong lúc chạy KHÔNG sửa các file trong `files:`):
   `powershell -File tools/agy-run.ps1 -Task docs/tasks/NNN-ten.md` (dùng `run_in_background`).
   Nếu cần agy chỉ chạy một phần đã kiểm tra, thêm `-Revert` để tự khôi phục file bị sửa ngoài phạm vi.
5. **Review**: đọc `.agy-runs/<id>/report.md` (file đổi, ngoài phạm vi, tsc/eslint/vitest, báo cáo của agy). Đọc diff, chụp màn hình bằng puppeteer-core + Edge nếu là UI. Mọi lỗi (nhỏ hay lớn): viết thẻ sửa lỗi (đính kèm lỗi tsc/eslint/test hoặc ảnh chụp), giao lại cho Flash.
6. **Hợp nhất**: thêm chuỗi dịch agy báo vào `src/i18n/en.ts` (script `add_enNN.py` kiểu cũ hoặc sửa tay), chạy lại đủ tsc, eslint, vitest (vitest chạy trong PowerShell, không chạy trong bash).

## Quy tắc an toàn
- Luôn `--mode accept-edits`. KHÔNG dùng `--dangerously-skip-permissions` (bị chặn, và tắt mọi xác nhận).
- Agy không chạy được lệnh shell nên không tự chạy test; việc kiểm tra là của Claude.
- `.agy-runs/<id>/before/` giữ bản sao `src/` và `test/` trước khi agy chạy, dùng để khôi phục nếu hỏng (repo có thể chưa commit).
- Không đưa bí mật (khoá Pro, .env, email) vào thẻ việc: nội dung thẻ được gửi tới dịch vụ Google.

## Việc hợp với agy / không hợp
- Hợp: đổi giao diện dialog theo mẫu có sẵn, viết thêm dữ liệu từ vựng theo định dạng sẵn, viết test bổ sung, QA lặp lại.
- Không hợp: thay đổi logic xuyên nhiều file, kiến trúc, cầu mua hàng Store/Rust, việc cần chạy thử để biết đúng sai.
