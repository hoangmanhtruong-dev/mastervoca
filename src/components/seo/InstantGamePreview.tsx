'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Flame,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { SpeakWordButton } from '@/components/seo/SpeakWordButton';

export interface InstantGameSampleWord {
  word: string;
  ipa: string;
  meaning: string;
}

export interface InstantGamePreviewProps {
  gameTitle: string;
  gameSlug: string;
  sampleWords: InstantGameSampleWord[];
}

interface PreviewQuestion {
  target: InstantGameSampleWord;
  options: string[];
  mode: 'meaning' | 'audio';
}

const TOTAL_ROUNDS = 5;

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function nextRand(state: { value: number }): number {
  state.value = (Math.imul(state.value, 1664525) + 1013904223) >>> 0;
  return state.value / 0x100000000;
}

function deterministicShuffle<T>(items: readonly T[], seed: number): T[] {
  const arr = [...items];
  const state = { value: seed || 1 };
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRand(state) * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function buildQuestions(
  words: readonly InstantGameSampleWord[],
  slug: string,
  attempt: number,
): PreviewQuestion[] {
  const uniqueByMeaning: InstantGameSampleWord[] = [];
  const seenMeanings = new Set<string>();
  for (const item of words) {
    const key = item.meaning.trim().toLowerCase();
    if (!key || seenMeanings.has(key)) continue;
    seenMeanings.add(key);
    uniqueByMeaning.push(item);
  }

  if (uniqueByMeaning.length === 0) return [];

  const baseSeed = hashSeed(`${slug}:${attempt}`);
  const shuffledPool = deterministicShuffle(uniqueByMeaning, baseSeed);
  const count = Math.min(TOTAL_ROUNDS, shuffledPool.length);
  const targets = shuffledPool.slice(0, count);

  return targets.map((target, index) => {
    const distractors = deterministicShuffle(
      uniqueByMeaning.filter((w) => w.meaning !== target.meaning),
      baseSeed + (index + 1) * 97,
    )
      .slice(0, 3)
      .map((w) => w.meaning);

    const options = deterministicShuffle(
      [target.meaning, ...distractors],
      baseSeed + (index + 1) * 313,
    );

    return {
      target,
      options,
      mode: index % 2 === 1 ? 'audio' : 'meaning',
    };
  });
}

export function InstantGamePreview({
  gameTitle,
  gameSlug,
  sampleWords,
}: InstantGamePreviewProps) {
  const [phase, setPhase] = useState<'idle' | 'playing' | 'done'>('idle');
  const [attempt, setAttempt] = useState(0);
  const [questions, setQuestions] = useState<PreviewQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);

  const startRound = (nextAttempt: number) => {
    const built = buildQuestions(sampleWords, gameSlug, nextAttempt);
    if (built.length === 0) return;
    setAttempt(nextAttempt);
    setQuestions(built);
    setCurrentIndex(0);
    setSelectedOption(null);
    setScore(0);
    setCorrectCount(0);
    setStreak(0);
    setBestStreak(0);
    setPhase('playing');
  };

  const handleSelectOption = (option: string) => {
    if (selectedOption !== null) return;
    const current = questions[currentIndex];
    if (!current) return;

    setSelectedOption(option);
    const isCorrect = option === current.target.meaning;

    if (isCorrect) {
      const nextStreak = streak + 1;
      setCorrectCount((prev) => prev + 1);
      setStreak(nextStreak);
      setBestStreak((prev) => Math.max(prev, nextStreak));
      setScore((prev) => prev + 100 + (nextStreak - 1) * 20);
    } else {
      setStreak(0);
    }
  };

  const handleNext = () => {
    if (currentIndex + 1 >= questions.length) {
      setPhase('done');
      return;
    }
    setCurrentIndex((prev) => prev + 1);
    setSelectedOption(null);
  };

  if (phase === 'idle') {
    return (
      <section
        aria-label={`Chơi thử nhanh ${gameTitle}`}
        className="rounded-3xl border border-brand/25 bg-gradient-to-br from-brand/10 via-surface to-surface p-5 shadow-card sm:p-7"
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-brand/15 px-3 py-1 text-xs font-bold text-brand">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bản chơi thử tức thì · Không cần tài khoản</span>
            </div>
            <h2 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
              Thử phản xạ từ vựng với {gameTitle}
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-muted">
              Trải nghiệm nhanh 5 câu hỏi trắc nghiệm kết hợp nghe phát âm chuẩn
              ngay trên trình duyệt trước khi vào bản đầy đủ trong MasterVoca.
            </p>
          </div>

          <button
            type="button"
            onClick={() => startRound(attempt + 1)}
            disabled={sampleWords.length === 0}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-brand px-5 py-3.5 text-sm font-extrabold text-white shadow-sm transition-transform hover:scale-[1.01] hover:opacity-95 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>▶ Chơi thử nhanh (5 câu — không cần đăng nhập)</span>
          </button>
        </div>
      </section>
    );
  }

  if (phase === 'done') {
    const total = questions.length;
    const accuracy = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const headline =
      correctCount === total
        ? 'Xuất sắc! Bé trả lời đúng tuyệt đối!'
        : correctCount >= Math.ceil(total * 0.6)
          ? 'Làm tốt lắm! Phản xạ từ vựng rất ổn!'
          : 'Khởi động rất vui! Thử thêm lượt nữa nhé!';

    return (
      <section
        aria-label={`Kết quả chơi thử ${gameTitle}`}
        className="rounded-3xl border border-brand/30 bg-surface p-6 shadow-card sm:p-8"
      >
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-sun/25 text-sun-ink">
            <Trophy className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand">
            Hoàn thành vòng chơi thử · {gameTitle}
          </p>
          <h2 className="mt-1 text-2xl font-extrabold text-ink">{headline}</h2>

          <div className="mt-5 grid w-full max-w-md grid-cols-3 gap-3">
            <div className="rounded-2xl border border-line bg-soft p-3">
              <div className="text-xs font-medium text-muted">Đúng</div>
              <div className="mt-0.5 text-xl font-extrabold text-ok">
                {correctCount}/{total}
              </div>
            </div>
            <div className="rounded-2xl border border-line bg-soft p-3">
              <div className="text-xs font-medium text-muted">Điểm</div>
              <div className="mt-0.5 text-xl font-extrabold text-brand">
                {score}
              </div>
            </div>
            <div className="rounded-2xl border border-line bg-soft p-3">
              <div className="text-xs font-medium text-muted">Chuỗi dài nhất</div>
              <div className="mt-0.5 text-xl font-extrabold text-ink">
                {bestStreak} 🔥
              </div>
            </div>
          </div>

          <p className="mt-4 text-sm text-muted">
            Độ chính xác {accuracy}%. Trong ứng dụng MasterVoca, bé được chơi đủ
            19 chế độ, lưu tiến độ lặp lại ngắt quãng và nhận huy hiệu mỗi ngày.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-2xl bg-brand px-5 py-3 text-sm font-extrabold text-white shadow-sm transition-opacity hover:opacity-90"
            >
              <span>Chơi bản đầy đủ trong MasterVoca</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={() => startRound(attempt + 1)}
              className="inline-flex items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-3 text-sm font-bold text-ink transition-colors hover:bg-soft"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Chơi lại</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  const current = questions[currentIndex];
  if (!current) return null;

  const isAnswered = selectedOption !== null;
  const isCurrentCorrect = selectedOption === current.target.meaning;
  const progressPercent = Math.round(((currentIndex + 1) / questions.length) * 100);

  return (
    <section
      aria-label={`Đang chơi thử ${gameTitle}`}
      className="rounded-3xl border border-brand/30 bg-surface p-5 shadow-card sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-bold text-muted sm:text-sm">
          <span className="rounded-lg bg-brand/12 px-2.5 py-1 text-brand">
            Câu {currentIndex + 1}/{questions.length}
          </span>
          <span>
            {current.mode === 'audio'
              ? 'Thử thách nghe & chọn nghĩa'
              : 'Chọn nghĩa tiếng Việt đúng'}
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs font-bold sm:text-sm">
          <span className="inline-flex items-center gap-1 rounded-lg bg-soft px-2.5 py-1 text-ink">
            <Flame className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
            <span>Chuỗi {streak}</span>
          </span>
          <span className="rounded-lg bg-brand/12 px-2.5 py-1 text-brand">
            {score} điểm
          </span>
        </div>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-soft">
        <div
          className="h-full rounded-full bg-brand transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <div className="mt-5 rounded-2xl border border-line bg-soft/70 p-5 text-center">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">
          {current.mode === 'audio'
            ? 'Bấm loa để nghe phát âm và chọn nghĩa đúng'
            : 'Từ vựng cần nhận diện'}
        </p>

        <div className="mt-2 text-3xl font-black tracking-tight text-ink sm:text-4xl">
          {current.target.word}
        </div>
        {current.target.ipa && (
          <div className="mt-1 font-mono text-sm text-muted">
            {current.target.ipa}
          </div>
        )}

        <div className="mt-4 flex justify-center">
          <SpeakWordButton
            word={current.target.word}
            label="Nghe phát âm"
            size="sm"
          />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {current.options.map((option, idx) => {
          const isSelected = selectedOption === option;
          const isRightAnswer = option === current.target.meaning;

          let btnStyle =
            'border-line bg-surface text-ink hover:border-brand/60 hover:bg-soft';
          if (isAnswered) {
            if (isRightAnswer) {
              btnStyle = 'border-ok bg-ok/15 text-ok font-bold';
            } else if (isSelected && !isRightAnswer) {
              btnStyle = 'border-bad bg-bad/15 text-bad font-bold';
            } else {
              btnStyle = 'border-line bg-surface/60 text-muted opacity-70';
            }
          }

          return (
            <button
              key={`${currentIndex}-${option}`}
              type="button"
              disabled={isAnswered}
              onClick={() => handleSelectOption(option)}
              className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3.5 text-left text-sm font-semibold transition-all disabled:cursor-default ${btnStyle}`}
            >
              <span className="flex items-center gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-soft text-xs font-bold text-muted">
                  {idx + 1}
                </span>
                <span>{option}</span>
              </span>
              {isAnswered && isRightAnswer && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" aria-hidden="true" />
              )}
              {isAnswered && isSelected && !isRightAnswer && (
                <XCircle className="h-4 w-4 shrink-0 text-bad" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>

      {isAnswered && (
        <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-2xl border border-line bg-soft p-4 sm:flex-row sm:items-center">
          <div className="text-sm">
            {isCurrentCorrect ? (
              <p className="font-bold text-ok">
                Chính xác! “{current.target.word}” có nghĩa là “{current.target.meaning}”.
              </p>
            ) : (
              <p className="font-bold text-bad">
                Chưa đúng rồi! Đáp án là “{current.target.meaning}”.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handleNext}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white transition-opacity hover:opacity-90"
          >
            <span>
              {currentIndex + 1 >= questions.length ? 'Xem kết quả' : 'Câu tiếp theo'}
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  );
}
