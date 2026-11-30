'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Topic, UserStats, VocabWord } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { buildCloze } from '@/lib/cloze';
import { isSpellingCorrect, mnemonicFor, SPELL_XP, spellHint, wordFamily } from '@/lib/flashcard';
import { BAND_COLOR } from '@/config/bandColors';
import { DynamicIsland } from '@/components/island/DynamicIsland';
import { ArrowLeft, ArrowRight, BookOpen, Bookmark, Crosshair, Eye, EyeOff, Keyboard, Lightbulb, Link2, Quote, Sparkles, Turtle, Volume2, X } from 'lucide-react';
import './flashcard/flashcard.css';

interface FlashcardScreenProps {
  topic: Topic;
  stats: UserStats;
  onStatsUpdate: (stats: UserStats) => void;
  /** Toàn bộ từ vựng, để tìm từ cùng gốc (nếu không truyền thì chỉ dùng các từ cùng chủ đề) */
  familyPool?: VocabWord[];
  onStartShooting: (words: VocabWord[]) => void;
  onClose: () => void;
}

type Accent = 'en-US' | 'en-GB';
type Rating = 'hard' | 'meh' | 'sure';

const POS: Record<VocabWord['partOfSpeech'], string> = { noun: 'n', verb: 'v', adjective: 'adj', adverb: 'adv', phrase: 'phr' };
const RECALL_KEY = 'study_voca_recall_mode';
/** Tấm kính chung cho các ô */
const panel = 'fc-glass relative flex min-h-0 flex-col overflow-hidden rounded-[24px] p-5 rise';
const pill = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold transition active:scale-95';
const label = 'flex items-center gap-1.5 text-[12px] font-semibold text-muted';
const DOT: Record<Rating, string> = { hard: '#FF453A', meh: '#FFD60A', sure: '#30D158' };

const isTyping = (el: EventTarget | null) => {
  const e = el as HTMLElement | null;
  return !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT' || e.isContentEditable);
};
const isInteractive = (el: EventTarget | null) => {
  const e = el as HTMLElement | null;
  return !!e && (isTyping(e) || e.tagName === 'BUTTON' || e.tagName === 'A');
};

/**
 * Học trước từ vựng (micro-learning) gói gọn trong một màn hình (100vh, không cuộn từ 1024px trở lên), phong cách
 * macOS kính mờ. Cột trái "từ này là gì" (thẻ từ chính, nghĩa + từ gia đình), cột phải "dùng và luyện" (ví dụ
 * tương tác, gõ thử, cụm từ + mẹo nhớ), dock đáy (điều hướng + tự đánh giá + chơi).
 * Phím: ← → đổi từ, Space nghe, G gõ thử, B lưu Sổ tay, H hiện nghĩa, Enter chơi, Esc thoát.
 */
export const FlashcardScreen: React.FC<FlashcardScreenProps> = ({ topic, stats, onStatsUpdate, familyPool, onStartShooting, onClose }) => {
  const { t, locale, meaning, exampleMeaning } = useLocale();
  const words = topic.words;
  const [index, setIndex] = useState(0);
  const [seen, setSeen] = useState<Set<string>>(() => new Set(words[0] ? [words[0].id] : []));
  const [ratings, setRatings] = useState<Record<string, Rating>>({});
  const [accent, setAccent] = useState<Accent>(() => stats.voiceAccent ?? 'en-US');
  const [recall, setRecall] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [showCloze, setShowCloze] = useState(false);
  const [spell, setSpell] = useState('');
  const [spellDone, setSpellDone] = useState<Set<string>>(() => new Set());
  const [notice, setNotice] = useState<{ id: number; title: string; detail?: string } | null>(null);
  const noticeId = useRef(0);
  const spellRef = useRef<HTMLInputElement>(null);
  const accentRef = useRef(accent);
  const word = words[index];
  const last = index === words.length - 1;
  const first = index === 0;
  /** Đã xem đủ mọi từ trong chủ đề: lúc này nút chơi mới được nhấn mạnh */
  const finished = seen.size >= words.length;

  const autoSpeakRef = useRef(stats.autoSpeak !== false);
  /** Tốc độ đọc mặc định của flashcard: theo Cài đặt, chưa chọn thì 1.0x */
  const rateRef = useRef(stats.speechRate ?? 1);
  useEffect(() => {
    accentRef.current = accent;
    autoSpeakRef.current = stats.autoSpeak !== false;
    rateRef.current = stats.speechRate ?? 1;
  });

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc cài đặt localStorage sau hydration
    try { setRecall(localStorage.getItem(RECALL_KEY) === '1'); } catch { /* bỏ qua */ }
  }, []);

  // Tự động đọc to khi chuyển từ mới (giọng đang chọn)
  useEffect(() => {
    if (word && autoSpeakRef.current) soundService.speakWord(word.word, accentRef.current, rateRef.current);
  }, [word]);

  const say = (text: string, rate?: number) => soundService.speakWord(text, accent, rate ?? stats.speechRate ?? 1);

  const go = (n: number) => {
    const i = Math.max(0, Math.min(words.length - 1, n));
    if (i === index) return;
    setIndex(i);
    setSeen((s) => new Set(s).add(words[i].id));
    setRevealed(false);
    setShowCloze(false);
    setSpell('');
  };

  const saved = word ? stats.mistypedWordIds.includes(word.id) : false;
  const toggleSaved = () => {
    if (!word) return;
    onStatsUpdate(saved ? StorageService.removeMistypedWord(word.id) : StorageService.addMistypedWord(word.id));
  };

  const rate = (r: Rating) => {
    if (!word) return;
    setRatings((cur) => ({ ...cur, [word.id]: r }));
    if (r === 'hard' && !saved) onStatsUpdate(StorageService.addMistypedWord(word.id));
    if (r === 'sure' && !last) go(index + 1);
  };

  const onSpell = (value: string) => {
    setSpell(value);
    if (!word || spellDone.has(word.id) || !isSpellingCorrect(value, word.word)) return;
    setSpellDone((s) => new Set(s).add(word.id));
    soundService.playHitSound(0);
    const res = StorageService.awardSpellXp(word.id, SPELL_XP);
    if (res.awarded > 0) {
      onStatsUpdate(res.stats);
      noticeId.current += 1;
      setNotice({ id: noticeId.current, title: t('+{n} XP', { n: res.awarded }), detail: t('Gõ đúng "{w}"', { w: word.word }) });
    }
  };

  const toggleRecall = () => {
    const next = !recall;
    setRecall(next);
    try { localStorage.setItem(RECALL_KEY, next ? '1' : '0'); } catch { /* bỏ qua */ }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (isTyping(e.target)) (e.target as HTMLElement).blur();
        else onClose();
        return;
      }
      if (isTyping(e.target)) return;
      if (e.key === 'ArrowRight') go(index + 1);
      else if (e.key === 'ArrowLeft') go(index - 1);
      else if (e.key === 'Enter' && !isInteractive(e.target)) {
        e.preventDefault();
        // Enter đi tiếp qua từng từ; chỉ khi đã xem hết mới bắt đầu chơi (tránh bấm nhầm khi chưa học xong)
        if (finished) onStartShooting(words);
        else go(index + 1);
      } else if (e.key === ' ' && !isInteractive(e.target) && word) {
        e.preventDefault();
        say(word.word);
      } else if (e.key.toLowerCase() === 'g') {
        e.preventDefault();
        spellRef.current?.focus();
      } else if (e.key.toLowerCase() === 'b') toggleSaved();
      else if (e.key.toLowerCase() === 'h') setRevealed((r) => !r);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const family = useMemo(() => (word ? wordFamily(word, familyPool ?? words, words) : { kind: 'topic' as const, words: [] }), [word, familyPool, words]);

  if (!word) {
    return (
      <div className="fc-stage min-h-screen text-ink">
        <main aria-label={t('Học trước từ vựng')} className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="text-[15px] font-medium text-muted">{t('Chủ đề này chưa có từ nào.')}</p>
          <button type="button" onClick={onClose} className={`${pill} fc-glass h-12 px-6 text-[14px]`}>
            {t('Thoát')}
          </button>
        </main>
      </div>
    );
  }

  const cloze = buildCloze(word.word, word.example);
  const exTrans = exampleMeaning(word);
  const mean = meaning(word);
  const mn = mnemonicFor(word.word);
  const vi = locale === 'vi';
  const mnemonicText =
    mn.kind === 'compound'
      ? `${mn.a}${vi ? ` (${mn.aVi})` : ''} + ${mn.b}${vi ? ` (${mn.bVi})` : ''} = ${mean}`
      : mn.kind === 'suffix'
      ? `${mn.stem} + -${mn.part}${vi ? ` (${mn.vi})` : ''}`
      : mn.kind === 'prefix'
      ? `${mn.part}-${vi ? ` (${mn.vi})` : ''} + ${mn.rest}`
      : t('{n} chữ cái · bắt đầu bằng "{a}" · kết thúc bằng "-{z}"', { n: mn.length, a: mn.first, z: mn.tail });
  const bandColor = BAND_COLOR[word.band];
  const spellOk = spellDone.has(word.id);
  const hidden = recall && !revealed;
  const rating = ratings[word.id];
  const progress = ((index + 1) / words.length) * 100;

  return (
    <div className="fc-stage min-h-screen text-ink selection:bg-accent selection:text-white lg:h-screen lg:max-h-screen lg:overflow-hidden">
      <div className="island-slot-wrap pointer-events-none sticky top-0 z-50 px-3 pt-3">
        <DynamicIsland stats={stats} epoch={0} onContinue={onClose} notice={notice} revealSpeech />
      </div>

      <main aria-label={t('Học trước từ vựng')} className="fc-main mx-auto -mt-12 flex min-h-screen w-full max-w-[1320px] flex-col gap-3.5 px-6 pb-7 pt-16 lg:h-screen lg:max-h-screen lg:min-h-0">
        {/* Thanh đầu: chủ đề + tiêu đề, dải từ trong chủ đề (kính), Thoát */}
        <header className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-4 gap-y-2 lg:h-12 lg:flex-nowrap">
          <div className="min-w-0 shrink-0 lg:max-w-[30%]">
            <p className="truncate text-[12px] font-semibold text-muted" title={topic.title}>
              {topic.title}
            </p>
            <h1 className="text-[20px] font-bold leading-tight tracking-[-0.02em]">{t('Học trước từ vựng')}</h1>
          </div>
          <nav aria-label={t('Các từ trong chủ đề')} className="fc-glass order-last flex h-11 min-w-0 flex-1 basis-full items-center rounded-full px-1.5 lg:order-none lg:basis-auto">
            <ul className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {words.map((w, i) => {
                const r = ratings[w.id];
                return (
                  <li key={w.id} className="shrink-0">
                    <button
                      type="button"
                      data-testid="fc-chip"
                      data-seen={seen.has(w.id)}
                      aria-current={i === index ? 'true' : undefined}
                      onClick={() => go(i)}
                      title={meaning(w)}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition active:scale-95 ${i === index ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)] shadow-sm' : 'text-muted hover:bg-[color-mix(in_srgb,var(--ink)_7%,transparent)] hover:text-ink'}`}
                    >
                      {w.word}
                      {seen.has(w.id) && <span data-testid="fc-dot" aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: r ? DOT[r] : '#30D158' }} />}
                    </button>
                  </li>
                );
              })}
            </ul>
            <span className="hidden shrink-0 border-l border-[color-mix(in_srgb,var(--ink)_10%,transparent)] px-3 text-[12px] font-semibold tabular-nums text-muted xl:inline">
              {index + 1} / {words.length}
            </span>
          </nav>
          <button type="button" onClick={onClose} aria-label={t('Đóng')} title={`${t('Thoát')} (Esc)`} className={`${pill} fc-glass h-11 shrink-0 px-4 text-[13px] text-ink`}>
            <X aria-hidden className="h-4 w-4" />
            {t('Thoát')} <span className="text-muted">(Esc)</span>
          </button>
        </header>

        {/* Lưới: trái = từ + nghĩa, phải = ví dụ / gõ thử / cụm từ */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3.5 lg:grid-cols-12 lg:grid-rows-[1fr_1fr]">
          {/* Thẻ từ chính */}
          <section data-testid="fc-word-card" aria-label={t('Từ đang học')} className="fc-hero relative flex min-h-[260px] flex-col justify-between overflow-hidden rounded-[28px] p-6 rise lg:col-span-5 lg:col-start-1 lg:row-start-1 lg:min-h-0" style={{ '--i': 0 } as React.CSSProperties}>
            <span aria-hidden className="blob" style={{ width: 280, height: 280, right: -90, bottom: -120 }} />
            <div className="relative flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="fc-hero-btn rounded-full px-3 py-1 text-[12px] font-semibold tabular-nums">{t('Từ {n} trên {m}', { n: index + 1, m: words.length })}</span>
                <span className="rounded-full px-3 py-1 text-[12px] font-bold" style={{ background: bandColor, color: 'var(--on-band)' }}>
                  {word.band}
                </span>
              </div>
              <button
                type="button"
                data-testid="fc-save"
                onClick={toggleSaved}
                aria-pressed={saved}
                aria-label={saved ? t('Bỏ khỏi Sổ tay từ khó') : t('Lưu vào Sổ tay từ khó')}
                title={`${saved ? t('Bỏ khỏi Sổ tay từ khó') : t('Lưu vào Sổ tay từ khó')} (B)`}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${saved ? 'bg-white text-[#1B3FD1]' : 'fc-hero-btn'}`}
              >
                <Bookmark aria-hidden className={`h-[18px] w-[18px] ${saved ? 'fill-current' : ''}`} />
              </button>
            </div>

            <div key={word.id} className="fc-swap relative">
              <div className="flex items-center gap-4">
                <h2 data-testid="fc-word" className="min-w-0 break-words text-[44px] font-bold leading-[1.02] tracking-[-0.045em] xl:text-[56px]">
                  {word.word}
                </h2>
                <button type="button" onClick={() => say(word.word)} aria-label={t('Nghe phát âm chuẩn')} title={`${t('Nghe phát âm chuẩn')} (Space)`} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[#1B3FD1] shadow-[0_8px_20px_-8px_rgba(0,0,0,0.45)] transition hover:scale-105 active:scale-95">
                  <Volume2 aria-hidden className="h-5 w-5" />
                </button>
              </div>
              <div className="mt-2 flex items-center gap-2.5">
                <span className="text-[17px] font-medium text-white/90">{word.ipa}</span>
                <span className="fc-hero-btn rounded-full px-2.5 py-0.5 text-[11px] font-semibold">{word.partOfSpeech}</span>
              </div>
            </div>

            <div className="relative">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => say(word.word, 1)} className={`${pill} fc-hero-btn h-8 px-3`}>
                  <Volume2 aria-hidden className="h-3.5 w-3.5" />
                  1.0x
                </button>
                <button type="button" onClick={() => say(word.word, 0.75)} aria-label={t('Nghe chậm 0.75x')} className={`${pill} fc-hero-btn h-8 px-3`}>
                  <Turtle aria-hidden className="h-3.5 w-3.5" />
                  0.75x
                </button>
                <span role="group" aria-label={t('Giọng đọc')} className="fc-hero-btn ml-auto flex rounded-full p-0.5">
                  {(['en-US', 'en-GB'] as const).map((a) => (
                    <button key={a} type="button" aria-pressed={accent === a} onClick={() => { setAccent(a); soundService.speakWord(word.word, a, stats.speechRate ?? 1); }} className={`h-7 rounded-full px-3 text-[12px] font-semibold transition ${accent === a ? 'bg-white text-[#1B3FD1] shadow-sm' : 'text-white/85 hover:text-white'}`}>
                      {a === 'en-US' ? 'US' : 'UK'}
                    </button>
                  ))}
                </span>
              </div>
              <div role="progressbar" aria-label={t('Tiến độ học')} aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100} className="mt-4 h-1 w-full overflow-hidden rounded-full bg-white/25">
                <div className="h-full rounded-full bg-white transition-all duration-300" style={{ width: `${progress}%` }} />
              </div>
            </div>
          </section>

          {/* Nghĩa + gợi ý + từ gia đình */}
          <section data-testid="fc-meaning-card" aria-label={t('Định nghĩa / Nghĩa tiếng Việt')} className={`${panel} justify-between gap-2 lg:col-span-5 lg:col-start-1 lg:row-start-2 xl:gap-3`} style={{ '--i': 1 } as React.CSSProperties}>
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className={label}>
                  <BookOpen aria-hidden className="h-3.5 w-3.5" />
                  {t('Nghĩa tiếng Việt')}
                </p>
                <button type="button" data-testid="fc-recall" onClick={toggleRecall} aria-pressed={recall} title={`${t('Chế độ che nghĩa')} (H)`} className={`${pill} fc-btn h-7 px-3 ${recall ? '' : 'text-muted'}`}>
                  {recall ? <EyeOff aria-hidden className="h-3.5 w-3.5" /> : <Eye aria-hidden className="h-3.5 w-3.5" />}
                  {t('Che nghĩa')}
                </button>
              </div>
              <div key={word.id} className="fc-swap group mt-1.5 cursor-default" onClick={() => recall && setRevealed((r) => !r)}>
                <p data-testid="fc-meaning" data-hidden={hidden} className={`line-clamp-2 break-words text-[22px] font-bold xl:text-[26px] leading-tight tracking-[-0.02em] text-[var(--meaning)] transition ${hidden ? 'select-none blur-md group-hover:blur-none' : ''}`}>
                  {mean}
                </p>
                {hidden && <p className="mt-1 text-[11px] font-medium text-muted">{t('Rê chuột hoặc bấm H để hiện nghĩa')}</p>}
              </div>
            </div>
            {locale === 'vi' && word.hint && (
              <div data-testid="fc-hint" className="fc-inset rounded-[18px] px-3.5 py-2.5">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
                  <Lightbulb aria-hidden className="h-3.5 w-3.5 text-[var(--meaning)]" />
                  {t('Gợi ý phản xạ:')}
                </p>
                <p className="mt-0.5 line-clamp-2 text-[14px] font-medium leading-snug">{word.hint}</p>
              </div>
            )}
            {family.words.length > 0 && (
              <div data-testid="fc-family" className="flex min-w-0 items-center gap-2">
                <p className="shrink-0 text-[11px] font-semibold text-muted">{family.kind === 'root' ? t('Từ cùng gốc') : t('Từ liên quan (cùng chủ đề)')}</p>
                <ul className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pr-4 [mask-image:linear-gradient(to_right,#000_85%,transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {family.words.map((f) => (
                    <li key={f.id} className="shrink-0">
                      <button type="button" data-testid="fc-family-pill" onClick={() => say(f.word)} title={meaning(f)} className={`${pill} fc-btn h-7 px-3`}>
                        {f.word} <span className="text-muted">({POS[f.partOfSpeech]})</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Ví dụ ngữ cảnh tương tác */}
          <section data-testid="fc-example-card" aria-label={t('Ví dụ ngữ cảnh')} className={`${panel} gap-3 lg:col-span-7 lg:col-start-6 lg:row-start-1`} style={{ '--i': 2 } as React.CSSProperties}>
            <div className="flex items-center justify-between gap-2">
              <p className={label}>
                <Quote aria-hidden className="h-3.5 w-3.5" />
                {t('Ví dụ ngữ cảnh')}
              </p>
              <div className="flex items-center gap-1.5">
                <button type="button" data-testid="fc-cloze" onClick={() => setShowCloze((v) => !v)} aria-pressed={showCloze} disabled={!cloze} title={t('Điền từ vào câu')} className={`${pill} fc-btn h-7 px-3 disabled:opacity-40 ${showCloze ? '' : 'text-muted'}`}>
                  [ ___ ] {t('Điền từ')}
                </button>
                <button type="button" onClick={() => say(word.example)} aria-label={t('Nghe cả câu ví dụ')} className="fc-btn flex h-7 w-7 items-center justify-center rounded-full transition active:scale-95">
                  <Volume2 aria-hidden className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div key={word.id} className="fc-swap my-auto">
              <p data-testid="fc-example" className="text-[20px] font-semibold leading-relaxed tracking-[-0.01em] xl:text-[24px]">
                &ldquo;
                {cloze ? (
                  <>
                    {cloze.before}
                    {showCloze ? (
                      <span className="fc-inset rounded-lg px-2 font-mono text-muted">[ ___ ]</span>
                    ) : (
                      <mark className="rounded-lg bg-[color-mix(in_srgb,var(--meaning)_18%,transparent)] px-1.5 py-0.5 font-bold text-[var(--meaning)]">{cloze.token}</mark>
                    )}
                    {cloze.after}
                  </>
                ) : (
                  word.example
                )}
                &rdquo;
              </p>
              <p className="mt-2 min-h-5 text-[15px] font-medium text-muted">{exTrans}</p>
            </div>
          </section>

          {/* Gõ thử */}
          <section data-testid="fc-spell-card" aria-label={t('Gõ thử 1 lần cho nhớ mặt chữ')} className={`${panel} justify-between gap-2 lg:col-span-3 lg:col-start-6 lg:row-start-2`} style={{ '--i': 3 } as React.CSSProperties}>
            <p className={label}>
              <Keyboard aria-hidden className="h-3.5 w-3.5" />
              {t('Gõ thử 1 lần')}
            </p>
            <p data-testid="fc-spell-hint" className="truncate font-mono text-[18px] font-semibold tracking-[0.12em] text-muted" aria-hidden>
              {spellHint(word.word)}
            </p>
            <div>
              <input
                ref={spellRef}
                data-testid="fc-spell"
                key={word.id}
                value={spell}
                onChange={(e) => onSpell(e.target.value)}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                aria-label={t('Gõ lại từ để nhớ mặt chữ')}
                placeholder={t('Gõ lại từ (G)')}
                className={`fc-inset h-11 w-full rounded-[14px] px-4 text-[15px] font-semibold outline-none transition placeholder:font-medium placeholder:text-muted focus:ring-2 focus:ring-[var(--accent)] ${spellOk ? 'text-[#30D158] ring-2 ring-[#30D158]' : ''}`}
              />
              <p role="status" className="mt-1.5 h-4 text-[12px] font-semibold text-[#30D158]">
                {spellOk ? t('Chính xác!') : ''}
              </p>
            </div>
          </section>

          {/* Cụm từ + mẹo nhớ */}
          <section data-testid="fc-collocation-card" aria-label={t('Cụm từ ghi điểm (Collocation):')} className={`${panel} justify-between gap-3 lg:col-span-4 lg:col-start-9 lg:row-start-2`} style={{ '--i': 4 } as React.CSSProperties}>
            <div>
              <p className={label}>
                <Link2 aria-hidden className="h-3.5 w-3.5" />
                {t('Cụm từ ghi điểm (Collocation):')}
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <p data-testid="fc-collocation" className="min-w-0 truncate text-[20px] font-bold tracking-[-0.01em]" title={word.collocation ?? ''}>
                  {word.collocation ?? t('Chưa có cụm từ cho từ này')}
                </p>
                {word.collocation && (
                  <button type="button" onClick={() => say(word.collocation!)} aria-label={t('Nghe cụm từ')} className="fc-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition active:scale-95">
                    <Volume2 aria-hidden className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
            <div data-testid="fc-mnemonic" className="fc-inset rounded-[18px] px-3.5 py-2.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
                <Sparkles aria-hidden className="h-3.5 w-3.5 text-accent" />
                {t('Mẹo nhớ nhanh')}
              </p>
              <p className="mt-0.5 line-clamp-2 text-[13px] font-medium leading-snug">{mnemonicText}</p>
            </div>
          </section>
        </div>

        {/* Dock đáy: điều hướng, tự đánh giá, chơi */}
        <footer data-testid="fc-bar" className="fc-glass fc-dock flex shrink-0 flex-wrap items-center justify-between gap-3 p-2 lg:h-16 lg:flex-nowrap">
          <div className="flex min-w-0 items-center gap-2">
            <button type="button" onClick={() => go(index - 1)} disabled={first} className={`${pill} fc-btn h-11 px-4 text-[13px] disabled:cursor-not-allowed disabled:opacity-40`}>
              <ArrowLeft aria-hidden className="h-4 w-4" />
              {t('Từ trước')}
            </button>
            <button
              type="button"
              data-testid="fc-next"
              onClick={() => go(index + 1)}
              disabled={last}
              className={`${pill} h-12 px-6 text-[15px] font-bold disabled:cursor-not-allowed disabled:opacity-40 ${finished ? 'fc-btn' : 'bg-[#2B5CFF] text-white shadow-[0_8px_22px_-8px_rgba(43,92,255,0.8)] hover:brightness-110'}`}
            >
              {t('Từ sau')}
              <ArrowRight aria-hidden className="h-4 w-4" />
              {!finished && <span className="text-[11px] font-medium text-white/70">(Enter)</span>}
            </button>
          </div>

          <div className="flex min-w-0 items-center gap-3">
            <span className="hidden text-[12px] font-semibold text-muted xl:inline">{t('Bạn nhớ từ này đến đâu?')}</span>
            <div role="radiogroup" aria-label={t('Tự đánh giá độ thuộc')} className="fc-seg grid grid-cols-3 gap-0.5 rounded-full p-1">
              {(
                [
                  ['hard', t('Quên / Khó'), '#FF453A', '#fff'],
                  ['meh', t('Hơi nhớ'), '#FFD60A', '#1C1400'],
                  ['sure', t('Đã thuộc lòng'), '#30D158', '#04210F'],
                ] as const
              ).map(([id, text, bg, ink]) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={rating === id}
                  data-testid={`fc-rate-${id}`}
                  onClick={() => rate(id)}
                  className={`inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[12px] font-semibold transition active:scale-95 ${rating === id ? 'shadow-sm' : 'text-ink hover:bg-[color-mix(in_srgb,var(--ink)_7%,transparent)]'}`}
                  style={rating === id ? { background: bg, color: ink } : undefined}
                >
                  {rating !== id && <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: bg }} />}
                  {text}
                </button>
              ))}
            </div>
          </div>

          <div className="flex min-w-0 items-center gap-3">
            <span className="hidden text-[11px] font-medium text-muted 2xl:inline">{t('Space: Nghe • G: Gõ thử • B: Lưu sổ tay • H: Hiện nghĩa')}</span>
            <button
              type="button"
              data-testid="fc-ready"
              data-ready={finished}
              onClick={() => onStartShooting(words)}
              className={`${pill} px-5 font-bold ${finished ? 'h-12 bg-[#30D158] text-[15px] text-[#04210F] shadow-[0_8px_22px_-8px_rgba(48,209,88,0.8)] hover:brightness-110' : 'fc-btn h-11 text-[12px] text-muted'}`}
            >
              <Crosshair aria-hidden className="h-4 w-4" />
              {finished ? t('Đã xem hết, sẵn sàng chơi!') : t('Bỏ qua, chơi luôn')}
              {finished && <span className="text-[11px] font-medium opacity-70">(Enter)</span>}
            </button>
          </div>
        </footer>
      </main>
    </div>
  );
};
