import type { Metadata } from 'next';
import Link from 'next/link';
import { BookOpen, Sparkles } from 'lucide-react';
import { JsonLd } from '@/components/seo/JsonLd';
import { SeoPageShell } from '@/components/seo/SeoPageShell';
import { SITE_NAME, SITE_URL } from '@/config/site';
import { getAllWordsSeo, type SeoWord } from '@/lib/seo/catalog';

export const dynamic = 'force-static';

const PAGE_TITLE = 'Từ điển tiếng Anh cho bé A–Z — Phát âm IPA, ví dụ & mẹo nhớ';
const PAGE_DESCRIPTION =
  'Tra cứu hơn 900 từ vựng tiếng Anh cho bé 0–10 tuổi theo bảng chữ cái A–Z: phiên âm IPA, nghe phát âm chuẩn, ví dụ song ngữ, mẹo nhớ Keyword Method và gốc từ.';

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  alternates: {
    canonical: '/tu-dien/',
  },
  openGraph: {
    type: 'website',
    locale: 'vi_VN',
    url: `${SITE_URL}/tu-dien/`,
    siteName: SITE_NAME,
    title: `${PAGE_TITLE} | ${SITE_NAME}`,
    description: PAGE_DESCRIPTION,
  },
};

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

function getInitialLetter(word: string): string {
  const first = word.trim().charAt(0).toUpperCase();
  return /^[A-Z]$/.test(first) ? first : '#';
}

export default function DictionaryHubPage() {
  const words = [...getAllWordsSeo()].sort((a, b) =>
    a.word.localeCompare(b.word, 'en', { sensitivity: 'base' }),
  );

  const grouped = new Map<string, SeoWord[]>();
  for (const w of words) {
    const letter = getInitialLetter(w.word);
    const list = grouped.get(letter);
    if (list) {
      list.push(w);
    } else {
      grouped.set(letter, [w]);
    }
  }

  const orderedLetters = [
    ...ALPHABET.filter((l) => grouped.has(l)),
    ...(grouped.has('#') ? ['#'] : []),
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'DefinedTermSet',
        '@id': `${SITE_URL}/tu-dien/#termset`,
        name: 'Từ điển tiếng Anh cho bé MasterVoca',
        description: PAGE_DESCRIPTION,
        url: `${SITE_URL}/tu-dien/`,
        inLanguage: ['en', 'vi'],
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
        ],
      },
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <SeoPageShell
        activeNav="dictionary"
        breadcrumbs={[
          { label: 'Trang chủ', href: '/' },
          { label: 'Từ điển tiếng Anh cho bé' },
        ]}
      >
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-3 py-1 text-xs font-bold text-brand">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{words.length} từ vựng chuẩn A–Z</span>
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                Từ điển tiếng Anh cho bé A–Z
              </h1>
              <p className="text-sm leading-relaxed text-muted sm:text-base">
                Tra cứu nhanh {words.length} từ vựng tiếng Anh thông dụng theo bảng chữ
                cái, kèm phiên âm IPA, nút nghe phát âm chuẩn, câu ví dụ song ngữ, mẹo
                nhớ hình ảnh và liên kết chủ đề học.
              </p>
            </div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-90"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Luyện tập trên {SITE_NAME}</span>
            </Link>
          </div>

          <nav
            aria-label="Nhảy nhanh theo chữ cái A đến Z"
            className="mt-5 flex flex-wrap gap-1.5 border-t border-line pt-4"
          >
            {ALPHABET.map((letter) => {
              const hasWords = grouped.has(letter);
              if (!hasWords) {
                return (
                  <span
                    key={letter}
                    aria-disabled="true"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line/60 bg-soft/40 text-xs font-semibold text-muted/50"
                  >
                    {letter}
                  </span>
                );
              }
              return (
                <a
                  key={letter}
                  href={`#letter-${letter}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-bg text-xs font-bold text-ink transition-colors hover:border-brand hover:bg-brand/10 hover:text-brand"
                >
                  {letter}
                </a>
              );
            })}
            {grouped.has('#') && (
              <a
                href="#letter-other"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-bg text-xs font-bold text-ink transition-colors hover:border-brand hover:bg-brand/10 hover:text-brand"
              >
                #
              </a>
            )}
          </nav>
        </section>

        <div className="mt-6 space-y-8">
          {orderedLetters.map((letter) => {
            const list = grouped.get(letter) ?? [];
            const sectionId = letter === '#' ? 'letter-other' : `letter-${letter}`;
            return (
              <section key={letter} id={sectionId} className="scroll-mt-24">
                <div className="mb-3 flex items-center justify-between border-b border-line pb-2">
                  <h2 className="text-lg font-extrabold text-ink sm:text-xl">
                    Chữ {letter}
                  </h2>
                  <span className="rounded-full bg-soft px-2.5 py-0.5 text-xs font-semibold text-muted">
                    {list.length} từ
                  </span>
                </div>

                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                  {list.map((w) => (
                    <li key={w.slug}>
                      <Link
                        href={`/tu-dien/${w.slug}/`}
                        className="flex h-full flex-col justify-between rounded-xl border border-line bg-surface px-3 py-2.5 transition-colors hover:border-brand/50 hover:bg-soft/60"
                      >
                        <span className="truncate text-sm font-bold text-ink">
                          {w.word}
                        </span>
                        <span className="mt-0.5 truncate text-xs text-muted">
                          {w.vietnamese}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </SeoPageShell>
    </>
  );
}
