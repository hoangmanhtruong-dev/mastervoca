import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BookOpen, Layers, Sparkles } from 'lucide-react';
import { JsonLd } from '@/components/seo/JsonLd';
import { SeoPageShell } from '@/components/seo/SeoPageShell';
import { SITE_NAME, SITE_URL, buildSiteUrl } from '@/config/site';
import { getAllTopicsSeo, type SeoTopic } from '@/lib/seo/catalog';
import type { LevelBand } from '@/types/vocab';

export const dynamic = 'force-static';

const PAGE_TITLE =
  'Từ vựng tiếng Anh cho bé 0–10 tuổi — 74 chủ đề có phát âm & ví dụ';
const PAGE_DESCRIPTION =
  'Tổng hợp 74 chủ đề từ vựng tiếng Anh cho bé 0–10 tuổi chia theo 2 cấp độ Mẫu giáo & Lớp 1–2 (Band 0–3.0) và Tiểu học Lớp 3–5 (Band 3.5–5.0). Có phiên âm IPA, phát âm chuẩn và 19 trò chơi luyện tập.';

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  alternates: {
    canonical: '/tu-vung/',
  },
  openGraph: {
    type: 'website',
    locale: 'vi_VN',
    siteName: SITE_NAME,
    url: buildSiteUrl('/tu-vung/'),
    title: `${PAGE_TITLE} | ${SITE_NAME}`,
    description: PAGE_DESCRIPTION,
    images: [
      {
        url: '/og/default.png',
        width: 1200,
        height: 630,
        alt: PAGE_TITLE,
      },
    ],
  },
};

interface BandSectionMeta {
  band: LevelBand;
  anchorId: string;
  badge: string;
  heading: string;
  subtitle: string;
}

const BAND_SECTIONS: readonly BandSectionMeta[] = [
  {
    band: '0-3.0',
    anchorId: 'band-0-30',
    badge: 'Band 0–3.0',
    heading: 'Mẫu giáo & Lớp 1–2',
    subtitle:
      'Từ vựng nền tảng gần gũi với đời sống hằng ngày của bé: gia đình, động vật, màu sắc, đồ ăn, trường học và các hoạt động quen thuộc.',
  },
  {
    band: '3.5-5.0',
    anchorId: 'band-35-50',
    badge: 'Band 3.5–5.0',
    heading: 'Tiểu học Lớp 3–5',
    subtitle:
      'Mở rộng vốn từ tiếng Anh tiểu học theo chủ điểm khoa học, thiên nhiên, du lịch, cảm xúc, công nghệ và giao tiếp tự tin hơn.',
  },
];

function buildHubJsonLd(topics: SeoTopic[]): Record<string, unknown> {
  const pageUrl = buildSiteUrl('/tu-vung/');

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${pageUrl}#webpage`,
        url: pageUrl,
        name: PAGE_TITLE,
        description: PAGE_DESCRIPTION,
        inLanguage: ['vi', 'en'],
        isPartOf: {
          '@id': `${SITE_URL}/#app`,
        },
        publisher: {
          '@id': `${SITE_URL}/#organization`,
        },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${pageUrl}#breadcrumb`,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Trang chủ',
            item: `${SITE_URL}/`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Từ vựng tiếng Anh 0–10 tuổi',
            item: pageUrl,
          },
        ],
      },
      {
        '@type': 'ItemList',
        '@id': `${pageUrl}#topics`,
        name: 'Danh sách chủ đề từ vựng tiếng Anh cho bé 0–10 tuổi',
        numberOfItems: topics.length,
        itemListElement: topics.map((topic, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: `${topic.titleVi} (${topic.title})`,
          url: buildSiteUrl(`/tu-vung/${topic.slug}/`),
        })),
      },
    ],
  };
}

export default function VocabHubPage() {
  const allTopics = getAllTopicsSeo();
  const totalWords = allTopics.reduce((sum, topic) => sum + topic.wordCount, 0);

  const topicsByBand = new Map<LevelBand, SeoTopic[]>([
    ['0-3.0', []],
    ['3.5-5.0', []],
  ]);

  for (const topic of allTopics) {
    const list = topicsByBand.get(topic.band);
    if (list) {
      list.push(topic);
    }
  }

  const jsonLd = buildHubJsonLd(allTopics);

  return (
    <SeoPageShell
      activeNav="vocab"
      breadcrumbs={[
        { label: 'Trang chủ', href: '/' },
        { label: 'Từ vựng tiếng Anh 0–10 tuổi' },
      ]}
    >
      <JsonLd data={jsonLd} />

      <section className="rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-8">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-brand/12 px-3 py-1 text-xs font-bold text-brand">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Lộ trình từ vựng chuẩn cho bé 0–10 tuổi</span>
        </div>

        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Từ vựng tiếng Anh theo chủ đề cho bé 0–10 tuổi
        </h1>

        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted sm:text-base">
          Khám phá trọn bộ {allTopics.length} chủ đề từ vựng tiếng Anh với hơn{' '}
          {totalWords.toLocaleString('vi-VN')} lượt từ có phiên âm IPA, nghĩa tiếng Việt,
          câu ví dụ song ngữ và nút nghe phát âm trực tiếp. Chọn cấp độ phù hợp để bé học
          theo từng chặng nhỏ mỗi ngày.
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-line bg-soft/60 px-4 py-3">
            <p className="text-xs font-medium text-muted">Tổng số chủ đề</p>
            <p className="mt-0.5 text-xl font-extrabold text-ink sm:text-2xl">
              {allTopics.length} chủ đề
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-soft/60 px-4 py-3">
            <p className="text-xs font-medium text-muted">Kho từ vựng</p>
            <p className="mt-0.5 text-xl font-extrabold text-ink sm:text-2xl">
              {totalWords.toLocaleString('vi-VN')} từ
            </p>
          </div>
          <div className="col-span-2 rounded-2xl border border-line bg-soft/60 px-4 py-3 sm:col-span-1">
            <p className="text-xs font-medium text-muted">Phân cấp độ</p>
            <p className="mt-0.5 text-xl font-extrabold text-ink sm:text-2xl">
              2 cấp độ (0–10 tuổi)
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          {BAND_SECTIONS.map((section) => {
            const count = topicsByBand.get(section.band)?.length ?? 0;
            return (
              <a
                key={section.band}
                href={`#${section.anchorId}`}
                className="inline-flex items-center gap-2 rounded-xl border border-line bg-bg px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:border-brand/50 hover:text-brand sm:text-sm"
              >
                <Layers className="h-4 w-4 text-brand" aria-hidden="true" />
                <span>
                  {section.badge} · {section.heading} ({count})
                </span>
              </a>
            );
          })}
        </div>
      </section>

      <div className="mt-10 space-y-12">
        {BAND_SECTIONS.map((section) => {
          const topics = topicsByBand.get(section.band) ?? [];
          const bandWordTotal = topics.reduce((sum, t) => sum + t.wordCount, 0);

          return (
            <section
              key={section.band}
              id={section.anchorId}
              aria-labelledby={`${section.anchorId}-title`}
              className="scroll-mt-24"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <span className="inline-flex items-center rounded-full bg-brand/12 px-3 py-1 text-xs font-bold text-brand">
                    {section.badge}
                  </span>
                  <h2
                    id={`${section.anchorId}-title`}
                    className="mt-2 text-xl font-extrabold tracking-tight text-ink sm:text-2xl"
                  >
                    {section.heading}
                  </h2>
                  <p className="mt-1 max-w-2xl text-sm text-muted">
                    {section.subtitle}
                  </p>
                </div>

                <p className="shrink-0 text-xs font-semibold text-muted sm:text-sm">
                  {topics.length} chủ đề · {bandWordTotal.toLocaleString('vi-VN')} từ
                </p>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {topics.map((topic) => (
                  <Link
                    key={topic.id}
                    href={`/tu-vung/${topic.slug}/`}
                    className="group flex flex-col justify-between rounded-2xl border border-line bg-surface p-4 transition-all hover:border-brand/50 hover:shadow-sm"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center rounded-lg bg-soft px-2.5 py-1 text-[11px] font-semibold text-muted">
                          {topic.chapterTitle}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-brand/10 px-2 py-0.5 text-xs font-bold text-brand">
                          <BookOpen className="h-3 w-3" aria-hidden="true" />
                          {topic.wordCount} từ
                        </span>
                      </div>

                      <h3 className="mt-3 text-base font-bold text-ink transition-colors group-hover:text-brand">
                        {topic.titleVi}
                      </h3>
                      <p className="text-xs font-semibold text-muted">{topic.title}</p>

                      {topic.description && (
                        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted">
                          {topic.description}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-line/70 pt-3 text-xs font-semibold text-brand">
                      <span>Xem danh sách từ & phát âm</span>
                      <ArrowRight
                        className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <section className="mt-12 rounded-3xl border border-brand/25 bg-brand/8 p-6 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-lg font-extrabold text-ink sm:text-xl">
              Học Flashcard & Chơi 19 Trò Chơi Phản Xạ Với Toàn Bộ 74 Chủ Đề
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              Mở ứng dụng MasterVoca miễn phí trên trình duyệt hoặc Microsoft Store để bé
              ôn tập ngắt quãng SRS, luyện nghe nói và chinh phục 19 mini-game tiếng Anh.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-brand px-5 py-3 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-90"
          >
            <span>Mở App học ngay</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </SeoPageShell>
  );
}
