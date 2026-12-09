'use client';

import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import type { RoundResult, UserStats } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { starsFor } from '@/lib/games/adventure';
import { DynamicIsland } from '@/components/island/DynamicIsland';
import { Bar, CountUp, Ring, Widget, WidgetLabel } from '@/components/widgets/primitives';
import { ArrowRight, Flame, Gamepad2, Home, RotateCcw, Sparkles, Star, Trophy, Volume2 } from 'lucide-react';

interface ResultScreenProps {
  result: RoundResult;
  /** Thống kê sau ván (để hiện cấp độ và đảo) */
  stats: UserStats;
  /** Tên chế độ vừa chơi, hiện ở nhãn trên tiêu đề */
  gameName: string;
  /** Số từ của vòng chơi (cho thanh "Từ đã hạ") */
  totalWords: number;
  onNextRound: () => void;
  onReplay: () => void;
  onGoHome: () => void;
  /** Mở trung tâm game để chọn trò khác */
  onOtherGame?: () => void;
  /** Gói Free đã dùng hết lượt hôm nay */
  limitReached?: boolean;
  onUpgrade?: () => void;
  onOpenLeaderboard?: () => void;
  /** Khách (chưa đăng nhập) vừa chơi game có bảng xếp hạng */
  signInHint?: boolean;
  onSignIn?: () => void;
}

const SEGMENTS_MAX = 20;
const btnBase =
  'inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-extrabold transition active:translate-y-0.5';

const fmtTime = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Kết quả sau ván: một trang lưới widget (không phải hộp thoại), có đảo động ở đỉnh.
 * Nút chính là "Bài tiếp theo" (hoặc "Chơi lại" khi thua / game xếp hạng); Enter kích hoạt nút chính, Esc về trang chủ.
 */
export const ResultScreen: React.FC<ResultScreenProps> = ({
  result,
  stats,
  gameName,
  totalWords,
  onNextRound,
  onReplay,
  onGoHome,
  onOtherGame,
  limitReached = false,
  onUpgrade,
  onOpenLeaderboard,
  signInHint = false,
  onSignIn,
}) => {
  const { t, meaning } = useLocale();
  const missed = result.missedWords ?? [];
  const stars = starsFor(result);
  const retryFirst = !!result.gameOver || !!result.rankedGame;
  const primary = retryFirst
    ? { label: t('Chơi lại'), run: onReplay, Icon: RotateCcw }
    : { label: t('Bài tiếp theo'), run: onNextRound, Icon: ArrowRight };
  const level = StorageService.getLevelInfo(stats.xp).level;
  const total = Math.max(totalWords, result.wordsLearned);
  const showSegments = !result.endless && !result.rankedGame && total > 0;

  useEffect(() => {
    // Pháo giấy mừng chiến thắng (bỏ qua khi thua hoặc người dùng giảm chuyển động)
    if (result.gameOver || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    try {
      const end = Date.now() + 1500;
      const colors = ['#5AA2FF', '#FFD60A', '#30D158', '#FF375F'];
      (function frame() {
        confetti({ particleCount: 3, angle: 60, spread: 55, origin: { x: 0 }, colors });
        confetti({ particleCount: 3, angle: 120, spread: 55, origin: { x: 1 }, colors });
        if (Date.now() < end) requestAnimationFrame(frame);
      })();
    } catch {
      // bỏ qua
    }
    // chỉ chạy một lần khi vào trang
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Enter = nút chính, Esc = về trang chủ
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onGoHome();
      } else if (e.key === 'Enter') {
        const el = e.target as HTMLElement | null;
        if (
          el &&
          (el.tagName === 'BUTTON' ||
            el.tagName === 'A' ||
            el.tagName === 'INPUT' ||
            el.tagName === 'SELECT' ||
            el.tagName === 'TEXTAREA')
        )
          return;
        e.preventDefault();
        primary.run();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const badge = result.newRecord
    ? t('KỶ LỤC MỚI')
    : result.bossDefeated
      ? t('HẠ GỤC TRÙM')
      : result.timeUp
        ? t('HẾT GIỜ')
        : result.gameOver
          ? t('HẾT MẠNG')
          : missed.length > 0
            ? t('HOÀN THÀNH')
            : t('HOÀN THÀNH XUẤT SẮC');

  const headline =
    result.rankedGame === 'weekly-boss'
      ? t('Điểm trùm tuần này: {n}.', { n: result.score ?? 0 })
      : result.endless
        ? t('Bạn sống sót với {n} điểm.', { n: result.score ?? 0 })
        : result.timeUp
          ? t('Hết giờ! Ghép được {n} cặp, thử lại để vượt qua nhé.', { n: result.wordsLearned })
          : result.gameOver
            ? t('Hạ được {n} từ, thử lại để vượt qua nhé.', { n: result.wordsLearned })
            : missed.length > 0
              ? t('Hạ {n} từ, còn {m} từ cần ôn lại.', {
                  n: result.wordsLearned,
                  m: missed.length,
                })
              : t('Hạ đủ {n} từ, không sót từ nào.', { n: result.wordsLearned });

  const title =
    result.rankedGame === 'weekly-boss'
      ? result.bossDefeated
        ? t('Bạn đã hạ gục trùm!')
        : result.gameOver
          ? t('Trùm đã thắng... lần này')
          : t('Trùm đã bỏ trốn')
      : result.endless
        ? t('Sinh tồn vô tận')
        : result.timeUp
          ? t('Hết giờ rồi, thử lại nhé!')
          : result.gameOver
            ? t('Chưa qua được, thử lại nhé!')
            : t('Chiến thắng vòng ôn tập!');

  const subtitle =
    result.rankedGame === 'weekly-boss'
      ? t('Những từ bạn hay sai đã được ôn lại. Quay lại thách đấu để phá kỷ lục điểm!')
      : result.timeUp
        ? t('Ghép nhanh hơn một chút là kịp. Các cặp bạn nhầm đã được lưu vào Sổ tay từ khó.')
        : result.gameOver
          ? t('Các từ bị rơi chạm vạch đã được lưu vào Sổ tay từ khó để bạn ôn lại.')
          : missed.length > 0
            ? t('Bạn đã hoàn thành vòng chơi. Hãy ôn lại vài từ bị trượt bên dưới.')
            : t('Bạn nhớ và phản xạ đúng cả {n} từ của bài, chính xác {acc}%.', {
                n: result.wordsLearned,
                acc: result.accuracy,
              });

  const accNote =
    result.accuracy >= 90
      ? t('Gõ gần như không trượt')
      : result.accuracy >= 70
        ? t('Khá chắc tay')
        : t('Cần luyện thêm');

  return (
    <div className="min-h-screen bg-bg text-ink selection:bg-accent selection:text-white">
      <div className="island-slot-wrap pointer-events-none sticky top-0 z-50 px-3 pt-3">
        <DynamicIsland stats={stats} epoch={0} onContinue={onGoHome} xpGain={result.totalXp} />
      </div>

      <main
        aria-label={t('Kết quả vòng chơi')}
        className="mx-auto w-full max-w-[1360px] px-6 pb-14 pt-6"
      >
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="widget-label">
              {gameName} · {t('Kết quả')}
            </p>
            <h1 className="mt-2 max-w-4xl text-[34px] font-extrabold leading-[1.08] tracking-[-0.03em] sm:text-[46px]">
              {headline}
            </h1>
          </div>
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex h-11 items-center gap-2 rounded-full border-2 border-line border-b-4 bg-surface px-5 text-[14px] font-extrabold transition hover:bg-soft active:translate-y-0.5 active:border-b-2"
          >
            <Home aria-hidden className="h-4 w-4" />
            {t('Trang chủ')}
          </button>
        </div>

        <div className="bento">
          {/* Hero 2×2 — MUST keep widget--blue and c2 r2 */}
          <Widget
            tone="blue"
            className="c2 r2 flex flex-col border-2 border-[#1B3FD1] border-b-[6px] border-b-[#132E9E]"
            i={0}
            label={t('Kết quả vòng chơi')}
            testId="r-hero"
          >
            <span
              aria-hidden
              className="blob"
              style={{ width: 320, height: 320, right: -90, bottom: -120 }}
            />
            <div className="relative flex flex-1 flex-col">
              <div className="flex flex-wrap items-center gap-3.5">
                <div
                  aria-hidden
                  className="flex h-14 w-14 items-center justify-center rounded-[20px] border-2 border-[#FFF3B0]/60 border-b-4 border-b-[#B58900] bg-[#FFD60A] text-[#1C1400] shadow-md"
                >
                  <Trophy className="h-7 w-7" />
                </div>
                <div
                  className="flex gap-2"
                  role="img"
                  aria-label={t('{n} trên 3 sao', { n: stars })}
                >
                  {[1, 2, 3].map((n) => (
                    <span
                      key={n}
                      className="rise"
                      style={{ '--i': n + 1 } as React.CSSProperties}
                    >
                      <Star
                        aria-hidden
                        className={`h-11 w-11 drop-shadow-sm ${
                          n <= stars
                            ? 'fill-[#FFD60A] text-[#FFD60A]'
                            : 'text-white/35'
                        }`}
                      />
                    </span>
                  ))}
                </div>
              </div>

              <WidgetLabel className="mt-6">{badge}</WidgetLabel>
              <h2 className="mt-2 text-[36px] font-extrabold leading-[1.05] tracking-[-0.03em] sm:text-[46px]">
                {title}
              </h2>
              <p className="mt-3 max-w-md text-[15px] font-medium leading-relaxed text-white/85">
                {subtitle}
              </p>
              <div className="mt-auto flex flex-wrap items-center gap-3 pt-8">
                <button
                  type="button"
                  data-testid="r-primary"
                  onClick={primary.run}
                  className={`${btnBase} h-14 border-2 border-white/90 border-b-4 border-b-[#1531A3] bg-white px-7 text-[16px] text-[#1B3FD1] shadow-md hover:bg-white/95 active:border-b-2`}
                >
                  {primary.label}
                  <primary.Icon aria-hidden className="h-4 w-4" />
                </button>
                <span className="text-[13px] font-medium text-white/85">
                  {t('hoặc nhấn')}{' '}
                  <kbd className="rounded-lg border border-white/30 bg-white/20 px-2 py-0.5 text-[12px] font-bold">
                    Enter
                  </kbd>
                </span>
              </div>
            </div>
          </Widget>

          {/* Điểm / thời gian / từ đã hạ */}
          {typeof result.score === 'number' ? (
            <Widget
              className="border-2 border-line border-b-4"
              i={1}
              label={t('Điểm')}
              testId="r-score"
            >
              <WidgetLabel>{t('Điểm')}</WidgetLabel>
              <CountUp value={result.score} className="widget-num mt-4 block text-[64px]" />
              <p className="mt-3 text-[13px] font-semibold text-muted">
                {result.endless && typeof result.bestScore === 'number'
                  ? `${t('Kỷ lục')}: ${result.bestScore}`
                  : `${gameName} · ${t('{n} từ', { n: total })}`}
              </p>
            </Widget>
          ) : result.durationMs ? (
            <Widget
              className="border-2 border-line border-b-4"
              i={1}
              label={t('Thời gian')}
              testId="r-score"
            >
              <WidgetLabel>{t('Thời gian')}</WidgetLabel>
              <p className="widget-num mt-4 text-[64px]">{fmtTime(result.durationMs)}</p>
              <p className="mt-3 text-[13px] font-semibold text-muted">
                {`${gameName} · ${t('{n} từ', { n: total })}`}
              </p>
            </Widget>
          ) : (
            <Widget
              className="border-2 border-line border-b-4"
              i={1}
              label={t('Từ đã hạ')}
              testId="r-score"
            >
              <WidgetLabel>{t('Từ đã hạ')}</WidgetLabel>
              <CountUp value={result.wordsLearned} className="widget-num mt-4 block text-[64px]" />
              <p className="mt-3 text-[13px] font-semibold text-muted">{gameName}</p>
            </Widget>
          )}

          {/* XP — MUST keep widget--yellow */}
          <Widget
            tone="yellow"
            className="border-2 border-[#D4A800]/60 border-b-[6px] border-b-[#B58900]"
            i={2}
            label={t('XP nhận được')}
            testId="r-xp"
          >
            <div className="flex items-center justify-between">
              <WidgetLabel>{t('XP nhận được')}</WidgetLabel>
              <span
                aria-hidden
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-black/10 text-[#1C1400]"
              >
                <Sparkles className="h-4 w-4" />
              </span>
            </div>
            <p className="widget-num mt-4 text-[64px]">
              +<CountUp value={result.totalXp} />
            </p>
            <p className="mt-3 text-[13px] font-bold opacity-80">
              {t('Cộng vào Lv.{n}', { n: level })}
            </p>
          </Widget>

          {/* Combo */}
          <Widget
            className="border-2 border-line border-b-4"
            i={3}
            label={t('Combo cao nhất')}
            testId="r-combo"
          >
            <div className="flex items-center justify-between">
              <WidgetLabel>{t('Combo cao nhất')}</WidgetLabel>
              <span
                aria-hidden
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FF9F0A]/15"
              >
                <Flame className="flame h-5 w-5 fill-[#FF9F0A] text-[#FF9F0A]" />
              </span>
            </div>
            <p className="widget-num mt-4 text-[64px]">
              <span className="text-[40px] text-muted">x</span>
              <CountUp value={result.highestCombo} />
            </p>
            <p className="mt-3 text-[13px] font-semibold text-muted">
              {t('{n} từ đúng liên tiếp', { n: result.highestCombo })}
            </p>
          </Widget>

          {/* Độ chính xác */}
          <Widget
            className="border-2 border-line border-b-4"
            i={4}
            label={t('Độ chính xác')}
            testId="r-accuracy"
          >
            <div className="flex h-full items-center gap-4">
              <Ring
                value={result.accuracy / 100}
                size={96}
                stroke={11}
                color={result.accuracy >= 70 ? 'var(--accent)' : 'var(--bad)'}
                i={4}
                label={t('Độ chính xác')}
              >
                <span className="widget-num text-[22px]">{result.accuracy}%</span>
              </Ring>
              <div className="min-w-0">
                <WidgetLabel>{t('Độ chính xác')}</WidgetLabel>
                <p className="mt-2 text-[14px] font-bold leading-snug">{accNote}</p>
              </div>
            </div>
          </Widget>

          {/* Từ đã hạ */}
          <Widget
            className="c2 border-2 border-line border-b-4"
            i={5}
            label={t('Từ đã hạ')}
            testId="r-words"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <WidgetLabel>{t('Từ đã hạ')}</WidgetLabel>
                <p className="mt-3 flex items-baseline gap-1.5">
                  <CountUp value={result.wordsLearned} className="widget-num text-[48px]" />
                  {showSegments && <span className="text-[20px] font-bold text-muted">/{total}</span>}
                  <span className="text-[14px] font-semibold text-muted">{t('từ')}</span>
                </p>
              </div>
              <span
                data-testid="r-clean"
                className={`rounded-full border-2 border-b-[3px] px-3.5 py-1 text-[12px] font-extrabold ${
                  missed.length === 0 && !result.gameOver
                    ? 'border-ok/40 border-b-ok bg-[color-mix(in_srgb,var(--ok)_18%,transparent)] text-ok'
                    : 'border-bad/40 border-b-bad bg-[color-mix(in_srgb,var(--bad)_16%,transparent)] text-bad'
                }`}
              >
                {missed.length === 0 && !result.gameOver
                  ? t('Không sót từ nào')
                  : t('Sót {n} từ', { n: Math.max(missed.length, 1) })}
              </span>
            </div>
            {showSegments &&
              (total <= SEGMENTS_MAX ? (
                <div className="mt-5 flex gap-1.5" aria-hidden>
                  {Array.from({ length: total }, (_, i) => (
                    <span
                      key={i}
                      data-testid="r-seg"
                      data-done={i < result.wordsLearned}
                      className={`bar-x h-9 flex-1 rounded-xl border-b-[3px] ${
                        i < result.wordsLearned
                          ? 'border-b-black/20'
                          : 'border-b-line'
                      }`}
                      style={
                        {
                          background: i < result.wordsLearned ? 'var(--ok)' : 'var(--soft)',
                          '--i': i * 0.4,
                        } as React.CSSProperties
                      }
                    />
                  ))}
                </div>
              ) : (
                <Bar
                  pct={(result.wordsLearned / total) * 100}
                  color="var(--ok)"
                  className="mt-6"
                  label={t('Từ đã hạ')}
                />
              ))}
          </Widget>

          {/* Hoặc làm việc khác */}
          <Widget
            className="c2 border-2 border-line border-b-4"
            i={6}
            label={t('Hoặc làm việc khác')}
            testId="r-actions"
          >
            <WidgetLabel>{t('Hoặc làm việc khác')}</WidgetLabel>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {!retryFirst && (
                <button
                  type="button"
                  onClick={onReplay}
                  className={`${btnBase} border-2 border-line border-b-4 bg-soft text-ink hover:brightness-105 active:border-b-2`}
                >
                  <RotateCcw aria-hidden className="h-4 w-4" />
                  {t('Chơi lại')}
                </button>
              )}
              {onOtherGame && (
                <button
                  type="button"
                  onClick={onOtherGame}
                  className={`${btnBase} border-2 border-line border-b-4 bg-soft text-ink hover:brightness-105 active:border-b-2 ${retryFirst ? 'col-span-2' : ''}`}
                >
                  <Gamepad2 aria-hidden className="h-4 w-4" />
                  {t('Chơi game khác')}
                </button>
              )}
            </div>
            {(result.endless || result.rankedGame) &&
              (onOpenLeaderboard || (signInHint && onSignIn)) && (
                <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
                  {signInHint && onSignIn && (
                    <button
                      type="button"
                      onClick={onSignIn}
                      className="font-bold text-accent hover:underline"
                    >
                      {t('Đăng nhập để lên bảng xếp hạng')}
                    </button>
                  )}
                  {onOpenLeaderboard && (
                    <button
                      type="button"
                      onClick={onOpenLeaderboard}
                      className="font-bold text-accent hover:underline"
                    >
                      {t('Xem bảng xếp hạng')}
                    </button>
                  )}
                </div>
              )}
            {limitReached && onUpgrade && (
              <div
                data-testid="r-limit"
                className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[22px] border-2 border-line border-b-4 bg-soft p-4"
              >
                <p className="text-[13px] font-bold">
                  {t('Bạn đã dùng hết lượt miễn phí hôm nay.')}
                </p>
                <button
                  type="button"
                  onClick={onUpgrade}
                  className="h-10 rounded-full border-2 border-[#1F45C8] border-b-4 bg-[#2B5CFF] px-5 text-[13px] font-extrabold text-white transition hover:brightness-110 active:translate-y-0.5 active:border-b-2"
                >
                  {t('Mở khoá Pro')}
                </button>
              </div>
            )}
          </Widget>

          {/* Từ đã trượt — with tap-to-speak audio buttons */}
          {missed.length > 0 && (
            <Widget
              className="c4 border-2 border-line border-b-4"
              i={7}
              label={t('Từ đã trượt')}
              testId="r-missed"
            >
              <WidgetLabel>
                {t('Từ đã trượt')} ({missed.length})
              </WidgetLabel>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {missed.map((w) => (
                  <li
                    key={w.id}
                    className="flex items-center justify-between gap-2.5 rounded-[18px] border-2 border-line border-b-4 bg-soft/75 px-3.5 py-2.5 text-[14px]"
                  >
                    <div className="flex min-w-0 flex-1 items-baseline justify-between gap-2">
                      <span className="truncate font-extrabold text-ink" title={w.word}>
                        {w.word}
                      </span>
                      <span
                        className="truncate text-right text-[13px] font-bold text-[var(--meaning)]"
                        title={meaning(w)}
                      >
                        {meaning(w)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => soundService.speakWord(w.word)}
                      aria-label={w.word}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-line border-b-[3px] bg-surface text-ink transition hover:bg-bg active:translate-y-0.5 active:border-b-2"
                    >
                      <Volume2 aria-hidden className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </Widget>
          )}
        </div>
      </main>
    </div>
  );
};
