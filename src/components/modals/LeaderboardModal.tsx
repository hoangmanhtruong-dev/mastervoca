'use client';

import React, { useEffect, useState } from 'react';
import '../games/weeklyboss/weeklyboss.css';
import { ChainDivider, PixelIcon, TavernBoard } from '../games/weeklyboss/TavernFrame';
import { useDialog } from '@/hooks/useDialog';
import { useLocale } from '@/i18n/LocaleProvider';
import { getSupabase } from '@/lib/core/supabase';
import { personalRecords } from '@/lib/dashboard/records';
import type { UserStats } from '@/types/vocab';
import { Loader2, Medal, X } from 'lucide-react';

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
      className="wb-root fixed inset-0 z-50 flex items-center justify-center bg-[#0b0d18]/80 p-4 outline-none backdrop-blur-sm"
    >
      <TavernBoard
        wrapperClassName="max-w-[600px]"
        className="flex max-h-[90vh] flex-col !p-5 sm:!p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 font-mono text-xs font-extrabold uppercase tracking-[0.14em] text-[#ffd46b]">
              <PixelIcon kind="trophy" className="h-4 w-4" />
              {t(GAME_TABS.find((g) => g.id === game)?.key ?? 'Sinh tồn vô tận')}
            </p>
            <h2 className="mt-1 text-[28px] font-black leading-tight tracking-[-0.03em] text-[#fff3de]">
              {t('Bảng xếp hạng')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Đóng')}
            className="wb-btn flex h-10 w-10 shrink-0 items-center justify-center"
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        </div>

        {stats && (
          <div className="mt-4 grid grid-cols-2 gap-2" role="tablist" aria-label={t('Chế độ xem')}>
            {(['rank', 'records'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={tab === v}
                onClick={() => setTab(v)}
                className={`wb-btn flex h-10 items-center justify-center px-4 text-xs sm:text-[13px] ${
                  tab === v ? 'wb-btn-cta' : ''
                }`}
              >
                {v === 'rank' ? t('Đua top') : t('Kỷ lục của bạn')}
              </button>
            ))}
          </div>
        )}

        {tab === 'records' && stats ? (
          <div className="mt-4 flex-1 overflow-y-auto pr-1">
            <dl data-testid="records" className="grid grid-cols-2 gap-2.5">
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
                  <div key={label} className="wb-row-box p-4">
                    <dt className="text-[12px] font-semibold text-[#d6bfa3]">{label}</dt>
                    <dd className="mt-1.5 text-[24px] font-black tabular-nums text-[#ffd46b]">{value}</dd>
                  </div>
                ));
              })()}
            </dl>
          </div>
        ) : (
          <>
            <div className="mt-2.5 flex flex-wrap gap-2" role="tablist" aria-label={t('Trò chơi')}>
              {GAME_TABS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  role="tab"
                  aria-selected={game === g.id}
                  onClick={() => setGame(g.id)}
                  className={`wb-btn flex h-9 items-center px-4 text-xs ${
                    game === g.id ? 'wb-btn-cta' : ''
                  }`}
                >
                  {t(g.key)}
                </button>
              ))}
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2" role="tablist">
              {(['week', 'all'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  role="tab"
                  aria-selected={period === p}
                  onClick={() => setPeriod(p)}
                  className={`wb-btn flex h-10 items-center justify-center px-4 text-xs sm:text-[13px] ${
                    period === p ? 'wb-btn-cta' : ''
                  }`}
                >
                  {p === 'week' ? t('Tuần này') : t('Mọi thời đại')}
                </button>
              ))}
            </div>

            {period === 'week' && (
              <p className="mt-2.5 text-xs text-[#d6bfa3]">{t('Đặt lại vào thứ Hai 00:00 UTC.')}</p>
            )}

            <div className="mt-3 min-h-36 flex-1 overflow-y-auto pr-1">
              {loading ? (
                <p className="flex items-center justify-center gap-2 py-10 text-sm text-[#d6bfa3]">
                  <Loader2 className="h-4 w-4 animate-spin" /> {t('Đang tải…')}
                </p>
              ) : data?.error ? (
                <p className="py-10 text-center text-sm text-[#fca5a5]">
                  {t('Không tải được bảng xếp hạng. Kiểm tra kết nối mạng.')}
                </p>
              ) : data && data.rows.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#e8d5bc]">
                  {t('Chưa có ai trên bảng. Hãy là người đầu tiên!')}
                </p>
              ) : (
                <ol className="space-y-2">
                  {data?.rows.map((r) => (
                    <li
                      key={r.rank}
                      className={`flex min-h-[46px] items-center gap-3 px-4 py-2 text-sm transition ${
                        r.is_me ? 'wb-row-highlight font-bold text-[#fff3de]' : 'wb-row-box text-[#fff3de]'
                      }`}
                    >
                      <span className={`flex w-7 justify-center font-bold tabular-nums ${medal(r.rank) || 'text-[#d6bfa3]'}`}>
                        {r.rank <= 3 ? <Medal className="h-5 w-5" /> : r.rank}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{r.display_name}</span>
                      <span className="font-extrabold tabular-nums text-[#ffd46b]">{r.score}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </>
        )}

        <ChainDivider className="my-3.5" />

        <div className="text-xs font-medium text-[#d6bfa3]">
          {tab === 'records' ? (
            <p>{t('Kỷ lục lưu ngay trên máy của bạn, không cần đăng nhập.')}</p>
          ) : !signedIn ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{t('Đăng nhập để ghi tên mình lên bảng xếp hạng.')}</span>
              <button type="button" onClick={onSignIn} className="wb-btn wb-btn-cta shrink-0 px-4 py-1.5 text-xs">
                {t('Đăng nhập')}
              </button>
            </div>
          ) : data && !loading && !inTop && data.me ? (
            <p className="text-[#fff3de]">
              {t('Hạng của bạn')}: <span className="font-bold tabular-nums text-[#ffd46b]">#{data.me.rank}</span> ·{' '}
              <span className="font-bold tabular-nums text-[#ffd46b]">{data.me.score}</span>
            </p>
          ) : (
            <p>{t('Điểm của bạn được gửi tự động sau mỗi ván.')}</p>
          )}
        </div>
      </TavernBoard>
    </div>
  );
};
