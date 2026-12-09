import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import { LocaleProvider } from "@/i18n/LocaleProvider";
import { DesktopTitleBar } from "@/components/layout/DesktopTitleBar";
import { PointerGlow } from "@/components/fx/PointerGlow";
import { JsonLd } from "@/components/seo/JsonLd";
import { PwaRegister } from "@/components/pwa/PwaRegister";
import { SITE_NAME, SITE_URL } from "@/config/site";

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

const DEFAULT_TITLE =
  "MasterVoca — Học Từ Vựng Tiếng Anh Cho Bé 0–10 Tuổi Qua 19 Trò Chơi";
const DEFAULT_DESCRIPTION =
  "Ứng dụng học từ vựng tiếng Anh cho bé 0–10 tuổi và mọi lứa tuổi qua 19 trò chơi phản xạ, flashcard micro-learning và phát âm chuẩn. Miễn phí trên Web & Microsoft Store.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: DEFAULT_TITLE,
    template: "%s | MasterVoca",
  },
  description: DEFAULT_DESCRIPTION,
  alternates: {
    canonical: "./",
  },
  openGraph: {
    type: "website",
    locale: "vi_VN",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [
      {
        url: "/og/default.png",
        width: 1200,
        height: 630,
        alt: DEFAULT_TITLE,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: ["/og/default.png"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: SITE_NAME,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
};

// Báo trình duyệt trang hỗ trợ cả sáng và tối (tránh tính năng "ép tối" của trình duyệt làm sai màu)
export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2f7" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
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
        <JsonLd />
      </head>
      <body className="min-h-full flex flex-col bg-bg text-ink">
        <PwaRegister />
        <LocaleProvider><DesktopTitleBar /><PointerGlow />{children}</LocaleProvider>
      </body>
    </html>
  );
}
