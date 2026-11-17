# Backend Supabase

App chạy **local-first**: không cấu hình backend hoặc không đăng nhập thì mọi thứ vẫn hoạt động. Backend chỉ thêm
đăng nhập, đồng bộ tiến độ giữa các máy và bảng xếp hạng.

## 1. Thiết lập một lần

1. **Biến môi trường** (`.env.local`, xem `.env.example`):
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
   Đây là khoá công khai, nằm trong bản build. **Không** đặt `service_role`/secret key ở bất cứ đâu trong repo.
2. **Chạy migration, theo đúng thứ tự:** Supabase Dashboard -> SQL Editor -> dán rồi Run từng file:
   1. `supabase/migrations/20261113000000_init.sql`
   2. `supabase/migrations/20261113000100_generated_display_names.sql` (đổi sang tên tự sinh)
   Chạy lại nhiều lần vẫn an toàn.
3. **Mẫu email đăng nhập phải có mã số** (app dùng mã 6 số, không dùng liên kết):
   Authentication -> Emails -> Templates -> **Magic Link** (và **Confirm signup**), thêm `{{ .Token }}` vào nội dung, ví dụ:
   ```html
   <h2>Mã đăng nhập WordShooter</h2>
   <p>Mã của bạn: <b>{{ .Token }}</b></p>
   <p>Mã hết hạn sau 1 giờ. Nếu không phải bạn yêu cầu, hãy bỏ qua email này.</p>
   ```
4. **Captcha Cloudflare Turnstile (chống tạo tài khoản rác):** tạo widget ở Cloudflare -> Turnstile, lấy *site key* và *secret key*.
   Dán secret key vào Supabase -> Authentication -> Attack Protection -> bật Captcha (Turnstile). Đặt site key vào `.env.local`:
   `NEXT_PUBLIC_TURNSTILE_SITE_KEY=...`. Thiếu site key thì app bỏ qua captcha (khi đó **phải tắt** captcha trong Supabase, nếu không đăng nhập sẽ lỗi).
5. **Đăng nhập và tạo tài khoản tách riêng:** "Đăng nhập" không tự tạo tài khoản (`shouldCreateUser: false`); "Tạo tài khoản" hỏi năm sinh (10+),
   10-15 tuổi cần email + xác nhận của phụ huynh; năm sinh/email phụ huynh/thời điểm đồng ý lưu trong `user_metadata`.
6. **Kiểm tra:** `node tools/supabase-smoke.mjs`. Phải báo "Tất cả kiểm tra đều đạt".

## 2. Trước khi phát hành

- **SMTP riêng.** Dịch vụ email mặc định của Supabase giới hạn rất thấp (vài email mỗi giờ cho cả dự án) và chỉ để thử.
  Cấu hình SMTP riêng (Resend, SendGrid, Amazon SES...) tại Authentication -> Emails -> SMTP Settings.
- **Nâng gói Pro** của Supabase: dự án Free bị tạm dừng sau khoảng 1 tuần không hoạt động.
- Authentication -> Rate Limits: kiểm tra giới hạn gửi OTP theo IP/email.
- Authentication -> URL Configuration: đặt Site URL (không ảnh hưởng đăng nhập bằng mã nhưng nên đúng).
- Bảng xếp hạng công khai dùng **tên tự sinh** ("Swift Fox 4821"): không có tên nhập tự do nên không cần lọc từ tục. Danh sách
  nằm ở SQL (`display_name_adjectives/animals`) và `src/lib/displayNames.ts`, hai nơi phải khớp (test tự kiểm tra).
- Chính sách quyền riêng tư và trang hướng dẫn xoá dữ liệu (Store bắt buộc khi thu thập dữ liệu). App đã có nút xoá tài khoản.
- Tauri: đặt CSP chỉ cho phép domain Supabase (hiện `csp: null`).

## 3. Mô hình dữ liệu và bảo mật

| Bảng | Truy cập từ client |
|---|---|
| `user_stats`, `word_progress`, `daily_history`, `custom_topics` | Chỉ chủ sở hữu (RLS: `user_id = auth.uid()`), khách bị chặn hoàn toàn |
| `profiles` | Chỉ đọc hàng của mình; đổi tên qua RPC `set_display_name` (chọn tính từ + con vật từ danh sách, hoặc ngẫu nhiên) |
| `scores` | **Không truy cập trực tiếp**; ghi qua `submit_score`, đọc qua `get_leaderboard` / `get_my_rank` |

- Khách (chưa đăng nhập) chỉ gọi được `get_leaderboard`.
- `submit_score` kiểm tra trần điểm (500.000) và giới hạn tần suất (5 giây). Chỉ lưu điểm cao hơn. Đây là bảng xếp hạng giải trí, không gắn thưởng thật: kẻ gian có chuyên môn vẫn có thể gửi điểm giả trong trần.
- `delete_my_account` xoá người dùng; các bảng con xoá theo `ON DELETE CASCADE`.

## 4. Đồng bộ

- Đẩy/kéo khi đăng nhập, khi có mạng trở lại, mỗi 5 phút, và sau mỗi vòng chơi. Lỗi mạng không ảnh hưởng gì: lần sau thử lại.
- Xung đột: mỗi từ theo bản có dấu thời gian mới hơn (trigger `sync_lww`); XP, combo cao nhất, kỷ lục chỉ tăng;
  lịch sử ngày lấy max từng trường; bộ từ tùy chỉnh được hợp nhất (thêm bộ còn thiếu).
- Con trỏ kéo dùng `synced_at` (giờ máy chủ), không dùng giờ máy khách, nên không bỏ sót dữ liệu từ máy có đồng hồ lệch.
- Đăng nhập vào tài khoản khác trên cùng máy sẽ **hợp nhất** dữ liệu máy với tài khoản đó (không xoá dữ liệu cục bộ khi đăng xuất).

## 5. Chưa làm (còn trong GĐ1)

- Edge Function `activate-license`: kích hoạt khoá trường/trung tâm có giới hạn số máy (cần máy chủ để đếm thiết bị).
  Khoá cá nhân vẫn kích hoạt offline qua chữ ký số (xem `docs/MONETIZATION.md`).
- Kiểm thử RLS với người dùng đăng nhập thật (pgTAP hoặc script có tài khoản thử). Hiện `tools/supabase-smoke.mjs` chỉ kiểm tra phía khách.

## Giải đấu tuần (migration `20261117000000_leagues.sql`)

- **Không cần thao tác mỗi tuần.** Tuần chạy thứ Hai 00:00 → Chủ nhật 23:59 giờ Việt Nam. Người kiếm XP đầu tiên của tuần được tự xếp vào nhóm ~30 người cùng hạng; sang tuần mới, lần đầu có người gọi RPC thì kết quả nhóm của họ được chốt (lười, một lần, không cần cron).
- Luật: top `min(7, ceil(size/4))` lên hạng; 5 người cuối xuống hạng nếu nhóm ≥ 15 người; Đồng không xuống, Kim cương không lên.
- Chống gian lận: mỗi lần gửi ≤ 500 XP, mỗi ngày ≤ 3.000 XP, cách nhau ≥ 2 giây; client không truy cập thẳng bảng (không có policy), chỉ qua `add_league_xp` / `get_my_league`.
- Cách áp dụng: SQL Editor → dán và Run file migration. Kiểm tra: dán và Run `supabase/tests/leagues_test.sql` (40 người dùng giả, tự rollback, đọc dòng `KẾT QUẢ: x/y ĐẠT`).
- Chỉ hồ sơ người lớn của chủ máy đã đăng nhập tham gia; hồ sơ của trẻ không.
