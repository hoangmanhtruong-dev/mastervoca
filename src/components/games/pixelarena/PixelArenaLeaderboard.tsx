'use client';

import React, { useMemo, useState } from 'react';
import '../weeklyboss/bossLeaderboard.css';
import { useLocale } from '@/i18n/LocaleProvider';
import { isoWeekKey, localDateString } from '@/lib/core/dates';
import { formatInt } from '@/lib/core/format';
import {
  buildArenaSampleLeaderboard,
  loadArenaFamilyLeaderboard,
  loadArenaMeta,
  type PixelArenaFamilyEntry,
  type PixelArenaId,
  type PixelArenaSampleEntry,
} from '@/lib/games/pixelArenaMeta';
import {
  buildChallengeCaption,
  buildChallengeUrl,
  type ChallengeGame,
  type ChallengePayloadV1,
} from '@/lib/viral/challengeLink';
import { shareCanvasOrLink } from '@/services/shareService';

export interface PixelArenaLeaderboardProps {
  arenaId: PixelArenaId;
  arenaTitle: string;
  weekKey?: string;
  userScore: number;
  userName?: string;
  /** Nhãn cho chỉ số phụ (vd: 'Tầng', 'Quãng đường', 'Chuỗi ngày') */
  metricLabel?: string;
  /** Đơn vị cho điểm (mặc định 'điểm') */
  scoreUnit?: string;
  familyEntries?: PixelArenaFamilyEntry[];
  sampleEntries?: PixelArenaSampleEntry[];
  defaultTab?: 'family' | 'week';
  onPlayNow?: () => void;
}

const PixelCrown: React.FC<{ className?: string }> = ({ className = 'h-6 w-7' }) => (
  <svg viewBox="0 0 12 10" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <rect x="1" y="3" width="2" height="5" fill="#ffd573" />
    <rect x="5" y="1" width="2" height="7" fill="#ffd573" />
    <rect x="9" y="3" width="2" height="5" fill="#ffd573" />
    <rect x="1" y="5" width="10" height="4" fill="#f2a84b" />
    <rect x="2" y="7" width="8" height="1" fill="#e85642" />
  </svg>
);

const PixelMedal: React.FC<{ rank: number }> = ({ rank }) => {
  if (rank === 1) return <PixelCrown className="h-4 w-5 shrink-0" />;
  const fill = rank === 2 ? '#d9e3e8' : '#d48854';
  const rim = rank === 2 ? '#6b85a8' : '#8c4a27';
  return (
    <svg viewBox="0 0 12 12" shapeRendering="crispEdges" className="h-4 w-4 shrink-0" aria-hidden="true">
      <rect x="4" y="1" width="4" height="3" fill={rim} />
      <rect x="3" y="4" width="6" height="6" fill={fill} />
      <rect x="5" y="6" width="2" height="2" fill="#ffffff" />
    </svg>
  );
};

interface UnifiedRow {
  key: string;
  rank: number;
  name: string;
  avatar: string;
  score: number;
  metricValue: number;
  isHighlight: boolean;
}

const AVATAR_POOL = ['🦊', '🐼', '🐯', '🐸', '🦄', '🐙'];

const ARENA_TO_CHALLENGE_GAME: Record<PixelArenaId, ChallengeGame> = {
  'weekly-boss': 'wb',
  wordle: 'wd',
  endless: 'en',
  'lane-runner': 'lr',
};

export const PixelArenaLeaderboard: React.FC<PixelArenaLeaderboardProps> = ({
  arenaId,
  arenaTitle,
  weekKey,
  userScore,
  userName = 'Bạn',
  metricLabel,
  scoreUnit,
  familyEntries,
  sampleEntries,
  defaultTab = 'family',
  onPlayNow,
}) => {
  const { t, locale } = useLocale();
  const [tab, setTab] = useState<'family' | 'week'>(defaultTab);
  const [challengeCopied, setChallengeCopied] = useState(false);
  const resolvedWeekKey = weekKey || isoWeekKey(localDateString());

  const familyList = useMemo(
    () => familyEntries ?? loadArenaFamilyLeaderboard(arenaId, resolvedWeekKey),
    [familyEntries, arenaId, resolvedWeekKey]
  );

  const weekList = useMemo(
    () => sampleEntries ?? buildArenaSampleLeaderboard(arenaId, resolvedWeekKey, userScore, userName),
    [sampleEntries, arenaId, resolvedWeekKey, userScore, userName]
  );

  const rows: UnifiedRow[] = useMemo(() => {
    if (tab === 'family') {
      return familyList.map((e) => ({
        key: `fam-${e.profileId}`,
        rank: e.rank,
        name: e.profileName,
        avatar: e.avatar || '🦊',
        score: e.bestScore,
        metricValue: e.bestMetric,
        isHighlight: e.isCurrentProfile,
      }));
    }
    return weekList.map((e, i) => ({
      key: `wk-${e.name}-${e.rank}-${i}`,
      rank: e.rank,
      name: e.name,
      avatar: e.isUser ? '⭐' : AVATAR_POOL[i % AVATAR_POOL.length],
      score: e.score,
      metricValue: e.metricValue,
      isHighlight: e.isUser,
    }));
  }, [tab, familyList, weekList]);

  const topScore = Math.max(100, ...rows.map((r) => r.score));
  const podium = [rows[1], rows[0], rows[2]].filter((r): r is UnifiedRow => Boolean(r));
  const unitLabel = scoreUnit ?? t('điểm');

  const handleChallenge = async () => {
    const targetEntry = rows.find((r) => r.isHighlight) ?? rows[0];
    if (!targetEntry) return;
    const game = ARENA_TO_CHALLENGE_GAME[arenaId];
    const payload: ChallengePayloadV1 = {
      v: 1,
      g: game,
      n: targetEntry.name || userName,
      a: targetEntry.avatar || '🦊',
      s: Math.max(0, Math.round(targetEntry.score)),
      m: unitLabel,
      ag: loadArenaMeta(arenaId).ageGroup,
      k: resolvedWeekKey,
    };
    const url = buildChallengeUrl(payload, undefined, `lb_${game}`);
    const text = buildChallengeCaption(payload, url);
    const res = await shareCanvasOrLink({
      title: `Thách đấu ${arenaTitle} trên MasterVoca`,
      text,
      url,
    });
    if (res.ok) {
      setChallengeCopied(true);
      setTimeout(() => setChallengeCopied(false), 2000);
    }
  };

  return (
    <div data-testid="pixel-arena-leaderboard" className="tavern-wrap rounded-xl px-4 py-5 sm:px-6 sm:py-6">
      {/* Header */}
      <div className="relative z-10 text-center">
        <p className="inline-flex items-center gap-2 font-mono text-xs font-extrabold uppercase tracking-[0.14em] text-[#ffd573]">
          <span>🏆</span>
          <span>
            {arenaTitle} · {resolvedWeekKey}
          </span>
        </p>
        <h2 className="px-title-shadow mt-1 text-2xl font-black tracking-tight text-[#fff2d6] sm:text-3xl">
          ⚔ {t('Bảng xếp hạng')} ⚔
        </h2>
      </div>

      {/* Guild Wooden Board */}
      <section className="px-board relative z-10 mt-5 p-4 sm:p-5">
        <span className="px-rivet left-2 top-2" aria-hidden="true" />
        <span className="px-rivet right-2 top-2" aria-hidden="true" />
        <span className="px-rivet bottom-2 left-2" aria-hidden="true" />
        <span className="px-rivet bottom-2 right-2" aria-hidden="true" />

        {/* Tabs: Gia đình / Máy này & Tuần này */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label={t('Chế độ bảng xếp hạng')}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'family'}
              data-testid="pa-tab-family"
              onClick={() => setTab('family')}
              className={`px-4 py-2 text-xs sm:text-sm ${tab === 'family' ? 'px-btn-gold' : 'px-btn'}`}
            >
              {t('Gia đình / Máy này')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'week'}
              data-testid="pa-tab-week"
              onClick={() => setTab('week')}
              className={`px-4 py-2 text-xs sm:text-sm ${tab === 'week' ? 'px-btn-gold' : 'px-btn'}`}
            >
              {t('Tuần này')}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {rows.length > 0 && (
              <button
                type="button"
                data-testid="pa-lb-challenge-btn"
                onClick={() => void handleChallenge()}
                className="px-btn border-[#ffd573] bg-[#5c2c16] px-3 py-2 text-xs font-black text-[#ffd573] sm:text-sm"
              >
                {challengeCopied ? `✓ ${t('Đã sao chép')}` : `⚔️ ${t('Thách đấu')}`}
              </button>
            )}
            {onPlayNow && (
              <button
                type="button"
                data-testid="pa-lb-play-btn"
                onClick={onPlayNow}
                className="px-btn-gold px-3.5 py-2 text-xs sm:text-sm"
              >
                {t('Vào đấu ngay')} →
              </button>
            )}
          </div>
        </div>

        {/* Status Banner */}
        <div className="px-inset mt-3.5 flex items-center gap-2.5 px-3.5 py-2 text-xs font-bold text-[#c9b095]">
          <span aria-hidden="true">{tab === 'family' ? '👨‍👩‍👧‍👦' : '🛡️'}</span>
          <span>
            {tab === 'family'
              ? t('BXH Gia đình / Máy này · Điểm cao nhất tuần của các hồ sơ trên thiết bị, bằng điểm đồng hạng.')
              : t('Bảng mẫu tuần này (ngoại tuyến) · Điểm cao nhất, bằng điểm đồng hạng.')}
          </span>
        </div>

        {/* Podium Top 3 */}
        {podium.length > 0 && (
          <div
            className="mt-5 grid grid-cols-3 items-end gap-2.5 text-center sm:gap-4"
            data-testid="pa-podium"
          >
            {podium.map((entry, idx) => {
              const isFirst = idx === 1 || (podium.length === 1 && idx === 0);
              const isSecond = podium.length > 1 && idx === 0;
              const pedestalStyle = isFirst
                ? 'h-20 bg-gradient-to-b from-[#f2a84b] to-[#b86824] text-[#1b100b]'
                : isSecond
                ? 'h-14 bg-gradient-to-b from-[#9aa7b8] to-[#5e6a7a] text-[#120a07]'
                : 'h-11 bg-gradient-to-b from-[#b87144] to-[#6e3d20] text-[#fff2d6]';

              return (
                <div key={`pod-${entry.key}-${idx}`} className="flex flex-col items-center">
                  {isFirst && (
                    <div className="px-crown-bob mb-1">
                      <PixelCrown />
                    </div>
                  )}
                  <div
                    className={`flex items-center justify-center border-[3px] bg-[#261812] ${
                      isFirst
                        ? 'h-14 w-14 border-[#ffd573] text-2xl sm:h-16 sm:w-16 sm:text-3xl'
                        : 'h-12 w-12 border-[#120a07] text-xl sm:h-14 sm:w-14 sm:text-2xl'
                    }`}
                  >
                    <span aria-hidden="true">{entry.avatar}</span>
                  </div>
                  <p className="mt-1.5 max-w-full truncate text-xs font-extrabold sm:text-sm">
                    {entry.name}
                  </p>
                  <p className="font-mono text-xs font-black text-[#ffd573] tabular-nums">
                    {formatInt(entry.score, locale)} {unitLabel}
                  </p>
                  <div
                    className={`mt-1.5 flex w-full items-center justify-center border-[3px] border-[#120a07] font-mono text-base font-black ${pedestalStyle}`}
                  >
                    #{entry.rank}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Ranked List */}
        <div className="mt-5 space-y-2" data-testid="pa-list">
          {rows.length === 0 ? (
            <div
              data-testid="pa-empty"
              className="px-inset p-4 text-center text-xs font-semibold text-[#c9b095]"
            >
              {t('Chưa có hồ sơ nào ghi điểm trên máy này trong tuần. Hãy chơi 1 lượt để lên bảng nhé!')}
            </div>
          ) : (
            rows.map((entry) => {
              const pct = Math.min(100, Math.round((entry.score / topScore) * 100));
              const rowBg = entry.isHighlight
                ? 'bg-[#4e3224] border-[#ffd573]'
                : entry.rank === 1
                ? 'bg-[#3d291b] border-[#b86824]'
                : 'bg-[#261812] border-[#120a07]';

              return (
                <div
                  key={entry.key}
                  data-highlight={entry.isHighlight ? 'true' : 'false'}
                  className={`flex items-center gap-3 border-2 px-3 py-2.5 ${rowBg}`}
                >
                  <div className="flex w-7 items-center justify-center">
                    {entry.isHighlight ? (
                      <span className="px-cursor-blink font-mono text-sm font-black text-[#ffd573]">
                        ▶
                      </span>
                    ) : (
                      <PixelMedal rank={entry.rank} />
                    )}
                  </div>

                  <span className="w-8 font-mono text-xs font-black text-[#ffd573]">#{entry.rank}</span>

                  <div className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#120a07] bg-[#1b120e] text-lg">
                    <span aria-hidden="true">{entry.avatar}</span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-extrabold text-[#fff2d6]">
                        {entry.name}
                      </span>
                      {entry.isHighlight && (
                        <span className="bg-[#ffd573] px-1.5 py-0.5 text-[10px] font-black uppercase text-[#1b100b]">
                          {tab === 'family' ? t('Hồ sơ hiện tại') : t('Bạn')}
                        </span>
                      )}
                      {metricLabel && entry.metricValue > 0 && (
                        <span className="font-mono text-[11px] font-bold text-[#c9b095]">
                          {metricLabel}: {formatInt(entry.metricValue, locale)}
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 h-2.5 w-full border border-[#120a07] bg-[#150c08]">
                      <div
                        className="h-full transition-all"
                        style={{
                          width: `${pct}%`,
                          background: entry.isHighlight
                            ? '#ffd573'
                            : entry.rank === 1
                            ? '#f2a84b'
                            : '#9a7b61',
                        }}
                      />
                    </div>
                  </div>

                  <span className="font-mono text-sm font-black text-[#fff2d6] tabular-nums">
                    {formatInt(entry.score, locale)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
