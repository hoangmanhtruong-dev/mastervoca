import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Download,
  Gamepad2,
  GraduationCap,
  HelpCircle,
  Sparkles,
} from 'lucide-react';
import { JsonLd } from '@/components/seo/JsonLd';
import { SeoPageShell } from '@/components/seo/SeoPageShell';
import { SpeakWordButton } from '@/components/seo/SpeakWordButton';
import {
  CURRICULUM_HUBS,
  getCurriculumHubBySlug,
  getTopicsForCurriculumHub,
  type CurriculumHubMeta,
} from '@/config/curriculum';
import {
  MS_STORE_URL,
  SITE_NAME,
  SITE_URL,
  buildSiteUrl,
  buildStoreUrl,
} from '@/config/site';
import {
  getAllTopicsSeo,
  type SeoTopic,
  type SeoTopicWordSummary,
} from '@/lib/seo/catalog';

export const dynamic = 'force-static';
export const dynamicParams = false;

interface CurriculumDetailPageProps {
  params: Promise<{ slug: string }>;
}

interface SampleWordItem extends SeoTopicWordSummary {
  topicTitleVi: string;
  topicSlug: string;
}

function collectSampleWords(
  topics: readonly SeoTopic[],
  limit = 24,
): SampleWordItem[] {
  const result: SampleWordItem[] = [];
  const seenSlugs = new Set<string>();
  let wordIndex = 0;

  while (result.length < limit) {
    let addedInPass = false;
    for (const topic of topics) {
      if (result.length >= limit) break;
      const word = topic.words[wordIndex];
      if (!word) continue;
      addedInPass = true;
      if (seenSlugs.has(word.slug)) continue;
      seenSlugs.add(word.slug);
      result.push({
        ...word,
        topicTitleVi: topic.titleVi,
        topicSlug: topic.slug,
      });
    }
    if (!addedInPass) break;
    wordIndex += 1;
  }

  return result;
}

function buildCurriculumCourseJsonLd(
  hub: CurriculumHubMeta,
  topics: readonly SeoTopic[],
  totalWords: number,
): Record<string, unknown> {
  const pageUrl = buildSiteUrl(`/chuong-trinh/${hub.slug}/`);
  const overviewUrl = buildSiteUrl('/chuong-trinh/');

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Course',
        '@id': `${pageUrl}#course`,
        url: pageUrl,
        name: hub.seoTitle,
        description: hub.description,
        inLanguage: ['vi', 'en'],
        educationalLevel: hub.ageRange,
        teaches: `${hub.seoTitle} (${topics.length} chủ đề, ${totalWords} lượt từ vựng có phiên âm IPA & phát âm chuẩn)`,
        audience: {
          '@type': 'EducationalAudience',
          educationalRole: 'student',
          suggestedMinAge: hub.minAge,
          suggestedMaxAge: hub.maxAge,
        },
        provider: {
          '@id': `${SITE_URL}/#organization`,
        },
        offers: {
          '@type': 'Offer',
          category: 'Free',
          price: '0',
          priceCurrency: 'VND',
          availability: 'https://schema.org/InStock',
          url: MS_STORE_URL,
        },
        hasCourseInstance: {
          '@type': 'CourseInstance',
          courseMode: 'online',
          courseWorkload: 'PT15M',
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
            item: overviewUrl,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: hub.shortTitle,
            item: pageUrl,
          },
        ],
      },
      {
        '@type': 'FAQPage',
        '@id': `${pageUrl}#faq`,
        mainEntity: hub.faqs.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.a,
          },
        })),
      },
    ],
  };
}

export function generateStaticParams(): Array<{ slug: string }> {
  return CURRICULUM_HUBS.map((hub) => ({ slug: hub.slug }));
}

export async function generateMetadata({
  params,
}: CurriculumDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const hub = getCurriculumHubBySlug(slug);

  if (!hub) {
    return {
      title: 'Không tìm thấy chương trình học',
    };
  }

  const canonicalPath = `/chuong-trinh/${hub.slug}/`;

  return {
    title: hub.seoTitle,
    description: hub.description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: 'website',
      locale: 'vi_VN',
      siteName: SITE_NAME,
      url: buildSiteUrl(canonicalPath),
      title: `${hub.seoTitle} | ${SITE_NAME}`,
      description: hub.description,
      images: [
        {
          url: '/og/default.png',
          width: 1200,
          height: 630,
          alt: hub.seoTitle,
        },
      ],
    },
  };
}

export default async function CurriculumDetailPage({
  params,
}: CurriculumDetailPageProps) {
  const { slug } = await params;
  const hub = getCurriculumHubBySlug(slug);

  if (!hub) {
    notFound();
  }

  const allTopics = getAllTopicsSeo();
  const { topics, isFallback } = getTopicsForCurriculumHub(allTopics, hub);
  const totalWords = topics.reduce((sum, topic) => sum + topic.wordCount, 0);
  const sampleWords = collectSampleWords(topics, 24);
  const otherHubs = CURRICULUM_HUBS.filter((item) => item.slug !== hub.slug);
  const storeUrl = buildStoreUrl(`seo_curriculum_${hub.slug}`);
  const jsonLd = buildCurriculumCourseJsonLd(hub, topics, totalWords);

  const GroupIcon = hub.group === 'sgk' ? GraduationCap : Award;

  return (
    <SeoPageShell
      activeNav="curriculum"
      breadcrumbs={[
        { label: 'Trang chủ', href: '/' },
        { label: 'Chương trình học', href: '/chuong-trinh/' },
        { label: hub.shortTitle },
      ]}
    >
      <JsonLd data={jsonLd} />

      <section className="rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand/12 px-3 py-1 text-xs font-bold text-brand">
            <GroupIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{hub.badge}</span>
          </span>
          <span className="inline-flex items-center rounded-full bg-soft px-3 py-1 text-xs font-semibold text-muted">
            {hub.ageRange}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-soft px-3 py-1 text-xs font-semibold text-ink">
            <BookOpen className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
            <span>
              {topics.length} chủ đề · {totalWords.toLocaleString('vi-VN')} từ
            </span>
          </span>
        </div>

        <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
          {hub.seoTitle}
        </h1>

        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted sm:text-base">
          {hub.description}
        </p>

        <ul className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {hub.highlights.map((item) => (
            <li
              key={item}
              className="flex items-start gap-2 rounded-2xl border border-line bg-soft/50 p-3.5 text-xs leading-relaxed text-ink sm:text-sm"
            >
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-brand"
                aria-hidden="true"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-2xl bg-brand px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-opacity hover:opacity-90 sm:text-sm"
          >
            <Gamepad2 className="h-4 w-4" aria-hidden="true" />
            <span>Học Flashcard &amp; Chơi 19 Game miễn phí</span>
          </Link>
          <a
            href={storeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-2xl border border-line bg-bg px-4 py-2.5 text-xs font-semibold text-ink transition-colors hover:border-brand/50 hover:text-brand sm:text-sm"
          >
            <Download className="h-4 w-4 text-brand" aria-hidden="true" />
            <span>Tải trên Microsoft Store</span>
          </a>
        </div>
      </section>

      <section
        id="chu-de-tu-vung"
        aria-labelledby="chu-de-tu-vung-heading"
        className="mt-10 scroll-mt-24"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2
              id="chu-de-tu-vung-heading"
              className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl"
            >
              Danh sách {topics.length} chủ đề từ vựng {hub.shortTitle}
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-muted">
              {isFallback
                ? `Tuyển chọn toàn bộ chủ đề Band ${hub.band} phù hợp với độ tuổi ${hub.ageRange}. Bấm từng chủ đề để xem đầy đủ danh sách từ, phiên âm IPA và nghe phát âm.`
                : `Các chủ đề được tuyển chọn và gắn nhãn trực tiếp cho lộ trình ${hub.shortTitle}. Bấm từng chủ đề để học đầy đủ từ vựng, ví dụ song ngữ và phát âm chuẩn.`}
            </p>
          </div>
          <p className="shrink-0 text-xs font-semibold text-muted sm:text-sm">
            {topics.length} chủ đề · {totalWords.toLocaleString('vi-VN')} từ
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
                <span>Xem danh sách từ &amp; phát âm</span>
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {sampleWords.length > 0 && (
        <section
          id="tu-vung-tieu-bieu"
          aria-labelledby="tu-vung-tieu-bieu-heading"
          className="mt-10 scroll-mt-24"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2
                id="tu-vung-tieu-bieu-heading"
                className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl"
              >
                Từ vựng tiêu biểu trong chương trình {hub.shortTitle}
              </h2>
              <p className="mt-1 text-sm text-muted">
                Nghe thử phát âm chuẩn Anh-Mỹ hoặc bấm vào từng từ để mở trang từ điển chi
                tiết với mẹo nhớ và gia đình từ.
              </p>
            </div>
            <Link
              href="/tu-dien/"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-brand hover:underline sm:text-sm"
            >
              <span>Tra cứu toàn bộ từ điển</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sampleWords.map((word) => (
              <li
                key={word.slug}
                className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-brand/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {word.emoji && (
                        <span className="text-base leading-none" aria-hidden="true">
                          {word.emoji}
                        </span>
                      )}
                      <Link
                        href={`/tu-dien/${word.slug}/`}
                        className="truncate text-base font-extrabold text-ink hover:text-brand hover:underline"
                      >
                        {word.word}
                      </Link>
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-muted">{word.ipa}</p>
                    <p className="mt-1 text-sm font-bold text-ink">{word.vietnamese}</p>
                  </div>

                  <SpeakWordButton
                    word={word.word}
                    size="sm"
                    label="Nghe"
                    className="shrink-0"
                  />
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-line/70 pt-2.5 text-xs">
                  <Link
                    href={`/tu-vung/${word.topicSlug}/`}
                    className="truncate text-muted hover:text-ink hover:underline"
                  >
                    {word.topicTitleVi}
                  </Link>
                  <Link
                    href={`/tu-dien/${word.slug}/`}
                    className="inline-flex shrink-0 items-center gap-1 font-semibold text-brand hover:underline"
                  >
                    <span>Chi tiết</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-10 rounded-3xl border border-brand/25 bg-brand/8 p-6 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-brand">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Luyện tập tương tác miễn phí</span>
            </div>
            <h2 className="mt-1.5 text-lg font-extrabold text-ink sm:text-2xl">
              Cùng bé chinh phục trọn bộ {hub.shortTitle} trên {SITE_NAME}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              Học flashcard phát âm chuẩn, ôn tập ngắt quãng SRS và luyện phản xạ qua 19
              mini-game tiếng Anh trực tiếp trên trình duyệt hoặc ứng dụng Windows Microsoft
              Store.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-brand px-5 py-3 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-90"
            >
              <Gamepad2 className="h-4 w-4" aria-hidden="true" />
              <span>Mở App học ngay</span>
            </Link>
            <a
              href={storeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-4 py-3 text-sm font-bold text-ink transition-colors hover:border-brand/50 hover:text-brand"
            >
              <Download className="h-4 w-4 text-brand" aria-hidden="true" />
              <span>Tải Microsoft Store</span>
            </a>
          </div>
        </div>
      </section>

      <section aria-labelledby="faq-heading" className="mt-10">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-5 w-5 text-brand" aria-hidden="true" />
          <h2
            id="faq-heading"
            className="text-lg font-extrabold tracking-tight text-ink sm:text-xl"
          >
            Câu hỏi thường gặp cho phụ huynh về {hub.shortTitle}
          </h2>
        </div>

        <div className="mt-4 space-y-3">
          {hub.faqs.map((item) => (
            <div
              key={item.q}
              className="rounded-2xl border border-line bg-surface p-4 sm:p-5"
            >
              <h3 className="text-sm font-bold text-ink sm:text-base">{item.q}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted sm:text-sm">
                {item.a}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="other-programs-heading" className="mt-10">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2
              id="other-programs-heading"
              className="text-lg font-extrabold tracking-tight text-ink sm:text-xl"
            >
              Các chương trình học khác trên {SITE_NAME}
            </h2>
            <p className="mt-1 text-sm text-muted">
              Chuyển nhanh sang các lớp học SGK Tiểu học hoặc cấp độ Cambridge YLE khác.
            </p>
          </div>
          <Link
            href="/chuong-trinh/"
            className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-brand hover:underline sm:text-sm"
          >
            <span>Xem tất cả 8 chương trình</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {otherHubs.map((other) => (
            <Link
              key={other.slug}
              href={`/chuong-trinh/${other.slug}/`}
              className="group flex items-center justify-between gap-2 rounded-2xl border border-line bg-surface px-4 py-3.5 transition-colors hover:border-brand/50"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-brand">{other.badge}</p>
                <p className="truncate text-sm font-bold text-ink group-hover:text-brand">
                  {other.shortTitle}
                </p>
                <p className="truncate text-xs text-muted">{other.ageRange}</p>
              </div>
              <ArrowRight
                className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand"
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>
      </section>
    </SeoPageShell>
  );
}
