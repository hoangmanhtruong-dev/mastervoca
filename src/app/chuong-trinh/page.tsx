import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  BookOpen,
  Download,
  GraduationCap,
  Sparkles,
} from 'lucide-react';
import { JsonLd } from '@/components/seo/JsonLd';
import { SeoPageShell } from '@/components/seo/SeoPageShell';
import {
  CURRICULUM_HUBS,
  getTopicsForCurriculumHub,
  type CurriculumHubMeta,
} from '@/config/curriculum';
import {
  SITE_NAME,
  SITE_URL,
  buildSiteUrl,
  buildStoreUrl,
} from '@/config/site';
import { getAllTopicsSeo } from '@/lib/seo/catalog';

export const dynamic = 'force-static';

const PAGE_TITLE =
  'Chương trình học từ vựng Tiếng Anh Lớp 1–5 (SGK) & Cambridge YLE';
const PAGE_DESCRIPTION =
  'Chọn lộ trình từ vựng tiếng Anh tiểu học theo sách giáo khoa Global Success & Smart Start (Lớp 1, 2, 3, 4, 5) hoặc luyện thi chứng chỉ Cambridge Pre-A1 Starters, A1 Movers, A2 Flyers có phát âm chuẩn và 19 trò chơi phản xạ.';

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  alternates: {
    canonical: '/chuong-trinh/',
  },
  openGraph: {
    type: 'website',
    locale: 'vi_VN',
    siteName: SITE_NAME,
    url: buildSiteUrl('/chuong-trinh/'),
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

function buildCurriculumIndexJsonLd(
  hubs: readonly CurriculumHubMeta[],
): Record<string, unknown> {
  const pageUrl = buildSiteUrl('/chuong-trinh/');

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
            name: 'Chương trình học',
            item: pageUrl,
          },
        ],
      },
      {
        '@type': 'ItemList',
        '@id': `${pageUrl}#programs`,
        name: 'Danh sách 8 lộ trình từ vựng Tiếng Anh Lớp 1–5 & Cambridge YLE',
        numberOfItems: hubs.length,
        itemListElement: hubs.map((hub, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: hub.seoTitle,
          url: buildSiteUrl(`/chuong-trinh/${hub.slug}/`),
        })),
      },
    ],
  };
}

export default function CurriculumOverviewPage() {
  const allTopics = getAllTopicsSeo();
  const totalWords = allTopics.reduce((sum, topic) => sum + topic.wordCount, 0);

  const sgkHubs = CURRICULUM_HUBS.filter((hub) => hub.group === 'sgk');
  const cambridgeHubs = CURRICULUM_HUBS.filter(
    (hub) => hub.group === 'cambridge',
  );

  const statsBySlug = new Map(
    CURRICULUM_HUBS.map((hub) => {
      const { topics } = getTopicsForCurriculumHub(allTopics, hub);
      const wordCount = topics.reduce((sum, t) => sum + t.wordCount, 0);
      return [hub.slug, { topicCount: topics.length, wordCount }] as const;
    }),
  );

  const jsonLd = buildCurriculumIndexJsonLd(CURRICULUM_HUBS);
  const storeUrl = buildStoreUrl('seo_curriculum_hub');

  return (
    <SeoPageShell
      activeNav="curriculum"
      breadcrumbs={[
        { label: 'Trang chủ', href: '/' },
        { label: 'Chương trình học' },
      ]}
    >
      <JsonLd data={jsonLd} />

      <section className="rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-8">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-brand/12 px-3 py-1 text-xs font-bold text-brand">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>8 lộ trình chuẩn SGK Tiểu học &amp; Cambridge YLE</span>
        </div>

        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Chương trình từ vựng Tiếng Anh Lớp 1–5 &amp; Cambridge Starters · Movers ·
          Flyers
        </h1>

        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted sm:text-base">
          Chọn đúng lớp học hoặc cấp độ chứng chỉ quốc tế để bé ôn tập từ vựng có hệ
          thống. Toàn bộ kho {allTopics.length} chủ đề với hơn{' '}
          {totalWords.toLocaleString('vi-VN')} lượt từ trên {SITE_NAME} đều đi kèm phiên
          âm IPA, phát âm chuẩn Anh-Mỹ, ví dụ song ngữ và 19 trò chơi phản xạ.
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-line bg-soft/60 px-4 py-3">
            <p className="text-xs font-medium text-muted">Lộ trình SGK Tiểu học</p>
            <p className="mt-0.5 text-xl font-extrabold text-ink sm:text-2xl">
              {sgkHubs.length} lớp (Lớp 1–5)
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-soft/60 px-4 py-3">
            <p className="text-xs font-medium text-muted">Chứng chỉ Cambridge YLE</p>
            <p className="mt-0.5 text-xl font-extrabold text-ink sm:text-2xl">
              {cambridgeHubs.length} cấp độ
            </p>
          </div>
          <div className="col-span-2 rounded-2xl border border-line bg-soft/60 px-4 py-3 sm:col-span-1">
            <p className="text-xs font-medium text-muted">Kho từ vựng sẵn có</p>
            <p className="mt-0.5 text-xl font-extrabold text-ink sm:text-2xl">
              {allTopics.length} chủ đề · {totalWords.toLocaleString('vi-VN')} từ
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <a
            href="#sgk-tieu-hoc"
            className="inline-flex items-center gap-2 rounded-xl border border-line bg-bg px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:border-brand/50 hover:text-brand sm:text-sm"
          >
            <GraduationCap className="h-4 w-4 text-brand" aria-hidden="true" />
            <span>SGK Tiếng Anh Lớp 1–5 ({sgkHubs.length})</span>
          </a>
          <a
            href="#cambridge-yle"
            className="inline-flex items-center gap-2 rounded-xl border border-line bg-bg px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:border-brand/50 hover:text-brand sm:text-sm"
          >
            <Award className="h-4 w-4 text-brand" aria-hidden="true" />
            <span>Cambridge Starters · Movers · Flyers ({cambridgeHubs.length})</span>
          </a>
        </div>
      </section>

      <div className="mt-10 space-y-12">
        <section
          id="sgk-tieu-hoc"
          aria-labelledby="sgk-tieu-hoc-title"
          className="scroll-mt-24"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand/12 px-3 py-1 text-xs font-bold text-brand">
                <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sách Giáo Khoa GDPT Mới</span>
              </span>
              <h2
                id="sgk-tieu-hoc-title"
                className="mt-2 text-xl font-extrabold tracking-tight text-ink sm:text-2xl"
              >
                Từ vựng Tiếng Anh Tiểu học Lớp 1–5 (Global Success &amp; Smart Start)
              </h2>
              <p className="mt-1 max-w-2xl text-sm text-muted">
                Hệ thống chủ đề từ vựng bám sát chương trình học trên lớp cho học sinh từ
                lớp 1 đến lớp 5, hỗ trợ ôn bài hằng ngày và chuẩn bị kiểm tra học kỳ.
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sgkHubs.map((hub) => {
              const stats = statsBySlug.get(hub.slug);
              return (
                <Link
                  key={hub.slug}
                  href={`/chuong-trinh/${hub.slug}/`}
                  className="group flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 transition-all hover:border-brand/50 hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center rounded-lg bg-brand/10 px-2.5 py-1 text-xs font-bold text-brand">
                        {hub.badge}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-soft px-2 py-0.5 text-xs font-semibold text-muted">
                        <BookOpen className="h-3 w-3" aria-hidden="true" />
                        {stats?.topicCount ?? 0} chủ đề
                      </span>
                    </div>

                    <h3 className="mt-3 text-base font-extrabold text-ink transition-colors group-hover:text-brand">
                      {hub.seoTitle}
                    </h3>
                    <p className="mt-1 text-xs font-semibold text-muted">
                      {hub.ageRange} · Band {hub.band}
                    </p>
                    <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-muted">
                      {hub.description}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-line/70 pt-3 text-xs font-semibold text-brand">
                    <span>
                      Xem lộ trình ({(stats?.wordCount ?? 0).toLocaleString('vi-VN')} từ)
                    </span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        <section
          id="cambridge-yle"
          aria-labelledby="cambridge-yle-title"
          className="scroll-mt-24"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand/12 px-3 py-1 text-xs font-bold text-brand">
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cambridge English Qualifications</span>
              </span>
              <h2
                id="cambridge-yle-title"
                className="mt-2 text-xl font-extrabold tracking-tight text-ink sm:text-2xl"
              >
                Từ vựng luyện thi Cambridge YLE (Starters · Movers · Flyers)
              </h2>
              <p className="mt-1 max-w-2xl text-sm text-muted">
                Lộ trình chuẩn khung tham chiếu châu Âu CEFR (Pre-A1, A1, A2) giúp bé xây
                nền tảng từ vựng vững chắc và tự tin chinh phục 15 khiên Cambridge.
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cambridgeHubs.map((hub) => {
              const stats = statsBySlug.get(hub.slug);
              return (
                <Link
                  key={hub.slug}
                  href={`/chuong-trinh/${hub.slug}/`}
                  className="group flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 transition-all hover:border-brand/50 hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center rounded-lg bg-brand/10 px-2.5 py-1 text-xs font-bold text-brand">
                        {hub.badge}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-soft px-2 py-0.5 text-xs font-semibold text-muted">
                        <BookOpen className="h-3 w-3" aria-hidden="true" />
                        {stats?.topicCount ?? 0} chủ đề
                      </span>
                    </div>

                    <h3 className="mt-3 text-base font-extrabold text-ink transition-colors group-hover:text-brand">
                      {hub.seoTitle}
                    </h3>
                    <p className="mt-1 text-xs font-semibold text-muted">
                      {hub.ageRange} · Band {hub.band}
                    </p>
                    <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-muted">
                      {hub.description}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-line/70 pt-3 text-xs font-semibold text-brand">
                    <span>
                      Xem lộ trình ({(stats?.wordCount ?? 0).toLocaleString('vi-VN')} từ)
                    </span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </div>

      <section className="mt-12 rounded-3xl border border-brand/25 bg-brand/8 p-6 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-lg font-extrabold text-ink sm:text-xl">
              Học trọn bộ từ vựng SGK Lớp 1–5 &amp; Cambridge YLE miễn phí trên {SITE_NAME}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              Mở ứng dụng trực tiếp trên trình duyệt hoặc cài đặt bản Windows từ Microsoft
              Store để bé học flashcard phát âm chuẩn, ôn SRS thông minh và chơi 19 trò
              chơi phản xạ.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-brand px-5 py-3 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-90"
            >
              <span>Mở App học ngay</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <a
              href={storeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-4 py-3 text-sm font-bold text-ink transition-colors hover:border-brand/50 hover:text-brand"
            >
              <Download className="h-4 w-4 text-brand" aria-hidden="true" />
              <span>Microsoft Store</span>
            </a>
          </div>
        </div>
      </section>
    </SeoPageShell>
  );
}
