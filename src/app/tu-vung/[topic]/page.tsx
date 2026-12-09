import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowRight,
  BookOpen,
  Gamepad2,
  HelpCircle,
  Layers,
  Sparkles,
} from 'lucide-react';
import { JsonLd } from '@/components/seo/JsonLd';
import { SeoPageShell } from '@/components/seo/SeoPageShell';
import { SpeakWordButton } from '@/components/seo/SpeakWordButton';
import { SITE_NAME, SITE_URL, buildSiteUrl } from '@/config/site';
import {
  getAllTopicsSeo,
  getTopicSeoBySlug,
  type SeoTopic,
} from '@/lib/seo/catalog';
import type { LevelBand, VocabWord } from '@/types/vocab';

export const dynamic = 'force-static';
export const dynamicParams = false;

interface TopicPageProps {
  params: Promise<{ topic: string }>;
}

const BAND_AUDIENCE: Record<
  LevelBand,
  { label: string; ageRange: string; minAge: number; maxAge: number }
> = {
  '0-3.0': {
    label: 'Band 0–3.0 · Mẫu giáo & Lớp 1–2',
    ageRange: '3–7 tuổi (Mẫu giáo & Lớp 1–2)',
    minAge: 3,
    maxAge: 7,
  },
  '3.5-5.0': {
    label: 'Band 3.5–5.0 · Tiểu học Lớp 3–5',
    ageRange: '8–10 tuổi (Tiểu học Lớp 3–5)',
    minAge: 8,
    maxAge: 10,
  },
};

const POS_LABELS_VI: Record<VocabWord['partOfSpeech'], string> = {
  noun: 'Danh từ',
  verb: 'Động từ',
  adjective: 'Tính từ',
  adverb: 'Trạng từ',
  phrase: 'Cụm từ',
};

interface TopicFaqItem {
  question: string;
  answer: string;
}

function buildTopicFaqs(topic: SeoTopic): TopicFaqItem[] {
  const audience = BAND_AUDIENCE[topic.band];
  const sampleWords = topic.words
    .slice(0, 5)
    .map((w) => `${w.word} (${w.vietnamese})`)
    .join(', ');

  return [
    {
      question: `Chủ đề từ vựng tiếng Anh ${topic.titleVi} (${topic.title}) gồm những từ nào?`,
      answer: `Chủ đề ${topic.titleVi} có ${topic.wordCount} từ vựng trọng tâm thuộc chặng ${topic.chapterTitle}, nổi bật như ${sampleWords}. Mỗi từ đều đi kèm phiên âm IPA, nghĩa tiếng Việt, câu ví dụ song ngữ và nút nghe phát âm trực tiếp.`,
    },
    {
      question: `Chủ đề ${topic.titleVi} phù hợp với bé mấy tuổi và nên học thế nào?`,
      answer: `Bộ từ vựng này thuộc nhóm ${audience.label}, phù hợp nhất cho bé khoảng ${audience.ageRange}. Phụ huynh nên cho bé nghe và nhắc lại 5–7 từ mỗi ngày, kết hợp xem ví dụ ngắn và ôn tập lại bằng flashcard để bé nhớ lâu mà không bị quá tải.`,
    },
    {
      question: `Làm sao giúp bé luyện phát âm và ghi nhớ nhanh các từ chủ đề ${topic.titleVi}?`,
      answer: `Bé có thể bấm trực tiếp nút "Nghe phát âm" bên cạnh từng từ trên trang này để tập đọc theo giọng Anh-Mỹ, sau đó mở ứng dụng MasterVoca để học flashcard và chơi 19 trò chơi phản xạ ghép nghĩa, nghe chọn hình và đánh vần với chính chủ đề ${topic.titleVi}.`,
    },
  ];
}

function buildTopicJsonLd(
  topic: SeoTopic,
  faqs: TopicFaqItem[],
): Record<string, unknown> {
  const pageUrl = buildSiteUrl(`/tu-vung/${topic.slug}/`);
  const hubUrl = buildSiteUrl('/tu-vung/');
  const audience = BAND_AUDIENCE[topic.band];

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'LearningResource',
        '@id': `${pageUrl}#resource`,
        url: pageUrl,
        name: `Từ vựng tiếng Anh chủ đề ${topic.titleVi} (${topic.title}) — ${topic.wordCount} từ có phát âm`,
        description:
          topic.description ||
          `Danh sách ${topic.wordCount} từ vựng tiếng Anh chủ đề ${topic.titleVi} (${topic.title}) có phiên âm IPA, nghĩa tiếng Việt, ví dụ và phát âm chuẩn cho bé.`,
        inLanguage: ['vi', 'en'],
        learningResourceType: 'Vocabulary list',
        educationalLevel: audience.label,
        teaches: `Từ vựng tiếng Anh chủ đề ${topic.titleVi} (${topic.title})`,
        audience: {
          '@type': 'EducationalAudience',
          educationalRole: 'student',
          suggestedMinAge: audience.minAge,
          suggestedMaxAge: audience.maxAge,
        },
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
            item: hubUrl,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: topic.titleVi,
            item: pageUrl,
          },
        ],
      },
      {
        '@type': 'ItemList',
        '@id': `${pageUrl}#wordlist`,
        name: `Danh sách ${topic.wordCount} từ vựng chủ đề ${topic.titleVi}`,
        numberOfItems: topic.wordCount,
        itemListElement: topic.words.map((word, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: `${word.word} — ${word.vietnamese}`,
          url: buildSiteUrl(`/tu-dien/${word.slug}/`),
        })),
      },
      {
        '@type': 'FAQPage',
        '@id': `${pageUrl}#faq`,
        mainEntity: faqs.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      },
    ],
  };
}

function getSiblingTopics(topic: SeoTopic): SeoTopic[] {
  const sameBand = getAllTopicsSeo().filter(
    (candidate) => candidate.band === topic.band && candidate.slug !== topic.slug,
  );
  const sameChapter = sameBand.filter(
    (candidate) => candidate.chapterId === topic.chapterId,
  );
  const otherChapters = sameBand.filter(
    (candidate) => candidate.chapterId !== topic.chapterId,
  );
  return [...sameChapter, ...otherChapters].slice(0, 9);
}

export function generateStaticParams(): Array<{ topic: string }> {
  return getAllTopicsSeo().map((t) => ({ topic: t.slug }));
}

export async function generateMetadata({
  params,
}: TopicPageProps): Promise<Metadata> {
  const { topic: slug } = await params;
  const topic = getTopicSeoBySlug(slug);

  if (!topic) {
    return {
      title: 'Không tìm thấy chủ đề từ vựng',
    };
  }

  const audience = BAND_AUDIENCE[topic.band];
  const title = `Từ vựng tiếng Anh chủ đề ${topic.titleVi} (${topic.title}) — ${topic.wordCount} từ có phát âm`;
  const description = `Học trọn bộ ${topic.wordCount} từ vựng tiếng Anh chủ đề ${topic.titleVi} (${topic.title}) dành cho ${audience.ageRange}. Đầy đủ phiên âm IPA, nghĩa tiếng Việt, câu ví dụ song ngữ, nút nghe phát âm và 19 trò chơi luyện tập trên ${SITE_NAME}.`;
  const canonicalPath = `/tu-vung/${topic.slug}/`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: 'article',
      locale: 'vi_VN',
      siteName: SITE_NAME,
      url: buildSiteUrl(canonicalPath),
      title: `${title} | ${SITE_NAME}`,
      description,
      images: [
        {
          url: '/og/default.png',
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
  };
}

export default async function TopicDetailPage({ params }: TopicPageProps) {
  const { topic: slug } = await params;
  const topic = getTopicSeoBySlug(slug);

  if (!topic) {
    notFound();
  }

  const audience = BAND_AUDIENCE[topic.band];
  const faqs = buildTopicFaqs(topic);
  const siblingTopics = getSiblingTopics(topic);
  const jsonLd = buildTopicJsonLd(topic, faqs);

  return (
    <SeoPageShell
      activeNav="vocab"
      breadcrumbs={[
        { label: 'Trang chủ', href: '/' },
        { label: 'Từ vựng tiếng Anh 0–10 tuổi', href: '/tu-vung/' },
        { label: topic.titleVi },
      ]}
    >
      <JsonLd data={jsonLd} />

      <section className="rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand/12 px-3 py-1 text-xs font-bold text-brand">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{audience.label}</span>
          </span>
          <span className="inline-flex items-center rounded-full bg-soft px-3 py-1 text-xs font-semibold text-muted">
            {topic.chapterTitle}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-soft px-3 py-1 text-xs font-semibold text-ink">
            <BookOpen className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
            <span>{topic.wordCount} từ vựng</span>
          </span>
        </div>

        <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Từ vựng tiếng Anh chủ đề {topic.titleVi} ({topic.title})
        </h1>

        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted sm:text-base">
          {topic.description
            ? `${topic.description} `
            : ''}
          Tổng hợp {topic.wordCount} từ vựng tiếng Anh chủ đề {topic.titleVi} phù hợp cho
          bé {audience.ageRange}, đầy đủ phiên âm IPA, phát âm chuẩn Anh-Mỹ, nghĩa tiếng
          Việt và câu ví dụ dễ áp dụng.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-2xl bg-brand px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-opacity hover:opacity-90 sm:text-sm"
          >
            <Gamepad2 className="h-4 w-4" aria-hidden="true" />
            <span>Học Flashcard & Chơi 19 Game với chủ đề này</span>
          </Link>
          <a
            href="#danh-sach-tu"
            className="inline-flex items-center gap-1.5 rounded-2xl border border-line bg-bg px-4 py-2.5 text-xs font-semibold text-ink transition-colors hover:border-brand/50 hover:text-brand sm:text-sm"
          >
            <span>Xem đủ {topic.wordCount} từ vựng</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </section>

      <section
        id="danh-sach-tu"
        aria-labelledby="danh-sach-tu-heading"
        className="mt-8 scroll-mt-24"
      >
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2
              id="danh-sach-tu-heading"
              className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl"
            >
              Danh sách {topic.wordCount} từ vựng chủ đề {topic.titleVi}
            </h2>
            <p className="mt-1 text-sm text-muted">
              Bấm nút loa để nghe phát âm chuẩn hoặc chọn từng từ để xem mẹo nhớ và gia
              đình từ chi tiết.
            </p>
          </div>
        </div>

        <ol className="mt-5 grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {topic.words.map((word, index) => (
            <li
              key={word.id}
              className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-4 shadow-xs transition-colors hover:border-brand/40"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-lg bg-soft px-1.5 text-xs font-bold text-muted">
                        {index + 1}
                      </span>
                      {word.emoji && (
                        <span className="text-lg leading-none" aria-hidden="true">
                          {word.emoji}
                        </span>
                      )}
                      <Link
                        href={`/tu-dien/${word.slug}/`}
                        className="text-lg font-extrabold tracking-tight text-ink hover:text-brand hover:underline"
                      >
                        {word.word}
                      </Link>
                      <span className="rounded-md bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand">
                        {POS_LABELS_VI[word.partOfSpeech]}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      <span className="font-mono text-xs text-muted sm:text-sm">
                        {word.ipa}
                      </span>
                      <span className="font-bold text-ink">{word.vietnamese}</span>
                    </div>
                  </div>

                  <SpeakWordButton
                    word={word.word}
                    size="sm"
                    label="Nghe"
                    className="shrink-0"
                  />
                </div>

                {word.example && (
                  <div className="mt-3 rounded-xl border border-line/70 bg-soft/50 px-3 py-2.5 text-xs leading-relaxed sm:text-sm">
                    <p className="font-medium text-ink">{word.example}</p>
                    {word.exampleVi && (
                      <p className="mt-0.5 text-muted">{word.exampleVi}</p>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-3 flex items-center justify-end">
                <Link
                  href={`/tu-dien/${word.slug}/`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                >
                  <span>Xem chi tiết từ &quot;{word.word}&quot;</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-10 rounded-3xl border border-brand/25 bg-brand/8 p-6 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-brand">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Luyện tập tương tác miễn phí</span>
            </div>
            <h2 className="mt-1.5 text-lg font-extrabold text-ink sm:text-2xl">
              Học Flashcard & Chơi 19 Game với chủ đề này
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              Biến {topic.wordCount} từ vựng chủ đề {topic.titleVi} thành phản xạ tự nhiên
              của bé với thẻ học âm thanh, lặp lại ngắt quãng SRS và 19 mini-game vui nhộn
              ngay trong {SITE_NAME}.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-brand px-5 py-3 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-90"
          >
            <Gamepad2 className="h-4 w-4" aria-hidden="true" />
            <span>Bắt đầu học ngay</span>
          </Link>
        </div>
      </section>

      <section aria-labelledby="faq-heading" className="mt-10">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-5 w-5 text-brand" aria-hidden="true" />
          <h2
            id="faq-heading"
            className="text-lg font-extrabold tracking-tight text-ink sm:text-xl"
          >
            Câu hỏi thường gặp cho phụ huynh
          </h2>
        </div>

        <div className="mt-4 space-y-3">
          {faqs.map((item) => (
            <div
              key={item.question}
              className="rounded-2xl border border-line bg-surface p-4 sm:p-5"
            >
              <h3 className="text-sm font-bold text-ink sm:text-base">
                {item.question}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted sm:text-sm">
                {item.answer}
              </p>
            </div>
          ))}
        </div>
      </section>

      {siblingTopics.length > 0 && (
        <section aria-labelledby="sibling-topics-heading" className="mt-10">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2
                id="sibling-topics-heading"
                className="text-lg font-extrabold tracking-tight text-ink sm:text-xl"
              >
                Các chủ đề cùng cấp độ ({audience.label})
              </h2>
              <p className="mt-1 text-sm text-muted">
                Tiếp tục mở rộng vốn từ tiếng Anh cho bé với các chủ đề liên quan trong
                cùng lộ trình.
              </p>
            </div>
            <Link
              href="/tu-vung/"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-brand hover:underline sm:text-sm"
            >
              <span>Xem tất cả 74 chủ đề</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {siblingTopics.map((sibling) => (
              <Link
                key={sibling.id}
                href={`/tu-vung/${sibling.slug}/`}
                className="group flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5 transition-colors hover:border-brand/50"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink group-hover:text-brand">
                    {sibling.titleVi}
                  </p>
                  <p className="truncate text-xs text-muted">
                    {sibling.title} · {sibling.wordCount} từ
                  </p>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </section>
      )}
    </SeoPageShell>
  );
}
