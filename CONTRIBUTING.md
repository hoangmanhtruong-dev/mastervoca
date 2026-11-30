# Đóng góp cho MasterVoca

Cảm ơn bạn đã quan tâm! Mọi góp ý, báo lỗi và pull request đều được hoan nghênh.

## Trước khi bắt đầu

- Đọc [LICENSE](LICENSE) và [LICENSE-CONTENT.md](LICENSE-CONTENT.md). Mã nguồn dùng giấy phép PolyForm Noncommercial; nội dung học (từ vựng, đề thi, âm thanh, hình ảnh) được bảo lưu mọi quyền.
- Với thay đổi lớn, hãy mở issue để thảo luận trước khi viết code.
- Lỗ hổng bảo mật: **không** mở issue công khai, xem [SECURITY.md](SECURITY.md).

## Thiết lập môi trường

```bash
npm install
npm run dev     # http://localhost:3000
npm test
npm run lint
```

Không cần Supabase để phát triển: app chạy đầy đủ ở chế độ local. Bản desktop cần thêm Rust và [điều kiện của Tauri](https://tauri.app/start/prerequisites/).

## Quy trình

1. Fork repo và tạo nhánh từ `main`, ví dụ `fix/flashcard-audio` hoặc `feat/listening-drill`.
2. Viết code kèm kiểm thử trong `test/`. Logic thuần đặt ở `src/lib/`, giao diện ở `src/components/`.
3. Đảm bảo `npm test` và `npm run lint` đều qua.
4. Mở pull request vào `main`, mô tả rõ thay đổi và cách kiểm tra. Đính kèm ảnh chụp nếu có thay đổi giao diện.

## Quy ước

- TypeScript strict, không dùng `any` nếu tránh được.
- Chuỗi hiển thị cho người dùng đi qua `src/i18n/`, không viết cứng trong component.
- **Không đổi khoá lưu trữ** trong localStorage: dữ liệu người dùng cũ phải được giữ nguyên.
- Thông điệp commit ngắn gọn, nói rõ thay đổi gì. Tiếng Việt hoặc tiếng Anh đều được.

## Về nội dung đề thi và từ vựng

Nội dung được soạn và duyệt thủ công theo quy trình nội bộ. Nếu bạn thấy câu hỏi sai, đáp án sai hay lỗi chính tả, hãy mở issue bằng mẫu **Báo lỗi nội dung**, ghi rõ đề, phần và số câu. Vui lòng không gửi pull request thêm đề mới hay chép nội dung từ đề thi thật hoặc sách luyện thi.

## Giấy phép cho phần đóng góp

Khi gửi pull request, bạn đồng ý rằng phần đóng góp của mình được phát hành theo cùng giấy phép của repo, và MTD Studio được dùng phần đóng góp đó trong các bản phát hành của MasterVoca, kể cả bản thương mại trên Microsoft Store.
