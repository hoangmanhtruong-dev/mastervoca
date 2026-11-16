'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './weeklyboss/weeklyboss.css';
import type { GameProps } from '@/games/types';
import type { VocabWord } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { isoWeekKey } from '@/lib/dates';
import { RoundTracker } from '@/lib/roundTracker';
import {
  BOSS_HP,
  HEARTS,
  MIN_WORDS,
  accuracyPct,
  answerBattle,
  bossFor,
  bossHpPct,
  bossScore,
  buildBossDeck,
  damageFor,
  initBattle,
  isBossLowHp,
  pickBossWords,
  streakLevelFor,
  weakWordsRemaining,
  type BattleState,
} from '@/lib/boss';
import { BossMonster } from '@/components/BossMonster';
import { Ring, CountUp, WidgetLabel } from '@/components/widgets/primitives';
import {
  GameStatusIsland,
  IslandLives,
  IslandStreak,
  IslandChip,
} from '@/components/island/GameStatusIsland';
import { useIslandNotice } from '@/hooks/useIslandNotice';
import { ArrowRight, Check, Flame, Skull, Swords, Volume2, X } from 'lucide-react';
import { AUTO_ADVANCE_MS, shouldAutoAdvance } from '@/lib/autoAdvance';

const WIN_BONUS_XP = 50;

function haptic(pattern: number | number[]) {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    navigator.vibrate(pattern);
  } catch {
    // bỏ qua nếu trình duyệt không hỗ trợ
  }
}

/** Đánh trùm cuối tuần: câu hỏi lấy từ những từ bạn sai nhiều nhất trong tuần, mỗi câu đúng gây sát thương. */
const WeeklyBossGame: React.FC<GameProps> = ({
  words,
  stats,
  paused = false,
  onStatsUpdate,
  onFinishRound,
  onExit,
}) => {
  const { t, meaning } = useLocale();
  const [today] = useState(() => StorageService.getToday());
  const weekKey = useMemo(() => isoWeekKey(today), [today]);
  const boss = useMemo(() => bossFor(weekKey), [weekKey]);
  const [candidates] = useState(() => pickBossWords(stats, words, weekKey, 10));
  const [deck] = useState(() => buildBossDeck(candidates, words, 24));
  const record = stats.boss?.[weekKey];

  const [tracker] = useState(() => new RoundTracker());
  const [fighting, setFighting] = useState(false);
  const [battle, setBattle] = useState<BattleState>(initBattle);
  const [picked, setPicked] = useState<string | null>(null);
  const [qIdx, setQIdx] = useState(0);
  const [lastDmg, setLastDmg] = useState(0);
  const [mood, setMood] = useState<'idle' | 'hit' | 'heal' | 'dead'>('idle');
  const [floating, setFloating] = useState<{ text: string; good: boolean; key: number } | null>(null);
  const [ghostHp, setGhostHp] = useState(BOSS_HP);
  const [learnedWordIds, setLearnedWordIds] = useState<Set<string>>(() => new Set());
  const [answeredCount, setAnsweredCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [screenShake, setScreenShake] = useState(false);

  const { notice, notify } = useIslandNotice();

  const battleRef = useRef(battle);
  const pausedRef = useRef(paused);
  const moodTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ghostTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finished = useRef(false);

  const onFinishRoundRef = useRef(onFinishRound);
  const onStatsUpdateRef = useRef(onStatsUpdate);
  const onExitRef = useRef(onExit);
  const notifyRef = useRef(notify);
  const tRef = useRef(t);
  const autoAdvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextRef = useRef<() => void>(() => {});

  useEffect(() => {
    pausedRef.current = paused;
    battleRef.current = battle;
    onFinishRoundRef.current = onFinishRound;
    onStatsUpdateRef.current = onStatsUpdate;
    onExitRef.current = onExit;
    notifyRef.current = notify;
    tRef.current = t;
  });

  useEffect(() => {
    return () => {
      if (moodTimer.current) clearTimeout(moodTimer.current);
      if (ghostTimer.current) clearTimeout(ghostTimer.current);
      if (shakeTimer.current) clearTimeout(shakeTimer.current);
      if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
      window.speechSynthesis?.cancel();
    };
  }, []);

  const q = deck[qIdx];
  const answered = picked !== null;
  const over = battle.status !== 'fighting';
  const hpRatio = battle.hp / BOSS_HP;
  const acc = accuracyPct(correctCount, answeredCount);
  const weakRemaining = weakWordsRemaining(candidates, learnedWordIds);
  const currentXp = tracker.xp + (battle.status === 'won' && !stats.boss?.[weekKey]?.defeated ? WIN_BONUS_XP : 0);

  const start = useCallback(() => {
    tracker.begin(performance.now());
    setFighting(true);
  }, [tracker]);

  const choose = useCallback(
    (opt: VocabWord) => {
      if (!q || picked || pausedRef.current || battleRef.current.status !== 'fighting') return;
      const ok = opt.id === q.word.id;
      setPicked(opt.id);
      setAnsweredCount((c) => c + 1);
      const before = battleRef.current;
      const after = answerBattle(before, ok, deck.length);
      battleRef.current = after;
      setBattle(after);

      if (ok) {
        setCorrectCount((c) => c + 1);
        setLearnedWordIds((prev) => {
          const next = new Set(prev);
          next.add(q.word.id);
          return next;
        });
        const dmg = before.hp - after.hp;
        setLastDmg(dmg);
        const combo = tracker.hit(dmg);
        onStatsUpdateRef.current(StorageService.recordWordSuccess(q.word.id, combo));
        soundService.playHitSound(after.combo);
        haptic(15);
        setMood(after.status === 'won' ? 'dead' : 'hit');
        setFloating({ text: `-${dmg}`, good: true, key: Date.now() });

        if (dmg >= 140 || after.combo >= 3) {
          setScreenShake(true);
          if (shakeTimer.current) clearTimeout(shakeTimer.current);
          shakeTimer.current = setTimeout(() => setScreenShake(false), 350);
        }

        if (ghostTimer.current) clearTimeout(ghostTimer.current);
        ghostTimer.current = setTimeout(() => {
          setGhostHp(after.hp);
        }, 300);

        if (after.status === 'won') {
          soundService.playVictorySound();
          notifyRef.current({
            kind: 'finish',
            title: tRef.current('Hạ gục trùm!'),
            detail: tRef.current('Trùm −{n} HP', { n: dmg }),
            delta: dmg,
          });
        } else if (after.combo === 3 || after.combo === 5) {
          notifyRef.current({
            kind: 'streak',
            title: tRef.current('Đòn liên hoàn ×{n}!', { n: after.combo }),
            detail: tRef.current('Trùm −{n} HP', { n: dmg }),
            delta: dmg,
          });
        } else if (isBossLowHp(after.hp) && !isBossLowHp(before.hp)) {
          notifyRef.current({
            kind: 'warn',
            title: tRef.current('Trùm sắp gục!'),
            detail: tRef.current('Trùm −{n} HP', { n: dmg }),
            delta: dmg,
          });
        } else {
          notifyRef.current({
            kind: 'good',
            title: tRef.current('Trúng đòn!'),
            detail: tRef.current('Trùm −{n} HP', { n: dmg }),
            delta: dmg,
          });
        }

        if (shouldAutoAdvance(ok)) {
          if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
          autoAdvanceTimerRef.current = setTimeout(() => {
            autoAdvanceTimerRef.current = null;
            if (pausedRef.current || finished.current) return;
            nextRef.current();
          }, AUTO_ADVANCE_MS);
        }
      } else {
        tracker.miss(q.word);
        onStatsUpdateRef.current(StorageService.recordWordError(q.word.id));
        soundService.playErrorSound();
        haptic([40, 30, 40]);
        setMood('heal');
        const healed = after.hp - before.hp;
        setFloating({ text: `+${healed}`, good: false, key: Date.now() });
        setGhostHp(after.hp);

        if (after.status === 'lost') {
          notifyRef.current({
            kind: 'bad',
            title: tRef.current('Trùm đã thắng... lần này'),
            detail: tRef.current('+{n} HP · Còn {m} tim', { n: healed, m: after.hearts }),
            delta: 0,
          });
        } else {
          notifyRef.current({
            kind: 'life',
            title: tRef.current('Trùm hồi máu!'),
            detail: tRef.current('+{n} HP · Còn {m} tim', { n: healed, m: after.hearts }),
            delta: 0,
          });
        }
      }

      if (moodTimer.current) clearTimeout(moodTimer.current);
      if (after.status !== 'won') moodTimer.current = setTimeout(() => setMood('idle'), 600);
    },
    [q, picked, deck.length, tracker]
  );

  const next = useCallback(() => {
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    if (battleRef.current.status === 'fighting') {
      setPicked(null);
      setFloating(null);
      setQIdx((i) => i + 1);
      return;
    }
    // Trận đã kết thúc: ghi nhận kết quả đúng một lần rồi báo về trang chính
    if (finished.current) return;
    finished.current = true;
    const b = battleRef.current;
    const won = b.status === 'won';
    const firstDefeat = won && !stats.boss?.[weekKey]?.defeated;
    let updated = StorageService.recordBossResult(weekKey, bossScore(b, deck.length), won);
    if (firstDefeat) updated = StorageService.addXP(WIN_BONUS_XP);
    onStatsUpdateRef.current(updated);
    onFinishRoundRef.current(
      tracker.result(performance.now(), {
        score: bossScore(b, deck.length),
        wordsLearned: tracker.correct,
        highestCombo: b.maxCombo,
        gameOver: b.status === 'lost',
        rankedGame: 'weekly-boss',
        bossDefeated: won,
        totalXp: tracker.xp + (firstDefeat ? WIN_BONUS_XP : 0),
      })
    );
  }, [stats.boss, weekKey, deck.length, tracker]);

  useEffect(() => {
    nextRef.current = next;
  });

  const speakCurrentWord = useCallback(() => {
    if (!q) return;
    soundService.speakWord(q.word.word);
    haptic(10);
  }, [q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (!fighting) {
        if (e.key === 'Enter' && deck.length) start();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (answered) {
          if (autoAdvanceTimerRef.current) {
            clearTimeout(autoAdvanceTimerRef.current);
            autoAdvanceTimerRef.current = null;
          }
          next();
        }
      } else if (!answered && /^[1-4]$/.test(e.key) && q) {
        const opt = q.options[Number(e.key) - 1];
        if (opt) choose(opt);
      } else if (e.key.toLowerCase() === 'l' && q) {
        e.preventDefault();
        speakCurrentWord();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fighting, answered, deck.length, q, start, choose, next, speakCurrentWord]);

  // Chưa đủ từ để trùm có "thức ăn"
  if (candidates.length < MIN_WORDS || deck.length === 0) {
    return (
      <main className="animate-fade-in mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm font-semibold text-muted transition hover:text-ink active:scale-95"
          >
            <X className="h-4 w-4" />
            {t('Thoát')}
          </button>
          <h1 className="flex items-center gap-2 text-xl font-extrabold text-brand">
            <Skull className="h-5 w-5 text-bad" />
            {t('Trùm cuối tuần')}
          </h1>
          <span className="rounded-full bg-soft px-3 py-1 text-xs font-bold text-muted">{weekKey}</span>
        </div>
        <div className="mt-8 rounded-[36px] border border-line bg-surface p-8 text-center shadow-card">
          <BossMonster look={boss} hp={1} mood="idle" className="mx-auto h-36 w-36" />
          <h2 className="mt-3 text-lg font-bold text-ink">{boss.name}</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">
            {t('Trùm tuần này đang đói! Nó chỉ ăn những từ bạn hay sai. Hãy chơi thêm vài game để có từ sai, rồi quay lại thách đấu.')}
          </p>
          <p className="mt-3 text-xs text-muted">
            {t('Hiện có {n}/{min} từ', { n: candidates.length, min: MIN_WORDS })}
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex h-screen w-full max-w-6xl flex-col justify-between overflow-x-hidden p-4 sm:p-6 lg:h-screen lg:overflow-hidden select-none">
      {/* Vignette cảnh báo nhịp thở khi còn 1 tim */}
      {battle.hearts === 1 && battle.status === 'fighting' && (
        <div aria-hidden="true" className="wb-vignette-pulse" />
      )}

      {/* Hàng đầu: Nút Thoát, GameStatusIsland giữa đỉnh, Bộ đếm tiến độ bên phải */}
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-sm font-semibold text-muted transition hover:text-ink active:scale-95"
        >
          <X className="h-4 w-4" />
          {t('Thoát')}
        </button>

        <div className="max-sm:order-3 max-sm:flex max-sm:w-full max-sm:justify-center sm:absolute sm:left-1/2 sm:top-0 sm:-translate-x-1/2">
          <GameStatusIsland
            testIdPrefix="wb"
            ariaLabel={t('Trạng thái trận đấu')}
            left={<IslandLives lives={fighting ? battle.hearts : HEARTS} max={HEARTS} />}
            center={
              <div className="flex items-center gap-1.5">
                <IslandChip tint={battle.hp <= BOSS_HP * 0.25 ? '#FF453A' : '#5AA2FF'}>
                  {t('Trùm {pct}%', { pct: bossHpPct(battle.hp) })}
                </IslandChip>
                {battle.combo >= 2 && (
                  <IslandStreak
                    combo={battle.combo}
                    level={streakLevelFor(battle.combo)}
                  />
                )}
              </div>
            }
            score={battle.damage}
            level={battle.hearts <= 1 ? 'warn' : 'ok'}
            progress={(battle.hp / BOSS_HP) * 100}
            progressColor="#FF453A"
            notice={notice}
          />
        </div>

        <span className="text-sm font-semibold tabular-nums text-ink">
          {fighting ? t('Câu {i}/{n}', { i: Math.min(qIdx + 1, deck.length), n: deck.length }) : weekKey}
        </span>
      </div>

      {!fighting ? (
        /* Màn hình chuẩn bị trước khi vào trận */
        <div className="flex flex-1 items-center justify-center py-6">
          <div className="w-full max-w-xl rounded-[36px] border border-line bg-surface p-6 sm:p-8 text-center shadow-card">
            <BossMonster look={boss} hp={1} mood="idle" className="mx-auto h-36 w-36 sm:h-40 sm:w-40" />
            <h2 className="mt-2 text-xl font-extrabold text-ink">{boss.name}</h2>
            {record?.defeated && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-ok/15 px-3 py-1 text-xs font-bold text-ok">
                <Check className="h-3.5 w-3.5" />
                {t('Bạn đã hạ trùm tuần này')}
              </p>
            )}
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted">
              {t(
                'Trùm hỏi {n} từ bạn hay sai nhất. Trả lời đúng để gây sát thương (chuỗi đúng càng dài đòn càng mạnh), trả lời sai thì mất tim và trùm hồi máu.',
                { n: candidates.length }
              )}
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {candidates.map((w) => (
                <span key={w.id} className="rounded-lg bg-soft px-2.5 py-1 text-xs font-semibold text-ink">
                  {w.word}
                </span>
              ))}
            </div>
            {record && (
              <p className="mt-3 text-xs text-muted">
                {t('Điểm cao nhất tuần này')}: <span className="font-bold tabular-nums text-ink">{record.best}</span>
              </p>
            )}
            <div className="mt-6">
              <button
                type="button"
                onClick={start}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#2B5CFF] px-8 text-base font-bold text-white shadow-sm transition hover:brightness-110 active:scale-95"
              >
                <Swords className="h-5 w-5" />
                <span>{t('Chiến đấu')} (Enter)</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Giao diện Bento 2 cột khi đang chiến đấu */
        <div className="mt-3 lg:mt-10 flex flex-1 flex-col gap-4 overflow-y-auto lg:min-h-0 lg:flex-row lg:gap-6 lg:overflow-hidden">
          {/* Cột trái (rộng ~2/3): Khu vực trùm và thẻ câu hỏi */}
          <div
            className={`relative flex flex-1 flex-col justify-between rounded-[36px] border border-line bg-surface p-5 sm:p-6 shadow-card lg:min-h-0 lg:w-2/3 ${
              screenShake ? 'wb-screen-shake' : ''
            } ${isBossLowHp(battle.hp) && battle.status === 'fighting' ? 'wb-boss-danger' : ''}`}
          >
            {/* Pháo giấy khi hạ gục trùm */}
            {battle.status === 'won' && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                {Array.from({ length: 18 }, (_, i) => (
                  <span
                    key={i}
                    className="wb-confetti-piece"
                    style={{
                      left: `${(i / 18) * 100}%`,
                      backgroundColor: ['#30D158', '#FFD60A', '#2B5CFF', '#FF2D55', '#AF52DE'][i % 5],
                      animationDelay: `${(i * 0.08).toFixed(2)}s`,
                    }}
                  />
                ))}
              </div>
            )}

            {/* Phần trên: BossMonster + Thanh máu bento với vệt mờ */}
            <div className="text-center">
              <div className="relative mx-auto w-fit">
                <BossMonster
                  look={boss}
                  hp={hpRatio}
                  mood={mood}
                  className={`h-32 w-32 sm:h-36 sm:w-36 ${battle.status === 'won' ? 'wb-boss-dead' : ''}`}
                />
                {floating && (
                  <span
                    key={floating.key}
                    className={`wb-float-pop absolute -right-8 top-2 text-2xl font-extrabold ${
                      floating.good ? 'text-bad' : 'text-ok'
                    }`}
                    aria-hidden="true"
                  >
                    {floating.text}
                  </span>
                )}
              </div>
              <h2 className="mt-1 text-base font-extrabold text-ink sm:text-lg">{boss.name}</h2>

              {/* Thanh máu duy nhất có role="progressbar" trong cả trang */}
              <div
                role="progressbar"
                aria-valuenow={battle.hp}
                aria-valuemin={0}
                aria-valuemax={BOSS_HP}
                aria-label={t('Máu của trùm')}
                className="relative mx-auto mt-2 h-3.5 w-full max-w-xs overflow-hidden rounded-full bg-line"
              >
                {/* Vệt máu mờ phía sau */}
                <div
                  className="absolute left-0 top-0 h-full rounded-full bg-bad/35 transition-[width] duration-700 ease-out"
                  style={{ width: `${Math.max(0, Math.min(100, (ghostHp / BOSS_HP) * 100))}%` }}
                  aria-hidden="true"
                />
                {/* Máu thật phía trước */}
                <div
                  className="relative h-full rounded-full bg-gradient-to-r from-bad to-[#ff8a5b] transition-[width] duration-300"
                  style={{ width: `${hpRatio * 100}%` }}
                />
              </div>
              <p className="mt-1 text-xs tabular-nums text-muted">
                {battle.hp}/{BOSS_HP} HP
              </p>
            </div>

            {/* Phần giữa: Câu hỏi đang hiển thị */}
            {q && (
              <div className="my-2 flex flex-1 flex-col justify-center">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted">
                    {q.type === 'meaning' ? t('Chọn nghĩa đúng của từ') : t('Chọn từ tiếng Anh đúng với nghĩa')}
                  </p>
                  <button
                    type="button"
                    data-testid="wb-btn-listen"
                    onClick={speakCurrentWord}
                    aria-label={t('Nghe phát âm (L)')}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-soft text-accent transition hover:bg-line active:scale-95"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="my-2 text-center">
                  {q.type === 'meaning' ? (
                    <>
                      <h3 className="text-2xl font-extrabold text-brand sm:text-3xl lg:text-4xl">{q.word.word}</h3>
                      <p className="mt-0.5 font-mono text-sm text-accent">{q.word.ipa}</p>
                    </>
                  ) : (
                    <h3 className="text-lg font-extrabold text-brand sm:text-xl lg:text-2xl">{meaning(q.word)}</h3>
                  )}
                </div>

                {/* Danh sách 4 lựa chọn */}
                <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
                  {q.options.map((opt, i) => {
                    const isAnswer = opt.id === q.word.id;
                    const isPicked = picked === opt.id;
                    let tone = 'border-line bg-surface hover:border-accent hover:bg-soft';
                    let anim = '';
                    if (answered) {
                      if (isAnswer) {
                        tone = 'border-ok bg-ok/10 text-ok';
                        anim = 'wb-choice-correct';
                      } else if (isPicked) {
                        tone = 'border-bad bg-bad/10 text-bad';
                        anim = 'fc-shake';
                      } else {
                        tone = 'border-line bg-surface opacity-50';
                      }
                    }
                    return (
                      <button
                        key={opt.id}
                        disabled={answered}
                        onClick={() => choose(opt)}
                        className={`flex items-center gap-3 rounded-[22px] border-2 px-4 py-2.5 text-left text-sm font-semibold text-ink transition active:scale-[0.98] ${tone} ${anim}`}
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-soft text-xs font-bold text-muted">{i + 1}</span>
                        <span>{q.type === 'meaning' ? meaning(opt) : opt.word}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Hộp giải thích sau khi trả lời */}
                {answered && (
                  <div
                    role="status"
                    className={`mt-3 rounded-2xl p-3 text-sm ${picked === q.word.id ? 'bg-ok/10 text-ok' : 'bg-bad/10 text-bad'}`}
                  >
                    <p className="font-bold">
                      {picked === q.word.id
                        ? t('Trúng đòn! Trùm mất {n} máu.', { n: lastDmg })
                        : t('Hụt rồi! Trùm hồi máu và bạn mất một tim.')}
                    </p>
                    <p className="mt-0.5 text-ink">
                      <span className="font-semibold">{q.word.word}</span> · {meaning(q.word)}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Nút sang câu tiếp hoặc kết thúc trận */}
            {answered && (
              !shouldAutoAdvance(picked === q.word.id) ? (
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      if (autoAdvanceTimerRef.current) {
                        clearTimeout(autoAdvanceTimerRef.current);
                        autoAdvanceTimerRef.current = null;
                      }
                      next();
                    }}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-6 text-sm font-bold text-white shadow-sm transition hover:brightness-110 active:scale-95"
                  >
                    <span>{over ? t('Kết thúc trận đấu (Enter)') : t('Câu tiếp (Enter)')}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="mt-2 h-11" aria-hidden="true" />
              )
            )}
          </div>

          {/* Cột phải (~1/3): Lưới ĐÚNG 6 widget thông số bento iOS */}
          <div className="grid grid-cols-2 gap-3 lg:w-1/3 lg:auto-rows-min">
            {/* 1. Máu trùm */}
            <section
              data-testid="wb-stat-hp"
              className="widget flex flex-col justify-between rounded-[26px] p-4 text-center"
            >
              <WidgetLabel>{t('Máu trùm')}</WidgetLabel>
              <div className="my-1 text-2xl font-extrabold tabular-nums text-ink">
                <CountUp value={battle.hp} />/{BOSS_HP}
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-line" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-bad transition-[width] duration-300"
                  style={{ width: `${hpRatio * 100}%` }}
                />
              </div>
            </section>

            {/* 2. Sát thương */}
            <section
              data-testid="wb-stat-damage"
              className="widget flex flex-col justify-between rounded-[26px] p-4"
            >
              <div className="flex items-center justify-between">
                <WidgetLabel>{t('Sát thương')}</WidgetLabel>
                <Swords className="h-4 w-4 text-accent" />
              </div>
              <div className="my-1">
                <span className="widget-num text-3xl font-extrabold text-brand">
                  <CountUp value={battle.damage} />
                </span>
              </div>
              <p className="text-[11px] font-semibold text-muted">{t('Tổng đã gây')}</p>
            </section>

            {/* 3. Chính xác */}
            <section
              data-testid="wb-stat-accuracy"
              className="widget flex flex-col items-center justify-center rounded-[26px] p-4 text-center"
            >
              <WidgetLabel>{t('Chính xác')}</WidgetLabel>
              <span className="sr-only">{acc}%</span>
              <div className="mt-2" aria-hidden="true">
                <Ring value={acc / 100} size={76} stroke={8} color="var(--ok)">
                  <span className="widget-num text-lg text-ink">{acc}%</span>
                </Ring>
              </div>
            </section>

            {/* 4. Chuỗi */}
            <section
              data-testid="wb-stat-streak"
              className={`widget flex flex-col justify-between rounded-[26px] p-4 transition-colors ${
                battle.combo >= 3 ? 'widget--yellow' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <WidgetLabel>{t('Chuỗi')}</WidgetLabel>
                <Flame
                  className="h-4 w-4"
                  style={{ color: battle.combo >= 3 ? '#1C1400' : '#FF9F0A' }}
                />
              </div>
              <div className="my-1">
                <span className="widget-num text-3xl font-extrabold">{battle.combo}</span>
              </div>
              <p className="text-[11px] font-semibold opacity-75">
                +{damageFor(battle.combo)} HP/đòn
              </p>
            </section>

            {/* 5. Kinh nghiệm */}
            <section
              data-testid="wb-stat-xp"
              className="widget flex flex-col justify-between rounded-[26px] p-4"
            >
              <WidgetLabel>{t('Kinh nghiệm')}</WidgetLabel>
              <div className="my-1">
                <span className="widget-num text-3xl font-extrabold text-brand">
                  <CountUp value={currentXp} />
                </span>
              </div>
              <p className="text-[11px] font-semibold text-muted">
                {t('+{n} XP hạ trùm', { n: WIN_BONUS_XP })}
              </p>
            </section>

            {/* 6. Từ khó còn lại */}
            <section
              data-testid="wb-stat-weak"
              className="widget flex flex-col justify-between rounded-[26px] p-4"
            >
              <WidgetLabel>{t('Từ khó còn lại')}</WidgetLabel>
              <div className="my-1">
                <span className="widget-num text-3xl font-extrabold text-accent">
                  <CountUp value={weakRemaining} />
                </span>
              </div>
              <p className="text-[11px] font-semibold text-muted">
                {t('{n} từ mồi', { n: candidates.length })}
              </p>
            </section>
          </div>
        </div>
      )}
    </main>
  );
};

export default WeeklyBossGame;
