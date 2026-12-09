import type { MetadataRoute } from 'next';
import { SITE_NAME } from '@/config/site';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE_NAME} — Học Từ Vựng Tiếng Anh Cho Bé 0–10 Tuổi`,
    short_name: SITE_NAME,
    description:
      'Ứng dụng học từ vựng tiếng Anh cho bé 0–10 tuổi và mọi lứa tuổi qua 19 trò chơi phản xạ, flashcard micro-learning và phát âm chuẩn.',
    start_url: '/?source=pwa',
    scope: '/',
    display: 'standalone',
    background_color: '#f2f2f7',
    theme_color: '#2b5cff',
    lang: 'vi',
    categories: ['education', 'kids', 'games'],
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
