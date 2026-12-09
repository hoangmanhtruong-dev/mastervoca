import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowRight,
  BookOpen,
  GitBranch,
  Lightbulb,
  Link2,
  MessageSquareQuote,
  Sparkles,
  Tag,
} from 'lucide-react';
import { JsonLd } from '@/components/seo/JsonLd';
import { SeoPageShell } from '@/components/seo/SeoPageShell';
import { SpeakWordButton } from '@/components/seo/SpeakWordButton';
import { SITE_NAME, SITE_URL } from '@/config/site';
import { getAllWordsSeo, getWordSeoBySlug } from '@/lib/seo/catalog';
import type { VocabWord } from '@/types/vocab';

export const dynamic = 'force-static';
export const dynamicParams = false;

type PageProps = {
  params: Promise<{ word: string }>;
};

const POS_LABELS: Record<VocabWord['partOfSpeech'], string> = {
  noun: 'Danh từ (noun)',
  verb: 'Động từ (verb)',
  adjective: 'Tính từ (adjective)',
  adverb: 'Trạng từ (adverb)',
  phrase: 'Cụm từ (phrase)',
};

export function generateStaticParams(): Array<{ word: string }> {
  return getAllWordsSeo().map((w) => ({ word: w.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { word: slug } = await params;
  const w = getWordSeoBySlug(slug);

  if (!w) {
    return {
      title: 'Không tìm thấy từ vựng',
    };
  }

  const title = `${w.word} nghĩa là gì? Phát âm ${w.ipa}, ví dụ & mẹo nhớ cho bé`;
  const description = `${w.word} (${w.ipa}) nghĩa là "${w.vietnamese}". Nghe phát âm chuẩn, xem ví dụ song ngữ${w.mnemonic ? ', mẹo nhớ nhanh' : ''} và luyện tập trên ${SITE_NAME}.`;
  const canonicalPath = `/tu-dien/${w.slug}/`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: 'article',
      locale: 'vi_VN',
      url: `${SITE_URL}${canonicalPath}`,
      siteName: SITE_NAME,
      title: `${title} | ${SITE_NAME}`,
      description,
    },
  };
}

export default async function DictionaryWordPage({ params }: PageProps) {
  const { word: slug } = await params;
  const w = getWordSeoBySlug(slug);

  if (!w) {
    notFound();
  }

  const canonicalUrl = `${SITE_URL}/tu-dien/${w.slug}/`;
  const termDescription = `${w.word} (${w.ipa}) có nghĩa là ${w.vietnamese}.${w.definitionEn ? ` ${w.definitionEn}.` : ''} Ví dụ: ${w.example}`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'DefinedTerm',
        '@id': `${canonicalUrl}#term`,
        name: w.word,
        description: termDescription,
        termCode: w.ipa,
        inDefinedTermSet: `${SITE_URL}/tu-dien/`,
        url: canonicalUrl,
      },
      {
        '@type': 'BreadcrumbList',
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
            name: 'Từ điển tiếng Anh cho bé',
            item: `${SITE_URL}/tu-dien/`,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: w.word,
            item: canonicalUrl,
          },
        ],
      },
    ],
  };

  const relatedWords = w.relatedSlugs
    .map((relSlug) => getWordSeoBySlug(relSlug))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const hasWordWebChips = Boolean(
    w.wordWeb &&
      ((w.wordWeb.synonyms && w.wordWeb.synonyms.length > 0) ||
        (w.wordWeb.antonyms && w.wordWeb.antonyms.length > 0) ||
        (w.wordWeb.collocations && w.wordWeb.collocations.length > 0) ||
        (w.wordWeb.wordFamily && w.wordWeb.wordFamily.length > 0)),
  );

  const extraBuilderSentence =
    w.sentenceBuilder &&
    w.sentenceBuilder.sentence.trim().toLowerCase() !== w.example.trim().toLowerCase()
      ? w.sentenceBuilder
      : undefined;

  return (
    <>
      <JsonLd data={jsonLd} />
      <SeoPageShell
        activeNav="dictionary"
        breadcrumbs={[
          { label: 'Trang chủ', href: '/' },
          { label: 'Từ điển tiếng Anh cho bé', href: '/tu-dien/' },
          { label: w.word },
        ]}
      >
        <article className="space-y-6">
          {/* Hero Card */}
          <section className="rounded-2xl border border-line bg-surface p-5 sm:p-7">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1 space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className="rounded-full bg-brand/12 px-2.5 py-1 text-brand">
                    {POS_LABELS[w.partOfSpeech]}
                  </span>
                  <span className="rounded-full bg-soft px-2.5 py-1 text-muted">
                    {w.bandLabel}
                  </span>
                </div>

                <div className="flex flex-wrap items-baseline gap-3">
                  <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
                    {w.visualCue?.emoji && !w.visualCue.imageUrl && (
                      <span className="mr-2" aria-hidden="true">
                        {w.visualCue.emoji}
                      </span>
                    )}
                    {w.word}
                  </h1>
                  <span className="font-mono text-base font-medium text-muted sm:text-lg">
                    {w.ipa}
                  </span>
                </div>

                <div className="pt-0.5">
                  <SpeakWordButton word={w.word} size="md" />
                </div>

                <div className="space-y-1 pt-1">
                  <p className="text-xl font-bold text-ink sm:text-2xl">
                    {w.vietnamese}
                  </p>
                  {w.definitionEn && (
                    <p className="text-sm text-muted">{w.definitionEn}</p>
                  )}
                  {w.collocation && (
                    <p className="text-xs text-muted">
                      Cụm từ hay dùng:{' '}
                      <span className="font-semibold text-ink">{w.collocation}</span>
                    </p>
                  )}
                </div>
              </div>

              {w.visualCue?.imageUrl && (
                <div className="flex shrink-0 items-center justify-center rounded-2xl border border-line bg-bg p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={w.visualCue.imageUrl}
                    alt={`Hình minh họa từ ${w.word} (${w.vietnamese})`}
                    width={120}
                    height={120}
                    loading="lazy"
                    className="h-28 w-28 object-contain"
                  />
                </div>
              )}
            </div>

            {w.secondaryMeanings.length > 0 && (
              <div className="mt-5 border-t border-line pt-4">
                <h2 className="text-xs font-bold uppercase tracking-wide text-muted">
                  Nghĩa khác trong các chủ đề
                </h2>
                <ul className="mt-2.5 space-y-2">
                  {w.secondaryMeanings.map((m) => (
                    <li
                      key={`${m.id}-${m.topicSlug}`}
                      className="rounded-xl border border-line/80 bg-bg px-3.5 py-2.5 text-sm"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-ink">{m.vietnamese}</span>
                        <span className="rounded bg-soft px-2 py-0.5 text-xs text-muted">
                          {POS_LABELS[m.partOfSpeech]}
                        </span>
                        {m.ipa !== w.ipa && (
                          <span className="font-mono text-xs text-muted">{m.ipa}</span>
                        )}
                        <Link
                          href={`/tu-vung/${m.topicSlug}/`}
                          className="ml-auto text-xs font-semibold text-brand hover:underline"
                        >
                          Chủ đề: {m.topicTitleVi}
                        </Link>
                      </div>
                      {m.example && (
                        <p className="mt-1 text-xs text-muted">
                          {m.example}
                          {m.exampleVi ? ` — ${m.exampleVi}` : ''}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Example Sentence Card */}
          <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-ink sm:text-lg">
              <MessageSquareQuote className="h-5 w-5 text-brand" aria-hidden="true" />
              <span>Câu ví dụ song ngữ</span>
            </h2>
            <div className="mt-3 space-y-3">
              <blockquote className="rounded-xl border border-line/70 bg-bg p-4">
                <p className="text-base font-semibold text-ink">{w.example}</p>
                {w.exampleVi && (
                  <p className="mt-1 text-sm text-muted">{w.exampleVi}</p>
                )}
              </blockquote>

              {extraBuilderSentence && (
                <blockquote className="rounded-xl border border-line/70 bg-bg p-4">
                  <p className="text-sm font-semibold text-ink">
                    {extraBuilderSentence.sentence}
                  </p>
                  {extraBuilderSentence.vi && (
                    <p className="mt-1 text-xs text-muted">
                      {extraBuilderSentence.vi}
                    </p>
                  )}
                </blockquote>
              )}
            </div>
          </section>

          {/* Keyword Method Mnemonic Card */}
          {w.mnemonic && (
            <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-ink sm:text-lg">
                <Lightbulb className="h-5 w-5 text-brand" aria-hidden="true" />
                <span>Mẹo nhớ nhanh (Keyword Method)</span>
              </h2>
              <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-line/70 bg-bg p-4">
                  <dt className="text-xs font-bold uppercase tracking-wide text-brand">
                    Cầu nối âm thanh
                  </dt>
                  <dd className="mt-1 text-sm leading-relaxed text-ink">
                    {w.mnemonic.soundBridge}
                  </dd>
                </div>
                <div className="rounded-xl border border-line/70 bg-bg p-4">
                  <dt className="text-xs font-bold uppercase tracking-wide text-brand">
                    Hình ảnh liên tưởng
                  </dt>
                  <dd className="mt-1 text-sm leading-relaxed text-ink">
                    {w.mnemonic.visualStory}
                  </dd>
                </div>
              </dl>
            </section>
          )}

          {/* Root Tree Badge */}
          {(w.rootInfo || w.etymology) && (
            <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-ink sm:text-lg">
                <GitBranch className="h-5 w-5 text-brand" aria-hidden="true" />
                <span>Gốc từ &amp; cấu tạo (Root Tree)</span>
              </h2>
              <div className="mt-3 space-y-2.5">
                {w.rootInfo && (
                  <div className="rounded-xl border border-line/70 bg-bg p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-brand/12 px-2.5 py-1 font-mono text-sm font-bold text-brand">
                        {w.rootInfo.root}
                      </span>
                      <span className="rounded-full bg-soft px-2.5 py-0.5 text-xs font-semibold text-muted">
                        {w.rootInfo.origin}
                      </span>
                      <span className="text-sm font-semibold text-ink">
                        Nghĩa gốc: {w.rootInfo.meaningVi}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-muted">
                      {w.rootInfo.description}
                    </p>
                  </div>
                )}

                {w.etymology && (
                  <p className="rounded-xl border border-line/70 bg-bg px-4 py-3 text-sm text-ink">
                    <span className="font-semibold text-muted">Phân tích: </span>
                    {w.etymology.breakdown}
                  </p>
                )}
              </div>
            </section>
          )}

          {/* Word Web & Related Words */}
          {(hasWordWebChips || relatedWords.length > 0) && (
            <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-ink sm:text-lg">
                <Link2 className="h-5 w-5 text-brand" aria-hidden="true" />
                <span>Mạng lưới từ &amp; Từ liên quan</span>
              </h2>

              {hasWordWebChips && w.wordWeb && (
                <div className="mt-3 space-y-2.5 text-sm">
                  {w.wordWeb.synonyms && w.wordWeb.synonyms.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-muted">Đồng nghĩa:</span>
                      {w.wordWeb.synonyms.map((syn) => (
                        <span
                          key={syn}
                          className="rounded-lg border border-line bg-bg px-2.5 py-0.5 text-xs font-medium text-ink"
                        >
                          {syn}
                        </span>
                      ))}
                    </div>
                  )}
                  {w.wordWeb.antonyms && w.wordWeb.antonyms.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-muted">Trái nghĩa:</span>
                      {w.wordWeb.antonyms.map((ant) => (
                        <span
                          key={ant}
                          className="rounded-lg border border-line bg-bg px-2.5 py-0.5 text-xs font-medium text-ink"
                        >
                          {ant}
                        </span>
                      ))}
                    </div>
                  )}
                  {w.wordWeb.collocations && w.wordWeb.collocations.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-muted">Cụm từ đi kèm:</span>
                      {w.wordWeb.collocations.map((col) => (
                        <span
                          key={col}
                          className="rounded-lg bg-soft px-2.5 py-0.5 text-xs font-medium text-ink"
                        >
                          {col}
                        </span>
                      ))}
                    </div>
                  )}
                  {w.wordWeb.wordFamily && w.wordWeb.wordFamily.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-muted">Gia đình từ:</span>
                      {w.wordWeb.wordFamily.map((fam) => (
                        <span
                          key={`${fam.word}-${fam.pos}`}
                          className="rounded-lg border border-line bg-bg px-2.5 py-0.5 text-xs text-ink"
                        >
                          <strong>{fam.word}</strong> ({fam.pos}) · {fam.vi}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {relatedWords.length > 0 && (
                <div className={hasWordWebChips ? 'mt-4 border-t border-line pt-4' : 'mt-3'}>
                  <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-muted">
                    Xem thêm từ liên quan
                  </h3>
                  <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                    {relatedWords.map((rel) => (
                      <li key={rel.slug}>
                        <Link
                          href={`/tu-dien/${rel.slug}/`}
                          className="flex h-full flex-col justify-between rounded-xl border border-line bg-bg px-3 py-2.5 transition-colors hover:border-brand/50 hover:bg-soft/60"
                        >
                          <span className="truncate text-sm font-bold text-ink">
                            {rel.word}
                          </span>
                          <span className="mt-0.5 truncate text-xs text-muted">
                            {rel.vietnamese}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* Parent Topics */}
          {w.topics.length > 0 && (
            <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-ink sm:text-lg">
                <Tag className="h-5 w-5 text-brand" aria-hidden="true" />
                <span>Chủ đề chứa từ &ldquo;{w.word}&rdquo;</span>
              </h2>
              <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {w.topics.map((t) => (
                  <li key={t.topicId}>
                    <Link
                      href={`/tu-vung/${t.topicSlug}/`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-line bg-bg px-4 py-3 transition-colors hover:border-brand/50 hover:bg-soft/60"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">
                          {t.topicTitleVi}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {t.topicTitle} · {t.bandLabel}
                        </p>
                      </div>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-muted"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Practice CTA */}
          <section className="rounded-2xl border border-brand/25 bg-brand/8 p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <h2 className="text-base font-extrabold text-ink sm:text-lg">
                  Luyện nhớ từ &ldquo;{w.word}&rdquo; qua trò chơi phản xạ
                </h2>
                <p className="text-sm text-muted">
                  Học flashcard, nghe phát âm và chơi 19 mini-game miễn phí cùng bé trên{' '}
                  {SITE_NAME}.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-90"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Mở {SITE_NAME} học ngay</span>
                </Link>
                <Link
                  href="/tu-dien/"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-soft"
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  <span>Từ điển A–Z</span>
                </Link>
              </div>
            </div>
          </section>
        </article>
      </SeoPageShell>
    </>
  );
}
