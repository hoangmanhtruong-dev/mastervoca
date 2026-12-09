'use client';

import React, { useEffect, useState } from 'react';
import { useDialog } from '@/hooks/useDialog';
import { useLocale } from '@/i18n/LocaleProvider';
import { TIER_COLORS, TIER_NAMES, timeLeft, zoneOf, type LeagueData } from '@/services/leagueService';
import { Mascot } from '@/components/widgets/Mascot';
import { ArrowDown, ArrowUp, RefreshCw, Trophy, X } from 'lucide-react';

interface LeagueModalProps {
  league: LeagueData | null;
  status: 'idle' | 'loading' | 'ok' | 'error';
  onRefresh: () => void;
  onClose: () => void;
}

/** Huy hiệu hạng: vòng tròn màu của hạng kèm tên */
export const TierBadge: React.FC<{ tier: number; className?: string }> = ({ tier, className = '' }) => {
  const { t } = useLocale();
  const i = Math.min(TIER_COLORS.length - 1, Math.max(0, tier));
  return (
    <span data-testid="tier-badge" data-tier={i} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-extrabold ${className}`} style={{ background: `color-mix(in srgb, ${TIER_COLORS[i]} 22%, transparent)`, color: `color-mix(in srgb, ${TIER_COLORS[i]} 70%, var(--ink))` }}>
      <Trophy aria-hidden className="h-3.5 w-3.5" style={{ color: TIER_COLORS[i] }} />
      {t(TIER_NAMES[i])}
    </span>
  );
};

/** Kết quả tuần trước: lên hạng, giữ hạng hay xuống hạng */
const LastResult: React.FC<{ league: LeagueData }> = ({ league }) => {
  const { t } = useLocale();
  const r = league.lastResult;
  if (!r) return null;
  const up = r.tierAfter > r.tierBefore;
  const down = r.tierAfter < r.tierBefore;
  return (
    <div data-testid="last-result" data-outcome={up ? 'up' : down ? 'down' : 'same'} className="flex items-center gap-4 rounded-[26px] bg-surface p-4">
      <Mascot mood={up ? 'cheer' : down ? 'sad' : 'happy'} size={64} />
      <div className="min-w-0">
        <p className="text-[15px] font-extrabold">
          {up ? t('Chúc mừng! Bạn đã lên hạng {tier}', { tier: t(TIER_NAMES[r.tierAfter]) }) : down ? t('Tuần trước bạn xuống hạng {tier}', { tier: t(TIER_NAMES[r.tierAfter]) }) : t('Bạn giữ hạng {tier}', { tier: t(TIER_NAMES[r.tierAfter]) })}
        </p>
        <p className="mt-0.5 text-[12px] font-medium text-muted">{t('Tuần trước: hạng {r}/{n}', { r: r.rank, n: r.size })}</p>
      </div>
    </div>
  );
};

/** Giải đấu tuần: bảng xếp hạng nhóm ~30 người, vùng lên hạng (xanh) và xuống hạng (đỏ), đếm ngược tới hết tuần */
export const LeagueModal: React.FC<LeagueModalProps> = ({ league, status, onRefresh, onClose }) => {
  const { t } = useLocale();
  const dialogRef = useDialog(onClose);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  const left = league ? timeLeft(league.endsAt, now) : null;

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t('Giải đấu tuần')} tabIndex={-1} className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm outline-none sm:items-center sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-xl flex-col overflow-hidden rounded-t-[36px] bg-bg text-ink shadow-2xl sm:rounded-[36px]">
        <div className="flex items-start justify-between gap-3 px-6 pb-3 pt-6 sm:px-8 sm:pt-8">
          <div className="min-w-0">
            <p className="widget-label">{t('Giải đấu tuần')}</p>
            <h2 className="mt-1 flex flex-wrap items-center gap-3 text-[28px] font-extrabold leading-tight tracking-[-0.03em]">
              {league ? <TierBadge tier={league.tier} className="!text-[16px]" /> : t('Giải đấu')}
            </h2>
            {league && left && (
              <p data-testid="time-left" className="mt-1.5 text-[13px] font-semibold text-muted">
                {t('Còn {d} ngày {h} giờ tới khi chốt tuần', { d: left.days, h: left.hours })}
              </p>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onRefresh} aria-label={t('Làm mới')} disabled={status === 'loading'} className="flex h-11 w-11 items-center justify-center rounded-full bg-surface transition hover:bg-soft active:scale-95 disabled:opacity-50">
              <RefreshCw aria-hidden className={`h-4 w-4 ${status === 'loading' ? 'animate-spin' : ''}`} />
            </button>
            <button type="button" onClick={onClose} aria-label={t('Đóng')} className="flex h-11 w-11 items-center justify-center rounded-full bg-surface transition hover:bg-soft active:scale-95">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="space-y-3 overflow-y-auto px-6 pb-6 pt-2 sm:px-8 sm:pb-8">
          {!league ? (
            <p role="status" className="rounded-[26px] bg-surface p-6 text-center text-[14px] font-medium text-muted">
              {status === 'error' ? t('Không tải được giải đấu. Kiểm tra mạng rồi thử lại.') : t('Đang tải giải đấu…')}
            </p>
          ) : (
            <>
              <LastResult league={league} />
              {!league.joined ? (
                <div data-testid="not-joined" className="rounded-[26px] bg-surface p-6 text-center">
                  <Mascot mood="wave" size={88} className="mx-auto" />
                  <p className="mt-2 text-[16px] font-extrabold">{t('Kiếm XP để vào giải đấu tuần này')}</p>
                  <p className="mt-1 text-[13px] font-medium text-muted">{t('Học từ hoặc chơi một ván. Bạn sẽ được xếp vào nhóm khoảng 30 người cùng hạng.')}</p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2 text-[12px] font-semibold" data-testid="league-legend">
                    {league.promote > 0 && league.tier < 3 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#30D158]/15 px-3 py-1 text-ok">
                        <ArrowUp aria-hidden className="h-3 w-3" />
                        {t('Top {n} lên hạng', { n: league.promote })}
                      </span>
                    )}
                    {league.demote > 0 && league.tier > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FF453A]/15 px-3 py-1 text-bad">
                        <ArrowDown aria-hidden className="h-3 w-3" />
                        {t('{n} người cuối xuống hạng', { n: league.demote })}
                      </span>
                    )}
                  </div>
                  <ol className="space-y-1.5" aria-label={t('Bảng xếp hạng')} data-testid="standings">
                    {league.standings.map((r) => {
                      const zone = zoneOf(r.rank, league);
                      return (
                        <li key={r.rank} data-testid="standing" data-me={r.isMe} data-zone={zone} className={`flex items-center gap-3 rounded-[18px] px-4 py-2.5 ${r.isMe ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-surface'}`}>
                          <span className={`w-6 text-center text-[13px] font-extrabold tabular-nums ${zone === 'promote' && !r.isMe ? 'text-ok' : zone === 'demote' && !r.isMe ? 'text-bad' : ''}`}>{r.rank}</span>
                          <span className="min-w-0 flex-1 truncate text-[14px] font-bold">
                            {r.displayName}
                            {r.isMe && <span className="ml-1.5 text-[11px] font-semibold opacity-70">({t('bạn')})</span>}
                          </span>
                          <span className="text-[13px] font-bold tabular-nums">{r.xp} XP</span>
                        </li>
                      );
                    })}
                  </ol>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
