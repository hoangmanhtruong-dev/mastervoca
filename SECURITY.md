# Chính sách bảo mật

## Phiên bản được hỗ trợ

Chỉ bản mới nhất trên Microsoft Store và nhánh phát triển hiện tại được vá lỗi bảo mật.

| Phiên bản | Hỗ trợ |
|---|---|
| 2.6.x | Có |
| < 2.6 | Không |

## Báo cáo lỗ hổng

Vui lòng **không** mở issue công khai cho lỗ hổng bảo mật. Hãy báo riêng qua [GitHub Security Advisories](https://github.com/hoangmanhtruong-dev/mastervoca/security/advisories/new), kèm:

- Mô tả lỗ hổng và mức ảnh hưởng.
- Các bước tái hiện, phiên bản app, hệ điều hành.
- Bằng chứng (ảnh chụp, log) nếu có.

Chúng tôi sẽ phản hồi trong vòng 7 ngày và thông báo khi bản vá được phát hành.

## Quy tắc cho người phát triển

- Không commit `.env*`, `tools/license-private.jwk`, chứng chỉ `*.pfx` hay bất kỳ secret nào.
- Chỉ dùng khoá Supabase **publishable** ở phía client. Không đặt `service_role` hoặc secret key trong repo.
- Mọi bảng Supabase phải bật Row Level Security. Kiểm tra bằng `node tools/supabase-smoke.mjs`.
- Khi thêm nguồn mạng mới, cập nhật CSP trong `src-tauri/tauri.conf.json` ở mức hẹp nhất.
