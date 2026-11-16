'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './wordle/wordle.css';
import type { GameProps } from '@/games/types';
import type { LevelBand, VocabWord } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { LEVEL_BANDS } from '@/data/vocabData';
import { isImeKey } from '@/lib/ime';
import { useImeWarning } from '@/hooks/useImeWarning';
import {
  MAX_GUESSES,
  applyResult,
  buildShareText,
  calcWinRate,
  countGuessMatches,
  dailyWord,
  distributionBarPct,
  evaluateGuess,
  guessDotState,
  isStreakMilestone,
  keyStates,
  streakMilestoneName,
  type LetterState,
  type WordleDay,
  type WordleStats,
} from '@/lib/wordle';
import { WordleStore } from '@/lib/wordleStore';
import { GameStatusIsland, IslandChip, IslandStreak, type IslandLevel } from '@/components/island/GameStatusIsland';
import { useIslandNotice } from '@/hooks/useIslandNotice';
import { Ring, WidgetLabel } from '@/components/widgets/primitives';
import { Check, Clock, Copy, Delete, Flame, Lightbulb, Sparkles, X } from 'lucide-react';

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const RULES_STORAGE_KEY = 'study_voca_wordle_rules_seen';

const cellTone: Record<LetterState, string> = {
  correct: 'border-ok bg-ok text-white',
  present: 'border-[#e0a800] bg-[#ffc817] text-[#262c57]',
  absent: 'border-line bg-line text-muted',
};
const keyTone: Record<LetterState, string> = {
  correct: 'bg-ok text-white',
  present: 'bg-[#ffc817] text-[#262c57]',
  absent: 'bg-line text-muted opacity-70',
};

function haptic(pattern: number | number[]) {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    navigator.vibrate(pattern);
  } catch {
    // bỏ qua nếu thiết bị không hỗ trợ
  }
}

interface BoardProps {
  answer: VocabWord;
  date: string;
  band: LevelBand;
  day: WordleDay;
  stats: WordleStats;
  onDayChange: (next: WordleDay) => void;
  onStatsChange: (next: WordleStats) => void;
  onStatsUpdate: GameProps['onStatsUpdate'];
  notify: ReturnType<typeof useIslandNotice>['notify'];
}

/** Bảng chơi của một ngày + một cấp độ */
const WordleBoard: React.FC<BoardProps> = ({
  answer,
  date,
  band,
  day,
  stats,
  onDayChange,
  onStatsChange,
  onStatsUpdate,
  notify,
}) => {
  const { t, meaning } = useLocale();
  const { imeWarning, reportIme } = useImeWarning();
  const target = answer.word;
  const len = target.length;

  const [current, setCurrent] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [copied, setCopied] = useState(false);
  const [revealingRow, setRevealingRow] = useState<number | null>(null);

  const msgTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const revealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const postNoticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dayRef = useRef(day);
  const currentRef = useRef('');

  useEffect(() => {
    dayRef.current = day;
  });

  useEffect(() => {
    return () => {
      if (msgTimer.current) clearTimeout(msgTimer.current);
      if (revealTimer.current) clearTimeout(revealTimer.current);
      if (postNoticeTimer.current) clearTimeout(postNoticeTimer.current);
    };
  }, []);

  const over = day.status !== 'playing';
  const states = useMemo(() => keyStates(day.guesses, target), [day.guesses, target]);

  const flash = useCallback((text: string) => {
    setMessage(text);
    setShake(true);
    haptic(40);
    if (msgTimer.current) clearTimeout(msgTimer.current);
    msgTimer.current = setTimeout(() => {
      setMessage(null);
      setShake(false);
    }, 1500);
  }, []);

  const finishDay = useCallback(
    (next: WordleDay) => {
      const won = next.status === 'won';
      const updated = applyResult(WordleStore.getStats(), date, won, next.guesses.length);
      WordleStore.saveStats(updated, date);
      onStatsChange(updated);

      if (won) {
        soundService.playVictorySound();
        haptic([20, 40, 20]);
        // Thưởng XP theo số lượt còn dư; không tính vào trần từ mỗi ngày của gói Free
        onStatsUpdate(StorageService.recordWordSuccess(answer.id, MAX_GUESSES - next.guesses.length, { countDaily: false }));
        notify({
          kind: 'finish',
          title: t('Chính xác! {n}/6', { n: next.guesses.length }),
          detail: t('Chuỗi {n} ngày liên tiếp', { n: updated.streak }),
        });

        // Mốc chuỗi ngày 3, 7, 14
        if (isStreakMilestone(updated.streak)) {
          if (postNoticeTimer.current) clearTimeout(postNoticeTimer.current);
          postNoticeTimer.current = setTimeout(() => {
            notify({
              kind: 'streak',
              title: streakMilestoneName(updated.streak) ?? t('Mốc chuỗi {n} ngày!', { n: updated.streak }),
              detail: t('Giữ vững phong độ nhé!'),
            });
          }, 2700);
        }
      } else {
        soundService.playErrorSound();
        haptic(60);
        onStatsUpdate(StorageService.recordWordError(answer.id));
        notify({
          kind: 'bad',
          title: t('Đáp án: {w}', { w: target.toUpperCase() }),
          detail: meaning(answer),
        });
      }
      soundService.speakWord(target);
    },
    [answer, date, meaning, notify, onStatsChange, onStatsUpdate, t, target]
  );

  const setGuess = useCallback((next: string) => {
    currentRef.current = next;
    setCurrent(next);
  }, []);

  const submit = useCallback(() => {
    const d = dayRef.current;
    if (d.status !== 'playing') return;
    const cur = currentRef.current;
    if (cur.length !== len) {
      flash(t('Chưa đủ {n} chữ', { n: len }));
      notify({
        kind: 'warn',
        title: t('Chưa đủ {n} chữ', { n: len }),
      });
      return;
    }

    const guesses = [...d.guesses, cur];
    const status: WordleDay['status'] = cur === target ? 'won' : guesses.length >= MAX_GUESSES ? 'lost' : 'playing';
    const next: WordleDay = { guesses, status };
    dayRef.current = next;
    WordleStore.saveDay(date, band, next);
    onDayChange(next);
    setGuess('');

    // Hiệu ứng lật ô lần lượt
    const submittedRowIndex = guesses.length - 1;
    setRevealingRow(submittedRowIndex);
    if (revealTimer.current) clearTimeout(revealTimer.current);
    revealTimer.current = setTimeout(() => {
      setRevealingRow(null);
    }, len * 100 + 500);

    if (status !== 'playing') {
      finishDay(next);
    } else {
      soundService.playHitSound(guesses.length);
      haptic(15);
      const { correct: c, present: p } = countGuessMatches(cur, target);
      notify({
        kind: 'info',
        title: t('{c} chữ đúng vị trí', { c }),
        detail: t('{p} chữ đúng nhưng sai chỗ', { p }),
      });

      // Lượt đoán cuối cùng (lượt thứ 6)
      if (guesses.length === MAX_GUESSES - 1) {
        if (postNoticeTimer.current) clearTimeout(postNoticeTimer.current);
        postNoticeTimer.current = setTimeout(() => {
          notify({
            kind: 'warn',
            title: t('Lượt cuối!'),
          });
          haptic(30);
        }, 1400);
      }
    }
  }, [band, date, finishDay, flash, len, notify, onDayChange, setGuess, t, target]);

  const typeLetter = useCallback(
    (ch: string) => {
      if (dayRef.current.status !== 'playing' || !/^[a-z]$/.test(ch)) return;
      if (currentRef.current.length < len) {
        setGuess(currentRef.current + ch);
        haptic(8);
      }
    },
    [len, setGuess]
  );

  const backspace = useCallback(() => {
    if (dayRef.current.status !== 'playing') return;
    setGuess(currentRef.current.slice(0, -1));
    haptic(10);
  }, [setGuess]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isImeKey(e)) {
        reportIme();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        submit();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      } else if (e.key.length === 1) {
        typeLetter(e.key.toLowerCase());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [submit, backspace, typeLetter, reportIme]);

  const share = async () => {
    const text = buildShareText(date, day.guesses, target, day.status === 'won');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      notify({
        kind: 'info',
        title: t('Đã sao chép kết quả'),
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      flash(t('Không thể sao chép.'));
      notify({
        kind: 'warn',
        title: t('Không thể sao chép.'),
      });
    }
  };

  const rows = Array.from({ length: MAX_GUESSES }, (_, r) => {
    const guess = day.guesses[r];
    if (guess) return { letters: guess.split(''), result: evaluateGuess(guess, target) };
    if (r === day.guesses.length && !over) return { letters: current.padEnd(len, ' ').split(''), result: null };
    return { letters: Array.from({ length: len }, () => ' '), result: null };
  });

  const winRate = calcWinRate(stats.won, stats.played);
  const maxDist = Math.max(1, ...stats.distribution);
  const hintFirst = !over && day.guesses.length >= 3;
  const hintIpa = !over && day.guesses.length >= 5;

  return (
    <div className="flex flex-1 flex-col gap-4 lg:min-h-0 lg:flex-row lg:gap-6 lg:overflow-hidden">
      {/* Cột trái: Lưới đoán từ + Bàn phím ảo / Kết quả */}
      <div className="flex flex-1 flex-col justify-between items-center rounded-[36px] bg-surface p-4 sm:p-6 lg:p-3 xl:p-5 border border-line shadow-card lg:min-h-0">
        {imeWarning && (
          <div role="alert" className="mb-2 w-full rounded-xl border border-sun/60 bg-sun px-4 py-2 text-center text-xs font-bold text-[#262c57]">
            {t('Bàn phím đang ở chế độ bộ gõ (IME). Hãy chuyển sang bàn phím tiếng Anh để chơi.')}
          </div>
        )}

        {/* Lưới đoán từ */}
        <div
          className={`flex w-fit flex-col gap-2 my-auto select-none wd-grid-gap ${shake ? 'fc-shake' : ''}`}
          aria-label={t('Bảng đoán từ')}
          style={{ '--word-len': len } as React.CSSProperties}
        >
          {rows.map((row, r) => {
            const isRevealing = revealingRow === r;
            const isWonRow = day.status === 'won' && r === day.guesses.length - 1;

            return (
              <div key={r} className="flex gap-2 justify-center wd-grid-gap">
                {row.letters.map((ch, i) => {
                  const result = row.result ? row.result[i] : null;
                  const hasLetter = ch.trim().length > 0;
                  const isCurrentRow = !over && r === day.guesses.length;
                  const isLastTyped = isCurrentRow && hasLetter && i === current.length - 1;

                  let cellClass = 'border-line bg-surface text-ink';
                  if (result) cellClass = cellTone[result];
                  else if (hasLetter) cellClass = 'border-accent bg-surface text-ink';

                  let animClass = '';
                  let animStyle: React.CSSProperties = {};
                  if (isRevealing) {
                    animClass = 'wd-cell-reveal';
                    animStyle = { animationDelay: `${i * 100}ms` };
                  } else if (isWonRow) {
                    animClass = 'wd-cell-bounce';
                    animStyle = { animationDelay: `${i * 80}ms` };
                  } else if (isLastTyped) {
                    animClass = 'wd-cell-pop';
                  }

                  return (
                    <div
                      key={i}
                      data-state={result ?? (hasLetter ? 'active' : 'empty')}
                      className={`flex aspect-square w-11 sm:w-13 md:w-14 items-center justify-center rounded-xl border-2 font-mono text-xl sm:text-2xl font-extrabold uppercase transition-colors wd-cell ${cellClass} ${animClass}`}
                      style={animStyle}
                    >
                      {ch.trim()}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Thông báo lỗi / trạng thái */}
        <p
          role="status"
          className="h-5 flex items-center justify-center text-center text-xs sm:text-sm font-semibold text-bad select-none"
        >
          {message}
        </p>

        {/* Khối kết quả khi đã xong hoặc Bàn phím ảo */}
        {over ? (
          <div className="relative w-full max-w-md rounded-2xl border border-line bg-soft p-3.5 sm:p-5 text-center">
            {day.status === 'won' && (
              <div className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 flex items-center gap-1 text-[#FFD60A]">
                <Sparkles className="h-5 w-5 wd-sparkle" />
              </div>
            )}
            <p className={`text-base sm:text-lg font-extrabold ${day.status === 'won' ? 'text-ok' : 'text-bad'}`}>
              {day.status === 'won' ? t('Chính xác! Bạn đoán đúng sau {n} lượt.', { n: day.guesses.length }) : t('Hết lượt. Đáp án là:')}
            </p>
            <p data-testid="wd-result-word" className="mt-1 text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-brand">{target}</p>
            <p className="mt-0.5 font-mono text-xs sm:text-sm text-accent">{answer.ipa}</p>
            <p data-testid="wd-result-meaning" className="mt-1 text-sm sm:text-base font-bold text-ink" style={{ color: 'var(--meaning)' }}>
              {meaning(answer)}
            </p>
            <p className="mt-1 text-xs italic text-muted">&quot;{answer.example}&quot;</p>

            {/* Thông số kết quả: số lượt và chuỗi hiện tại */}
            <div className="mt-2.5 flex items-center justify-center gap-4 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-muted">{t('Lượt đoán')}:</span>
                <span data-testid="wd-result-guesses" className="font-extrabold text-ink">
                  {day.guesses.length}/{MAX_GUESSES}
                </span>
              </div>
              <span className="text-line">|</span>
              <div className="flex items-center gap-1.5">
                <span className="text-muted">{t('Chuỗi hiện tại')}:</span>
                <span data-testid="wd-result-streak" className="flex items-center gap-1 font-extrabold text-brand">
                  {stats.streak}
                  <Flame className="h-3.5 w-3.5 text-[#FFD60A]" />
                </span>
              </div>
            </div>

            {/* Thông báo từ mới vào ngày mai */}
            <p className="mt-2 flex items-center justify-center gap-1.5 text-xs font-semibold text-muted">
              <Clock className="h-3.5 w-3.5" />
              <span>{t('Từ mới vào ngày mai')}</span>
            </p>

            <button
              onClick={share}
              className="mx-auto mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-[#2B5CFF] px-6 text-sm font-bold text-white shadow-sm transition hover:brightness-110 active:scale-95"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? t('Đã sao chép!') : t('Chia sẻ kết quả')}
            </button>
          </div>
        ) : (
          <div className="w-full max-w-md select-none space-y-1.5 wd-key-gap" aria-label={t('Bàn phím ảo')}>
            {ROWS.map((row, ri) => (
              <div key={row} className="flex justify-center gap-1 sm:gap-1.5 wd-key-gap">
                {ri === 2 && (
                  <button
                    onClick={submit}
                    className="h-11 sm:h-12 flex-[1.5] rounded-xl bg-[#2B5CFF] text-xs font-bold text-white shadow-xs transition active:scale-95 wd-key"
                  >
                    {t('Gửi')}
                  </button>
                )}
                {row.split('').map((k) => (
                  <button
                    key={k}
                    aria-label={k.toUpperCase()}
                    onClick={() => typeLetter(k)}
                    className={`h-11 sm:h-12 flex-1 rounded-xl text-sm font-bold uppercase transition-all duration-200 active:scale-95 shadow-xs wd-key ${
                      states[k] ? keyTone[states[k]] : 'bg-soft text-ink hover:bg-line'
                    }`}
                  >
                    {k}
                  </button>
                ))}
                {ri === 2 && (
                  <button
                    onClick={backspace}
                    aria-label={t('Xoá chữ')}
                    className="flex h-11 sm:h-12 flex-[1.5] items-center justify-center rounded-xl bg-soft text-ink shadow-xs transition active:scale-95 hover:bg-line wd-key"
                  >
                    <Delete className="h-4 w-4 sm:h-5 sm:w-5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Cột phải: Gợi ý nghĩa + 6 widget Bento */}
      <div className="flex flex-col gap-2.5 lg:gap-2 xl:gap-3 lg:w-80 xl:w-96 lg:min-h-0 lg:overflow-y-auto">
        {/* Thẻ Gợi ý nghĩa */}
        <div className="rounded-[26px] border border-line bg-surface p-3 sm:p-4 lg:p-3 xl:p-4 shadow-card">
          <p className="text-xs font-bold uppercase tracking-wider text-muted">{t('Gợi ý')}</p>
          <p className="mt-1 text-base font-bold leading-snug" style={{ color: 'var(--meaning)' }}>
            {meaning(answer)}
          </p>
          <p className="mt-1 text-xs text-muted">
            {t('{n} chữ cái', { n: len })} · {answer.partOfSpeech}
            {hintFirst && (
              <>
                {' · '}
                {t('Chữ đầu')}: <span className="font-extrabold uppercase text-accent">{target[0]}</span>
              </>
            )}
            {hintIpa && <> · {answer.ipa}</>}
          </p>
        </div>

        {/* Lưới 6 widget thông số Bento */}
        <div className="grid grid-cols-2 gap-2.5 lg:gap-2 xl:gap-3 lg:auto-rows-min">
          {/* 1. Chuỗi hiện tại */}
          <section
            data-testid="wd-stat-streak"
            className="widget flex flex-col justify-between rounded-[26px] p-3 sm:p-4 lg:p-2.5 xl:p-3.5 bg-soft border border-line/40"
          >
            <div className="flex items-center justify-between">
              <WidgetLabel>{t('Chuỗi hiện tại')}</WidgetLabel>
              <Flame className="h-4 w-4 text-[#FFD60A]" />
            </div>
            <div className="my-1">
              <span className="widget-num text-2xl sm:text-3xl font-extrabold" style={{ color: 'var(--meaning)' }}>
                {stats.streak}
              </span>
            </div>
            <p className="text-[11px] font-semibold text-muted">
              {streakMilestoneName(stats.streak) ?? t('ngày liên tiếp')}
            </p>
          </section>

          {/* 2. Chuỗi dài nhất */}
          <section
            data-testid="wd-stat-best"
            className="widget flex flex-col justify-between rounded-[26px] p-3 sm:p-4 lg:p-2.5 xl:p-3.5 bg-soft border border-line/40"
          >
            <WidgetLabel>{t('Chuỗi dài nhất')}</WidgetLabel>
            <div className="my-1">
              <span className="widget-num text-2xl sm:text-3xl font-extrabold text-ink">{stats.best}</span>
            </div>
            <p className="text-[11px] font-semibold text-muted">{t('Kỷ lục cá nhân')}</p>
          </section>

          {/* 3. Tỉ lệ thắng */}
          <section
            data-testid="wd-stat-winrate"
            className="widget flex flex-col items-center justify-center rounded-[26px] p-3 sm:p-4 lg:p-2.5 xl:p-3.5 text-center bg-soft border border-line/40"
          >
            <WidgetLabel>{t('Tỉ lệ thắng')}</WidgetLabel>
            <div className="mt-1" aria-hidden="true">
              <Ring value={winRate / 100} size={58} stroke={6} color="var(--ok)">
                <span className="widget-num text-sm sm:text-base font-extrabold text-ink">{winRate}%</span>
              </Ring>
            </div>
            <p className="mt-1 text-[10px] font-semibold text-muted">
              {stats.won}/{stats.played} {t('ván')}
            </p>
          </section>

          {/* 4. Đã chơi */}
          <section
            data-testid="wd-stat-played"
            className="widget flex flex-col justify-between rounded-[26px] p-3 sm:p-4 lg:p-2.5 xl:p-3.5 bg-soft border border-line/40"
          >
            <WidgetLabel>{t('Đã chơi')}</WidgetLabel>
            <div className="my-1">
              <span className="widget-num text-2xl sm:text-3xl font-extrabold text-ink">{stats.played}</span>
            </div>
            <p className="text-[11px] font-semibold text-muted">{t('Tổng số ván')}</p>
          </section>

          {/* 5. Phân bố lượt đoán */}
          <section
            data-testid="wd-stat-distribution"
            className="widget flex flex-col justify-between rounded-[26px] p-3 sm:p-4 lg:p-2.5 xl:p-3.5 bg-soft border border-line/40"
          >
            <WidgetLabel>{t('Phân bố lượt đoán')}</WidgetLabel>
            <div className="my-1 space-y-0.5 lg:space-y-0.5" aria-hidden="true">
              {stats.distribution.map((count, i) => {
                const isTodayWonRow = day.status === 'won' && day.guesses.length === i + 1;
                const pct = distributionBarPct(count, maxDist);
                return (
                  <div key={i} className="flex items-center gap-1.5 text-[10px]">
                    <span className="w-2.5 text-right font-mono text-muted">{i + 1}</span>
                    <div className="h-2.5 lg:h-2 xl:h-2.5 flex-1 rounded bg-line overflow-hidden">
                      <div
                        className={`flex h-full items-center justify-end rounded px-1 text-[8px] font-bold text-white transition-all ${
                          isTodayWonRow ? 'bg-ok' : 'bg-accent'
                        }`}
                        style={{ width: `${Math.max(count ? 12 : 0, pct)}%` }}
                      >
                        {count > 0 ? count : ''}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] font-semibold text-muted">{t('Lượt 1 đến 6')}</p>
          </section>

          {/* 6. Hôm nay */}
          <section
            data-testid="wd-stat-today"
            className="widget flex flex-col justify-between rounded-[26px] p-3 sm:p-4 lg:p-2.5 xl:p-3.5 bg-soft border border-line/40"
          >
            <WidgetLabel>{t('Hôm nay')}</WidgetLabel>
            <div className="my-1">
              {day.status === 'won' ? (
                <div className="flex items-center gap-1 text-ok">
                  <Check className="h-4 w-4" />
                  <span className="widget-num text-sm sm:text-base font-extrabold">{t('Thắng ({n}/6)', { n: day.guesses.length })}</span>
                </div>
              ) : day.status === 'lost' ? (
                <div className="flex items-center gap-1 text-bad">
                  <X className="h-4 w-4" />
                  <span className="widget-num text-sm sm:text-base font-extrabold">{t('Thua (6/6)')}</span>
                </div>
              ) : (
                <span className="widget-num text-sm sm:text-base font-extrabold text-brand">
                  {t('Đang chơi ({n}/6)', { n: day.guesses.length })}
                </span>
              )}
            </div>
            <p className="text-[11px] font-semibold text-muted">
              {day.status === 'won'
                ? t('Xuất sắc!')
                : day.status === 'lost'
                ? t('Hẹn ngày mai')
                : t('Còn {n} lượt', { n: MAX_GUESSES - day.guesses.length })}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};

/** Đoán từ mỗi ngày: một từ theo cấp độ, 6 lượt đoán, chuỗi ngày thắng liên tiếp. Không tính vào trần từ mỗi ngày của gói Free. */
const WordleGame: React.FC<GameProps> = ({ words, band: initialBand, onStatsUpdate, onExit }) => {
  const { t } = useLocale();
  const [band, setBand] = useState<LevelBand>(initialBand ?? '0-3.0');
  const [date] = useState(() => StorageService.getToday());
  const [stats, setStats] = useState<WordleStats>(() => WordleStore.getStats());
  const [day, setDay] = useState<WordleDay>(() => WordleStore.getDay(date, initialBand ?? '0-3.0'));
  const { notice, notify } = useIslandNotice();
  const [showRules, setShowRules] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return !localStorage.getItem(RULES_STORAGE_KEY);
    } catch {
      return false;
    }
  });

  const closeRules = useCallback(() => {
    setShowRules(false);
    try {
      localStorage.setItem(RULES_STORAGE_KEY, 'true');
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!showRules) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRules();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showRules, closeRules]);

  const answer = useMemo(() => dailyWord(words, band, date), [words, band, date]);
  const target = answer?.word ?? '';
  const isLastGuess = day.status === 'playing' && day.guesses.length === MAX_GUESSES - 1;
  const islandLevel: IslandLevel = isLastGuess ? 'warn' : 'ok';

  const handleBandSelect = (newBand: LevelBand) => {
    setBand(newBand);
    setDay(WordleStore.getDay(date, newBand));
  };

  return (
    <main className="animate-fade-in mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-4 sm:px-6 lg:flex-none lg:h-screen lg:overflow-hidden lg:py-3">
      {/* Hàng đầu: Nút Thoát, Dynamic Island, Ngày */}
      <div className="relative flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <button
          onClick={onExit}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-sm font-semibold text-muted transition hover:text-ink active:scale-95"
        >
          <X className="h-4 w-4" />
          {t('Thoát')}
        </button>

        <div className="max-sm:order-3 max-sm:flex max-sm:w-full max-sm:justify-center sm:absolute sm:left-1/2 sm:top-0 sm:-translate-x-1/2">
          <GameStatusIsland
            testIdPrefix="wd"
            ariaLabel={t('Trạng thái trò chơi')}
            left={
              <div className="flex items-center gap-1" aria-label={t('Lượt đoán')}>
                {Array.from({ length: MAX_GUESSES }, (_, i) => {
                  const g = day.guesses[i];
                  const dotState = guessDotState(g, target);
                  return (
                    <span
                      key={i}
                      data-testid={`wd-dot-${i}`}
                      data-state={dotState}
                      className={`wd-dot ${
                        dotState === 'correct'
                          ? 'wd-dot-correct'
                          : dotState === 'present'
                          ? 'wd-dot-present'
                          : dotState === 'absent'
                          ? 'wd-dot-absent'
                          : 'wd-dot-unused'
                      }`}
                    />
                  );
                })}
              </div>
            }
            center={<IslandStreak combo={stats.streak} />}
            right={<IslandChip tint="#5AA2FF">{band}</IslandChip>}
            score={0}
            level={islandLevel}
            notice={notice}
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="wd-help-btn"
            onClick={() => setShowRules(true)}
            aria-label={t('Cách chơi')}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line/60 bg-surface/80 px-3 text-xs font-bold text-muted shadow-xs backdrop-blur-md transition hover:border-accent hover:text-ink active:scale-95 wd-help-pill"
          >
            <span className="font-extrabold text-accent">?</span>
            <span className="hidden sm:inline">{t('Cách chơi')}</span>
          </button>
          <span className="text-sm font-semibold tabular-nums text-muted">{date}</span>
        </div>
      </div>

      {/* Tab chọn cấp độ */}
      <div className="mt-2 lg:mt-10 flex flex-wrap justify-center gap-1.5" role="tablist" aria-label={t('Cấp độ')}>
        {LEVEL_BANDS.map((b) => (
          <button
            key={b.id}
            role="tab"
            aria-selected={band === b.id}
            onClick={() => handleBandSelect(b.id)}
            className={`rounded-full px-3.5 py-1 text-xs font-bold transition active:scale-95 ${
              band === b.id ? 'bg-[#2B5CFF] text-white shadow-xs' : 'bg-soft text-muted hover:text-ink'
            }`}
          >
            {b.title.replace('Band ', '')}
          </button>
        ))}
      </div>

      {/* Khu vực chơi chính */}
      <div className="mt-2.5 lg:mt-3 flex flex-1 flex-col overflow-y-auto lg:min-h-0 lg:overflow-hidden">
        {answer ? (
          <WordleBoard
            key={`${date}|${band}`}
            answer={answer}
            date={date}
            band={band}
            day={day}
            stats={stats}
            onDayChange={setDay}
            onStatsChange={setStats}
            onStatsUpdate={onStatsUpdate}
            notify={notify}
          />
        ) : (
          <p className="mt-10 rounded-2xl border border-line bg-surface p-6 text-center text-muted">
            {t('Cấp độ này chưa có từ phù hợp.')}
          </p>
        )}
      </div>

      {/* Thẻ hướng dẫn Cách chơi */}
      {showRules && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="wd-rules-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeRules();
          }}
        >
          <div
            data-testid="wd-rules-card"
            className="relative w-full max-w-lg rounded-3xl border border-line bg-surface p-5 sm:p-6 shadow-2xl overflow-y-auto max-h-[90vh]"
          >
            {/* Nút đóng X góc trên */}
            <button
              type="button"
              data-testid="wd-rules-close-x"
              onClick={closeRules}
              aria-label={t('Đóng')}
              className="absolute top-4 right-4 inline-flex h-8 w-8 items-center justify-center rounded-full bg-soft text-muted transition hover:text-ink active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="pr-8">
              <h2 id="wd-rules-title" data-testid="wd-rules-title" className="text-xl font-extrabold text-ink">
                {t('Cách chơi')}
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                {t('Luật chơi Đoán từ mỗi ngày (Wordle)')}
              </p>
            </div>

            {/* 3 bước ngắn gọn */}
            <div className="mt-4 space-y-3.5">
              {/* Bước 1 */}
              <div className="rounded-2xl border border-line/60 bg-soft/50 p-3 sm:p-3.5">
                <div className="flex items-center gap-2 font-bold text-sm text-ink">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent text-[11px] font-extrabold text-white">
                    1
                  </span>
                  <span>{t('Mỗi ngày một từ')}</span>
                </div>
                <p className="mt-1.5 text-xs text-muted leading-relaxed">
                  {t('Mỗi ngày chỉ một từ, ai cũng chơi cùng từ, chơi xong đợi ngày mai.')}{' '}
                  {t('Bạn có 6 lượt đoán để tìm ra từ tiếng Anh bí mật theo cấp độ.')}
                </p>
              </div>

              {/* Bước 2 */}
              <div className="rounded-2xl border border-line/60 bg-soft/50 p-3 sm:p-3.5">
                <div className="flex items-center gap-2 font-bold text-sm text-ink">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent text-[11px] font-extrabold text-white">
                    2
                  </span>
                  <span>{t('Đoán từ & màu ô')}</span>
                </div>
                <p className="mt-1 text-xs text-muted">
                  {t('Gõ một từ hợp lệ và nhấn Gửi. Màu sắc các ô sẽ cho bạn manh mối:')}
                </p>

                {/* Hàng ô mẫu H O U S E */}
                <div className="my-2.5 flex items-center justify-center gap-1.5 sm:gap-2 select-none" aria-label="HOUSE">
                  <div
                    data-sample-state="correct"
                    className="flex aspect-square w-10 sm:w-11 items-center justify-center rounded-xl border-2 border-ok bg-ok font-mono text-base sm:text-lg font-extrabold uppercase text-white shadow-xs"
                  >
                    H
                  </div>
                  <div
                    data-sample-state="present"
                    className="flex aspect-square w-10 sm:w-11 items-center justify-center rounded-xl border-2 border-[#e0a800] bg-[#ffc817] font-mono text-base sm:text-lg font-extrabold uppercase text-[#262c57] shadow-xs"
                  >
                    O
                  </div>
                  <div
                    data-sample-state="absent"
                    className="flex aspect-square w-10 sm:w-11 items-center justify-center rounded-xl border-2 border-line bg-line font-mono text-base sm:text-lg font-extrabold uppercase text-muted shadow-xs"
                  >
                    U
                  </div>
                  <div
                    data-sample-state="empty"
                    className="flex aspect-square w-10 sm:w-11 items-center justify-center rounded-xl border-2 border-line bg-surface font-mono text-base sm:text-lg font-extrabold uppercase text-ink shadow-xs"
                  >
                    S
                  </div>
                  <div
                    data-sample-state="empty"
                    className="flex aspect-square w-10 sm:w-11 items-center justify-center rounded-xl border-2 border-line bg-surface font-mono text-base sm:text-lg font-extrabold uppercase text-ink shadow-xs"
                  >
                    E
                  </div>
                </div>

                {/* Chú thích màu */}
                <div className="space-y-1 rounded-xl bg-surface p-2.5 text-xs border border-line/60">
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-ok bg-ok font-mono text-[11px] font-bold text-white">
                      H
                    </span>
                    <span className="text-muted">
                      <strong className="text-ok">{t('Xanh lá')}:</strong> {t('Đúng chữ và đúng vị trí.')}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[#e0a800] bg-[#ffc817] font-mono text-[11px] font-bold text-[#262c57]">
                      O
                    </span>
                    <span className="text-muted">
                      <strong className="text-[#8a6500] dark:text-[#ffd60a]">{t('Vàng')}:</strong> {t('Có chữ nhưng sai vị trí.')}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-line bg-line font-mono text-[11px] font-bold text-muted">
                      U
                    </span>
                    <span className="text-muted">
                      <strong className="text-muted">{t('Xám')}:</strong> {t('Không có chữ này trong từ.')}
                    </span>
                  </div>
                </div>

                {/* Gợi ý nghĩa tiếng Việt */}
                <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-accent">
                  <Lightbulb className="h-4 w-4 shrink-0" />
                  <span>{t('Gợi ý là nghĩa tiếng Việt nằm trên lưới.')}</span>
                </div>
              </div>

              {/* Bước 3 */}
              <div className="rounded-2xl border border-line/60 bg-soft/50 p-3 sm:p-3.5">
                <div className="flex items-center gap-2 font-bold text-sm text-ink">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent text-[11px] font-extrabold text-white">
                    3
                  </span>
                  <span>{t('Tăng chuỗi ngày thắng')}</span>
                </div>
                <p className="mt-1.5 text-xs text-muted leading-relaxed">
                  <span>{t('Thắng liên tiếp tăng chuỗi')}</span>{' '}
                  <Flame className="inline h-3.5 w-3.5 text-[#FFD60A] -mt-0.5" aria-hidden="true" />{' '}
                  <span>{t('mỗi ngày. Đoán càng ít lượt, thưởng XP càng cao!')}</span>
                </p>
              </div>
            </div>

            {/* Nút Đã hiểu */}
            <div className="mt-5 pt-3 border-t border-line flex justify-end">
              <button
                type="button"
                data-testid="wd-rules-close"
                onClick={closeRules}
                className="w-full sm:w-auto inline-flex h-10 items-center justify-center rounded-full bg-[#2B5CFF] px-6 text-sm font-bold text-white shadow-sm transition hover:brightness-110 active:scale-95"
              >
                {t('Đã hiểu')}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

export default WordleGame;
