'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { VocabWord } from '@/types/vocab';
import { useLocale } from '@/i18n/LocaleProvider';
import { soundService } from '@/services/soundService';
import { Bar, Widget } from '@/components/widgets/primitives';
import { useSpeechActivity, Waveform } from '@/components/island/Waveform';
import { localDateString } from '@/lib/dates';
import { seededRng, shuffle } from '@/lib/rng';
import { diffWords, gapOf, pickSentences, tokens, type DictationItem } from '@/lib/skills/dictation';
import { say, withClips } from '@/lib/skills/audio';
import { LESSONS, LISTENING_EXERCISES, METHODS, type Lesson, type Method } from '@/lib/skills/content';
import { ArrowLeft, ArrowRight, AudioLines, Check, ChevronRight, Ear, Lightbulb, Mic, Pause, Play, Repeat, RotateCcw, Snail, Volume2, Wifi, X } from 'lucide-react';

type Module = 'listening' | 'pronunciation' | 'speaking';
type Screen = { module: null } | { module: Module; open?: string };

interface SkillsHubProps {
  words: VocabWord[];
}

const btn = 'inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-bold transition disabled:pointer-events-none disabled:opacity-40';
const iconBtn = 'fx-icon flex h-11 w-11 items-center justify-center rounded-full bg-soft';
const MODULE_STYLE: Record<Module, { color: string; ink: string; Icon: typeof Ear }> = {
  listening: { color: '#2B5CFF', ink: '#fff', Icon: Ear },
  pronunciation: { color: '#FFD60A', ink: '#1C1400', Icon: AudioLines },
  speaking: { color: '#30D158', ink: '#04210F', Icon: Mic },
};


/** Trang Kỹ năng: Nghe, Phát âm, Nói (bản xem trước) */
export const SkillsHub: React.FC<SkillsHubProps> = ({ words }) => {
  const { t } = useLocale();
  const [screen, setScreen] = useState<Screen>({ module: null });
  const back = () => setScreen(screen.module && screen.open ? { module: screen.module } : { module: null });

  // Thoát trang thì dừng đọc
  useEffect(() => () => soundService.stopSpeaking(), []);

  const modules: { id: Module; title: string; desc: string; ready: number; total: number }[] = [
    { id: 'listening', title: t('Nghe'), desc: t('Nghe chép, điền từ, nghe ý chính, nối âm.'), ready: LISTENING_EXERCISES.filter((x) => x.ready).length, total: LISTENING_EXERCISES.length },
    { id: 'pronunciation', title: t('Phát âm'), desc: t('Lý thuyết ngắn và luyện nghe phân biệt âm.'), ready: LESSONS.filter((x) => x.ready).length, total: LESSONS.length },
    { id: 'speaking', title: t('Nói'), desc: t('Phương pháp shadowing, chorusing, tả tranh, nói 1 phút.'), ready: METHODS.filter((x) => x.ready).length, total: METHODS.length },
  ];

  const header = (label: string, title: string, sub: string) => (
    <div className="mb-6 mt-2">
      {screen.module && (
        <button type="button" data-testid="skills-back" onClick={back} className={`${btn} mb-4 bg-surface`}>
          <ArrowLeft aria-hidden className="h-4 w-4" />
          {t('Quay lại')}
        </button>
      )}
      <p className="widget-label">{label}</p>
      <h1 className="mt-2 text-[36px] font-extrabold leading-[1.08] tracking-[-0.03em] sm:text-[44px]">{title}</h1>
      <p className="mt-2 max-w-2xl text-[15px] font-medium text-muted">{sub}</p>
    </div>
  );

  const previewNote = <p className="mt-8 text-[12px] font-medium text-muted">{t('Âm thanh trong trang này là giọng đọc tạo sẵn (Kokoro), nghe được cả khi không có mạng.')}</p>;

  let body: React.ReactNode;
  if (!screen.module) {
    body = (
      <>
        {header(t('Luyện kỹ năng'), t('Kỹ năng'), t('Luyện nghe, phát âm và nói mỗi ngày. Không chấm bằng AI: app hướng dẫn phương pháp, đưa bài mẫu và tự chấm những gì chấm được.'))}
        <div className="grid gap-4 lg:grid-cols-3">
          {modules.map((m, i) => {
            const s = MODULE_STYLE[m.id];
            return (
              <Widget key={m.id} i={i} testId={`skills-module-${m.id}`} onClick={() => setScreen({ module: m.id })} style={{ background: s.color, color: s.ink }} label={m.title}>
                <div className="flex min-h-[220px] flex-col">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full" style={{ background: 'color-mix(in srgb, currentColor 16%, transparent)' }}>
                    <s.Icon aria-hidden className="h-6 w-6" />
                  </span>
                  <h2 className="mt-4 text-[30px] font-extrabold leading-tight tracking-[-0.02em]">{m.title}</h2>
                  <p className="mt-1 text-[14px] font-semibold opacity-80">{m.desc}</p>
                  <div className="mt-auto pt-5">
                    <p className="mb-1.5 flex justify-between text-[12px] font-bold opacity-80">
                      <span>{t('{n}/{m} bài đã mở', { n: m.ready, m: m.total })}</span>
                      <ChevronRight aria-hidden className="h-4 w-4" />
                    </p>
                    <Bar pct={(m.ready / m.total) * 100} color={s.ink} track="color-mix(in srgb, currentColor 22%, transparent)" label={m.title} />
                  </div>
                </div>
              </Widget>
            );
          })}
        </div>
        {previewNote}
      </>
    );
  } else if (screen.module === 'listening') {
    const ex = LISTENING_EXERCISES.find((x) => x.id === screen.open);
    body = ex ? (
      <>
        {header(t('Nghe'), t(ex.title), t(ex.desc))}
        <DictationExercise key={ex.id} words={words} gap={ex.id === 'gap'} />
        {previewNote}
      </>
    ) : (
      <>
        {header(t('Luyện kỹ năng'), t('Nghe'), t('Mỗi bài vài phút. Nghe sai từ nào thì biết ngay từ đó.'))}
        <CardGrid items={LISTENING_EXERCISES.map((x) => ({ id: x.id, title: t(x.title), desc: t(x.desc), ready: x.ready }))} onOpen={(id) => setScreen({ module: 'listening', open: id })} color={MODULE_STYLE.listening.color} Icon={Ear} />
        {previewNote}
      </>
    );
  } else if (screen.module === 'pronunciation') {
    const lesson = LESSONS.find((x) => x.id === screen.open);
    body = lesson ? (
      <>
        {header(t('Phát âm'), `${t(lesson.title)}${lesson.ipa ? ` ${lesson.ipa}` : ''}`, t(lesson.summary))}
        <LessonView key={lesson.id} lesson={lesson} />
        {previewNote}
      </>
    ) : (
      <>
        {header(t('Luyện kỹ năng'), t('Phát âm'), t('Hiểu cách phát âm, nghe phân biệt, rồi nói theo mẫu. App không ghi âm giọng bạn.'))}
        {(['Âm', 'Trọng âm và nhịp', 'Ngữ điệu'] as const).map((g) => (
          <div key={g} className="mb-6">
            <h2 className="mb-3 text-[18px] font-extrabold">{t(g)}</h2>
            <CardGrid
              items={LESSONS.filter((l) => l.group === g).map((l) => ({ id: l.id, title: t(l.title), desc: t(l.summary), ready: l.ready, badge: l.ipa }))}
              onOpen={(id) => setScreen({ module: 'pronunciation', open: id })}
              color="#C27400"
              Icon={AudioLines}
            />
          </div>
        ))}
        {previewNote}
      </>
    );
  } else {
    const method = METHODS.find((x) => x.id === screen.open);
    body = method ? (
      <>
        {header(t('Nói'), t(method.title), t(method.summary))}
        <MethodView key={method.id} method={method} words={words} />
        {previewNote}
      </>
    ) : (
      <>
        {header(t('Luyện kỹ năng'), t('Nói'), t('Các phương pháp luyện nói phổ biến, kèm bài mẫu để luyện theo. Không ghi âm, không chấm điểm.'))}
        <CardGrid items={METHODS.map((m) => ({ id: m.id, title: t(m.title), desc: t(m.summary), ready: m.ready, badge: m.practice === 'video' ? t('Cần mạng') : m.practice ? t('Có bài luyện') : t('Hướng dẫn') }))} onOpen={(id) => setScreen({ module: 'speaking', open: id })} color="#1FA84A" Icon={Mic} />
        {previewNote}
      </>
    );
  }

  return (
    <section data-testid="skills" data-module={screen.module ?? 'hub'} className="pb-2">
      <div key={`${screen.module}-${'open' in screen ? screen.open : ''}`} className="island-in">
        {body}
      </div>
    </section>
  );
};

/* ===== Lưới thẻ bài ===== */

const CardGrid: React.FC<{ items: { id: string; title: string; desc: string; ready: boolean; badge?: string }[]; onOpen: (id: string) => void; color: string; Icon: typeof Ear }> = ({ items, onOpen, color, Icon }) => {
  const { t } = useLocale();
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((x, i) => (
        <button key={x.id} type="button" disabled={!x.ready} data-testid={`skills-card-${x.id}`} onClick={() => onOpen(x.id)} style={{ '--i': i } as React.CSSProperties} className="widget rise flex min-h-[148px] flex-col items-start text-left disabled:cursor-default disabled:opacity-55">
          <span className="flex w-full items-center justify-between gap-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-full" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}>
              <Icon aria-hidden className="h-5 w-5" />
            </span>
            <span className="rounded-full bg-soft px-2.5 py-0.5 text-[11px] font-bold text-muted">{x.ready ? x.badge ?? t('Luyện ngay') : t('Sắp có')}</span>
          </span>
          <span className="mt-3 text-[17px] font-extrabold leading-tight">{x.title}</span>
          <span className="mt-1 text-[13px] font-medium text-muted">{x.desc}</span>
        </button>
      ))}
    </div>
  );
};

/* ===== Nghe chép, nghe điền từ ===== */

const ROUND = 8;

const DictationExercise: React.FC<{ words: VocabWord[]; gap: boolean }> = ({ words, gap }) => {
  const { t } = useLocale();
  const [seed, setSeed] = useState(() => `${localDateString()}-${gap ? 'gap' : 'dict'}`);
  const items = useMemo(() => {
    const list = pickSentences(withClips(words), ROUND * 3, seed, '3.5-5.0');
    return (gap ? list.filter((x) => gapOf(x)) : list).slice(0, ROUND);
  }, [words, seed, gap]);
  const [at, setAt] = useState(0);
  const [typed, setTyped] = useState('');
  const [checked, setChecked] = useState(false);
  const [scores, setScores] = useState<number[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const speech = useSpeechActivity();
  const item: DictationItem | undefined = items[at];
  const g = item && gap ? gapOf(item) : null;

  useEffect(() => {
    if (item) setTimeout(() => say(item.sentence), 250);
    input.current?.focus();
  }, [item]);

  if (items.length === 0) return <p className="rounded-[26px] bg-surface p-6 text-[15px] font-medium text-muted">{t('Chưa có câu phù hợp để luyện.')}</p>;

  if (!item) {
    const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    return (
      <div data-testid="dictation-done" className="rounded-[28px] bg-surface p-6">
        <p className="widget-label">{t('Kết quả')}</p>
        <p className="mt-2 text-[56px] font-extrabold leading-none tabular-nums">{avg}%</p>
        <p className="mt-2 text-[14px] font-medium text-muted">{t('Trung bình số từ nghe đúng trên {n} câu.', { n: scores.length })}</p>
        <button
          type="button"
          onClick={() => {
            setSeed(`${Date.now()}`);
            setAt(0);
            setScores([]);
            setTyped('');
            setChecked(false);
          }}
          className={`${btn} fx-lift mt-5 bg-[#2B5CFF] text-white`}
        >
          <RotateCcw aria-hidden className="h-4 w-4" />
          {t('Lượt mới')}
        </button>
      </div>
    );
  }

  const result = checked ? (g ? { ok: tokens(typed).join(' ') === tokens(g.answer).join(' ') } : diffWords(item.sentence, typed)) : null;
  const check = () => {
    if (checked) {
      setAt((n) => n + 1);
      setTyped('');
      setChecked(false);
      return;
    }
    if (!typed.trim()) return;
    const score = g ? (tokens(typed).join(' ') === tokens(g.answer).join(' ') ? 100 : 0) : Math.round((diffWords(item.sentence, typed).correct / Math.max(1, tokens(item.sentence).length)) * 100);
    setScores((s) => [...s, score]);
    setChecked(true);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]" data-testid="dictation">
      <div className="rounded-[28px] bg-surface p-6">
        <div className="flex items-center justify-between gap-3">
          <p className="widget-label">{t('Câu {n}/{m}', { n: at + 1, m: items.length })}</p>
          {speech.speaking && <Waveform beat={speech.beat} />}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" data-testid="dictation-play" onClick={() => say(item.sentence)} className={`${btn} fx-lift bg-[#2B5CFF] text-white`}>
            <Volume2 aria-hidden className="h-4 w-4" />
            {t('Nghe')}
          </button>
          <button type="button" onClick={() => say(item.sentence, true)} className={`${btn} bg-soft`}>
            <Snail aria-hidden className="h-4 w-4" />
            {t('Nghe chậm')}
          </button>
        </div>

        {g ? (
          <p className="mt-6 text-[20px] font-semibold leading-relaxed">
            {g.before}
            <input
              ref={input}
              value={typed}
              disabled={checked}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && check()}
              aria-label={t('Từ còn thiếu')}
              className={`mx-1 inline-block w-40 rounded-[12px] border-2 bg-soft px-3 py-1 text-[18px] font-bold outline-none focus:border-[var(--accent)] ${checked ? (result && 'ok' in result && result.ok ? 'border-[var(--ok)]' : 'border-[var(--bad)]') : 'border-transparent'}`}
            />
            {g.after}
          </p>
        ) : (
          <input
            ref={input}
            data-testid="dictation-input"
            value={typed}
            disabled={checked}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && check()}
            placeholder={t('Gõ lại câu bạn nghe được…')}
            aria-label={t('Câu bạn nghe được')}
            className="mt-6 h-14 w-full rounded-[18px] bg-soft px-5 text-[18px] font-semibold outline-none placeholder:font-medium placeholder:text-muted focus:ring-2 focus:ring-[var(--accent)]"
          />
        )}

        {checked && result && (
          <div data-testid="dictation-result" className="mt-5 rounded-[20px] bg-soft p-4">
            {'tokens' in result ? (
              <>
                <p className="text-[13px] font-bold text-muted">{t('Đúng {c}/{n} từ', { c: result.correct, n: result.total })}</p>
                <p className="mt-2 flex flex-wrap gap-1.5 text-[17px] font-semibold">
                  {result.tokens.map((tk, i) => (
                    <span key={i} className={`rounded-md px-1.5 ${tk.state === 'ok' ? '' : tk.state === 'missing' ? 'bg-[var(--bad)]/20 text-[var(--bad)]' : 'text-muted line-through'}`}>
                      {tk.word}
                    </span>
                  ))}
                </p>
              </>
            ) : (
              <p className="flex items-center gap-2 text-[15px] font-bold">
                {result.ok ? <Check aria-hidden className="h-5 w-5 text-[var(--ok)]" /> : <X aria-hidden className="h-5 w-5 text-[var(--bad)]" />}
                {result.ok ? t('Chính xác') : t('Đáp án: {w}', { w: g?.answer ?? '' })}
              </p>
            )}
            <p className="mt-2 text-[14px] font-medium text-muted">{item.sentence}</p>
          </div>
        )}

        <button type="button" data-testid="dictation-check" onClick={check} disabled={!checked && !typed.trim()} className={`${btn} fx-lift mt-5 bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]`}>
          {checked ? (
            <>
              {t('Câu tiếp')}
              <ArrowRight aria-hidden className="h-4 w-4" />
            </>
          ) : (
            t('Kiểm tra')
          )}
        </button>
      </div>
      <aside className="rounded-[28px] bg-surface p-5">
        <p className="widget-label">{t('Mẹo')}</p>
        <ul className="mt-2 space-y-2 text-[13px] font-medium text-muted">
          <li>{t('Nghe trọn câu một lần trước khi gõ.')}</li>
          <li>{t('Không chắc thì bấm Nghe chậm.')}</li>
          <li>{t('Chú ý âm cuối và từ ngắn như a, the, to.')}</li>
          <li>{t('Enter để kiểm tra và sang câu tiếp.')}</li>
        </ul>
        <p className="mt-4 text-[12px] font-bold text-muted">{t('Tiến độ')}</p>
        <Bar pct={(at / items.length) * 100} color="#2B5CFF" className="mt-1.5" label={t('Tiến độ')} />
      </aside>
    </div>
  );
};

/* ===== Bài phát âm ===== */

const LessonView: React.FC<{ lesson: Lesson }> = ({ lesson }) => {
  const { t } = useLocale();
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]" data-testid="lesson">
      <div className="space-y-4">
        <div className="rounded-[28px] bg-surface p-6">
          <p className="widget-label">{t('Lý thuyết')}</p>
          <div className="mt-3 space-y-3 text-[15px] font-medium leading-relaxed">
            {lesson.theory?.map((p, i) => (
              <p key={i}>{t(p)}</p>
            ))}
          </div>
        </div>
        <div className="rounded-[28px] bg-surface p-6">
          <p className="widget-label">{t('Nghe ví dụ')}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {lesson.examples?.map((ex, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 rounded-[18px] bg-soft p-3">
                {ex.note && <span className="mr-1 rounded-full bg-surface px-2 py-0.5 text-[12px] font-bold">{ex.note}</span>}
                {ex.words.map((w) => (
                  <button key={w} type="button" onClick={() => say(w)} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-[14px] font-bold">
                    <Volume2 aria-hidden className="h-4 w-4 text-muted" />
                    {w}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
        {lesson.tips && (
          <div className="rounded-[28px] bg-[var(--sun)] p-6 text-[#1C1400]">
            <p className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.1em] opacity-70">
              <Lightbulb aria-hidden className="h-4 w-4" />
              {t('Mẹo')}
            </p>
            <ul className="mt-2 space-y-1.5 text-[14px] font-semibold">
              {lesson.tips.map((x, i) => (
                <li key={i}>• {t(x)}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {lesson.quiz && <LessonQuiz lesson={lesson} />}
    </div>
  );
};

const LessonQuiz: React.FC<{ lesson: Lesson }> = ({ lesson }) => {
  const { t } = useLocale();
  const quiz = lesson.quiz!;
  const [seed, setSeed] = useState(0);
  // Câu hỏi: pairs = phát một từ của cặp, chọn từ nghe được; classify = xếp từ vào nhóm âm
  const questions = useMemo(() => {
    const rng = seededRng(`${lesson.id}-${seed}`);
    if (quiz.kind === 'pairs') return shuffle(quiz.pairs, rng).map((p) => ({ options: shuffle([...p], rng), answerWord: p[Math.floor(rng() * 2)], speak: '' }));
    return shuffle(quiz.words, rng).map(([w, k]) => ({ options: quiz.labels, answerWord: quiz.labels[k], speak: w }));
  }, [quiz, lesson.id, seed]);
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [right, setRight] = useState(0);
  const q = questions[at];
  const target = q ? (quiz.kind === 'pairs' ? q.answerWord : q.speak) : '';

  return (
    <aside data-testid="lesson-quiz" className="self-start rounded-[28px] bg-surface p-6 lg:sticky lg:top-24">
      <p className="widget-label">{t('Luyện nghe phân biệt')}</p>
      {q ? (
        <>
          <p className="mt-1 text-[13px] font-semibold text-muted">{t('Câu {n}/{m}', { n: at + 1, m: questions.length })}</p>
          <p className="mt-3 text-[18px] font-extrabold">{quiz.kind === 'pairs' ? t('Bạn nghe thấy từ nào?') : t(quiz.ask, { w: q.speak })}</p>
          <button type="button" data-testid="quiz-play" onClick={() => say(target)} className={`${btn} fx-lift mt-3 bg-[#2B5CFF] text-white`}>
            <Volume2 aria-hidden className="h-4 w-4" />
            {t('Nghe')}
          </button>
          <div className="mt-4 grid gap-2">
            {q.options.map((o) => {
              const state = picked ? (o === q.answerWord ? 'right' : o === picked ? 'wrong' : 'idle') : 'idle';
              return (
                <button
                  key={o}
                  type="button"
                  data-testid="quiz-option"
                  disabled={!!picked}
                  onClick={() => {
                    setPicked(o);
                    if (o === q.answerWord) setRight((n) => n + 1);
                  }}
                  className={`h-12 rounded-[16px] border-2 px-4 text-left text-[16px] font-bold ${state === 'right' ? 'border-[var(--ok)] bg-[var(--ok)]/15' : state === 'wrong' ? 'border-[var(--bad)] bg-[var(--bad)]/15' : 'border-transparent bg-soft'}`}
                >
                  {o}
                </button>
              );
            })}
          </div>
          {picked && (
            <button
              type="button"
              onClick={() => {
                setPicked(null);
                setAt((n) => n + 1);
              }}
              className={`${btn} mt-4 w-full bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]`}
            >
              {t('Câu tiếp')}
              <ArrowRight aria-hidden className="h-4 w-4" />
            </button>
          )}
        </>
      ) : (
        <>
          <p className="mt-3 text-[44px] font-extrabold leading-none tabular-nums">
            {right}/{questions.length}
          </p>
          <p className="mt-1 text-[13px] font-semibold text-muted">{t('câu đúng')}</p>
          <button
            type="button"
            onClick={() => {
              setSeed((s) => s + 1);
              setAt(0);
              setRight(0);
            }}
            className={`${btn} mt-4 bg-soft`}
          >
            <RotateCcw aria-hidden className="h-4 w-4" />
            {t('Làm lại')}
          </button>
        </>
      )}
    </aside>
  );
};

/* ===== Phương pháp nói ===== */

const MethodView: React.FC<{ method: Method; words: VocabWord[] }> = ({ method, words }) => {
  const { t } = useLocale();
  return (
    <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]" data-testid="method">
      <div className="space-y-4">
        <div className="rounded-[28px] bg-surface p-6">
          <p className="widget-label">{t('Cách luyện')}</p>
          <ol className="mt-3 space-y-3">
            {method.steps.map((s, i) => (
              <li key={i} className="flex gap-3 text-[14px] font-medium leading-relaxed">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#30D158] text-[13px] font-extrabold text-[#04210F]">{i + 1}</span>
                {t(s)}
              </li>
            ))}
          </ol>
        </div>
        <div className="rounded-[28px] bg-[var(--sun)] p-6 text-[#1C1400]">
          <p className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.1em] opacity-70">
            <Lightbulb aria-hidden className="h-4 w-4" />
            {t('Mẹo')}
          </p>
          <ul className="mt-2 space-y-1.5 text-[14px] font-semibold">
            {method.tips.map((x, i) => (
              <li key={i}>• {t(x)}</li>
            ))}
          </ul>
        </div>
      </div>
      {method.practice === 'shadow' || method.practice === 'chorus' ? (
        <ShadowPlayer words={words} chorus={method.practice === 'chorus'} />
      ) : method.practice === 'video' ? (
        <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-[28px] bg-surface p-6 text-center">
          <Wifi aria-hidden className="h-10 w-10 text-muted" />
          <p className="text-[18px] font-extrabold">{t('Bài video sẽ có ở bản sau')}</p>
          <p className="max-w-sm text-[14px] font-medium text-muted">{t('Video nhúng từ YouTube, chia sẵn từng câu để lặp và nói theo. Cần kết nối mạng.')}</p>
        </div>
      ) : (
        <div className="rounded-[28px] bg-surface p-6">
          <p className="widget-label">{t('Luyện ngoài app')}</p>
          <p className="mt-3 text-[15px] font-medium leading-relaxed text-muted">{t('Phương pháp này không cần bài mẫu. Làm theo các bước bên trái, tự ghi âm bằng điện thoại để nghe lại và so sánh.')}</p>
        </div>
      )}
    </div>
  );
};

const REPEATS = [1, 3, 5] as const;

/** Shadowing: phát câu, chờ một khoảng bằng độ dài câu để người học nói theo, rồi tự sang lần/câu tiếp. Chorusing: lặp một câu, không chờ */
const ShadowPlayer: React.FC<{ words: VocabWord[]; chorus: boolean }> = ({ words, chorus }) => {
  const { t } = useLocale();
  const sentences = useMemo(() => pickSentences(withClips(words), 6, `${localDateString()}-shadow`, '3.5-5.0'), [words]);
  const [at, setAt] = useState(0);
  const [repeats, setRepeats] = useState<(typeof REPEATS)[number]>(chorus ? 5 : 3);
  const [slow, setSlow] = useState(false);
  const [running, setRunning] = useState(false);
  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'listen' | 'speak'>('idle');
  const speech = useSpeechActivity();
  const wasSpeaking = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const current = sentences[at];

  const stop = () => {
    setRunning(false);
    setPhase('idle');
    if (timer.current) clearTimeout(timer.current);
    soundService.stopSpeaking();
  };
  useEffect(() => () => stop(), []);

  const start = (i = at) => {
    if (!sentences[i]) return;
    setAt(i);
    setRound(0);
    setRunning(true);
    setPhase('listen');
    say(sentences[i].sentence, slow);
  };

  // Hết một lượt đọc: shadowing chờ người học nói theo rồi phát lại; chorusing phát lại ngay
  useEffect(() => {
    const was = wasSpeaking.current;
    wasSpeaking.current = speech.speaking;
    if (!running || !was || speech.speaking || !current) return;
    const gap = chorus ? 400 : Math.round(tokens(current.sentence).length * (slow ? 600 : 420) + 800);
    setPhase(chorus ? 'listen' : 'speak');
    timer.current = setTimeout(() => {
      const nextRound = round + 1;
      if (nextRound < repeats) {
        setRound(nextRound);
        setPhase('listen');
        say(current.sentence, slow);
      } else if (at + 1 < sentences.length) {
        setAt(at + 1);
        setRound(0);
        setPhase('listen');
        say(sentences[at + 1].sentence, slow);
      } else stop();
    }, gap);
  }, [speech.speaking]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!current) return <p className="rounded-[28px] bg-surface p-6 text-[15px] font-medium text-muted">{t('Chưa có câu phù hợp để luyện.')}</p>;

  return (
    <div data-testid="shadow-player" className="rounded-[28px] bg-surface p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="widget-label">{chorus ? t('Nói cùng lúc với mẫu') : t('Nói theo ngay sau mẫu')}</p>
        <span className={`flex items-center gap-2 rounded-full px-3 py-1 text-[12px] font-bold ${phase === 'speak' ? 'bg-[#30D158] text-[#04210F]' : 'bg-soft text-muted'}`} data-testid="shadow-phase">
          {phase === 'speak' ? <Mic aria-hidden className="h-4 w-4" /> : speech.speaking ? <Waveform beat={speech.beat} /> : null}
          {phase === 'speak' ? t('Đến lượt bạn nói') : phase === 'listen' ? (chorus ? t('Nói cùng mẫu') : t('Nghe mẫu')) : t('Sẵn sàng')}
        </span>
      </div>
      <p className="mt-5 text-[26px] font-extrabold leading-snug tracking-[-0.01em]">{current.sentence}</p>
      <p className="mt-2 text-[14px] font-medium text-muted">{current.word.exampleVi}</p>
      {running && (
        <p className="mt-2 text-[12px] font-bold text-muted">
          {t('Lần {r}/{n}', { r: round + 1, n: repeats })}
        </p>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button type="button" data-testid="shadow-start" onClick={() => (running ? stop() : start())} className={`${btn} fx-lift bg-[#30D158] text-[#04210F]`}>
          {running ? <Pause aria-hidden className="h-4 w-4" /> : <Play aria-hidden className="h-4 w-4" />}
          {running ? t('Dừng') : t('Bắt đầu luyện')}
        </button>
        <button type="button" aria-label={t('Nghe câu này')} title={t('Nghe câu này')} onClick={() => say(current.sentence, slow)} className={iconBtn}>
          <Volume2 aria-hidden className="h-5 w-5" />
        </button>
        <button type="button" aria-pressed={slow} onClick={() => setSlow((v) => !v)} className={`${btn} h-11 ${slow ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-soft'}`}>
          <Snail aria-hidden className="h-4 w-4" />
          {t('Chậm')}
        </button>
        <div role="group" aria-label={t('Số lần lặp')} className="flex items-center gap-1 rounded-full bg-soft p-1">
          <Repeat aria-hidden className="ml-2 h-4 w-4 text-muted" />
          {REPEATS.map((n) => (
            <button key={n} type="button" aria-pressed={repeats === n} onClick={() => setRepeats(n)} className={`h-9 rounded-full px-3 text-[13px] font-bold ${repeats === n ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'text-muted'}`}>
              ×{n}
            </button>
          ))}
        </div>
      </div>
      <ol className="mt-6 space-y-1.5">
        {sentences.map((s, i) => (
          <li key={i}>
            <button type="button" onClick={() => (running ? start(i) : setAt(i))} className={`w-full rounded-[14px] px-4 py-2.5 text-left text-[14px] font-semibold ${i === at ? 'bg-[#30D158]/15 text-ink' : 'bg-soft text-muted hover:text-ink'}`}>
              <span className="mr-2 tabular-nums">{i + 1}.</span>
              {s.sentence}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
};
