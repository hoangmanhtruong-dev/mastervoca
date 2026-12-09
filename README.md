<div align="center">

<img src="assets/brand/icon-full.png" alt="MasterVoca" width="112" />

# MasterVoca

**Học từ vựng tiếng Anh offline qua Flashcard thông minh, SRS, bản đồ gốc từ và 19 trò chơi phản xạ.**
Ứng dụng desktop cho Windows (Microsoft Store) kèm bản web, chạy offline, dữ liệu lưu ngay trên máy.

[![Version](https://img.shields.io/badge/version-3.0.6-2563eb)](CHANGELOG.md)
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

MasterVoca là ứng dụng **học và luyện từ vựng tiếng Anh** do **MTD Studio** phát triển, tập trung vào phương pháp ghi nhớ chủ động (Active Recall), ôn tập ngắt quãng (SRS) và trò chơi hóa.

Nguyên tắc thiết kế:

- **Local-first, chạy offline 100%.** Không cần tài khoản, không phụ thuộc máy chủ; toàn bộ tiến độ, Sổ tay và hồ sơ lưu trực tiếp trên máy.
- **Miễn phí mặc định.** Feature flags (`PRO_ENABLED`, `AUTH_ENABLED` trong `src/config/features.ts`) mặc định tắt để người học mở khóa trọn bộ từ vựng và trò chơi mà không có paywall.
- **Nội dung tự biên soạn & làm giàu ngữ cảnh.** Mỗi từ đi kèm IPA, phát âm, nghĩa Anh–Việt, câu ví dụ, mẹo nhớ, mạng từ liên quan và cây gốc từ (Root Tree).
- **Không có AI chạy trong app.** Dữ liệu làm giàu được biên soạn và kiểm định sẵn thành JSON tĩnh.

## Tính năng

### Lộ trình từ vựng (Mẫu giáo & Tiểu học)
- Hai cấp độ nền tảng được sắp xếp theo Chương rõ ràng: **Band 0–3.0** (Mẫu giáo & Lớp 1–2, Pre-A1/A1) và **Band 3.5–4.5** (Tiểu học Lớp 3–5, A1–A2).
- **Học từ vựng v4**: Flashcard đa giác quan, ôn hồi tưởng ngược (`ReverseRecallArena`), ghép câu (`SentenceBuilder`), khám phá cây gốc từ (`RootTreeExplorer`), mạng từ (`WordWebModal`) và biểu đồ phân bổ trí nhớ SRS.
- Sổ tay từ khó, báo cáo ghi nhớ, nạp danh sách từ riêng từ Excel/CSV/ghi chú và từ điển tra nhanh bằng phím tắt toàn hệ thống.

### 19 Trò chơi phản xạ & 4 Đấu trường Pixel
- **4 Đấu trường Pixel chủ lực**: **Trùm Cuối Tuần (Weekly Boss)** (4 trùm xoay vòng theo tuần, 3 nhóm tuổi 0–3 / 4–6 / 7–10, 7 vòng đặc biệt, chứng nhận & BXH gia đình), **Sinh tồn vô tận (`EndlessGame`)**, **Chạy đường đua (`LaneRunnerGame`)** và **Wordle mỗi ngày (`WordleGame`)**.
- **15 Mini-game luyện phản xạ nhanh**: Chữ rơi, Nghe chép từ, Đúng sai tốc độ, Lật thẻ, Vườn từ vựng, Nghe rồi bắn, Điền chỗ trống, Cứu khinh khí cầu, Đập chuột, Chém chữ, Xây cầu, Xếp chữ rơi, Nối chữ trong lưới... có bộ lọc theo độ tuổi.
- **Bản đồ phiêu lưu 3D / Voxel**, chuỗi ngày học, XP, cửa hàng vật phẩm, widget nổi và "tai thỏ" (`DynamicIsland`) ôn nhanh trên màn hình.

### Bé học & Nhiều hồ sơ
- Chế độ Bé học riêng với hình minh hoạ SVG, giọng đọc và trò chơi đơn giản.
- Hỗ trợ nhiều hồ sơ trên một máy, có cổng xác nhận độ tuổi và bảng điều khiển phụ huynh.

## Công nghệ

| Lớp | Công nghệ |
|---|---|
| Giao diện | Next.js 16 (App Router, `output: 'export'`), React 19, TypeScript, Tailwind CSS 4 |
| Hiệu ứng | Framer Motion, Three.js, Canvas 2D, canvas-confetti |
| Âm thanh | Web Audio API, Web Speech API |
| Desktop | Tauri 2 (Rust): cửa sổ không viền, phím tắt toàn cục, thông báo, clipboard |
| Backend (tắt mặc định) | Supabase (bật qua `NEXT_PUBLIC_ENABLE_AUTH=1`); Cloudflare Turnstile |
| Kiểm thử | Vitest, Testing Library, jsdom |

```mermaid
flowchart LR
    UI["Next.js + React<br/>(xuất tĩnh ra out/)"] --> Store[(localStorage<br/>tiến độ, Sổ tay, hồ sơ)]
    UI --> Data["public/data<br/>enrichment + gốc từ"]
    UI -. tuỳ chọn .-> Supa[(Supabase<br/>tài khoản, đồng bộ, BXH)]
    Tauri["Tauri 2 (Rust)"] --> UI
    Tauri --> MSIX["Bộ cài .exe / gói .msix"]
```

## Cấu trúc thư mục

```text
.
├── src/
│   ├── app/              # Route Next.js: trang chính, điều khoản, quyền riêng tư
│   ├── components/       # Giao diện theo miền: dashboard, study, learn, games (19 game), gamekit, kids, island, notebook, shop, modals, three, layout, widgets
│   ├── games/            # Registry trò chơi và kiểu dùng chung (registry.ts, types.ts)
│   ├── lib/              # Logic thuần tách theo 4 miền:
│   │   ├── core/         # Tiện ích cốt lõi, store, prefs, profiles, theme, WebGL, island
│   │   ├── dashboard/    # Thống kê, hồ sơ điểm số, báo cáo ngày, thẻ chia sẻ
│   │   ├── games/        # Logic 19 trò chơi, Pixel Arena, Trùm Cuối Tuần, Voxel
│   │   └── learning/     # Lịch ôn SRS, flashcard, phiên học, lộ trình, Bé học, sổ tay
│   ├── services/         # Lưu trữ, âm thanh, quyền, đồng bộ, Trùm Cuối Tuần
│   ├── data/             # Bộ từ vựng (Band 0–3.0, Band 3.5–4.5), dữ liệu Bé học
│   ├── i18n/             # Chuỗi giao diện
│   └── config/           # Feature flags, chương học, màu sắc, cấu hình cửa hàng
├── public/
│   ├── data/             # Dữ liệu làm giàu từ vựng & chỉ mục gốc từ (JSON)
│   ├── kids/  mascot/    # Hình minh hoạ Bé học và linh vật
├── src-tauri/            # Ứng dụng desktop Tauri (Rust, icon, cấu hình)
├── supabase/             # Migration SQL và kiểm thử RLS
├── test/                 # Bộ kiểm thử Vitest
├── tools/                # Công cụ tạo dữ liệu enrichment, kiểm định dataset, đóng gói MSIX, ký khoá
├── docs/                 # Tài liệu kỹ thuật: backend, danh sách kiểm thử, nội dung Bé học & Store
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

Bộ kiểm thử bao gồm logic trò chơi, phiên học từ vựng, lịch ôn SRS, Trùm Cuối Tuần, feature flags và các luồng giao diện chính. Kiểm thử thủ công theo [docs/TEST-CHECKLIST.md](docs/TEST-CHECKLIST.md).

## Tài liệu

| Tài liệu | Nội dung |
|---|---|
| [docs/BACKEND.md](docs/BACKEND.md) | Thiết lập Supabase |
| [docs/TEST-CHECKLIST.md](docs/TEST-CHECKLIST.md) | Danh sách kiểm thử thủ công |
| [CHANGELOG.md](CHANGELOG.md) | Lịch sử phiên bản |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Hướng dẫn đóng góp |

## Đóng góp

Báo lỗi, báo sai nội dung và pull request đều được hoan nghênh. Đọc [CONTRIBUTING.md](CONTRIBUTING.md) trước khi bắt đầu.

## Bảo mật

Không commit khoá bí mật: `.env*`, `tools/license-private.jwk`, chứng chỉ `*.pfx` đều đã nằm trong `.gitignore`. Cách báo lỗ hổng xem [SECURITY.md](SECURITY.md).

## Giấy phép

Copyright © 2026 MTD Studio.

| Phần | Giấy phép |
|---|---|
| **Mã nguồn** | [PolyForm Noncommercial 1.0.0](LICENSE): được đọc, sửa, chạy và chia sẻ cho mục đích **phi thương mại**. Không được dùng để kiếm tiền. |
| **Nội dung và thương hiệu**: từ vựng, hình minh hoạ, linh vật, logo | [Bảo lưu mọi quyền](LICENSE-CONTENT.md): không được sao chép, trích xuất hay phát hành lại. |

Muốn dùng cho mục đích thương mại, hãy liên hệ MTD Studio.
