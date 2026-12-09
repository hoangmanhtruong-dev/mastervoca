'use client';

import React, { useMemo } from 'react';
import { useDialog } from '@/hooks/useDialog';
import { GAMES } from '@/games/registry';
import type { GameDefinition, GameId } from '@/games/types';
import type { Topic } from '@/types/vocab';
import { useLocale } from '@/i18n/LocaleProvider';
import { topicGameSupport, type SupportKind } from '@/lib/games/gameSupport';
import { GAME_COLOR } from '@/config/gameColors';
import { Lock, Play, X } from 'lucide-react';

interface PracticeModalProps {
  topic: Topic;
  isPro: boolean;
  /** Game đã chọn trước ở trung tâm game (nếu có) */
  preferredGame?: GameId;
  onPlay: (game: GameDefinition) => void;
  onClose: () => void;
}

const NOUN_KEY: Record<SupportKind, string> = {
  words: 'từ',
  phrases: 'cụm từ đi kèm',
  sentences: 'câu ví dụ dùng được',
  spellable: 'từ chỉ gồm chữ cái',
  gridable: 'từ ghép được vào lưới',
};

/** Danh sách trò chơi luyện tập cho một chủ đề; trò nào chủ đề không đủ dữ liệu thì mờ đi kèm lý do */
export const PracticeModal: React.FC<PracticeModalProps> = ({ topic, isPro, preferredGame, onPlay, onClose }) => {
  const dialogRef = useDialog(onClose);
  const { t, locale } = useLocale();

  const rows = useMemo(() => {
    const list = GAMES.filter((g) => g.source === 'topic').map((g) => ({ game: g, support: topicGameSupport(g.id, topic.words) }));
    // Trò chơi được đứng trước trò thiếu dữ liệu; trong nhóm chơi được, game đã chọn trước ở trung tâm game lên đầu
    return list.sort((a, b) => {
      if (a.support.ok !== b.support.ok) return a.support.ok ? -1 : 1;
      if (a.game.id === preferredGame) return -1;
      if (b.game.id === preferredGame) return 1;
      return 0;
    });
  }, [topic, preferredGame]);
  const playable = rows.filter((r) => r.support.ok).length;

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t('Luyện tập: {topic}', { topic: topic.title })} tabIndex={-1} className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm outline-none sm:items-center sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-[36px] bg-bg text-ink shadow-2xl sm:rounded-[36px]">
        <div className="flex items-start justify-between gap-3 px-6 pb-3 pt-6 sm:px-8 sm:pt-8">
          <div className="min-w-0">
            <p className="widget-label">{t('Luyện tập')}</p>
            <h2 className="mt-1 text-[30px] font-extrabold leading-tight tracking-[-0.03em]">{topic.title}</h2>
            {locale === 'vi' && <p className="mt-0.5 text-[15px] font-semibold text-[var(--meaning)]">{topic.titleVi}</p>}
            <p className="mt-2 inline-flex rounded-full bg-surface px-3 py-1 text-[12px] font-semibold text-muted">{t('Chủ đề này chơi được {n}/{m} trò', { n: playable, m: rows.length })}</p>
          </div>
          <button onClick={onClose} aria-label={t('Đóng')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface transition hover:bg-soft active:scale-95">
            <X className="h-5 w-5" />
          </button>
        </div>

        <ul className="grid gap-3 overflow-y-auto px-6 pb-6 pt-2 sm:grid-cols-2 sm:px-8 sm:pb-8 lg:grid-cols-3">
          {rows.map(({ game, support }, i) => {
            const locked = game.access === 'pro' && !isPro;
            const noun = t(NOUN_KEY[support.kind]);
            const partial = support.ok && support.kind !== 'words' && support.have < support.total;
            const color = GAME_COLOR[game.id];
            const chosen = game.id === preferredGame && support.ok;
            return (
              <li key={game.id} className="rise" style={{ '--i': Math.min(i, 12) } as React.CSSProperties}>
                <button
                  disabled={!support.ok}
                  onClick={() => onPlay(game)}
                  style={support.ok ? { background: color.bg, color: color.ink } : undefined}
                  className={`group relative flex h-full min-h-[150px] w-full flex-col rounded-[28px] p-4 text-left transition ${
                    support.ok ? 'hover:-translate-y-0.5 hover:brightness-105 active:scale-[0.98]' : 'cursor-not-allowed bg-surface text-muted opacity-70'
                  } ${chosen ? 'ring-4 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--bg)]' : ''}`}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl" style={{ background: support.ok ? 'rgb(0 0 0 / 0.14)' : 'var(--soft)' }}>
                      <game.icon className="h-5 w-5" />
                    </span>
                  </span>
                  <span className="mt-3 block text-[17px] font-extrabold leading-tight tracking-[-0.02em]">{t(game.nameKey)}</span>
                  <span className="mt-1 line-clamp-2 block text-[12px] font-medium leading-snug opacity-80">{t(game.descKey)}</span>
                    <span className="absolute right-4 top-4 flex flex-wrap items-center justify-end gap-1.5">
                      {chosen && <span className="rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-bold" style={{ color: color.ink }}>{t('Đã chọn')}</span>}
                      {game.access === 'pro' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-bold">
                          {locked && <Lock className="h-2.5 w-2.5" />}PRO
                        </span>
                      )}
                    </span>
                  <span className="mt-auto flex items-end justify-between gap-2 pt-3">
                    <span className="min-w-0 text-[12px] font-bold">
                      {!support.ok && <span className="block text-bad">{t('Chủ đề này chưa đủ {noun}: có {have}, cần {need}.', { noun, have: support.have, need: support.need })}</span>}
                      {partial && <span className="block opacity-90">{t('Dùng được {have}/{total} {noun}', { have: support.have, total: support.total, noun })}</span>}
                    </span>
                    {support.ok && (
                      <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/20 transition group-hover:scale-110">
                        <Play className="h-4 w-4 fill-current" />
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};
