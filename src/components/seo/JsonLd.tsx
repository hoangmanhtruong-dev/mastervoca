import { MS_STORE_URL, SITE_NAME, SITE_URL } from '@/config/site';

export function buildRootJsonLd(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'EducationalApplication',
        '@id': `${SITE_URL}/#app`,
        name: SITE_NAME,
        url: `${SITE_URL}/`,
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'Windows 10, Windows 11, Web',
        inLanguage: ['vi', 'en'],
        description:
          'Ứng dụng học từ vựng tiếng Anh cho bé 0–10 tuổi và mọi lứa tuổi qua 19 trò chơi phản xạ, flashcard micro-learning và phát âm chuẩn.',
        image: `${SITE_URL}/og/default.png`,
        downloadUrl: MS_STORE_URL,
        installUrl: MS_STORE_URL,
        audience: {
          '@type': 'EducationalAudience',
          educationalRole: 'student',
          suggestedMinAge: 0,
          suggestedMaxAge: 10,
        },
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'VND',
          availability: 'https://schema.org/InStock',
          url: MS_STORE_URL,
        },
        publisher: {
          '@id': `${SITE_URL}/#organization`,
        },
      },
      {
        '@type': 'Organization',
        '@id': `${SITE_URL}/#organization`,
        name: 'MTD Studio',
        alternateName: SITE_NAME,
        url: `${SITE_URL}/`,
        logo: `${SITE_URL}/icons/icon-512.png`,
      },
    ],
  };
}

export interface JsonLdProps {
  data?: Record<string, unknown>;
}

export function JsonLd({ data }: JsonLdProps) {
  const payload = data ?? buildRootJsonLd();
  const serialized = JSON.stringify(payload).replace(/</g, '\\u003c');

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serialized }}
    />
  );
}
