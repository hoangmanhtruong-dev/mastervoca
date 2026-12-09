import Link from 'next/link';
import type { ReactNode } from 'react';
import { BookOpen, ChevronRight, Gamepad2, GraduationCap, Library, Sparkles } from 'lucide-react';
import { SITE_NAME, buildStoreUrl } from '@/config/site';

export interface SeoBreadcrumbItem {
  label: string;
  href?: string;
}

export interface SeoPageShellProps {
  breadcrumbs?: SeoBreadcrumbItem[];
  activeNav?: 'vocab' | 'games' | 'dictionary' | 'curriculum';
  children: ReactNode;
}

const NAV_ITEMS = [
  { key: 'vocab' as const, label: 'Từ vựng', href: '/tu-vung/', Icon: Library },
  { key: 'curriculum' as const, label: 'Chương trình SGK', href: '/chuong-trinh/', Icon: GraduationCap },
  { key: 'games' as const, label: 'Trò chơi', href: '/tro-choi/', Icon: Gamepad2 },
  { key: 'dictionary' as const, label: 'Từ điển', href: '/tu-dien/', Icon: BookOpen },
];

export function SeoPageShell({
  breadcrumbs,
  activeNav,
  children,
}: SeoPageShellProps) {
  const storeUrl = buildStoreUrl('seo_footer');

  return (
    <div className="min-h-screen flex flex-col bg-bg text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2 font-extrabold tracking-tight text-ink hover:opacity-90"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand text-white shadow-sm">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-base sm:text-lg">{SITE_NAME}</span>
          </Link>

          <nav aria-label="Điều hướng chính" className="hidden items-center gap-1 sm:flex">
            {NAV_ITEMS.map(({ key, label, href, Icon }) => {
              const isActive = activeNav === key;
              return (
                <Link
                  key={key}
                  href={href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-brand/12 text-brand'
                      : 'text-muted hover:bg-soft hover:text-ink'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>

          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl bg-brand px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-opacity hover:opacity-90 sm:px-4 sm:text-sm"
          >
            Mở App học ngay
          </Link>
        </div>

        <nav
          aria-label="Điều hướng di động"
          className="flex items-center justify-around border-t border-line px-2 py-1.5 sm:hidden"
        >
          {NAV_ITEMS.map(({ key, label, href, Icon }) => {
            const isActive = activeNav === key;
            return (
              <Link
                key={key}
                href={href}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  isActive ? 'bg-brand/12 text-brand' : 'text-muted hover:text-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-5">
            <ol className="flex flex-wrap items-center gap-1 text-xs font-medium text-muted sm:text-sm">
              {breadcrumbs.map((item, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <li key={`${item.label}-${idx}`} className="inline-flex items-center gap-1">
                    {idx > 0 && (
                      <ChevronRight
                        className="h-3.5 w-3.5 shrink-0 opacity-60"
                        aria-hidden="true"
                      />
                    )}
                    {item.href && !isLast ? (
                      <Link
                        href={item.href}
                        className="hover:text-ink hover:underline"
                      >
                        {item.label}
                      </Link>
                    ) : (
                      <span
                        className={isLast ? 'font-semibold text-ink' : undefined}
                        aria-current={isLast ? 'page' : undefined}
                      >
                        {item.label}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>
        )}

        {children}
      </main>

      <footer className="mt-auto border-t border-line bg-surface">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:text-sm">
          <div className="space-y-1">
            <p className="font-bold text-ink">{SITE_NAME} · MTD Studio</p>
            <p>
              Học từ vựng tiếng Anh cho bé 0–10 tuổi qua 19 trò chơi phản xạ,
              flashcard và phát âm chuẩn.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-medium">
            <a
              href={storeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-brand hover:underline"
            >
              Tải trên Microsoft Store
            </a>
            <Link href="/tu-vung/" className="hover:text-ink hover:underline">
              Từ vựng
            </Link>
            <Link href="/chuong-trinh/" className="hover:text-ink hover:underline">
              Chương trình SGK
            </Link>
            <Link href="/tro-choi/" className="hover:text-ink hover:underline">
              Trò chơi
            </Link>
            <Link href="/tu-dien/" className="hover:text-ink hover:underline">
              Từ điển
            </Link>
            <Link href="/privacy/" className="hover:text-ink hover:underline">
              Quyền riêng tư
            </Link>
            <Link href="/terms/" className="hover:text-ink hover:underline">
              Điều khoản
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
