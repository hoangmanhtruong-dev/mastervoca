'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './wordle.css';
import type { GameProps } from '@/games/types';
import type { LevelBand, VocabWord } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { LEVEL_BANDS } from '@/data/vocabData';
import { isImeKey } from '@/lib/core/ime';
import { useImeWarning } from '@/hooks/useImeWarning';
import {
  MAX_GUESSES,
  applyResult,
  buildShareText,
  buildWordleEmojiGrid,
  calcWinRate,
  countGuessMatches,
  dailyWord,
  evaluateGuess,
  keyStates,
  type LetterState,
  type WordleDay,
  type WordleStats,
} from '@/lib/games/wordle';
import { getActiveProfileId, getProfiles } from '@/lib/core/profiles';
import { buildChallengeUrl } from '@/lib/viral/challengeLink';
import { shareCanvasOrLink } from '@/services/shareService';
import { WordleStore } from '@/lib/games/wordleStore';
import {
  AGE_GROUP_LABELS,
  loadArenaMeta,
  recordArenaRun,
  saveArenaAgeGroup,
  type PixelArenaAgeGroup,
  type PixelArenaMeta,
} from '@/lib/games/pixelArenaMeta';
import { PixelArenaShell, type PixelArenaTab } from '@/components/games/pixelarena/PixelArenaShell';
import { PixelArenaLeaderboard } from '@/components/games/pixelarena/PixelArenaLeaderboard';
import {
  CipherTempleCanvas,
  type CipherTempleState,
} from '@/components/games/pixelarena/CipherTempleCanvas';
import {
  ArrowLeft,
  Check,
  Copy,
  Delete,
  Flame,
  Infinity as InfinityIcon,
  Lightbulb,
  Sparkles,
  Volume2,
} from 'lucide-react';

const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'] as const;

export interface CipherBadgeDef {
  id: string;
  title: string;
  desc: string;
  days: number;
  icon: string;
}

const CIPHER_BADGES: readonly CipherBadgeDef[] = [
  {
    id: 'cipher-1',
    title: 'Giải Mã 1 ngày',
    desc: 'Mở khóa rương cổ ngữ đầu tiên trong Đền Đài.',
    days: 1,
    icon: '🗝️',
  },
  {
    id: 'cipher-7',
    title: 'Giải Mã 7 ngày',
    desc: 'Duy trì chuỗi 7 ngày giải mã cổ ngữ liên tiếp.',
    days: 7,
    icon: '🔥',
  },
  {
    id: 'cipher-14',
    title: 'Giải Mã 14 ngày',
    desc: 'Chinh phục 14 ngày liên tiếp không đứt chuỗi.',
    days: 14,
    icon: '💎',
  },
  {
    id: 'cipher-30',
    title: 'Giải Mã 30 ngày',
    desc: 'Bậc thầy Đền Đài Cổ Ngữ với chuỗi 30 ngày.',
    days: 30,
    icon: '👑',
  },
];

const TOPIC_EMOJI_MAP: Record<string, string> = {
  animal: '🐾',
  food: '🍎',
  fruit: '🍓',
  nature: '🌿',
  weather: '☀️',
  family: '👨‍👩‍👧',
  school: '📚',
  sport: '⚽',
  travel: '✈️',
  home: '🏠',
  house: '🏠',
  body: '🫶',
  color: '🎨',
  clothes: '👕',
  tech: '💻',
  health: '🩺',
  emotion: '😊',
  job: '🛠️',
  music: '🎵',
};

const WORD_EMOJI_MAP: Record<string, string> = {
  cat: '🐱',
  dog: '🐶',
  sun: '☀️',
  cup: '☕',
  hat: '🎩',
  bus: '🚌',
  car: '🚗',
  bed: '🛏️',
  box: '📦',
  egg: '🥚',
  pig: '🐷',
  cow: '🐮',
  bee: '🐝',
  ant: '🐜',
  fox: '🦊',
  owl: '🦉',
  fish: '🐟',
  bird: '🐦',
  frog: '🐸',
  bear: '🐻',
  duck: '🦆',
  lion: '🦁',
  star: '⭐',
  moon: '🌙',
  tree: '🌳',
  book: '📖',
  cake: '🎂',
  milk: '🥛',
  apple: '🍎',
  house: '🏠',
  water: '💧',
  plant: '🌱',
  planet: '🪐',
  garden: '🏡',
  bridge: '🌉',
  castle: '🏰',
  dragon: '🐉',
  forest: '🌲',
  island: '🏝️',
  jungle: '🌴',
  knight: '🛡️',
};

function resolveWordEmoji(word: VocabWord): string {
  const lower = word.word.toLowerCase();
  if (WORD_EMOJI_MAP[lower]) return WORD_EMOJI_MAP[lower];
  const topicKey = `${word.topicId} ${word.topicName}`.toLowerCase();
  for (const [k, emoji] of Object.entries(TOPIC_EMOJI_MAP)) {
    if (topicKey.includes(k)) return emoji;
  }
  return '🪨';
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function isCleanAlphaWord(w: VocabWord): boolean {
  return /^[a-z]+$/.test(w.word.toLowerCase()) && !w.topicId.startsWith('custom-');
}

function normalizeWord(w: VocabWord): VocabWord {
  const lower = w.word.toLowerCase();
  return lower === w.word ? w : { ...w, word: lower };
}

/** Lọc kho từ thích ứng theo 3 nhóm tuổi: 0–3t (3 chữ), 4–6t (3–4 chữ), 7–10t (4–7 chữ) */
function getAgePool(words: readonly VocabWord[], band: LevelBand, ageGroup: PixelArenaAgeGroup): VocabWord[] {
  const cleanAll = words.filter(isCleanAlphaWord).map(normalizeWord);
  const inBand = cleanAll.filter((w) => w.band === band);
  const source = inBand.length > 0 ? inBand : cleanAll;
  const sortStable = (arr: VocabWord[]) => [...arr].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  if (ageGroup === 0) {
    const exact3 = source.filter((w) => w.word.length === 3);
    if (exact3.length > 0) return sortStable(exact3);
    const short34 = source.filter((w) => w.word.length >= 3 && w.word.length <= 4);
    if (short34.length > 0) return sortStable(short34);
    return [...source].sort((a, b) => a.word.length - b.word.length || (a.id < b.id ? -1 : 1));
  }

  if (ageGroup === 1) {
    const len34 = source.filter((w) => w.word.length >= 3 && w.word.length <= 4);
    if (len34.length > 0) return sortStable(len34);
    const len35 = source.filter((w) => w.word.length >= 3 && w.word.length <= 5);
    if (len35.length > 0) return sortStable(len35);
    return sortStable(source);
  }

  // 7–10 tuổi: từ 4–7 chữ cái chuẩn giải mã cổ ngữ
  const len47 = source.filter((w) => w.word.length >= 4 && w.word.length <= 7);
  if (len47.length > 0) return sortStable(len47);
  return sortStable(source);
}

/** Chọn từ Mật Mã Hôm Nay theo nhóm tuổi & cấp độ */
function pickDailyCipherWord(
  words: readonly VocabWord[],
  band: LevelBand,
  date: string,
  ageGroup: PixelArenaAgeGroup
): VocabWord | undefined {
  if (ageGroup === 2) {
    const standard = dailyWord(words, band, date);
    if (standard && standard.word.length <= 7) return normalizeWord(standard);
    const pool = getAgePool(words, band, 2);
    if (pool.length > 0) return pool[hashSeed(`${date}|${band}|age2`) % pool.length];
    return standard ? normalizeWord(standard) : undefined;
  }

  const pool = getAgePool(words, band, ageGroup);
  if (pool.length === 0) return undefined;
  return pool[hashSeed(`${date}|${band}|age${ageGroup}`) % pool.length];
}

/** Chọn từ kế tiếp cho chế độ Chơi Vô Hạn */
function pickEndlessCipherWord(
  words: readonly VocabWord[],
  band: LevelBand,
  ageGroup: PixelArenaAgeGroup,
  roundIndex: number,
  seenIds: ReadonlySet<string>,
  date: string
): VocabWord | undefined {
  const pool = getAgePool(words, band, ageGroup);
  if (pool.length === 0) return undefined;
  const unseen = pool.filter((w) => !seenIds.has(w.id));
  const candidates = unseen.length > 0 ? unseen : pool;
  const idx = hashSeed(`endless|${date}|${band}|age${ageGroup}|${roundIndex}`) % candidates.length;
  return candidates[idx];
}

function getUnlockedCipherBadges(streakDays: number): string[] {
  return CIPHER_BADGES.filter((b) => streakDays >= b.days).map((b) => b.id);
}

function dayStoreKey(band: LevelBand, ageGroup: PixelArenaAgeGroup): string {
  return ageGroup === 2 ? band : `${band}|age${ageGroup}`;
}

const STONE_CELL_TONE: Record<LetterState, string> = {
  correct:
    'border-[#34d399] bg-[#0f766e] text-[#ecfdf5] shadow-[0_0_12px_rgba(52,211,153,0.5),inset_0_2px_0_rgba(167,243,208,0.35)]',
  present:
    'border-[#fbbf24] bg-[#b45309] text-[#fef3c7] shadow-[0_0_10px_rgba(251,191,36,0.45),inset_0_2px_0_rgba(254,243,199,0.3)]',
  absent: 'border-[#334155] bg-[#1e293b] text-[#94a3b8]',
};

const STONE_KEY_TONE: Record<LetterState, string> = {
  correct: 'border-[#34d399] bg-[#0f766e] text-[#ecfdf5]',
  present: 'border-[#fbbf24] bg-[#b45309] text-[#fef3c7]',
  absent: 'border-[#1e293b] bg-[#172030] text-[#64748b] opacity-75',
};

function haptic(pattern: number | number[]) {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    navigator.vibrate(pattern);
  } catch {
    // Thiết bị không hỗ trợ rung
  }
}

type ArenaView = 'shell' | 'play';
type CipherMode = 'daily' | 'endless';

interface CipherPlayBoardProps {
  answer: VocabWord;
  mode: CipherMode;
  roundNumber: number;
  date: string;
  band: LevelBand;
  ageGroup: PixelArenaAgeGroup;
  day: WordleDay;
  wordleStats: WordleStats;
  endlessScore: number;
  reduceMotion?: boolean;
  paused?: boolean;
  onDayChange: (next: WordleDay) => void;
  onRoundComplete: (payload: {
    won: boolean;
    guessesCount: number;
    usedHint: boolean;
    scoreEarned: number;
    updatedWordleStats: WordleStats;
    newlyUnlockedBadges: string[];
  }) => void;
  onStatsUpdate: GameProps['onStatsUpdate'];
  onNextEndless: () => void;
  onBackToLobby: () => void;
}

const CipherPlayBoard: React.FC<CipherPlayBoardProps> = ({
  answer,
  mode,
  roundNumber,
  date,
  band,
  ageGroup,
  day,
  wordleStats,
  endlessScore,
  reduceMotion,
  paused,
  onDayChange,
  onRoundComplete,
  onStatsUpdate,
  onNextEndless,
  onBackToLobby,
}) => {
  const { meaning } = useLocale();
  const { imeWarning, reportIme } = useImeWarning();
  const target = answer.word.toLowerCase();
  const len = target.length;
  const emoji = useMemo(() => resolveWordEmoji(answer), [answer]);

  const [current, setCurrent] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [copied, setCopied] = useState(false);
  const [revealingRow, setRevealingRow] = useState<number | null>(null);
  const [showMeaningHint, setShowMeaningHint] = useState<boolean>(ageGroup !== 2);
  const [revealedIndices, setRevealedIndices] = useState<number[]>([]);
  const [usedHint, setUsedHint] = useState(false);
  const [lastScoreEarned, setLastScoreEarned] = useState(0);
  const [unlockedBadgesNotice, setUnlockedBadgesNotice] = useState<string[]>([]);

  const msgTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const revealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dayRef = useRef(day);
  const currentRef = useRef('');
  const usedHintRef = useRef(false);

  useEffect(() => {
    dayRef.current = day;
  });

  useEffect(() => {
    usedHintRef.current = usedHint;
  }, [usedHint]);

  useEffect(() => {
    return () => {
      if (msgTimer.current) clearTimeout(msgTimer.current);
      if (revealTimer.current) clearTimeout(revealTimer.current);
    };
  }, []);

  const over = day.status !== 'playing';
  const states = useMemo(() => keyStates(day.guesses, target), [day.guesses, target]);

  const templeState: CipherTempleState =
    day.status === 'won' ? 'won' : day.status === 'lost' ? 'lost' : 'playing';

  const flashMsg = useCallback((text: string, shouldShake = false) => {
    setStatusMsg(text);
    if (shouldShake) {
      setShake(true);
      haptic(40);
    }
    if (msgTimer.current) clearTimeout(msgTimer.current);
    msgTimer.current = setTimeout(() => {
      setStatusMsg(null);
      setShake(false);
    }, 1800);
  }, []);

  const setGuess = useCallback((next: string) => {
    currentRef.current = next;
    setCurrent(next);
  }, []);

  const handleFinish = useCallback(
    (next: WordleDay) => {
      const won = next.status === 'won';
      const hintFlag = usedHintRef.current;

      // 1. Cập nhật thống kê WordleStore (đếm chuỗi ngày cho cả Daily & kết quả tổng)
      const prevStats = WordleStore.getStats();
      const updatedStats =
        mode === 'daily'
          ? applyResult(prevStats, date, won, next.guesses.length)
          : won
          ? {
              ...prevStats,
              played: prevStats.played + 1,
              won: prevStats.won + 1,
              streak: Math.max(1, prevStats.streak),
              best: Math.max(prevStats.best, Math.max(1, prevStats.streak)),
            }
          : { ...prevStats, played: prevStats.played + 1 };

      WordleStore.saveStats(updatedStats, date);

      // 2. Âm thanh RPG & SRS 3 mức (StorageService.recordBossWordOutcome)
      if (won) {
        if (updatedStats.streak >= 3 || next.guesses.length <= 2) {
          soundService.playBossStreakFanfare(Math.max(3, updatedStats.streak));
        } else {
          soundService.playBossCorrectSound(Math.max(1, MAX_GUESSES - next.guesses.length + 1));
        }
        haptic([20, 40, 20]);
        const grade = hintFlag ? 'assisted' : 'self';
        onStatsUpdate(StorageService.recordBossWordOutcome(answer.id, grade, { countDaily: false }));
      } else {
        soundService.playBossWrongSound(true);
        haptic(60);
        onStatsUpdate(StorageService.recordBossWordOutcome(answer.id, 'wrong', { countDaily: false }));
      }
      soundService.speakWord(target);

      // 3. Điểm giải mã & Huy hiệu mở khóa -> recordArenaRun('wordle')
      const remaining = Math.max(0, MAX_GUESSES - next.guesses.length);
      const rawScore = won
        ? Math.max(100, (remaining + 1) * 100 + len * 20 + updatedStats.streak * 25 - (hintFlag ? 40 : 0))
        : 0;
      const totalMetricStreak = Math.max(updatedStats.streak, updatedStats.best);
      const badgesToUnlock = won ? getUnlockedCipherBadges(totalMetricStreak) : [];

      const runScore = mode === 'endless' ? endlessScore + rawScore : rawScore;
      const runRes = recordArenaRun({
        arenaId: 'wordle',
        score: runScore,
        metricValue: totalMetricStreak,
        badgeIdsUnlocked: badgesToUnlock,
      });

      setLastScoreEarned(rawScore);
      setUnlockedBadgesNotice(runRes.newlyUnlockedBadges);

      onRoundComplete({
        won,
        guessesCount: next.guesses.length,
        usedHint: hintFlag,
        scoreEarned: rawScore,
        updatedWordleStats: updatedStats,
        newlyUnlockedBadges: runRes.newlyUnlockedBadges,
      });
    },
    [answer.id, date, endlessScore, len, mode, onRoundComplete, onStatsUpdate, target]
  );

  const submit = useCallback(() => {
    const d = dayRef.current;
    if (d.status !== 'playing') return;
    const cur = currentRef.current;
    if (cur.length !== len) {
      flashMsg(`Chưa đủ ${len} chữ cái!`, true);
      return;
    }

    const guesses = [...d.guesses, cur];
    const status: WordleDay['status'] =
      cur === target ? 'won' : guesses.length >= MAX_GUESSES ? 'lost' : 'playing';
    const next: WordleDay = { guesses, status };
    dayRef.current = next;

    if (mode === 'daily') {
      WordleStore.saveDay(date, dayStoreKey(band, ageGroup), next);
    }
    onDayChange(next);
    setGuess('');

    const submittedRowIdx = guesses.length - 1;
    setRevealingRow(submittedRowIdx);
    if (revealTimer.current) clearTimeout(revealTimer.current);
    revealTimer.current = setTimeout(() => {
      setRevealingRow(null);
    }, len * 100 + 480);

    if (status !== 'playing') {
      handleFinish(next);
    } else {
      const { correct, present } = countGuessMatches(cur, target);
      if (correct > 0 || present > 0) {
        soundService.playBossCorrectSound(Math.max(1, correct));
      } else {
        soundService.playBossWrongSound(false);
      }
      haptic(15);
      flashMsg(`${correct} chữ đúng vị trí · ${present} chữ sai chỗ`, false);
    }
  }, [ageGroup, band, date, flashMsg, handleFinish, len, mode, onDayChange, setGuess, target]);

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
    if (paused) return;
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
  }, [paused, submit, backspace, typeLetter, reportIme]);

  const handleRevealLetter = () => {
    if (over) return;
    const available = Array.from({ length: len }, (_, i) => i).filter(
      (i) => !revealedIndices.includes(i)
    );
    if (available.length === 0) {
      flashMsg('Đã hé lộ tất cả các chữ cái!', false);
      return;
    }
    const nextIdx = available[0];
    setRevealedIndices((prev) => [...prev, nextIdx]);
    setUsedHint(true);
    usedHintRef.current = true;
    soundService.playBossCorrectSound(1);
    flashMsg(`Chữ thứ ${nextIdx + 1} là "${target[nextIdx].toUpperCase()}"`, false);
  };

  const handleToggleMeaningHint = () => {
    setShowMeaningHint(true);
    if (ageGroup === 2) {
      setUsedHint(true);
      usedHintRef.current = true;
    }
  };

  const handleShare = async () => {
    const activeId = getActiveProfileId();
    const activeProfile = getProfiles().find((p) => p.id === activeId);
    const won = day.status === 'won';
    const emojiGrid = buildWordleEmojiGrid(day.guesses, target);
    const challengeUrl = buildChallengeUrl(
      {
        v: 1,
        g: 'wd',
        n: activeProfile?.name || 'Bạn nhỏ',
        a: activeProfile?.avatar || '🦊',
        s: won ? day.guesses.length : MAX_GUESSES,
        m: won ? `/${MAX_GUESSES} lượt đoán` : `X/${MAX_GUESSES} lượt`,
        ag: ageGroup,
        b: band,
        k: date,
        eg: emojiGrid,
      },
      undefined,
      'wordle_share'
    );
    const text = buildShareText(date, day.guesses, target, won, challengeUrl);
    const res = await shareCanvasOrLink({
      title: `MasterVoca Wordle ${date}`,
      text,
      url: challengeUrl,
    });
    if (res.ok) {
      setCopied(true);
      flashMsg(
        res.method === 'native-link' || res.method === 'native-file'
          ? 'Đã mở bảng chia sẻ!'
          : 'Đã sao chép kết quả & link thách đấu!',
        false
      );
      setTimeout(() => setCopied(false), 2000);
    } else if (res.method !== 'cancelled') {
      flashMsg('Không thể sao chép.', false);
    }
  };

  const rows = Array.from({ length: MAX_GUESSES }, (_, r) => {
    const guess = day.guesses[r];
    if (guess) return { letters: guess.split(''), result: evaluateGuess(guess, target) };
    if (r === day.guesses.length && !over) {
      return { letters: current.padEnd(len, ' ').split(''), result: null };
    }
    return { letters: Array.from({ length: len }, () => ' '), result: null };
  });

  const maskedExample = useMemo(() => {
    if (!answer.example) return '';
    const re = new RegExp(`\\b${target}\\b`, 'gi');
    return answer.example.replace(re, '_____');
  }, [answer.example, target]);

  return (
    <div data-testid="wordle-play-board" className="space-y-4">
      {/* Thanh điều khiển trên cùng của màn chơi */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          data-testid="wordle-back-lobby-btn"
          onClick={onBackToLobby}
          className="wb-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm"
        >
          <ArrowLeft aria-hidden className="h-4 w-4" />
          <span>Về Sảnh Đấu</span>
        </button>

        <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
          <span
            data-testid="wordle-mode-badge"
            className="rounded-md border-2 border-[#1c1008] bg-[#0f766e] px-2.5 py-1 text-[#ecfdf5]"
          >
            {mode === 'daily' ? `Mật Mã Hôm Nay · ${date}` : `Chơi Vô Hạn · Vòng #${roundNumber}`}
          </span>
          <span
            data-testid="wordle-age-badge"
            className="rounded-md border-2 border-[#1c1008] bg-[#2a180d] px-2.5 py-1 text-[#ffd46b]"
          >
            {AGE_GROUP_LABELS[ageGroup]} · {len} chữ
          </span>
          {mode === 'endless' && (
            <span className="rounded-md border-2 border-[#1c1008] bg-[#b45309] px-2.5 py-1 font-mono text-[#fef3c7]">
              Điểm: {endlessScore}
            </span>
          )}
        </div>
      </div>

      {/* Đền Đài Cổ Ngữ Canvas thu gọn phản ứng theo lượt đoán */}
      <CipherTempleCanvas
        state={templeState}
        progress={day.guesses.length}
        maxProgress={MAX_GUESSES}
        streak={wordleStats.streak}
        reduceMotion={reduceMotion}
        className="h-28 sm:h-36"
      />

      {/* Thanh Gợi ý & Phát âm thích ứng 3 nhóm tuổi */}
      <div
        data-testid="wordle-hint-box"
        className="wb-row-box flex flex-wrap items-center justify-between gap-3 p-3 sm:p-4"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {(ageGroup === 0 || ageGroup === 1) && (
            <span
              data-testid="wordle-age-emoji"
              aria-hidden="true"
              className={`flex shrink-0 items-center justify-center rounded-xl border-2 border-[#1c1008] bg-[#2a180d] ${
                ageGroup === 0 ? 'h-14 w-14 text-3xl' : 'h-12 w-12 text-2xl'
              }`}
            >
              {emoji}
            </span>
          )}
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-extrabold uppercase tracking-wider text-[#2dd4bf]">
              {ageGroup === 0
                ? 'Gợi ý hình ảnh & nghĩa (0–3 tuổi)'
                : ageGroup === 1
                ? 'Gợi ý nghĩa tiếng Việt (4–6 tuổi)'
                : 'Cổ ngữ thử thách (7–10 tuổi)'}
            </p>
            {showMeaningHint ? (
              <p data-testid="wordle-meaning-hint" className="mt-0.5 text-sm font-black text-[#fff3de] sm:text-base">
                {meaning(answer)}{' '}
                <span className="font-mono text-xs font-bold text-[#d6bfa3]">
                  ({answer.partOfSpeech} · {len} chữ cái)
                </span>
              </p>
            ) : (
              <p className="mt-0.5 text-xs font-bold text-[#d6bfa3]">
                {len} chữ cái · {answer.partOfSpeech} · Bấm &quot;Gợi ý nghĩa&quot; nếu cần trợ giúp
              </p>
            )}
            {ageGroup === 2 && showMeaningHint && maskedExample && (
              <p className="mt-1 text-xs italic text-[#d6bfa3]">Ngữ cảnh: &quot;{maskedExample}&quot;</p>
            )}
            {revealedIndices.length > 0 && (
              <p data-testid="wordle-revealed-letters" className="mt-1 font-mono text-xs font-extrabold text-[#ffd46b]">
                Đã hé lộ:{' '}
                {Array.from({ length: len }, (_, i) =>
                  revealedIndices.includes(i) ? target[i].toUpperCase() : '_'
                ).join(' ')}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="wordle-speak-btn"
            onClick={() => soundService.speakWord(target)}
            className="wb-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Volume2 aria-hidden className="h-3.5 w-3.5 text-[#2dd4bf]" />
            <span>Nghe phát âm</span>
          </button>

          {!showMeaningHint && !over && (
            <button
              type="button"
              data-testid="wordle-hint-meaning-btn"
              onClick={handleToggleMeaningHint}
              className="wb-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <Lightbulb aria-hidden className="h-3.5 w-3.5 text-[#ffd46b]" />
              <span>Gợi ý nghĩa</span>
            </button>
          )}

          {!over && (
            <button
              type="button"
              data-testid="wordle-reveal-letter-btn"
              onClick={handleRevealLetter}
              disabled={revealedIndices.length >= len}
              className="wb-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:opacity-50"
            >
              <Sparkles aria-hidden className="h-3.5 w-3.5 text-[#ffd46b]" />
              <span>Hé lộ 1 chữ</span>
            </button>
          )}
        </div>
      </div>

      {/* Cảnh báo IME nếu có */}
      {imeWarning && (
        <div
          role="alert"
          className="rounded-lg border-2 border-[#fbbf24] bg-[#78350f] px-3 py-2 text-center text-xs font-bold text-[#fef3c7]"
        >
          Bàn phím đang ở chế độ bộ gõ (IME). Hãy chuyển sang tiếng Anh để gõ chữ cái.
        </div>
      )}

      {/* Lưới ô đá cổ ngữ 6 hàng */}
      <div className="flex flex-col items-center">
        <div
          data-testid="wordle-grid"
          aria-label="Bảng giải mã cổ ngữ"
          className={`flex w-fit flex-col gap-2 select-none ${shake ? 'fc-shake' : ''}`}
          style={{ '--word-len': len } as React.CSSProperties}
        >
          {rows.map((row, r) => {
            const isRevealing = revealingRow === r;
            const isWonRow = day.status === 'won' && r === day.guesses.length - 1;
            return (
              <div key={r} className="flex justify-center gap-2">
                {row.letters.map((ch, c) => {
                  const result = row.result ? row.result[c] : null;
                  const trimmed = ch.trim();
                  const hasLetter = trimmed.length > 0;
                  const isCurrentRow = !over && r === day.guesses.length;
                  const isLastTyped = isCurrentRow && hasLetter && c === current.length - 1;

                  let cellClass = 'border-[#3a281d] bg-[#1a1310] text-[#fff3de]';
                  if (result) {
                    cellClass = STONE_CELL_TONE[result];
                  } else if (hasLetter) {
                    cellClass = 'border-[#ffd46b] bg-[#2a1f1a] text-[#fff3de]';
                  }

                  let animClass = '';
                  let animStyle: React.CSSProperties = {};
                  if (isRevealing) {
                    animClass = 'wd-cell-reveal';
                    animStyle = { animationDelay: `${c * 90}ms` };
                  } else if (isWonRow) {
                    animClass = 'wd-cell-bounce';
                    animStyle = { animationDelay: `${c * 75}ms` };
                  } else if (isLastTyped) {
                    animClass = 'wd-cell-pop';
                  }

                  const sizeClass =
                    ageGroup === 0
                      ? 'h-14 w-14 text-2xl sm:h-16 sm:w-16 sm:text-3xl'
                      : 'h-11 w-11 text-xl sm:h-13 sm:w-13 sm:text-2xl';

                  return (
                    <div
                      key={c}
                      data-testid={`wordle-cell-${r}-${c}`}
                      data-state={result ?? (hasLetter ? 'active' : 'empty')}
                      className={`flex items-center justify-center rounded-lg border-[3px] font-mono font-black uppercase transition-colors ${sizeClass} ${cellClass} ${animClass}`}
                      style={animStyle}
                    >
                      {trimmed}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Trạng thái / lỗi ngắn */}
        <p
          role="status"
          className="mt-2 min-h-5 text-center text-xs font-extrabold text-[#ffd46b] sm:text-sm"
        >
          {statusMsg}
        </p>
      </div>

      {/* Kết quả khi thắng/thua HOẶC Bàn phím ảo đá cổ ngữ */}
      {over ? (
        <div
          data-testid="wordle-result-panel"
          className="wb-row-highlight mx-auto max-w-lg space-y-3 p-4 text-center sm:p-5"
        >
          <p
            className={`text-base font-black sm:text-lg ${
              day.status === 'won' ? 'text-[#34d399]' : 'text-[#f87171]'
            }`}
          >
            {day.status === 'won'
              ? `Rương cổ ngữ đã mở! Chính xác sau ${day.guesses.length}/${MAX_GUESSES} lượt.`
              : 'Hết lượt giải mã! Đáp án cổ ngữ là:'}
          </p>

          <div className="flex flex-col items-center">
            <p
              data-testid="wd-result-word"
              className="font-mono text-2xl font-black uppercase tracking-widest text-[#ffd46b] sm:text-3xl"
            >
              {target}
            </p>
            <p className="font-mono text-xs text-[#2dd4bf]">{answer.ipa}</p>
            <p data-testid="wd-result-meaning" className="mt-1 text-sm font-extrabold text-[#fff3de] sm:text-base">
              {emoji} {meaning(answer)}
            </p>
            {answer.example && (
              <p className="mt-1 text-xs italic text-[#d6bfa3]">&quot;{answer.example}&quot;</p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 rounded-lg border-2 border-[#1c1008] bg-[#24150c] px-3 py-2 text-xs font-bold">
            <span>
              Lượt đoán:{' '}
              <strong data-testid="wd-result-guesses" className="font-mono text-[#fff3de]">
                {day.guesses.length}/{MAX_GUESSES}
              </strong>
            </span>
            <span className="text-[#5c3a24]">|</span>
            <span className="inline-flex items-center gap-1">
              Chuỗi ngày:{' '}
              <strong data-testid="wd-result-streak" className="font-mono text-[#ffd46b]">
                {wordleStats.streak}
              </strong>
              <Flame aria-hidden className="h-3.5 w-3.5 text-[#f59e0b]" />
            </span>
            {lastScoreEarned > 0 && (
              <>
                <span className="text-[#5c3a24]">|</span>
                <span className="font-mono text-[#34d399]">+{lastScoreEarned} điểm</span>
              </>
            )}
          </div>

          {unlockedBadgesNotice.length > 0 && (
            <p className="rounded-lg bg-[#0f766e]/40 px-3 py-1.5 text-xs font-extrabold text-[#a7f3d0]">
              🏆 Mở khóa huy hiệu mới:{' '}
              {unlockedBadgesNotice
                .map((id) => CIPHER_BADGES.find((b) => b.id === id)?.title ?? id)
                .join(', ')}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => soundService.speakWord(target)}
              className="wb-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
            >
              <Volume2 aria-hidden className="h-4 w-4 text-[#2dd4bf]" />
              <span>Nghe lại</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="wb-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
            >
              {copied ? <Check aria-hidden className="h-4 w-4 text-[#34d399]" /> : <Copy aria-hidden className="h-4 w-4" />}
              <span>{copied ? 'Đã sao chép!' : 'Chia sẻ'}</span>
            </button>

            <button
              type="button"
              data-testid="wordle-next-endless-btn"
              onClick={onNextEndless}
              className="wb-btn wb-btn-cta inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm"
            >
              <InfinityIcon aria-hidden className="h-4 w-4" />
              <span>{mode === 'daily' ? 'Chơi Vô Hạn →' : 'Từ Tiếp Theo →'}</span>
            </button>

            <button
              type="button"
              data-testid="wordle-return-lobby-btn"
              onClick={onBackToLobby}
              className="wb-btn px-3.5 py-2 text-xs"
            >
              Về Sảnh Đấu
            </button>
          </div>
        </div>
      ) : (
        <div
          data-testid="wordle-keyboard"
          aria-label="Bàn phím ảo"
          className="mx-auto w-full max-w-xl select-none space-y-1.5"
        >
          {KEYBOARD_ROWS.map((row, ri) => (
            <div key={row} className="flex justify-center gap-1 sm:gap-1.5">
              {ri === 2 && (
                <button
                  type="button"
                  data-testid="wordle-submit-btn"
                  onClick={submit}
                  className={`wb-btn wb-btn-cta flex-[1.5] text-xs font-black ${
                    ageGroup === 0 ? 'h-12 sm:h-14' : 'h-10 sm:h-12'
                  }`}
                >
                  Gửi
                </button>
              )}
              {row.split('').map((k) => {
                const st = states[k];
                return (
                  <button
                    key={k}
                    type="button"
                    aria-label={k.toUpperCase()}
                    onClick={() => typeLetter(k)}
                    className={`flex-1 rounded-lg border-2 font-mono font-black uppercase transition active:scale-95 ${
                      ageGroup === 0 ? 'h-12 text-base sm:h-14 sm:text-lg' : 'h-10 text-sm sm:h-12'
                    } ${
                      st
                        ? STONE_KEY_TONE[st]
                        : 'border-[#1c1008] bg-[#3a2518] text-[#fff3de] hover:brightness-110'
                    }`}
                  >
                    {k}
                  </button>
                );
              })}
              {ri === 2 && (
                <button
                  type="button"
                  data-testid="wordle-backspace-btn"
                  aria-label="Xoá chữ"
                  onClick={backspace}
                  className={`wb-btn flex flex-[1.5] items-center justify-center ${
                    ageGroup === 0 ? 'h-12 sm:h-14' : 'h-10 sm:h-12'
                  }`}
                >
                  <Delete aria-hidden className="h-4 w-4 sm:h-5 sm:w-5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/**
 * Flagship Pixel Arena #3: Mật Mã Cổ Ngữ Pixel (WordleGame).
 * Đồng bộ PixelArenaShell (Sảnh Đấu · BXH · Huy hiệu · Tuỳ chỉnh 3 nhóm tuổi),
 * CipherTempleCanvas 2D Pixel, âm thanh RPG, SRS 3 mức và Chơi Vô Hạn.
 */
const WordleGame: React.FC<GameProps> = ({
  words,
  band: initialBand,
  stats: userStats,
  paused,
  onStatsUpdate,
  onExit,
}) => {
  const [date] = useState(() => StorageService.getToday());
  const [band, setBand] = useState<LevelBand>(initialBand ?? '0-3.0');
  const [activeTab, setActiveTab] = useState<PixelArenaTab>('lobby');
  const [view, setView] = useState<ArenaView>('shell');
  const [mode, setMode] = useState<CipherMode>('daily');

  const [arenaMeta, setArenaMeta] = useState<PixelArenaMeta>(() => loadArenaMeta('wordle'));
  const [wordleStats, setWordleStats] = useState<WordleStats>(() => WordleStore.getStats());

  const ageGroup = arenaMeta.ageGroup;

  // Trạng thái ván Hôm Nay (lưu theo ngày + band + nhóm tuổi)
  const [dailyDay, setDailyDay] = useState<WordleDay>(() =>
    WordleStore.getDay(date, dayStoreKey(initialBand ?? '0-3.0', loadArenaMeta('wordle').ageGroup))
  );

  // Trạng thái chế độ Chơi Vô Hạn
  const [endlessRound, setEndlessRound] = useState(1);
  const [endlessScore, setEndlessScore] = useState(0);
  const [endlessDay, setEndlessDay] = useState<WordleDay>({ guesses: [], status: 'playing' });
  const [endlessSeenIds, setEndlessSeenIds] = useState<string[]>([]);

  const dailyAnswer = useMemo(
    () => pickDailyCipherWord(words, band, date, ageGroup),
    [words, band, date, ageGroup]
  );

  const endlessAnswer = useMemo(
    () => pickEndlessCipherWord(words, band, ageGroup, endlessRound, new Set(endlessSeenIds), date),
    [words, band, ageGroup, endlessRound, endlessSeenIds, date]
  );

  const handleAgeChange = (nextAge: PixelArenaAgeGroup) => {
    const updated = saveArenaAgeGroup('wordle', nextAge);
    setArenaMeta(updated);
    setDailyDay(WordleStore.getDay(date, dayStoreKey(band, nextAge)));
  };

  const handleBandChange = (nextBand: LevelBand) => {
    setBand(nextBand);
    setDailyDay(WordleStore.getDay(date, dayStoreKey(nextBand, ageGroup)));
  };

  const startDaily = () => {
    setDailyDay(WordleStore.getDay(date, dayStoreKey(band, ageGroup)));
    setMode('daily');
    setView('play');
  };

  const startEndless = () => {
    setMode('endless');
    setEndlessRound(1);
    setEndlessScore(0);
    setEndlessDay({ guesses: [], status: 'playing' });
    setEndlessSeenIds(dailyAnswer ? [dailyAnswer.id] : []);
    setView('play');
  };

  const handleNextEndless = () => {
    const curId = mode === 'daily' ? dailyAnswer?.id : endlessAnswer?.id;
    setEndlessSeenIds((prev) => (curId && !prev.includes(curId) ? [...prev, curId] : prev));
    setEndlessRound((r) => (mode === 'daily' ? 1 : r + 1));
    setEndlessDay({ guesses: [], status: 'playing' });
    if (mode === 'daily') {
      setEndlessScore(0);
    }
    setMode('endless');
    setView('play');
  };

  const handleRoundComplete = useCallback(
    (payload: {
      won: boolean;
      guessesCount: number;
      usedHint: boolean;
      scoreEarned: number;
      updatedWordleStats: WordleStats;
      newlyUnlockedBadges: string[];
    }) => {
      setWordleStats(payload.updatedWordleStats);
      setArenaMeta(loadArenaMeta('wordle'));
      if (mode === 'endless' && payload.won) {
        setEndlessScore((s) => s + payload.scoreEarned);
      }
    },
    [mode]
  );

  const bestStreakDisplay = Math.max(wordleStats.best, arenaMeta.bestMetric);
  const winRate = calcWinRate(wordleStats.won, wordleStats.played);
  const lobbyTempleState: CipherTempleState =
    dailyDay.status === 'won' ? 'won' : dailyDay.status === 'lost' ? 'lost' : 'idle';

  const activeAnswer = mode === 'daily' ? dailyAnswer : endlessAnswer;
  const activeDay = mode === 'daily' ? dailyDay : endlessDay;
  const activeBoardKey =
    mode === 'daily'
      ? `daily|${date}|${band}|${ageGroup}|${activeAnswer?.id ?? 'none'}`
      : `endless|${endlessRound}|${band}|${ageGroup}|${activeAnswer?.id ?? 'none'}`;

  return (
    <PixelArenaShell
      arenaId="wordle"
      title="Mật Mã Cổ Ngữ Pixel"
      subtitle="Đền Đài Cổ Ngữ · Giải mã từ vựng mỗi ngày"
      badgeLetter="C"
      accentColor="#2dd4bf"
      activeTab={activeTab}
      onTabChange={(tab) => {
        setActiveTab(tab);
        setView('shell');
      }}
      ageGroup={ageGroup}
      onAgeChange={handleAgeChange}
      onExit={onExit}
      settingsExtra={
        <div className="wb-row-box space-y-3 p-4">
          <p className="font-mono text-xs font-extrabold uppercase tracking-wider text-[#2dd4bf]">
            Cấp độ từ vựng (Band)
          </p>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Chọn Band từ vựng">
            {LEVEL_BANDS.map((b) => {
              const selected = band === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-testid={`wordle-band-${b.id}`}
                  onClick={() => handleBandChange(b.id)}
                  className={`px-3.5 py-1.5 text-xs font-extrabold ${
                    selected ? 'wb-btn wb-btn-cta' : 'wb-btn'
                  }`}
                >
                  {b.title}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-[#d6bfa3]">
            • <strong>0–3 tuổi:</strong> Từ ngắn 3 chữ cái kèm hình emoji &amp; nghĩa gợi ý trực tiếp.
            <br />• <strong>4–6 tuổi:</strong> Từ 3–4 chữ cái kèm nghĩa tiếng Việt &amp; phát âm.
            <br />• <strong>7–10 tuổi:</strong> Từ 4–7 chữ cái chuẩn giải mã cổ ngữ + gợi ý ngữ cảnh.
          </p>
        </div>
      }
    >
      {view === 'play' ? (
        activeAnswer ? (
          <CipherPlayBoard
            key={activeBoardKey}
            answer={activeAnswer}
            mode={mode}
            roundNumber={endlessRound}
            date={date}
            band={band}
            ageGroup={ageGroup}
            day={activeDay}
            wordleStats={wordleStats}
            endlessScore={endlessScore}
            reduceMotion={userStats.reduceMotion}
            paused={paused}
            onDayChange={mode === 'daily' ? setDailyDay : setEndlessDay}
            onRoundComplete={handleRoundComplete}
            onStatsUpdate={onStatsUpdate}
            onNextEndless={handleNextEndless}
            onBackToLobby={() => {
              setView('shell');
              setActiveTab('lobby');
            }}
          />
        ) : (
          <div className="wb-row-box p-6 text-center">
            <p className="text-sm font-bold text-[#d6bfa3]">Cấp độ này chưa có từ phù hợp để giải mã.</p>
            <button
              type="button"
              onClick={() => setView('shell')}
              className="wb-btn mt-4 px-4 py-2 text-xs"
            >
              Về Sảnh Đấu
            </button>
          </div>
        )
      ) : activeTab === 'lobby' ? (
        <div data-testid="wordle-lobby" className="space-y-5">
          {/* Đền Đài Cổ Ngữ 2D Pixel */}
          <CipherTempleCanvas
            state={lobbyTempleState}
            progress={dailyDay.guesses.length}
            maxProgress={MAX_GUESSES}
            streak={wordleStats.streak}
            reduceMotion={userStats.reduceMotion}
            className="h-44 sm:h-52"
          />

          {/* Tóm tắt thông số chuỗi ngày & điểm cao nhất */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div data-testid="wordle-lobby-streak" className="wb-row-box p-3 text-center">
              <p className="font-mono text-[11px] font-bold uppercase text-[#d6bfa3]">Chuỗi ngày</p>
              <p className="mt-1 font-mono text-2xl font-black text-[#ffd46b]">{wordleStats.streak}</p>
            </div>
            <div data-testid="wordle-lobby-best-score" className="wb-row-box p-3 text-center">
              <p className="font-mono text-[11px] font-bold uppercase text-[#d6bfa3]">Điểm cao nhất</p>
              <p className="mt-1 font-mono text-2xl font-black text-[#34d399]">{arenaMeta.bestScore}</p>
            </div>
            <div className="wb-row-box p-3 text-center">
              <p className="font-mono text-[11px] font-bold uppercase text-[#d6bfa3]">Kỷ lục chuỗi</p>
              <p className="mt-1 font-mono text-2xl font-black text-[#fff3de]">{bestStreakDisplay}</p>
            </div>
            <div className="wb-row-box p-3 text-center">
              <p className="font-mono text-[11px] font-bold uppercase text-[#d6bfa3]">Tỉ lệ thắng</p>
              <p className="mt-1 font-mono text-2xl font-black text-[#fff3de]">{winRate}%</p>
            </div>
          </div>

          {/* Trạng thái hôm nay + Chọn nhanh nhóm tuổi */}
          <div className="wb-row-box flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
            <span className="font-bold text-[#d6bfa3]">
              Chế độ hiện tại:{' '}
              <strong className="text-[#ffd46b]">{AGE_GROUP_LABELS[ageGroup]}</strong> · Band{' '}
              <strong className="text-[#2dd4bf]">{band}</strong>
            </span>
            <span className="font-bold text-[#fff3de]">
              Hôm nay:{' '}
              {dailyDay.status === 'won'
                ? `Đã mở rương (${dailyDay.guesses.length}/${MAX_GUESSES})`
                : dailyDay.status === 'lost'
                ? 'Hết lượt hôm nay'
                : 'Chưa giải mã'}
            </span>
          </div>

          {/* 2 nút chính Sảnh Đấu */}
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              data-testid="wordle-daily-btn"
              onClick={startDaily}
              className="wb-btn wb-btn-cta flex items-center justify-center gap-2 px-5 py-3.5 text-sm sm:text-base"
            >
              <span>Giải Mật Mã Hôm Nay →</span>
            </button>
            <button
              type="button"
              data-testid="wordle-endless-btn"
              onClick={startEndless}
              className="wb-btn flex items-center justify-center gap-2 px-5 py-3.5 text-sm sm:text-base"
            >
              <InfinityIcon aria-hidden className="h-4 w-4 text-[#2dd4bf]" />
              <span>Chơi Vô Hạn</span>
            </button>
          </div>
        </div>
      ) : activeTab === 'rank' ? (
        <PixelArenaLeaderboard
          arenaId="wordle"
          arenaTitle="Mật Mã Cổ Ngữ Pixel"
          userScore={arenaMeta.bestScore}
          metricLabel="Chuỗi ngày"
          onPlayNow={startDaily}
        />
      ) : activeTab === 'badges' ? (
        <div data-testid="wordle-badges-panel" className="space-y-4">
          <div>
            <p className="font-mono text-xs font-extrabold uppercase tracking-[0.14em] text-[#ffd46b]">
              Kho Huy Hiệu Cổ Ngữ
            </p>
            <h2 className="mt-1 text-xl font-black text-[#fff3de] sm:text-2xl">
              Giải Mã 1 · 7 · 14 · 30 ngày
            </h2>
            <p className="mt-1 text-xs font-semibold text-[#d6bfa3]">
              Duy trì chuỗi ngày giải mã thành công để mở khóa đủ 4 Huy hiệu Đền Đài Cổ Ngữ.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {CIPHER_BADGES.map((badge) => {
              const unlocked =
                arenaMeta.unlockedBadges.includes(badge.id) || bestStreakDisplay >= badge.days;
              const pct = Math.min(100, Math.round((bestStreakDisplay / badge.days) * 100));
              return (
                <div
                  key={badge.id}
                  data-testid={`wordle-badge-${badge.id}`}
                  data-unlocked={unlocked ? 'true' : 'false'}
                  className={`flex items-start gap-3 rounded-xl border-2 p-4 ${
                    unlocked ? 'wb-row-highlight' : 'wb-row-box opacity-80'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border-2 border-[#1c1008] text-2xl ${
                      unlocked ? 'bg-[#0f766e]' : 'bg-[#2a180d] grayscale'
                    }`}
                  >
                    {badge.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-black text-[#fff3de]">{badge.title}</h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                          unlocked
                            ? 'bg-[#34d399] text-[#052e2b]'
                            : 'bg-[#2a180d] text-[#d6bfa3]'
                        }`}
                      >
                        {unlocked ? 'Đã mở' : `${Math.min(bestStreakDisplay, badge.days)}/${badge.days}`}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#d6bfa3]">{badge.desc}</p>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full border border-[#1c1008] bg-[#1a1009]">
                      <div
                        className="h-full transition-all"
                        style={{
                          width: `${pct}%`,
                          background: unlocked ? '#34d399' : '#f5b349',
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </PixelArenaShell>
  );
};

export default WordleGame;
