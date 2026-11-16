'use client';

import React, { useEffect, useState } from 'react';
import { useDialog } from '@/hooks/useDialog';
import { useLocale } from '@/i18n/LocaleProvider';
import { getSupabase } from '@/lib/supabase';
import { personalRecords } from '@/lib/records';
import type { UserStats } from '@/types/vocab';
import { Loader2, Medal, Trophy, X } from 'lucide-react';

interface LeaderboardModalProps {
  game?: string;
  /** Dùng cho tab Kỷ lục của bạn (lưu trên máy) */
  stats?: UserStats;
  signedIn: boolean;
  onSignIn: () => void;
  onClose: () => void;
}

type Period = 'week' | 'all';
interface Row {
  rank: number;
  display_name: string;
  score: number;
  is_me: boolean;
}
interface Loaded {
  key: string;
  rows: Row[];
  me: { rank: number; score: number } | null;
  error: boolean;
}

const GAME_TABS: { id: string; key: string }[] = [
  { id: 'endless', key: 'Sinh tồn vô tận' },
  { id: 'weekly-boss', key: 'Trùm cuối tuần' },
];

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({ game: initialGame = 'endless', stats, signedIn, onSignIn, onClose }) => {
  const [tab, setTab] = useState<'rank' | 'records'>('rank');
  const [game, setGame] = useState(initialGame);
  const { t } = useLocale();
  const dialogRef = useDialog(onClose);
  const [period, setPeriod] = useState<Period>('week');
  const [data, setData] = useState<Loaded | null>(null);
  const key = `${game}:${period}:${signedIn}`;
  const loading = data?.key !== key;

  useEffect(() => {
    let cancelled = false;
    if (tab === 'records') return;
    (async () => {
      const sb = getSupabase();
      if (!sb) {
        if (!cancelled) setData({ key, rows: [], me: null, error: true });
        return;
      }
      try {
        const { data: rows, error } = await sb.rpc('get_leaderboard', { p_game: game, p_period: period, p_limit: 50 });
        if (error) throw error;
        let me: Loaded['me'] = null;
        if (signedIn) {
          const mine = await sb.rpc('get_my_rank', { p_game: game, p_period: period });
          const r = Array.isArray(mine.data) ? mine.data[0] : null;
          if (r) me = { rank: Number(r.rank), score: r.score };
        }
        if (!cancelled)
          setData({
            key,
            rows: ((rows ?? []) as Row[]).map((r) => ({ ...r, rank: Number(r.rank) })),
            me,
            error: false,
          });
      } catch {
        if (!cancelled) setData({ key, rows: [], me: null, error: true });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key, game, period, signedIn, tab]);

  const medal = (rank: number) =>
    rank === 1 ? 'text-[#f5b301]' : rank === 2 ? 'text-slate-400' : rank === 3 ? 'text-[#b4691f]' : '';
  const inTop = data?.rows.some((r) => r.is_me) ?? false;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('Bảng xếp hạng')}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 outline-none backdrop-blur-sm"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-[36px] bg-surface text-ink shadow-2xl">
        <div className="flex items-start justify-between gap-3 px-7 pb-2 pt-7">
          <div>
            <p className="widget-label flex items-center gap-1.5">
              <Trophy aria-hidden className="h-3.5 w-3.5 text-sun-ink" />
              {t(GAME_TABS.find((g) => g.id === game)?.key ?? 'Sinh tồn vô tận')}
            </p>
            <h2 className="mt-1 text-[30px] font-extrabold leading-tight tracking-[-0.03em]">{t('Bảng xếp hạng')}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Đóng')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-soft transition hover:brightness-110 active:scale-95"
          >
            <X aria-hidden className="h-5 w-5" />
          </button>
        </div>

        {stats && (
          <div className="px-7 pt-2">
            <div className="flex rounded-full bg-soft p-1.5" role="tablist" aria-label={t('Chế độ xem')}>
              {(['rank', 'records'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={tab === v}
                  onClick={() => setTab(v)}
                  className={`flex h-11 min-h-[44px] flex-1 items-center justify-center rounded-full px-4 text-xs font-bold transition active:scale-95 ${
                    tab === v ? 'bg-[#2B5CFF] text-white shadow-sm' : 'text-muted hover:text-ink'
                  }`}
                >
                  {v === 'rank' ? t('Đua top') : t('Kỷ lục của bạn')}
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'records' && stats ? (
          <div className="flex-1 overflow-y-auto px-7 py-3">
            <dl data-testid="records" className="grid grid-cols-2 gap-3">
              {(() => {
                const r = personalRecords(stats);
                const rows: [string, string | number][] = [
                  [t('Combo cao nhất'), `x${r.combo}`],
                  [t('Điểm Sinh tồn vô tận'), r.endless],
                  [t('Điểm trùm cao nhất'), r.bossBest],
                  [t('Số tuần hạ trùm'), `${r.bossWins}/${r.bossWeeks}`],
                  [t('Chuỗi ngày hiện tại'), r.streak],
                  [t('Từ đã thuộc'), r.learned],
                  [t('Tổng XP'), r.totalXp],
                ];
                return rows.map(([label, value]) => (
                  <div key={label} className="rounded-[26px] bg-soft p-5">
                    <dt className="text-[12px] font-semibold text-muted">{label}</dt>
                    <dd className="widget-num mt-2 text-[28px] text-[var(--accent)]">{value}</dd>
                  </div>
                ));
              })()}
            </dl>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2 px-7 pt-3" role="tablist" aria-label={t('Trò chơi')}>
              {GAME_TABS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  role="tab"
                  aria-selected={game === g.id}
                  onClick={() => setGame(g.id)}
                  className={`flex h-11 min-h-[44px] items-center rounded-full px-5 text-xs font-bold transition active:scale-95 ${
                    game === g.id ? 'bg-[#2B5CFF] text-white shadow-sm' : 'bg-soft text-muted hover:text-ink'
                  }`}
                >
                  {t(g.key)}
                </button>
              ))}
            </div>

            <div className="px-7 pt-2">
              <div className="flex rounded-full bg-soft p-1.5" role="tablist">
                {(['week', 'all'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    role="tab"
                    aria-selected={period === p}
                    onClick={() => setPeriod(p)}
                    className={`flex h-11 min-h-[44px] flex-1 items-center justify-center rounded-full px-4 text-xs font-bold transition active:scale-95 ${
                      period === p ? 'bg-[#2B5CFF] text-white shadow-sm' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {p === 'week' ? t('Tuần này') : t('Mọi thời đại')}
                  </button>
                ))}
              </div>
            </div>

            {period === 'week' && <p className="px-7 pt-2 text-xs text-muted">{t('Đặt lại vào thứ Hai 00:00 UTC.')}</p>}

            <div className="min-h-40 flex-1 overflow-y-auto px-7 py-3">
              {loading ? (
                <p className="flex items-center justify-center gap-2 py-10 text-sm text-muted">
                  <Loader2 className="h-4 w-4 animate-spin" /> {t('Đang tải…')}
                </p>
              ) : data?.error ? (
                <p className="py-10 text-center text-sm text-bad">{t('Không tải được bảng xếp hạng. Kiểm tra kết nối mạng.')}</p>
              ) : data && data.rows.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted">{t('Chưa có ai trên bảng. Hãy là người đầu tiên!')}</p>
              ) : (
                <ol className="space-y-2">
                  {data?.rows.map((r) => (
                    <li
                      key={r.rank}
                      className={`flex min-h-[48px] items-center gap-3 rounded-full px-4 py-2.5 text-sm transition ${
                        r.is_me ? 'bg-[color-mix(in_srgb,var(--accent)_20%,transparent)] font-bold text-ink' : 'bg-soft text-ink'
                      }`}
                    >
                      <span className={`flex w-7 justify-center font-bold tabular-nums ${medal(r.rank) || 'text-muted'}`}>
                        {r.rank <= 3 ? <Medal className="h-5 w-5" /> : r.rank}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{r.display_name}</span>
                      <span className="font-extrabold tabular-nums text-[var(--accent)]">{r.score}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </>
        )}

        <div className="px-7 py-4 text-xs font-medium text-muted">
          {tab === 'records' ? (
            <p>{t('Kỷ lục lưu ngay trên máy của bạn, không cần đăng nhập.')}</p>
          ) : !signedIn ? (
            <p className="flex items-center justify-between gap-3">
              <span>{t('Đăng nhập để ghi tên mình lên bảng xếp hạng.')}</span>
              <button type="button" onClick={onSignIn} className="shrink-0 font-bold text-[var(--accent)] hover:underline">
                {t('Đăng nhập')}
              </button>
            </p>
          ) : data && !loading && !inTop && data.me ? (
            <p className="text-ink">
              {t('Hạng của bạn')}: <span className="font-bold tabular-nums">#{data.me.rank}</span> · <span className="font-bold tabular-nums">{data.me.score}</span>
            </p>
          ) : (
            <p>{t('Điểm của bạn được gửi tự động sau mỗi ván.')}</p>
          )}
        </div>
      </div>
    </div>
  );
};
