# 🎯 WordShooter - Học & Bắn Chữ Từ Vựng Phản Xạ 0 - 8.0

<div align="center">

![WordShooter Banner](public/next.svg)

**Nền tảng học từ vựng tiếng Anh game hóa (Gamified Vocabulary Learning) kết hợp Flashcard Micro-learning và Đấu trường Bắn chữ phản xạ tốc độ cao.**

[![Next.js](https://img.shields.io/badge/Next.js-16.4-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38bdf8?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com/)
[![Web Audio API](https://img.shields.io/badge/Web_Audio-Synthesizer-purple?style=for-the-badge)](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)
[![Local First](https://img.shields.io/badge/Storage-Local--First-emerald?style=for-the-badge)](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage)

</div>

---

## 🌟 Giới Thiệu Tổng Quan

**WordShooter** được phát triển nhằm giải quyết sự nhàm chán khi học từ vựng truyền thống. Ứng dụng áp dụng quy trình 2 bước độc phá:
1. **Học trước (Pre-study Flashcard):** Nắm vững mặt chữ, phiên âm chuẩn quốc tế IPA, phát âm bản xứ, nghĩa tiếng Việt, câu ví dụ ngữ cảnh và cụm từ ghi điểm (Collocations).
2. **Ôn tập phản xạ (Arcade Typing Launcher):** Bước vào đấu trường bắn chữ – nhìn nghĩa tiếng Việt và gõ phím để bệ pháo phóng đạn chữ cái găm thẳng vào các ô trống ghép thành từ chuẩn!

---

## ✨ Các Tính Năng Nổi Bật

### 1. Phân Tầng 4 Cấp Độ Toàn Diện (0 - 8.0+)
- **Band 0 - 3.0 (Khởi đầu / A1-A2):** Từ vựng nền tảng về sinh hoạt gia đình, thói quen đời sống, đồ ăn & dinh dưỡng.
- **Band 3.5 - 5.0 (Trung cấp / B1):** Du lịch & giao thông, giảng đường & công sở, rèn luyện thể chất & tinh thần.
- **Band 5.5 - 6.5 (Bứt phá học thuật / B2):** Môi trường & khí hậu, công nghệ số & AI, luật pháp & công lý.
- **Band 7.0 - 8.0+ (Chuyên sâu / C1-C2):** Thuật ngữ học thuật AWL, kinh tế vĩ mô & địa chính trị, khoa học nhận thức & triết học.

### 2. Đấu Trường Bắn Chữ Arcade (Typing Launcher)
- **Nòng pháo xoay góc động (Dynamic Aiming Turret):** Tự động tính góc lượng giác và xoay chuyển hướng mượt mà ngắm thẳng vào ô chữ tiếp theo cần bắn.
- **Hiệu ứng đồ họa Cyber/Neon:**
  - Vệt đuôi đạn ánh sáng laser (*Laser Light Trail*).
  - Sóng xung kích (*Shockwave Ring*) lan tỏa khi chạm ô mục tiêu.
  - Hạt tia lửa neon đa sắc (*Particle Burst*) nổ tung theo quán tính.
  - Ô chữ nảy bật lò xo (*Spring Bounce*) và bung tỏa ánh sáng bloom.
- **Thuật toán xử lý gõ phím siêu tốc (Zero-Latency Engine):**
  - Đồng bộ trạng thái tức thời 0ms (`useRef`), **không có độ trễ**.
  - Đã được kiểm thử thực tế ở tốc độ **20ms - 30ms/ký tự** (150+ WPM) với tỷ lệ bắt phím chuẩn xác 100%.
  - Tách biệt đồ họa sang **Canvas 2D Overlay (120 FPS)**, không gây giật lag hay re-render React.
- **Âm thanh leo thang cao độ (Musical Scale):** Gõ đúng liên tục phát ra chuỗi âm thanh Do - Re - Mi - Fa - Sol - La - Si - Do cao cực kỳ đã tai.
- **Chế độ FEVER:** Đạt chuỗi Combo $\ge 5$ kích hoạt viền năng lượng rực lửa và giai điệu ăn mừng.

### 3. Tùy Chỉnh Tốc Độ Chuyển Từ Linh Hoạt
Hỗ trợ 3 mức tốc độ phù hợp cho từng mục tiêu luyện tập:
- ⚡ **0.5s (Siêu tốc):** Bắn xong nhảy sang từ mới chớp nhoáng cho người luyện phản xạ gõ nhanh.
- 🔥 **2s (Tiêu chuẩn):** Đủ thời gian nghe máy đọc phát âm và nhìn lại mặt chữ.
- 🎯 **4s (Thư thái):** Thong thả nghe phiên âm, ngẫm nghĩ câu ví dụ và cụm collocation.
- Có **thanh tiến trình đếm ngược trực quan** và phím tắt **Enter / Space** để bỏ qua thời gian chờ bất cứ lúc nào.

### 4. Tự Nạp Thêm Từ Vựng Tùy Chỉnh (Custom Vocab Importer)
- Nút **"Nạp từ mới"** trực tiếp trên thanh điều hướng.
- Cho phép người dùng dán danh sách từ từ Excel, CSV hoặc ghi chú theo format đơn giản:
  ```text
  resilient, kiên cường
  scrutinize, xem xét kỹ lưỡng
  sustainable, bền vững, /səˈsteɪ.nə.bəl/, Sustainable development is vital., Phát triển bền vững là điều thiết yếu.
  ```
- Tự động nạp vào chủ đề mới và lưu trữ vào LocalStorage để học và bắn chữ ngay lập tức.

### 5. Sổ Tay Từ Khó (Mistake Notebook)
- Tự động ghi nhận tất cả những từ người dùng từng gõ sai trong lúc bắn chữ.
- Chế độ **"Bắn Ôn Luyện Toàn Bộ Từ Khó"** giúp khắc phục triệt để lỗi chính tả và phản xạ từ vựng.
- Nút "Đã thuộc" để loại bỏ từ đã làm chủ.

### 6. Quản Lý Tiến Độ Local-first & Sao Lưu
- Không cần đăng ký tài khoản rườm rà.
- Theo dõi **Daily Streak 🔥**, Điểm kinh nghiệm (**XP**), Cấp độ danh hiệu (*Tân binh $\rightarrow$ Huyền thoại*).
- Tính năng **Sao lưu / Khôi phục** dữ liệu qua chuỗi JSON hoặc tải file `.json`.

---

## 🏗️ Kiến Trúc Công Nghệ

```mermaid
flowchart TD
    subgraph Frontend ["Giao Diện & Trải Nghiệm (Next.js App Router)"]
        Navbar[Navbar: Band, Streak, XP, Nạp từ mới, Sổ từ khó]
        BandSelect[Band Selector: 0-3.0 / 3.5-5.0 / 5.5-6.5 / 7.0-8.0+]
        Flashcard[Pre-study Flashcard: IPA, Audio, Meaning, Example]
        ArcadeHUD[Arcade HUD: Speed Selector 0.5s/2s/4s, Combo, Aiming Turret]
        KeyboardUI[Smart Neon RGB Keyboard: Desktop & Mobile]
    end

    subgraph CoreEngines ["Hệ Thống Xử Lý & Hiệu Ứng Cao Cấp"]
        ZeroLatencyEngine["Zero-Latency Input Engine (Synchronous Refs 0ms)"]
        CanvasEngine["Canvas 2D Overlay (120 FPS Physics: Projectiles, Sparks, Shockwaves)"]
        AudioSynth["Web Audio API Synth (Musical Scale Hit + Procedural SFX)"]
        SpeechTTS["Web Speech API (Native US/UK Voice Pronunciation)"]
    end

    subgraph Storage ["Lưu Trữ Cục Bộ (Local-First)"]
        LocalData[(LocalStorage: Stats, Streak, XP, Từ khó, Custom Topics)]
        BuiltinDB[(Built-in Vocabulary Database: 75+ Từ chuẩn 4 Bands)]
    end

    Navbar --> Flashcard
    Navbar --> ArcadeHUD
    ArcadeHUD --> ZeroLatencyEngine
    ZeroLatencyEngine --> CanvasEngine
    ZeroLatencyEngine --> AudioSynth
    ZeroLatencyEngine --> LocalData
    BuiltinDB --> Flashcard
```

---

## 📂 Cấu Trúc Thư Mục

```text
Study-Voca/
├── src/
│   ├── app/
│   │   ├── globals.css           # Cấu hình Tailwind v4, keyframe animations & neon bloom
│   │   ├── layout.tsx            # Metadata SEO, font Geist, theme cấu hình
│   │   └── page.tsx              # Component điều phối chính, quản lý Topic & chế độ học
│   ├── components/
│   │   ├── BandSelector.tsx      # Bộ chọn 4 cấp độ Band
│   │   ├── CustomVocabModal.tsx  # Modal nạp thêm từ vựng từ Excel/CSV/ghi chú
│   │   ├── DataBackupModal.tsx   # Modal sao lưu & khôi phục dữ liệu JSON
│   │   ├── Navbar.tsx            # Thanh điều hướng: XP, Streak, Tắt/Bật âm, Sổ từ khó
│   │   ├── PreStudyModal.tsx     # Thẻ Flashcard học trước chuẩn IPA & Audio
│   │   ├── ReviewNotebookModal.tsx # Sổ tay từ khó cần ôn luyện lại
│   │   ├── TopicList.tsx         # Danh sách chủ đề bài học theo Band
│   │   ├── TypingLauncherArena.tsx # Đấu trường bắn chữ (Nòng pháo, Canvas 120 FPS)
│   │   └── VictoryModal.tsx      # Màn hình tổng kết vòng chơi ăn mừng Confetti
│   ├── data/
│   │   └── vocabData.ts          # Bộ từ vựng cốt lõi 0 - 8.0 chuẩn hóa
│   ├── services/
│   │   ├── soundService.ts       # Web Audio API Synth & Web Speech API TTS
│   │   └── storageService.ts     # Quản lý LocalStorage, XP, Streak, Sổ từ khó
│   └── types/
│       └── vocab.ts              # Định nghĩa TypeScript data models
├── public/                       # Tài nguyên hình ảnh, logo, favicon
├── package.json
├── tsconfig.json
└── README.md
```

---

## 🚀 Hướng Dẫn Cài Đặt & Khởi Chạy

### Yêu cầu hệ thống:
- **Node.js**: Phiên bản 18.0 trở lên (khuyên dùng Node 20+ hoặc Node 22+).
- **Trình quản lý gói**: `npm`, `yarn`, `pnpm` hoặc `bun`.

### Các bước cài đặt:

1. **Clone mã nguồn hoặc mở thư mục dự án:**
   ```bash
   cd Study-Voca
   ```

2. **Cài đặt các gói phụ thuộc:**
   ```bash
   npm install
   ```

3. **Khởi chạy môi trường phát triển (Development Mode):**
   ```bash
   npm run dev
   ```
   Mở trình duyệt và truy cập: **`http://localhost:3000`**

4. **Đóng gói phiên bản Production Web:**
   ```bash
   npm run build
   npm run start
   ```

### 🖥️ Đóng Gói Ứng Dụng Windows Desktop & Microsoft Store (Tauri 2.0 Offline):

Dự án đã được cấu hình sẵn sàng bộ khung **Tauri 2.0** trong thư mục `src-tauri/` với icon chuẩn Microsoft Store:

1. **Biên dịch bản tĩnh Offline (`out/`):**
   ```bash
   npm run build
   ```
2. **Khởi chạy ứng dụng Desktop thử nghiệm:**
   ```bash
   npm run desktop:dev
   ```
3. **Đóng gói file cài đặt Windows (.exe & .msix):**
   ```bash
   npm run desktop:build
   ```
   *(Hoặc chạy file script tự động: `.\build-windows-app.ps1`)*

Sau khi hoàn tất, file cài đặt sẽ được tạo tại:
- Bộ cài đặt `.exe`: `src-tauri/target/release/bundle/nsis/*.exe`
- Gói nộp Microsoft Store `.msix`: `src-tauri/target/release/bundle/msix/*.msix`

---

## 🎮 Hướng Dẫn Điều Khiển & Phím Tắt

| Thao tác | Phím tắt / Hành động | Mô tả |
| :--- | :--- | :--- |
| **Bắn chữ** | `A - Z` (Phím vật lý hoặc bàn phím ảo) | Gõ ký tự tương ứng để nòng pháo khai hỏa găm vào ô. |
| **Bỏ qua chờ chuyển từ** | `Enter` / `Phím cách (Space)` / `Mũi tên phải` | Bỏ qua thời gian đếm ngược và sang ngay từ tiếp theo. |
| **Nghe phát âm** | Click nút Loa (`Volume`) | Nghe giọng đọc bản xứ chuẩn Anh/Mỹ. |
| **Gợi ý ký tự** | Click nút `Gợi ý chữ cái` | Xem gợi ý nghĩa và phím tiếp theo sẽ thở sáng màu vàng. |
| **Ẩn/Hiện bàn phím ảo** | Click nút `Bàn phím` trên HUD | Tối ưu góc nhìn rộng thoáng trên máy tính PC. |

---

## 📄 Bản Quyền & Đóng Góp

Dự án được xây dựng với mục tiêu phi thương mại phục vụ cộng đồng người học tiếng Anh và luyện thi tiếng Anh. Mọi đóng góp ý kiến hoặc đề xuất tính năng mới đều được hoan nghênh!

*Made with ❤️ for English Learners from Band 0 to 8.0.*
