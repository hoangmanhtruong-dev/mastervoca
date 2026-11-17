# Danh sách test MasterVoca 2.0.0 trước khi nộp Store

## Cách chạy bản test

| Cách | Dùng để thử | Lệnh / đường dẫn |
|---|---|---|
| Chạy thẳng file exe | Giao diện, game, widget nổi, phím tắt, thông báo | `src-tauri\target\release\MasterVoca.exe` (bấm đúp). Mua hàng Store **không chạy** ở cách này |
| Cài MSIX ký thử | Giống bản Store: biểu tượng Start, cài/gỡ, nâng cấp từ 1.0 | PowerShell **quản trị**: `Import-PfxCertificate -FilePath dist-msix\dev-cert.pfx -CertStoreLocation Cert:\LocalMachine\TrustedPeople -Password (ConvertTo-SecureString 'dev' -AsPlainText -Force)` rồi `Add-AppxPackage dist-msix\MasterVoca_2.0.0.0_x64.msix` |
| Chạy dev (có hot reload) | Sửa nhanh | `npm run desktop:dev` |

Gói **nộp Store** (không ký, Store tự ký): `dist-msix\store-upload\MasterVoca_2.0.0.0_x64.msix`.
Lưu ý: `npm run dev` trên máy này đang mất CSS Tailwind; hãy test bằng exe hoặc `npm run desktop:dev`.

## A. Cơ bản (mọi gói)
- [ ] Mở app lần đầu: hiện màn chào mừng chọn tên + độ tuổi; "Bỏ qua" vẫn vào được
- [ ] Tổng quan: thẻ gợi ý, Hôm nay, Kế hoạch, Trí nhớ, Chuỗi ngày (có linh vật Mo)
- [ ] Học một chủ đề bằng thẻ; chơi 2–3 trò (Chữ rơi, Nghe rồi bắn, Wordle); XP bay lên, lên cấp có thông báo ở đảo
- [ ] Sáng / Tối / Theo hệ thống (Cài đặt > Giao diện); đổi ngôn ngữ VI ↔ EN
- [ ] Mở rộng/thu nhỏ cửa sổ tới 1024×640 không vỡ bố cục

## B. Tính năng mới
- [ ] **Luyện thi**: 6 thẻ (TOEIC, IELTS, VSTEP, IT, Email công việc, Tài chính); Free chỉ học 2 chủ đề đầu mỗi bộ, chủ đề còn lại báo Pro; làm đề thử có giờ
- [ ] **Cửa hàng** (biểu tượng túi mua sắm): mua → hộp xác nhận → ví chạy số lùi + confetti; trang bị khung / danh hiệu / màu / hình nền; Nghe thử nhạc Mưa nhẹ / Lofi; mua bộ từ IT bằng XP rồi vào Luyện thi thấy mở hết
- [ ] **Hồ sơ**: thêm hồ sơ con (Bé học / Đấu trường), chuyển qua lại, dữ liệu tách riêng; Free tối đa 2 hồ sơ, vượt thì mời nâng cấp
- [ ] **Chế độ Focus** (Ctrl+Shift+F): mọi thứ mờ trừ thẻ học chính; rê chuột hiện lại
- [ ] **Âm gõ phím** (Cài đặt > Âm thanh): Êm / Bàn phím cơ khi gõ trong game
- [ ] **Giải đấu tuần** (cần đăng nhập, hồ sơ Chiến binh): widget hiện hạng, bảng xếp hạng mở được
- [ ] **Khiên giữ chuỗi**: mua 300 XP, hiện Khiên n/1
- [ ] **Chia sẻ thành tích**: tải ảnh PNG, sao chép ảnh
- [ ] Mở app khi có từ sắp quên: đảo tự nở "N từ sắp quên", bấm để ôn cứu

## C. Chỉ có trong app Windows
- [ ] Nút **widget nổi** (góc phải thanh đầu): cửa sổ thu nhỏ luôn nổi ở góc dưới phải; "Hỏi một câu ngay" → trả lời bằng phím 1–4 → tự thu lại; "Phóng to" về cửa sổ cũ đúng kích thước/vị trí
- [ ] **Phím tắt Ctrl+Shift+E** khi app đang ở nền: copy một từ ở trình duyệt, bấm phím → app lên trước và tra từ đó. Nếu không phản ứng: phím có thể đang bị app khác chiếm
- [ ] **Thông báo nhắc ôn** (Cài đặt > Học tập > Nhắc ôn): đặt giờ gần hiện tại, thấy thông báo Windows. (Khi app đã tắt thì chưa có thông báo)

## D. Cài MSIX (sau khi `Add-AppxPackage`)
- [ ] Có mục MasterVoca trong Start, mở được, biểu tượng đúng
- [ ] Nâng cấp từ bản 1.0 (WordShooter/StudyVoca) giữ nguyên tiến độ
- [ ] Gỡ cài đặt sạch

## E. Mua hàng Store (chỉ sau khi điền Store ID ở `src/config/store.ts` và gói được Store ký)
- [ ] Nút "Chọn gói này" mở hộp thanh toán của Microsoft Store
- [ ] Mua xong: Cài đặt > Gói Pro hiện đúng gói và ngày hết hạn
- [ ] "Khôi phục giao dịch đã mua" trên máy khác cùng tài khoản Microsoft
- [ ] Hộp thanh toán dùng tài khoản Microsoft **test** (Partner Center > Add-ons có thể đặt giá 0 để thử)

## Ghi nhận lỗi
Ghi: bước làm, kết quả mong đợi, kết quả thật, ảnh chụp. Gửi lại để sửa trước khi nộp.
