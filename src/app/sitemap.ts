import type { MetadataRoute } from 'next';
import { CURRICULUM_HUBS } from '@/config/curriculum';
import { SITE_URL } from '@/config/site';
import {
  getAllGamesSeo,
  getAllTopicsSeo,
  getAllWordsSeo,
} from '@/lib/seo/catalog';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  const topics = getAllTopicsSeo();
  const games = getAllGamesSeo();
  const words = getAllWordsSeo();

  return [
    {
      url: `${SITE_URL}/`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${SITE_URL}/tu-vung/`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/chuong-trinh/`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/tro-choi/`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/tu-dien/`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    ...CURRICULUM_HUBS.map((h) => ({
      url: `${SITE_URL}/chuong-trinh/${h.slug}/`,
      lastModified,
      changeFrequency: 'monthly' as const,
      priority: 0.88,
    })),
    ...topics.map((t) => ({
      url: `${SITE_URL}/tu-vung/${t.slug}/`,
      lastModified,
      changeFrequency: 'monthly' as const,
      priority: 0.85,
    })),
    ...games.map((g) => ({
      url: `${SITE_URL}/tro-choi/${g.slug}/`,
      lastModified,
      changeFrequency: 'monthly' as const,
      priority: 0.85,
    })),
    ...words.map((w) => ({
      url: `${SITE_URL}/tu-dien/${w.slug}/`,
      lastModified,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
    {
      url: `${SITE_URL}/privacy/`,
      lastModified,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${SITE_URL}/terms/`,
      lastModified,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ];
}
