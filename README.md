<div align="center">

<img src="assets/brand/icon-full.png" alt="MasterVoca" width="112" />

# MasterVoca

**Luyện thi TOEIC và VSTEP trên nền tảng từ vựng vững chắc.**
Ứng dụng desktop cho Windows (Microsoft Store) kèm bản web, chạy offline, dữ liệu lưu trên máy.

[![Version](https://img.shields.io/badge/version-2.6.0-2563eb)](CHANGELOG.md)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Web-0ea5e9)](#cài-đặt-và-chạy)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=000)](https://react.dev/)
[![Tauri](https://img.shields.io/badge/Tauri-2-ffc131?logo=tauri&logoColor=000)](https://tauri.app/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=fff)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/license-PolyForm%20Noncommercial-orange)](LICENSE)
[![Release](https://img.shields.io/github/v/release/hoangmanhtruong-dev/mastervoca?include_prereleases)](https://github.com/hoangmanhtruong-dev/mastervoca/releases)

</div>

---

## Mục lục

- [Giới thiệu](#giới-thiệu)
- [Tính năng](#tính-năng)
- [Công nghệ](#công-nghệ)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Cài đặt và chạy](#cài-đặt-và-chạy)
- [Đóng gói bản Windows](#đóng-gói-bản-windows)
- [Kiểm thử](#kiểm-thử)
- [Tài liệu](#tài-liệu)
- [Đóng góp](#đóng-góp)
- [Bảo mật](#bảo-mật)
- [Giấy phép](#giấy-phép)

## Giới thiệu

MasterVoca là ứng dụng luyện thi **TOEIC** và **VSTEP** (kỹ năng Nghe, Đọc) do **MTD Studio** phát triển. Điểm khác biệt: mọi kỹ năng đều quay về từ vựng. Câu làm sai sẽ đưa từ liên quan vào Sổ tay và lịch ôn tập, để người học vừa luyện đề vừa lấp lỗ hổng từ vựng.

Nguyên tắc thiết kế:

- **Local-first, chạy offline.** Không cần tài khoản vẫn dùng đầy đủ. Đăng nhập chỉ để đồng bộ giữa các máy và tham gia bảng xếp hạng.
- **Nội dung tự soạn.** Không dùng đề thi thật, không sao chép sách hay trang web khác. Mọi câu hỏi đều được người duyệt trước khi phát hành.
- **Không có AI trong app.** AI chỉ hỗ trợ lúc soạn nội dung.
- **Điểm là ước lượng.** App luyện theo *định dạng* TOEIC/VSTEP và không liên kết với tổ chức thi nào.

## Tính năng

### Phòng thi TOEIC và VSTEP
- Đề đầy đủ (TOEIC 200 câu, VSTEP 75 câu) và đề ngắn (TOEIC 50 câu, VSTEP 20 câu).
- Trình chạy đề có đồng hồ, điều hướng theo phần, làm tiếp bài đang dở.
- Chấm điểm ước lượng theo thang của từng kỳ thi, xem lại đáp án và lời giải.
- Biểu đồ tiến bộ qua các lần thi, điểm mục tiêu do người học tự đặt.

### Từ vựng
- Gần 2.000 từ chia theo 4 cấp độ (Band 0–3.0, 3.5–5.0, 5.5–6.5, 7.0–8.0+), mỗi từ có IPA, phát âm, nghĩa, ví dụ và collocation.
- Flashcard, lịch ôn theo trí nhớ, Sổ tay từ khó, báo cáo ghi nhớ.
- Nạp danh sách từ riêng từ Excel, CSV hoặc ghi chú.
- Từ điển tra nhanh bằng phím tắt toàn hệ thống.

### Trò chơi và động lực học
- Hơn 19 trò chơi luyện từ: bắn chữ, Wordle, ô chữ, điền từ, đúng/sai, chạy làn, trùm tuần…
- Bản đồ phiêu lưu, chuỗi ngày học, XP, giải đấu theo tuần, cửa hàng vật phẩm.
- Widget nổi và "tai thỏ" trên màn hình để ôn nhanh khi đang làm việc khác.

### Bé học (7–14 tuổi)
- Lộ trình riêng với hình minh hoạ, giọng đọc và trò chơi đơn giản.
- Nhiều hồ sơ trên một máy, có cổng xác nhận độ tuổi và phụ huynh.

### Gói Free và Pro
| | Free | Pro |
|---|---|---|
| Từ vựng | Chủ đề đầu mỗi cấp độ, giới hạn số từ mỗi ngày | Toàn bộ, không giới hạn |
| Phòng thi | Đề ngắn | Đề đầy đủ |
| Chủ đề tự nạp | Có | Có |

Pro được mở qua Microsoft Store hoặc khoá kích hoạt (ký ECDSA P-256) cho trường và trung tâm.

## Công nghệ

| Lớp | Công nghệ |
|---|---|
| Giao diện | Next.js 16 (App Router, `output: 'export'`), React 19, TypeScript, Tailwind CSS 4 |
| Hiệu ứng | Framer Motion, Three.js, Canvas 2D, canvas-confetti |
| Âm thanh | Web Audio API, Web Speech API, giọng đọc tạo sẵn bằng Kokoro TTS |
| Desktop | Tauri 2 (Rust): cửa sổ không viền, phím tắt toàn cục, thông báo, clipboard |
| Backend (tuỳ chọn) | Supabase: đăng nhập bằng mã email, đồng bộ, bảng xếp hạng; Cloudflare Turnstile |
| Kiểm thử | Vitest, Testing Library, jsdom |

```mermaid
flowchart LR
    UI["Next.js + React<br/>(xuất tĩnh ra out/)"] --> Store[(localStorage<br/>tiến độ, Sổ tay, hồ sơ)]
    UI --> Exams["public/exams<br/>đề thi + âm thanh"]
    UI -. tuỳ chọn .-> Supa[(Supabase<br/>tài khoản, đồng bộ, xếp hạng)]
    Tauri["Tauri 2 (Rust)"] --> UI
    Tauri --> MSIX["Bộ cài .exe / gói .msix"]
```

## Cấu trúc thư mục

```text
.
├── src/
│   ├── app/              # Route Next.js: trang chính, điều khoản, quyền riêng tư
│   ├── components/       # Giao diện, chia theo khu vực (examroom, kids, island, shop, ...)
│   ├── games/            # Khung trò chơi và registry
│   ├── lib/              # Logic thuần: chấm điểm, lịch ôn, trò chơi, đề thi (lib/exam)
│   ├── services/         # Lưu trữ, âm thanh, quyền Pro, đồng bộ
│   ├── data/             # Bộ từ vựng, dữ liệu Bé học, dữ liệu đề
│   ├── i18n/             # Chuỗi giao diện
│   └── config/           # Giá, khoá công khai giấy phép
├── public/
│   ├── exams/            # Đề TOEIC/VSTEP (paper.json + âm thanh)
│   ├── audio/  kids/  mascot/
├── src-tauri/            # Ứng dụng desktop Tauri (Rust, icon, cấu hình)
├── supabase/             # Migration SQL và kiểm thử RLS
├── test/                 # Bộ kiểm thử Vitest
├── tools/                # Công cụ nội bộ: duyệt/lọc đề, TTS, đóng gói MSIX, ký khoá
├── docs/                 # Tài liệu kỹ thuật: backend, danh sách kiểm thử
└── assets/brand/         # Logo, icon
```

## Cài đặt và chạy

**Yêu cầu:** Node.js 20 trở lên. Để build bản desktop cần thêm [Rust](https://rustup.rs/) và các [điều kiện của Tauri trên Windows](https://tauri.app/start/prerequisites/).

```bash
npm install
cp .env.example .env.local   # tuỳ chọn: chỉ cần khi dùng đăng nhập/đồng bộ
npm run dev                  # http://localhost:3000
```

Không có `.env.local` thì app vẫn chạy đủ tính năng ở chế độ local. Cách thiết lập Supabase xem [docs/BACKEND.md](docs/BACKEND.md).

| Lệnh | Mô tả |
|---|---|
| `npm run dev` | Chạy bản web ở chế độ phát triển |
| `npm run build` | Xuất bản tĩnh ra `out/` |
| `npm run lint` | Kiểm tra ESLint |
| `npm test` | Chạy toàn bộ kiểm thử |
| `npm run desktop:dev` | Chạy app desktop Tauri |
| `npm run desktop:build` | Đóng gói bộ cài Windows |

## Đóng gói bản Windows

```powershell
npm run desktop:build        # hoặc: .\build-windows-app.ps1
.\tools\pack-msix.ps1        # tạo gói MSIX để nộp Microsoft Store
```

Kết quả:
- Bộ cài NSIS: `src-tauri/target/release/bundle/nsis/*.exe`
- Gói Store: `dist-msix/*.msix`

Bản dựng từ mã nguồn chỉ để dùng cá nhân và phát triển. Không được phát hành lên bất kỳ kho ứng dụng nào (xem [LICENSE-CONTENT.md](LICENSE-CONTENT.md)). Bản chính thức có trên Microsoft Store và ở mục [Releases](https://github.com/hoangmanhtruong-dev/mastervoca/releases).

## Kiểm thử

```bash
npm test             # chạy một lần
npm run test:watch   # chạy lại khi sửa
```

Bộ kiểm thử bao gồm logic trò chơi, chấm điểm đề thi, lịch ôn, đồng bộ và các luồng giao diện chính. Kiểm thử thủ công theo [docs/TEST-CHECKLIST.md](docs/TEST-CHECKLIST.md).

## Tài liệu

| Tài liệu | Nội dung |
|---|---|
| [docs/BACKEND.md](docs/BACKEND.md) | Thiết lập Supabase |
| [docs/TEST-CHECKLIST.md](docs/TEST-CHECKLIST.md) | Danh sách kiểm thử thủ công |
| [CHANGELOG.md](CHANGELOG.md) | Lịch sử phiên bản |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Hướng dẫn đóng góp |

Một số comment trong mã có nhắc tới tài liệu thiết kế nội bộ (`docs/v3/...`, `docs/PLAN.md`). Các tài liệu này không công khai.

## Đóng góp

Báo lỗi, báo sai nội dung và pull request đều được hoan nghênh. Đọc [CONTRIBUTING.md](CONTRIBUTING.md) trước khi bắt đầu.

## Bảo mật

Không commit khoá bí mật: `.env*`, `tools/license-private.jwk`, chứng chỉ `*.pfx` đều đã nằm trong `.gitignore`. Cách báo lỗ hổng xem [SECURITY.md](SECURITY.md).

## Giấy phép

Copyright © 2026 MTD Studio.

| Phần | Giấy phép |
|---|---|
| **Mã nguồn** | [PolyForm Noncommercial 1.0.0](LICENSE): được đọc, sửa, chạy và chia sẻ cho mục đích **phi thương mại**. Không được dùng để kiếm tiền. |
| **Nội dung và thương hiệu**: từ vựng, đề thi, âm thanh, hình minh hoạ, linh vật, logo | [Bảo lưu mọi quyền](LICENSE-CONTENT.md): không được sao chép, trích xuất hay phát hành lại. |

Muốn dùng cho mục đích thương mại, hãy liên hệ MTD Studio.

TOEIC là thương hiệu của ETS. VSTEP là định dạng đánh giá năng lực tiếng Anh của Bộ Giáo dục và Đào tạo Việt Nam. MasterVoca không liên kết với, và không được bảo trợ bởi, các tổ chức này.
