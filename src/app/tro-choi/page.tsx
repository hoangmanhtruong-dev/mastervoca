import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Crown,
  Gamepad2,
  PlayCircle,
  Sparkles,
  Zap,
} from 'lucide-react';
import { JsonLd } from '@/components/seo/JsonLd';
import { SeoPageShell } from '@/components/seo/SeoPageShell';
import { SITE_NAME, SITE_URL, buildSiteUrl, buildStoreUrl } from '@/config/site';
import { getAllGamesSeo, type SeoGame } from '@/lib/seo/catalog';
import type { GameAgeGroup } from '@/games/types';

export const dynamic = 'force-static';

const AGE_SHORT_LABEL: Record<GameAgeGroup, string> = {
  0: '0–3',
  1: '4–6',
  2: '7–10',
};

const AGE_BADGE_STYLE: Record<GameAgeGroup, string> = {
  0: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
  1: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/20',
  2: 'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/20',
};

export const metadata: Metadata = {
  title: `19 Trò chơi học từ vựng tiếng Anh cho bé 0–10 tuổi | ${SITE_NAME}`,
  description:
    'Khám phá 4 Đấu trường Pixel chủ lực và 15 mini-game phản xạ nhanh giúp bé 0–10 tuổi học từ vựng tiếng Anh, luyện nghe phát âm và ghi nhớ lâu mà không nhàm chán.',
  alternates: {
    canonical: '/tro-choi/',
  },
  openGraph: {
    title: `19 Trò chơi học từ vựng tiếng Anh cho bé 0–10 tuổi | ${SITE_NAME}`,
    description:
      '4 Đấu trường Pixel chủ lực và 15 mini-game phản xạ nhanh. Chơi thử ngay trên trình duyệt không cần đăng nhập.',
    url: buildSiteUrl('/tro-choi/'),
    siteName: SITE_NAME,
    type: 'website',
    locale: 'vi_VN',
  },
};

function AgeBadges({ ageGroups }: { ageGroups: readonly GameAgeGroup[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {ageGroups.map((ag) => (
        <span
          key={ag}
          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${AGE_BADGE_STYLE[ag]}`}
        >
          {AGE_SHORT_LABEL[ag]} tuổi
        </span>
      ))}
    </div>
  );
}

function PixelArenaCard({ game }: { game: SeoGame }) {
  return (
    <Link
      href={`/tro-choi/${game.slug}/`}
      className="group relative flex flex-col justify-between rounded-3xl border border-brand/25 bg-gradient-to-br from-brand/10 via-surface to-surface p-5 shadow-card transition-all hover:-translate-y-0.5 hover:border-brand/60 sm:p-6"
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2.5 py-1 text-[11px] font-bold text-white">
            <Crown className="h-3 w-3" aria-hidden="true" />
            <span>Đấu trường Pixel</span>
          </span>
          <div className="flex items-center gap-1.5">
            <span className="rounded-full bg-soft px-2.5 py-0.5 text-[11px] font-semibold text-muted">
              {game.groupLabel}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                game.access === 'free'
                  ? 'bg-ok/15 text-ok'
                  : 'bg-sun/25 text-sun-ink'
              }`}
            >
              {game.access === 'free' ? 'Miễn phí' : 'Pro'}
            </span>
          </div>
        </div>

        <h3 className="mt-3 text-xl font-extrabold tracking-tight text-ink group-hover:text-brand">
          {game.title}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {game.description}
        </p>

        {game.rulePills.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {game.rulePills.map((pill) => (
              <span
                key={pill}
                className="rounded-lg border border-line bg-surface/80 px-2.5 py-1 text-xs font-medium text-ink"
              >
                {pill}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <AgeBadges ageGroups={game.ageGroups} />
        <span className="inline-flex items-center gap-1 text-xs font-bold text-brand">
          <span>Chơi thử ngay</span>
          <ArrowRight
            className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </span>
      </div>
    </Link>
  );
}

function MiniGameCard({ game }: { game: SeoGame }) {
  return (
    <Link
      href={`/tro-choi/${game.slug}/`}
      className="group flex flex-col justify-between rounded-2xl border border-line bg-surface p-4 shadow-card transition-all hover:-translate-y-0.5 hover:border-brand/50 sm:p-5"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-lg bg-soft px-2.5 py-0.5 text-[11px] font-bold text-muted">
            {game.groupLabel}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
              game.access === 'free'
                ? 'bg-ok/15 text-ok'
                : 'bg-sun/25 text-sun-ink'
            }`}
          >
            {game.access === 'free' ? 'Miễn phí' : 'Pro'}
          </span>
        </div>

        <h3 className="mt-3 text-base font-extrabold text-ink group-hover:text-brand sm:text-lg">
          {game.title}
        </h3>
        <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-muted sm:text-sm">
          {game.description}
        </p>

        {game.rulePills.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {game.rulePills.slice(0, 2).map((pill) => (
              <span
                key={pill}
                className="rounded-md bg-soft px-2 py-0.5 text-[11px] font-medium text-muted"
              >
                {pill}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <AgeBadges ageGroups={game.ageGroups} />
        <span className="inline-flex items-center gap-1 text-xs font-bold text-brand">
          <span>Chi tiết</span>
          <ArrowRight
            className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </span>
      </div>
    </Link>
  );
}

export default function GamesHubPage() {
  const allGames = getAllGamesSeo();
  const pixelArenas = allGames.filter((g) => g.isPixelArena);
  const miniGames = allGames.filter((g) => !g.isPixelArena);
  const storeUrl = buildStoreUrl('seo_games_hub');

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: `19 Trò chơi học từ vựng tiếng Anh cho bé 0–10 tuổi | ${SITE_NAME}`,
        url: buildSiteUrl('/tro-choi/'),
        description:
          'Danh sách 4 Đấu trường Pixel chủ lực và 15 mini-game phản xạ học từ vựng tiếng Anh cho trẻ em trên MasterVoca.',
        inLanguage: 'vi',
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: allGames.length,
          itemListElement: allGames.map((g, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: g.title,
            url: buildSiteUrl(`/tro-choi/${g.slug}/`),
          })),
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
        ],
      },
    ],
  };

  return (
    <SeoPageShell
      activeNav="games"
      breadcrumbs={[
        { label: 'Trang chủ', href: '/' },
        { label: '19 Trò chơi học từ vựng' },
      ]}
    >
      <JsonLd data={jsonLd} />

      <section className="rounded-3xl border border-line bg-surface p-6 shadow-card sm:p-8">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-brand/12 px-3 py-1 text-xs font-bold text-brand">
          <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Kho trò chơi giáo dục · {allGames.length} chế độ</span>
        </div>

        <h1 className="mt-3 text-2xl font-black tracking-tight text-ink sm:text-4xl">
          19 Trò chơi học từ vựng tiếng Anh cho bé 0–10 tuổi
        </h1>

        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted sm:text-base">
          Biến mỗi buổi học tiếng Anh thành một cuộc phiêu lưu phản xạ thú vị.
          MasterVoca kết hợp <strong>{pixelArenas.length} Đấu trường Pixel chủ lực</strong>{' '}
          và <strong>{miniGames.length} mini-game phản xạ nhanh</strong> giúp bé
          nhớ nghĩa, luyện nghe phát âm và viết đúng chính tả theo từng độ tuổi{' '}
          <span className="font-semibold text-ink">0–3</span>,{' '}
          <span className="font-semibold text-ink">4–6</span> và{' '}
          <span className="font-semibold text-ink">7–10 tuổi</span>.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-2xl bg-brand px-5 py-2.5 text-sm font-extrabold text-white shadow-sm transition-opacity hover:opacity-90"
          >
            <PlayCircle className="h-4 w-4" aria-hidden="true" />
            <span>Mở MasterVoca chơi ngay</span>
          </Link>
          <a
            href={storeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-2xl border border-line bg-soft px-4 py-2.5 text-sm font-bold text-ink transition-colors hover:border-brand/50"
          >
            <span>Tải miễn phí trên Microsoft Store</span>
          </a>
        </div>
      </section>

      <section aria-labelledby="pixel-arenas-heading" className="mt-10">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Chế độ chủ lực</span>
            </div>
            <h2
              id="pixel-arenas-heading"
              className="mt-1 text-xl font-extrabold tracking-tight text-ink sm:text-2xl"
            >
              {pixelArenas.length} Đấu trường Pixel chủ lực
            </h2>
          </div>
          <p className="text-xs text-muted sm:text-sm">
            Có bảng xếp hạng, huy hiệu và thử thách liên tục cho mọi độ tuổi
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {pixelArenas.map((game) => (
            <PixelArenaCard key={game.slug} game={game} />
          ))}
        </div>
      </section>

      <section aria-labelledby="mini-games-heading" className="mt-12">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand">
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Luyện kỹ năng chuyên sâu</span>
            </div>
            <h2
              id="mini-games-heading"
              className="mt-1 text-xl font-extrabold tracking-tight text-ink sm:text-2xl"
            >
              {miniGames.length} Mini-game phản xạ nhanh
            </h2>
          </div>
          <p className="text-xs text-muted sm:text-sm">
            Mỗi trò chơi đều có bản chơi thử 5 câu ngay trên trang chi tiết
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {miniGames.map((game) => (
            <MiniGameCard key={game.slug} game={game} />
          ))}
        </div>
      </section>

      <section className="mt-12 rounded-3xl border border-line bg-surface p-6 shadow-card sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <h2 className="text-lg font-extrabold text-ink sm:text-xl">
              Kết hợp trò chơi cùng bộ từ vựng chuẩn &amp; từ điển minh họa
            </h2>
            <p className="text-sm text-muted">
              Học từ mới theo chủ đề, tra phát âm IPA và ôn lại ngay bằng 19
              mini-game phản xạ trong MasterVoca.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/tu-vung/"
              className="rounded-xl border border-line bg-soft px-4 py-2 text-sm font-bold text-ink transition-colors hover:border-brand/50"
            >
              Khám phá chủ đề từ vựng
            </Link>
            <Link
              href="/tu-dien/"
              className="rounded-xl border border-line bg-soft px-4 py-2 text-sm font-bold text-ink transition-colors hover:border-brand/50"
            >
              Tra từ điển Anh–Việt
            </Link>
          </div>
        </div>
      </section>
    </SeoPageShell>
  );
}
