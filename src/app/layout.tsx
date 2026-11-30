import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import { LocaleProvider } from "@/i18n/LocaleProvider";
import { DesktopTitleBar } from "@/components/DesktopTitleBar";
import { PointerGlow } from "@/components/fx/PointerGlow";

const beVietnam = Be_Vietnam_Pro({
  variable: "--font-be",
  weight: ["400", "500", "600", "700", "800"],
  subsets: ["latin", "vietnamese"],
  display: "swap",
});

// Áp theme trước khi paint để tránh nháy
const themeScript = `try{var q=new URLSearchParams(location.search).get('theme');var t=q||localStorage.getItem('study_voca_theme');if(t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;

// Mức hiệu ứng: lần mở đầu tiên trong ngày chạy đủ bộ (~1.5s), các lần sau rút gọn (~0.3s)
const motionScript = `try{var d=new Date().toDateString();var k='study_voca_motion_day';if(localStorage.getItem(k)!==d){localStorage.setItem(k,d);document.documentElement.dataset.motion='full'}else{document.documentElement.dataset.motion='short'}}catch(e){document.documentElement.dataset.motion='short'}`;

export const metadata: Metadata = {
  title: "MasterVoca - Học từ vựng tiếng Anh phản xạ",
  description: "Ứng dụng học từ vựng tiếng Anh từ cơ bản đến nâng cao bằng flashcard micro-learning và game gõ phím phản xạ.",
};

// Báo trình duyệt trang hỗ trợ cả sáng và tối (tránh tính năng "ép tối" của trình duyệt làm sai màu)
export const viewport: Viewport = {
  colorScheme: "light dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" suppressHydrationWarning className={`${beVietnam.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: motionScript }} />
      </head>
      <body className="min-h-full flex flex-col bg-bg text-ink"><LocaleProvider><DesktopTitleBar /><PointerGlow />{children}</LocaleProvider></body>
    </html>
  );
}
