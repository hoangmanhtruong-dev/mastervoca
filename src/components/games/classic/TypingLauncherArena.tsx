'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import './classic.css';
import { VocabWord, UserStats, RoundResult } from '@/types/vocab';
import { soundService } from '@/services/soundService';
import { StorageService } from '@/services/storageService';
import { useLocale } from '@/i18n/LocaleProvider';
import { isImeKey } from '@/lib/core/ime';
import { useImeWarning } from '@/hooks/useImeWarning';
import {
  GameStatusIsland,
  IslandChip,
  IslandStreak,
} from '@/components/island/GameStatusIsland';
import { useIslandNotice } from '@/hooks/useIslandNotice';
import { formatInt } from '@/lib/core/format';
import {
  accuracyPct,
  canTriggerEvent,
  comboMilestone,
  streakLevel,
  triggerHaptic,
  wordProgressPct,
  wpm,
  timeForWord,
  calculateWordScore,
  livesLevel,
  INITIAL_LIVES,
  WORDS_PER_ROUND,
  MAX_HINTS_PER_ROUND,
  HINT_PENALTY_XP,
} from '@/lib/games/classic';
import {
  Volume2,
  VolumeX,
  HelpCircle,
  X,
  Keyboard,
  CheckCircle2,
  Sparkles,
  Heart,
  Timer,
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface TypingLauncherArenaProps {
  words: VocabWord[];
  stats: UserStats;
  /** true khi có modal đang mở: ngừng nhận phím gõ chính tả */
  paused?: boolean;
  onStatsUpdate: (stats: UserStats) => void;
  onFinishRound: (result: RoundResult) => void;
  onExit: () => void;
}

export const TypingLauncherArena: React.FC<TypingLauncherArenaProps> = ({
  words,
  stats,
  paused = false,
  onStatsUpdate,
  onFinishRound,
  onExit,
}) => {
  const { t, locale, meaning } = useLocale();
  const { imeWarning, reportIme } = useImeWarning();
  const { notice, notify } = useIslandNotice();

  // Danh sách từ ván đấu (tối đa 10 từ, ưu tiên từ hay gõ sai nếu có)
  const roundWords = useMemo(() => {
    if (!words || words.length === 0) return [];
    const mistypedSet = new Set(stats.mistypedWordIds || []);
    const prioritized = [...words].sort((a, b) => {
      const aMistyped = mistypedSet.has(a.id) ? 1 : 0;
      const bMistyped = mistypedSet.has(b.id) ? 1 : 0;
      return bMistyped - aMistyped;
    });
    return prioritized.slice(0, WORDS_PER_ROUND);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ khởi tạo danh sách từ khi words thay đổi, tránh đổi thứ tự giữa chừng ván khi stats cập nhật
  }, [words]);

  const [wordIndex, setWordIndex] = useState(0);
  const wordIndexRef = useRef(0);
  useEffect(() => {
    wordIndexRef.current = wordIndex;
  }, [wordIndex]);
  const [typedLetters, setTypedLetters] = useState<string[]>([]);
  const [combo, setCombo] = useState(0);
  const [lives, setLives] = useState(INITIAL_LIVES);
  const [hintsRemaining, setHintsRemaining] = useState(MAX_HINTS_PER_ROUND);
  const firstLetterErrorsRef = useRef(0);
  const [autoHintFirst, setAutoHintFirst] = useState(false);
  const [wordCompleted, setWordCompleted] = useState(false);
  const [wordCompletedFlash, setWordCompletedFlash] = useState(false);
  const [roundXpEarned, setRoundXpEarned] = useState(0);
  const [lastWordXp, setLastWordXp] = useState(0);

  // Hiệu ứng phím & ô chữ 3D
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const [shakingKey, setShakingKey] = useState<string | null>(null);
  const [shakingSlot, setShakingSlot] = useState<number | null>(null);
  const [soundOn, setSoundOn] = useState(() => stats.soundEnabled ?? true);
  const [showVirtualKeyboard, setShowVirtualKeyboard] = useState(true);

  // Thống kê & Đồng hồ tính điểm
  const [correctCount, setCorrectCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [comboFlash, setComboFlash] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const currentWord = roundWords[wordIndex];
  const targetChars = useMemo(
    () => (currentWord ? currentWord.word.toLowerCase().split('') : []),
    [currentWord]
  );

  const [maxWordTime, setMaxWordTime] = useState(() => timeForWord(targetChars.length));
  const [timeLeft, setTimeLeft] = useState(() => timeForWord(targetChars.length));

  // Đặt lại trạng thái hiển thị khi chuyển sang từ mới (điều chỉnh state trong lúc render, không dùng effect)
  const [seenWordIndex, setSeenWordIndex] = useState(wordIndex);
  if (seenWordIndex !== wordIndex) {
    setSeenWordIndex(wordIndex);
    setTypedLetters([]);
    setWordCompleted(false);
    setWordCompletedFlash(false);
    setAutoHintFirst(false);
    const tWord = timeForWord(targetChars.length);
    setMaxWordTime(tWord);
    setTimeLeft(tWord);
  }

  // Refs đồng bộ 0ms độ trễ
  const currentSlotRef = useRef<number>(0);
  const typedLettersRef = useRef<string[]>([]);
  const comboRef = useRef<number>(0);
  const livesRef = useRef<number>(INITIAL_LIVES);
  const wordCompletedRef = useRef<boolean>(false);
  const finishedRef = useRef<boolean>(false);
  const totalAttemptsRef = useRef(0);
  const correctAttemptsRef = useRef(0);
  const roundXpRef = useRef(0);
  const maxComboRef = useRef(0);
  const startTimeRef = useRef(0);
  const pausedRef = useRef(paused);
  const lastErrorNoticeTimeRef = useRef<number>(0);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const comboFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wordCompletedFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onFinishRoundRef = useRef(onFinishRound);
  const onStatsUpdateRef = useRef(onStatsUpdate);
  const onExitRef = useRef(onExit);

  useEffect(() => {
    startTimeRef.current = performance.now();
  }, []);

  useEffect(() => {
    pausedRef.current = paused;
    onFinishRoundRef.current = onFinishRound;
    onStatsUpdateRef.current = onStatsUpdate;
    onExitRef.current = onExit;
  });

  // Hẹn giờ cập nhật elapsedSeconds định kỳ cho chip WPM
  useEffect(() => {
    if (paused) return;
    const interval = setInterval(() => {
      const now = performance.now();
      const sec = Math.max(0, (now - startTimeRef.current) / 1000);
      setElapsedSeconds(sec);
    }, 1000);
    return () => clearInterval(interval);
  }, [paused]);

  // Âm thanh phát âm từ khi bắt đầu từ mới
  const playWordAudio = useCallback(() => {
    if (currentWord) {
      soundService.speakWord(currentWord.word);
    }
  }, [currentWord]);

  // Thiết lập lại khi chuyển từ
  useEffect(() => {
    currentSlotRef.current = 0;
    typedLettersRef.current = [];
    wordCompletedRef.current = false;
    firstLetterErrorsRef.current = 0;

    if (currentWord) {
      playWordAudio();
    }
  }, [currentWord, targetChars.length, playWordAudio]);

  // Dọn dẹp timer khi unmount
  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
      if (comboFlashTimerRef.current) clearTimeout(comboFlashTimerRef.current);
      if (wordCompletedFlashTimerRef.current) clearTimeout(wordCompletedFlashTimerRef.current);
      if (typeof window !== 'undefined') {
        window.speechSynthesis?.cancel();
      }
    };
  }, []);

  // Kết thúc vòng chơi và xuất báo cáo kết quả
  const finishGame = useCallback((isVictory: boolean) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    notify({
      kind: isVictory ? 'finish' : 'warn',
      title: isVictory ? t('Hoàn thành!') : t('Hết tim! Trò chơi kết thúc'),
    });
    const total = totalAttemptsRef.current;
    onFinishRoundRef.current({
      wordsLearned: isVictory ? roundWords.length : wordIndexRef.current,
      totalXp: roundXpRef.current,
      highestCombo: maxComboRef.current,
      accuracy: total > 0 ? Math.round((correctAttemptsRef.current / total) * 100) : 100,
      keys: total,
      correctKeys: correctAttemptsRef.current,
      durationMs: Math.round(performance.now() - startTimeRef.current),
    });
  }, [notify, roundWords.length, t]);

  // Chuyển sang từ tiếp theo
  const proceedToNextWord = useCallback(() => {
    if (transitionTimerRef.current) {
      clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
    if (wordIndexRef.current < roundWords.length - 1) {
      wordIndexRef.current += 1;
      setWordIndex(wordIndexRef.current);
    } else {
      finishGame(true);
    }
  }, [finishGame, roundWords.length]);

  // Đếm ngược thời gian cho từ hiện tại
  useEffect(() => {
    if (paused || wordCompleted || finishedRef.current || !currentWord) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          // Hết giờ cho từ hiện tại -> mất 1 tim
          triggerHaptic(45);
          soundService.playErrorSound();
          const nextLives = Math.max(0, livesRef.current - 1);
          livesRef.current = nextLives;
          setLives(nextLives);
          StorageService.recordWordError(currentWord.id);
          notify({
            kind: 'timeout',
            title: t('Hết giờ!'),
            detail: t('Mất 1 tim cho từ này'),
          });
          if (nextLives <= 0) {
            finishGame(false);
          } else {
            proceedToNextWord();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [currentWord, finishGame, notify, paused, proceedToNextWord, t, wordCompleted]);

  // Xử lý hoàn thành trọn vẹn từ
  const handleWordComplete = useCallback(() => {
    if (wordCompletedRef.current || !currentWord) return;
    wordCompletedRef.current = true;
    setWordCompleted(true);
    setWordCompletedFlash(true);

    if (wordCompletedFlashTimerRef.current) clearTimeout(wordCompletedFlashTimerRef.current);
    wordCompletedFlashTimerRef.current = setTimeout(() => {
      setWordCompletedFlash(false);
      wordCompletedFlashTimerRef.current = null;
    }, 600);

    soundService.playVictorySound();
    playWordAudio();

    try {
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        confetti({
          particleCount: 50,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#38bdf8', '#34d399', '#fbbf24', '#f472b6'],
        });
      }
    } catch {
      // bỏ qua
    }

    const { total: xpBonus } = calculateWordScore(timeLeft, maxWordTime, comboRef.current);
    roundXpRef.current += xpBonus;
    setRoundXpEarned(roundXpRef.current);
    setLastWordXp(xpBonus);

    notify({
      kind: 'good',
      title: currentWord.word,
      detail: meaning(currentWord),
      delta: xpBonus,
    });

    const updatedStats = StorageService.recordWordSuccess(currentWord.id, comboRef.current);
    onStatsUpdateRef.current(updatedStats);

    if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    transitionTimerRef.current = setTimeout(() => {
      proceedToNextWord();
    }, 1300);
  }, [currentWord, maxWordTime, meaning, notify, playWordAudio, proceedToNextWord, timeLeft]);

  // Sử dụng quyền gợi ý điền một chữ cái
  const handleUseHint = useCallback(() => {
    if (
      hintsRemaining <= 0 ||
      wordCompletedRef.current ||
      pausedRef.current ||
      !currentWord ||
      finishedRef.current
    ) {
      return;
    }

    const activeIdx = currentSlotRef.current;
    if (activeIdx >= targetChars.length) return;

    const nextChar = targetChars[activeIdx];
    setHintsRemaining((prev) => prev - 1);

    // Trừ điểm phạt gợi ý
    roundXpRef.current = Math.max(0, roundXpRef.current - HINT_PENALTY_XP);
    setRoundXpEarned(roundXpRef.current);

    triggerHaptic(8);
    soundService.playHitSound(comboRef.current);

    notify({
      kind: 'info',
      title: t('Gợi ý: điền chữ {char}', { char: nextChar.toUpperCase() }),
      delta: -HINT_PENALTY_XP,
    });

    // Điền chữ cái kế tiếp vào ô
    currentSlotRef.current += 1;
    typedLettersRef.current.push(nextChar);
    setTypedLetters([...typedLettersRef.current]);

    correctAttemptsRef.current += 1;
    setCorrectCount(correctAttemptsRef.current);
    totalAttemptsRef.current += 1;
    setTotalCount(totalAttemptsRef.current);

    if (typedLettersRef.current.length === targetChars.length) {
      handleWordComplete();
    }
  }, [currentWord, handleWordComplete, hintsRemaining, notify, t, targetChars]);

  // Xử lý gõ phím tức thời
  const handleInputChar = useCallback(
    (inputChar: string) => {
      if (wordCompletedRef.current || pausedRef.current || !currentWord || finishedRef.current) {
        return;
      }

      const char = inputChar.toLowerCase();
      if (!/^[a-z -]$/.test(char)) return;

      const activeIdx = currentSlotRef.current;
      if (activeIdx >= targetChars.length) return;

      totalAttemptsRef.current += 1;
      setTotalCount(totalAttemptsRef.current);

      const now = performance.now();
      const expectedChar = targetChars[activeIdx];
      const isCorrect = char === expectedChar;

      // Phím sáng đèn nền theo phím vừa gõ
      setPressedKey(char.toUpperCase());
      setTimeout(() => setPressedKey(null), 160);

      if (isCorrect) {
        // GÕ ĐÚNG
        triggerHaptic(8);
        soundService.playHitSound(comboRef.current + 1);

        currentSlotRef.current += 1;
        typedLettersRef.current.push(char);
        const nextLetters = [...typedLettersRef.current];
        setTypedLetters(nextLetters);

        correctAttemptsRef.current += 1;
        setCorrectCount(correctAttemptsRef.current);

        const nextCombo = comboRef.current + 1;
        comboRef.current = nextCombo;
        setCombo(nextCombo);

        if (nextCombo > maxComboRef.current) {
          maxComboRef.current = nextCombo;
          setMaxCombo(nextCombo);
          setComboFlash(true);
          if (comboFlashTimerRef.current) clearTimeout(comboFlashTimerRef.current);
          comboFlashTimerRef.current = setTimeout(() => {
            setComboFlash(false);
            comboFlashTimerRef.current = null;
          }, 700);
        }

        if (nextCombo >= 5 && nextCombo % 5 === 0) {
          soundService.playFeverSound();
        }

        if (nextLetters.length === targetChars.length) {
          handleWordComplete();
        } else if (comboMilestone(nextCombo)) {
          notify({
            kind: 'streak',
            title: t('Chuỗi ×{combo}!', { combo: nextCombo }),
          });
        }
      } else {
        // GÕ SAI
        triggerHaptic(45);
        soundService.playErrorSound();

        comboRef.current = 0;
        setCombo(0);

        // Rung phím và ô trống màu đỏ
        setShakingKey(char.toUpperCase());
        setShakingSlot(activeIdx);
        setTimeout(() => {
          setShakingKey(null);
          setShakingSlot(null);
        }, 360);

        // Mất 1 tim, KHÔNG điền chữ sai vào ô
        const nextLives = Math.max(0, livesRef.current - 1);
        livesRef.current = nextLives;
        setLives(nextLives);

        // Gõ sai ngay chữ đầu nhiều lần -> tự động gợi ý chữ đầu
        if (activeIdx === 0) {
          firstLetterErrorsRef.current += 1;
          if (firstLetterErrorsRef.current >= 2) {
            setAutoHintFirst(true);
          }
        }

        // Báo lỗi trên đảo trạng thái
        if (canTriggerEvent(lastErrorNoticeTimeRef.current, now, 400)) {
          lastErrorNoticeTimeRef.current = now;
          notify({
            kind: 'bad',
            title: t('Sai chữ!'),
            detail: t('Cần chữ {x}', { x: expectedChar.toUpperCase() }),
          });
        }

        StorageService.recordWordError(currentWord.id);
        const updated = StorageService.getStats();
        onStatsUpdateRef.current(updated);

        // Hết tim -> kết thúc ván chơi
        if (nextLives <= 0) {
          finishGame(false);
        }
      }
    },
    [currentWord, finishGame, handleWordComplete, notify, t, targetChars]
  );

  // Lắng nghe bàn phím vật lý
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (isImeKey(e)) {
        reportIme();
        return;
      }
      if (pausedRef.current || e.ctrlKey || e.metaKey || e.altKey) return;

      // Phím Tab: nghe lại phát âm (không bị phạt)
      if (e.key === 'Tab') {
        e.preventDefault();
        playWordAudio();
        return;
      }

      // Ấn Enter/Space để qua nhanh khi đã xong từ
      if (wordCompletedRef.current) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
          e.preventDefault();
          proceedToNextWord();
        }
        return;
      }

      if (e.key.length === 1) {
        if (e.key === ' ') e.preventDefault();
        if (e.repeat) return;
        handleInputChar(e.key);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleInputChar, playWordAudio, proceedToNextWord, reportIme]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    soundService.setSoundEnabled(next);
    const updated = { ...StorageService.getStats(), soundEnabled: next };
    StorageService.saveStats(updated);
    onStatsUpdate(updated);
  };

  const keyboardRows = [
    ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
    ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
    ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
  ];

  const nextExpectedChar = targetChars[typedLetters.length]?.toUpperCase();
  const isFeverMode = combo >= 5;

  return (
    <div className="relative h-screen max-h-screen w-full select-none overflow-hidden bg-gradient-to-b from-slate-950 via-[#070b14] to-slate-950 px-3 py-3 sm:px-6 sm:py-4 flex flex-col justify-between text-white font-sans">
      {/* Background ánh sáng & lưới công nghệ */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-15%,rgba(14,165,233,0.18),rgba(255,255,255,0))]" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#1e293b18_1px,transparent_1px),linear-gradient(to_bottom,#1e293b18_1px,transparent_1px)] bg-[size:44px_44px]" />

      {/* Hiệu ứng Fever khi đạt chuỗi liên tiếp */}
      {isFeverMode && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[5] cl-vignette-fever"
        />
      )}

      {/* Nháy sáng viền khi xong từ */}
      {wordCompletedFlash && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[6] cl-complete-flash"
        />
      )}

      {imeWarning && (
        <div
          role="alert"
          className="pointer-events-none absolute left-1/2 top-20 z-30 w-[min(90%,28rem)] -translate-x-1/2 rounded-xl border border-sun/60 bg-sun px-4 py-2.5 text-center text-sm font-bold text-[#262c57] shadow-card"
        >
          {t('Bàn phím đang ở chế độ bộ gõ (IME). Hãy chuyển sang bàn phím tiếng Anh để chơi.')}
        </div>
      )}

      {/* ================= HEADER / THANH ĐỈNH ================= */}
      <header className="relative z-30 flex items-center justify-between w-full gap-2">
        {/* Nút Thoát */}
        <button
          onClick={() => onExitRef.current()}
          aria-label={t('Thoát')}
          title={t('Thoát')}
          className="flex h-9 items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/80 px-3.5 text-xs font-semibold text-slate-200 backdrop-blur transition hover:border-slate-600 hover:bg-slate-800 hover:text-white active:scale-95 cursor-pointer"
        >
          <X className="h-4 w-4" />
          <span>{t('Thoát')}</span>
        </button>

        {/* Dynamic Island ở đỉnh giữa */}
        <div className="pointer-events-none flex justify-center">
          <GameStatusIsland
            testIdPrefix="cl"
            ariaLabel={t('Trạng thái trò chơi')}
            left={
              <IslandChip>
                {t('Từ {i}/{n}', { i: wordIndex + 1, n: roundWords.length })}
              </IslandChip>
            }
            center={
              combo >= 2 ? (
                <IslandStreak
                  combo={combo}
                  level={streakLevel(combo)}
                />
              ) : undefined
            }
            right={
              <IslandChip>
                {t('{n} XP', { n: formatInt(roundXpEarned, locale) })}
              </IslandChip>
            }
            score={roundXpEarned}
            level={livesLevel(lives)}
            progress={wordProgressPct(wordIndex, roundWords.length)}
            notice={notice}
          />
        </div>

        {/* Cụm công cụ bên phải */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Nút Nghe lại (Tab) */}
          <button
            onClick={playWordAudio}
            aria-label={t('Nghe lại')}
            title={`${t('Nghe lại')} (Tab)`}
            className="flex h-9 items-center gap-1.5 rounded-full border border-cyan-500/30 bg-slate-900/80 px-3 text-xs font-semibold text-cyan-300 backdrop-blur transition hover:bg-cyan-500/20 active:scale-95 cursor-pointer"
          >
            <Volume2 className="h-4 w-4" />
            <span className="hidden sm:inline">{t('Nghe lại')}</span>
          </button>

          {/* Nút Gợi ý (tối đa 2 lần/ván) */}
          <button
            onClick={handleUseHint}
            disabled={hintsRemaining <= 0 || wordCompleted}
            aria-label={t('Gợi ý chữ cái')}
            title={t('Gợi ý chữ cái')}
            className={`flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold backdrop-blur transition active:scale-95 cursor-pointer ${
              hintsRemaining > 0 && !wordCompleted
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                : 'border-slate-800 bg-slate-900/40 text-slate-500 cursor-not-allowed opacity-50'
            }`}
          >
            <HelpCircle className="h-4 w-4 text-amber-400" />
            <span>{t('Gợi ý ({n})', { n: hintsRemaining })}</span>
          </button>

          {/* Bật/Tắt âm thanh */}
          <button
            onClick={toggleSound}
            aria-label={soundOn ? t('Tắt âm thanh') : t('Bật âm thanh')}
            title={soundOn ? t('Tắt âm thanh') : t('Bật âm thanh')}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-700/80 bg-slate-900/80 text-slate-300 backdrop-blur transition hover:bg-slate-800 active:scale-95 cursor-pointer"
          >
            {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          {/* Bật/Tắt bàn phím ảo */}
          <button
            onClick={() => setShowVirtualKeyboard((v) => !v)}
            aria-label={t('Bàn phím ảo')}
            aria-pressed={showVirtualKeyboard}
            title={t('Bàn phím ảo')}
            className={`flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur transition active:scale-95 cursor-pointer ${
              showVirtualKeyboard
                ? 'border-cyan-500/50 bg-cyan-500/20 text-cyan-300'
                : 'border-slate-700/80 bg-slate-900/80 text-slate-400 hover:bg-slate-800'
            }`}
          >
            <Keyboard className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* ================= 6 WIDGETS THÔNG SỐ KIỂU KÍNH ================= */}
      {/* 3 widget bên trái */}
      <div className="pointer-events-none absolute left-3 top-20 z-20 hidden flex-col gap-2 md:flex sm:left-4">
        <div
          data-testid="cl-stat-wpm"
          className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-1.5 text-left text-white backdrop-blur shadow-lg"
        >
          <div className="text-[10px] font-semibold uppercase tracking-wider text-white/60">
            {t('Tốc độ')}
          </div>
          <div className="text-sm font-extrabold tabular-nums leading-snug">
            {wpm(correctCount, elapsedSeconds)} WPM
          </div>
        </div>

        <div
          data-testid="cl-stat-accuracy"
          className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-1.5 text-left text-white backdrop-blur shadow-lg"
        >
          <div className="text-[10px] font-semibold uppercase tracking-wider text-white/60">
            {t('Chính xác')}
          </div>
          <div className="text-sm font-extrabold tabular-nums leading-snug">
            {accuracyPct(correctCount, totalCount)}%
          </div>
        </div>

        <div
          data-testid="cl-stat-combo"
          className={`rounded-2xl border border-white/15 bg-white/10 px-3.5 py-1.5 text-left text-white backdrop-blur shadow-lg transition-all ${
            comboFlash ? 'cl-combo-flash' : ''
          }`}
        >
          <div className="text-[10px] font-semibold uppercase tracking-wider text-white/60">
            {t('Combo tốt nhất')}
          </div>
          <div className="text-sm font-extrabold tabular-nums leading-snug text-amber-300">
            ×{maxCombo}
          </div>
        </div>
      </div>

      {/* 3 widget bên phải */}
      <div className="pointer-events-none absolute right-3 top-20 z-20 hidden flex-col gap-2 md:flex sm:right-4">
        <div
          data-testid="cl-stat-words"
          className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-1.5 text-right text-white backdrop-blur shadow-lg"
        >
          <div className="text-[10px] font-semibold uppercase tracking-wider text-white/60">
            {t('Đã xong')}
          </div>
          <div className="text-sm font-extrabold tabular-nums leading-snug">
            {wordIndex} / {roundWords.length}
          </div>
        </div>

        <div
          data-testid="cl-stat-lives"
          className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-1.5 text-right text-white backdrop-blur shadow-lg"
        >
          <div className="text-[10px] font-semibold uppercase tracking-wider text-white/60">
            {t('Mạng')}
          </div>
          <div className="text-sm font-extrabold tabular-nums leading-snug flex items-center justify-end gap-1">
            <span className="text-rose-400">
              {Array.from({ length: INITIAL_LIVES }).map((_, idx) => (
                <Heart
                  key={idx}
                  className={`inline-block h-3.5 w-3.5 ${
                    idx < lives ? 'fill-rose-500 text-rose-500' : 'text-slate-600'
                  }`}
                />
              ))}
            </span>
            <span className="ml-1">
              {lives}/{INITIAL_LIVES}
            </span>
          </div>
        </div>

        <div
          data-testid="cl-stat-time"
          className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-1.5 text-right text-white backdrop-blur shadow-lg"
        >
          <div className="text-[10px] font-semibold uppercase tracking-wider text-white/60">
            {t('Thời gian')}
          </div>
          <div
            className={`text-sm font-extrabold tabular-nums leading-snug flex items-center justify-end gap-1 ${
              timeLeft <= 4 ? 'text-rose-400 animate-pulse' : 'text-cyan-300'
            }`}
          >
            <Timer className="h-3.5 w-3.5" />
            <span>{timeLeft}s</span>
          </div>
        </div>
      </div>

      {/* ================= KHU VỰC TRUNG TÂM: BÀN GÕ CHÍNH TẢ 3D ================= */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center max-w-4xl mx-auto w-full px-2 py-1">
        {/* Khối gợi ý & Nghĩa tiếng Việt */}
        <div className="flex flex-col items-center text-center max-w-2xl w-full">
          {/* Nhãn loại từ & IPA */}
          <div className="flex items-center justify-center gap-2 mb-2">
            <span className="rounded-full bg-cyan-500/20 px-3 py-0.5 text-[11px] font-bold text-cyan-300 uppercase tracking-widest border border-cyan-500/30">
              {t('Chính tả từ vựng')} • {currentWord?.band}
            </span>
            <span className="rounded bg-slate-800/80 px-2 py-0.5 text-xs uppercase font-semibold text-slate-300">
              {currentWord?.partOfSpeech}
            </span>
            <span className="font-mono text-cyan-400 text-xs font-medium">
              {currentWord?.ipa}
            </span>
          </div>

          {/* Nghĩa tiếng Việt màu vàng nổi bật */}
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-amber-300 tracking-wide drop-shadow-[0_0_20px_rgba(251,191,36,0.35)] leading-tight">
            {currentWord && meaning(currentWord)}
          </h1>

          {/* Gợi ý tự động nếu gõ sai chữ đầu nhiều lần */}
          {autoHintFirst && (
            <div className="mt-2 flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-200">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span>{t('Gợi ý: Từ bắt đầu bằng chữ {char}', { char: targetChars[0]?.toUpperCase() })}</span>
            </div>
          )}
        </div>

        {/* Các ô chữ như những viên gạch kính nổi 3D phía trên */}
        <div
          className={`cl-slots-perspective flex flex-wrap items-center justify-center gap-2 sm:gap-3 my-4 sm:my-6 transition-transform ${
            wordCompleted ? 'cl-word-completed-spring' : ''
          }`}
        >
          {targetChars.map((targetChar, idx) => {
            const isTyped = idx < typedLetters.length;
            const isCurrent = idx === typedLetters.length;
            const isSpace = targetChar === ' ';
            const isError = shakingSlot === idx;

            if (isSpace) {
              return (
                <div
                  key={idx}
                  aria-label={t('dấu cách')}
                  className={`flex h-12 w-6 items-end justify-center pb-2 font-mono text-xs transition-colors ${
                    isTyped ? 'text-emerald-400' : isCurrent ? 'text-cyan-300 animate-pulse' : 'text-slate-700'
                  }`}
                >
                  ␣
                </div>
              );
            }

            return (
              <div
                key={idx}
                className={`cl-glass-brick relative flex h-12 w-10 sm:h-14 sm:w-12 items-center justify-center rounded-2xl border-2 font-mono text-xl sm:text-2xl font-black transition-all duration-150 ${
                  isError
                    ? 'cl-slot-error-shake'
                    : isTyped
                    ? 'border-emerald-400 bg-gradient-to-b from-emerald-500/30 to-teal-500/15 text-emerald-300 shadow-[0_0_20px_rgba(52,211,153,0.4)] cl-brick-pop'
                    : isCurrent
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200 shadow-[0_0_20px_rgba(56,189,248,0.5)] ring-2 ring-cyan-400/60 scale-105'
                    : 'border-slate-800 bg-slate-950/70 text-slate-600'
                }`}
              >
                {isTyped ? (
                  typedLetters[idx].toUpperCase()
                ) : isCurrent ? (
                  <div className="relative flex items-center justify-center">
                    <div className="h-2 w-2 rounded-full bg-cyan-400 animate-ping" />
                  </div>
                ) : (
                  <span className="text-slate-700 font-normal">•</span>
                )}

                {/* Thứ tự chữ cái nhỏ bên dưới */}
                <span className="absolute -bottom-5 text-[9px] font-mono text-slate-500 font-normal">
                  {idx + 1}
                </span>
              </div>
            );
          })}
        </div>

        {/* Thông báo khi hoàn thành từ */}
        {wordCompleted && (
          <div className="my-2 flex flex-col items-center justify-center gap-1.5 animate-slot-spring">
            <div className="flex items-center gap-2 text-emerald-400 font-extrabold text-sm sm:text-base">
              <CheckCircle2 className="h-5 w-5" />
              <span>
                {currentWord?.word.toUpperCase()} (+{lastWordXp} XP)
              </span>
            </div>
            <button
              onClick={proceedToNextWord}
              className="text-xs font-semibold text-cyan-400 hover:text-cyan-200 underline cursor-pointer"
            >
              {t('Ấn Enter để qua ngay')} ➔
            </button>
          </div>
        )}
      </main>

      {/* ================= ĐÁY MÀN HÌNH: BÀN PHÍM KÍNH NỔI NGHIÊNG 3D ================= */}
      <footer className="relative z-20 mx-auto w-full max-w-2xl pb-1">
        {showVirtualKeyboard && (
          <div className="cl-keyboard-perspective w-full">
            <div className="cl-keyboard-plate rounded-[24px] sm:rounded-[28px] border border-white/15 bg-slate-900/85 p-2 sm:p-3 backdrop-blur-xl shadow-2xl">
              {keyboardRows.map((row, rIdx) => (
                <div key={rIdx} className="mb-1.5 flex justify-center gap-1 sm:gap-1.5 last:mb-0">
                  {row.map((k) => {
                    const isPressed = pressedKey === k;
                    const isShaking = shakingKey === k;
                    const isHinted = autoHintFirst && k === nextExpectedChar;

                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => handleInputChar(k)}
                        className={`cl-key-cap flex h-10 min-w-[28px] sm:min-w-[42px] flex-1 items-center justify-center rounded-xl sm:rounded-2xl border font-mono text-xs sm:text-sm font-black transition-all cursor-pointer ${
                          isShaking
                            ? 'cl-key-error-shake'
                            : isPressed
                            ? 'border-cyan-400 bg-cyan-400 text-slate-950 scale-95 shadow-[0_0_20px_rgba(56,189,248,0.8)]'
                            : isHinted
                            ? 'cl-key-hint-pulse text-amber-200 bg-amber-500/30'
                            : 'border-slate-700/80 bg-slate-800/80 text-slate-200 hover:border-cyan-500/60 hover:bg-slate-700/80 hover:text-white'
                        }`}
                      >
                        {k}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Hướng dẫn phím tắt nhỏ ở chân trang */}
        <p className="mt-1.5 text-center text-[11px] font-medium text-slate-400 hidden sm:block">
          Tab: {t('Nghe lại')} • {t('Gõ chữ cái trên bàn phím để điền vào ô trống')}
        </p>
      </footer>
    </div>
  );
};
