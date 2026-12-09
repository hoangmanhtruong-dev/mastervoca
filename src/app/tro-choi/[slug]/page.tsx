import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Crown,
  Download,
  Gamepad2,
  Layers,
  PlayCircle,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  InstantGamePreview,
  type InstantGameSampleWord,
} from '@/components/seo/InstantGamePreview';
import { JsonLd } from '@/components/seo/JsonLd';
import { SeoPageShell } from '@/components/seo/SeoPageShell';
import { SITE_NAME, SITE_URL, buildSiteUrl, buildStoreUrl } from '@/config/site';
import {
  getAllGamesSeo,
  getAllWordsSeo,
  getGameSeoBySlug,
  wordToSlug,
  type SeoGame,
} from '@/lib/seo/catalog';
import type { GameAgeGroup } from '@/games/types';

export const dynamic = 'force-static';
export const dynamicParams = false;

interface GamePageProps {
  params: Promise<{ slug: string }>;
}

const AGE_DETAILS: Record<
  GameAgeGroup,
  { short: string; label: string; note: string; badgeClass: string }
> = {
  0: {
    short: '0–3',
    label: '0–3 tuổi',
    note: 'Làm quen âm thanh, mặt chữ và nghĩa cơ bản cùng ba mẹ.',
    badgeClass:
      'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
  },
  1: {
    short: '4–6',
    label: '4–6 tuổi',
    note: 'Tăng tốc phản xạ nhận diện từ vựng và phát âm chuẩn.',
    badgeClass:
      'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/20',
  },
  2: {
    short: '7–10',
    label: '7–10 tuổi',
    note: 'Rèn chính tả, nghe sâu và chinh phục điểm cao mỗi ngày.',
    badgeClass:
      'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/20',
  },
};

const SOURCE_DESCRIPTION: Record<SeoGame['source'], string> = {
  topic: 'Chọn bất kỳ chủ đề từ vựng nào hoặc danh sách từ khó để luyện tập.',
  learned: 'Tự động lấy từ kho từ vựng bé đã học để ôn tập đúng trọng tâm.',
  standalone: 'Chế độ độc lập có sẵn thử thách theo ngày và theo cấp độ.',
};

function pickDeterministicSampleWords(gameIndex: number): InstantGameSampleWord[] {
  const allWords = getAllWordsSeo();
  if (allWords.length === 0) return [];

  // Prefer the earliest foundational beginner words and vary the 12-word window per game.
  const kidPool = allWords.slice(0, Math.min(allWords.length, 96));
  const targetCount = Math.min(12, kidPool.length);
  const maxStart = Math.max(0, kidPool.length - targetCount);
  const start = maxStart > 0 ? (gameIndex * 5) % (maxStart + 1) : 0;

  return kidPool.slice(start, start + targetCount).map((w) => ({
    word: w.word,
    ipa: w.ipa,
    meaning: w.vietnamese,
  }));
}

function getRelatedGames(current: SeoGame, allGames: readonly SeoGame[]): SeoGame[] {
  const others = allGames.filter((g) => g.slug !== current.slug);
  const sameGroup = others.filter((g) => g.group === current.group);
  const pixelArenas = others.filter(
    (g) => g.isPixelArena && g.group !== current.group,
  );
  const rest = others.filter(
    (g) => !g.isPixelArena && g.group !== current.group,
  );

  return [...sameGroup, ...pixelArenas, ...rest].slice(0, 6);
}

export function generateStaticParams(): Array<{ slug: string }> {
  return getAllGamesSeo().map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({
  params,
}: GamePageProps): Promise<Metadata> {
  const { slug } = await params;
  const game = getGameSeoBySlug(slug);

  if (!game) {
    return {
      title: `Không tìm thấy trò chơi | ${SITE_NAME}`,
    };
  }

  const title = `${game.title} — Game học từ vựng tiếng Anh cho bé`;
  const ageText = game.ageGroupLabels.join(', ');
  const description = `${game.description} Phù hợp cho bé ${ageText}. Chơi thử miễn phí ngay trên trình duyệt không cần đăng nhập cùng ${SITE_NAME}.`;
  const canonicalPath = `/tro-choi/${game.slug}/`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      title,
      description,
      url: buildSiteUrl(canonicalPath),
      siteName: SITE_NAME,
      type: 'website',
      locale: 'vi_VN',
    },
  };
}

export default async function GameDetailPage({ params }: GamePageProps) {
  const { slug } = await params;
  const allGames = getAllGamesSeo();
  const gameIndex = allGames.findIndex((g) => g.slug === slug.trim().toLowerCase());
  const game = gameIndex >= 0 ? allGames[gameIndex] : getGameSeoBySlug(slug);

  if (!game) {
    notFound();
  }

  const canonicalUrl = buildSiteUrl(`/tro-choi/${game.slug}/`);
  const storeUrl = buildStoreUrl(`seo_game_${game.slug}`);
  const sampleWords = pickDeterministicSampleWords(Math.max(0, gameIndex));
  const relatedGames = getRelatedGames(game, allGames);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'VideoGame',
        name: game.title,
        description: game.description,
        url: canonicalUrl,
        genre: 'Educational',
        playMode: 'SinglePlayer',
        gamePlatform: ['Web Browser', 'Windows'],
        inLanguage: ['vi', 'en'],
        applicationCategory: 'Game',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'VND',
          availability: 'https://schema.org/InStock',
          url: storeUrl,
        },
        publisher: {
          '@id': `${SITE_URL}/#organization`,
        },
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
            name: '19 Trò chơi học từ vựng',
            item: buildSiteUrl('/tro-choi/'),
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: game.title,
            item: canonicalUrl,
          },
        ],
      },
    ],
  };

  return (
    <SeoPageShell
      activeNav="games"
      breadcrumbs={[
        { label: 'Trang chủ', href: '/' },
        { label: '19 Trò chơi học từ vựng', href: '/tro-choi/' },
        { label: game.title },
      ]}
    >
      <JsonLd data={jsonLd} />

      <article className="space-y-8">
        <header className="rounded-3xl border border-line bg-surface p-6 shadow-card sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            {game.isPixelArena ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand px-3 py-1 text-xs font-bold text-white">
                <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Đấu trường Pixel chủ lực</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand/12 px-3 py-1 text-xs font-bold text-brand">
                <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mini-game phản xạ nhanh</span>
              </span>
            )}

            <span className="rounded-full bg-soft px-3 py-1 text-xs font-semibold text-muted">
              Nhóm: {game.groupLabel}
            </span>

            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                game.access === 'free'
                  ? 'bg-ok/15 text-ok'
                  : 'bg-sun/25 text-sun-ink'
              }`}
            >
              {game.access === 'free' ? 'Miễn phí' : 'Chế độ Pro'}
            </span>
          </div>

          <h1 className="mt-4 text-2xl font-black tracking-tight text-ink sm:text-4xl">
            {game.title} — Game học từ vựng tiếng Anh cho bé
          </h1>

          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted sm:text-base">
            {game.description}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            {game.ageGroups.map((ag) => (
              <span
                key={ag}
                className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-bold ${AGE_DETAILS[ag].badgeClass}`}
              >
                Phù hợp {AGE_DETAILS[ag].label}
              </span>
            ))}
          </div>
        </header>

        <InstantGamePreview
          gameTitle={game.title}
          gameSlug={game.slug}
          sampleWords={sampleWords}
        />

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <section
            aria-labelledby="rules-heading"
            className="rounded-3xl border border-line bg-surface p-6 shadow-card"
          >
            <div className="flex items-center gap-2 text-brand">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              <h2 id="rules-heading" className="text-lg font-extrabold text-ink">
                Luật chơi &amp; Điểm nổi bật
              </h2>
            </div>

            {game.rulePills.length > 0 ? (
              <ul className="mt-4 space-y-2.5">
                {game.rulePills.map((pill) => (
                  <li
                    key={pill}
                    className="flex items-start gap-2.5 rounded-xl bg-soft px-3.5 py-2.5 text-sm font-medium text-ink"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-ok"
                      aria-hidden="true"
                    />
                    <span>{pill}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-muted">
                Luyện tập phản xạ từ vựng ngắn gọn, trực quan và dễ làm quen ngay
                từ lượt chơi đầu tiên.
              </p>
            )}

            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-line bg-surface p-3.5 text-xs leading-relaxed text-muted sm:text-sm">
              <Layers
                className="mt-0.5 h-4 w-4 shrink-0 text-brand"
                aria-hidden="true"
              />
              <span>
                <strong className="text-ink">Nguồn từ vựng:</strong>{' '}
                {SOURCE_DESCRIPTION[game.source]}
              </span>
            </div>
          </section>

          <section
            aria-labelledby="age-heading"
            className="rounded-3xl border border-line bg-surface p-6 shadow-card"
          >
            <div className="flex items-center gap-2 text-brand">
              <Users className="h-5 w-5" aria-hidden="true" />
              <h2 id="age-heading" className="text-lg font-extrabold text-ink">
                Độ tuổi phù hợp
              </h2>
            </div>

            <div className="mt-4 space-y-3">
              {game.ageGroups.map((ag) => {
                const detail = AGE_DETAILS[ag];
                return (
                  <div
                    key={ag}
                    className="rounded-2xl border border-line bg-soft/70 p-3.5"
                  >
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-bold ${detail.badgeClass}`}
                    >
                      {detail.label}
                    </span>
                    <p className="mt-1.5 text-sm text-muted">{detail.note}</p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <section
          aria-labelledby="cta-heading"
          className="rounded-3xl border border-brand/25 bg-gradient-to-r from-brand/10 via-surface to-surface p-6 shadow-card sm:p-8"
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1.5">
              <h2
                id="cta-heading"
                className="text-xl font-extrabold text-ink sm:text-2xl"
              >
                Chơi {game.title} bản đầy đủ trên {SITE_NAME}
              </h2>
              <p className="max-w-xl text-sm text-muted">
                Mở khóa toàn bộ kho chủ đề, âm thanh phát âm chuẩn, bảng xếp hạng
                và lịch ôn tập ngắt quãng miễn phí trên Web và Windows.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/"
                className="inline-flex items-center gap-2 rounded-2xl bg-brand px-5 py-3 text-sm font-extrabold text-white shadow-sm transition-opacity hover:opacity-90"
              >
                <PlayCircle className="h-4 w-4" aria-hidden="true" />
                <span>Mở App học ngay</span>
              </Link>

              <a
                href={storeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-3 text-sm font-bold text-ink transition-colors hover:border-brand/50 hover:bg-soft"
              >
                <Download className="h-4 w-4 text-brand" aria-hidden="true" />
                <span>Tải trên Microsoft Store</span>
              </a>
            </div>
          </div>
        </section>

        {sampleWords.length > 0 && (
          <section aria-labelledby="sample-words-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-brand" aria-hidden="true" />
                <h2
                  id="sample-words-heading"
                  className="text-lg font-extrabold text-ink"
                >
                  Từ vựng mẫu trong vòng chơi thử
                </h2>
              </div>
              <Link
                href="/tu-dien/"
                className="text-xs font-bold text-brand hover:underline sm:text-sm"
              >
                Xem toàn bộ từ điển →
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
              {sampleWords.map((item) => (
                <Link
                  key={item.word}
                  href={`/tu-dien/${wordToSlug(item.word)}/`}
                  className="group rounded-2xl border border-line bg-surface p-3 transition-colors hover:border-brand/50"
                >
                  <div className="text-sm font-extrabold text-ink group-hover:text-brand">
                    {item.word}
                  </div>
                  {item.ipa && (
                    <div className="mt-0.5 font-mono text-[11px] text-muted">
                      {item.ipa}
                    </div>
                  )}
                  <div className="mt-1 text-xs font-medium text-muted">
                    {item.meaning}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section aria-labelledby="related-games-heading" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="related-games-heading"
              className="text-xl font-extrabold tracking-tight text-ink"
            >
              Các trò chơi học từ vựng khác
            </h2>
            <Link
              href="/tro-choi/"
              className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline sm:text-sm"
            >
              <span>Xem đủ 19 trò chơi</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {relatedGames.map((rel) => (
              <Link
                key={rel.slug}
                href={`/tro-choi/${rel.slug}/`}
                className="group flex flex-col justify-between rounded-2xl border border-line bg-surface p-4 shadow-card transition-all hover:-translate-y-0.5 hover:border-brand/50"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-soft px-2 py-0.5 text-[11px] font-bold text-muted">
                      {rel.isPixelArena ? 'Đấu trường Pixel' : rel.groupLabel}
                    </span>
                    <span className="text-[11px] font-semibold text-muted">
                      {rel.ageGroups.map((ag) => AGE_DETAILS[ag].short).join(' · ')} tuổi
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-base font-extrabold text-ink group-hover:text-brand">
                    {rel.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">
                    {rel.description}
                  </p>
                </div>

                <div className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-brand">
                  <span>Chơi thử ngay</span>
                  <ArrowRight
                    className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </div>
              </Link>
            ))}
          </div>
        </section>
      </article>
    </SeoPageShell>
  );
}
