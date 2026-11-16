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
import { ArrowLeft, ArrowRight, Bookmark, Crosshair, Eye, EyeOff, Lightbulb, Sparkles, Turtle, Volume2 } from 'lucide-react';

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
const card = 'relative min-h-0 overflow-hidden rounded-[28px] bg-surface p-5 rise';
const pill = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-3.5 text-[12px] font-bold transition active:scale-95';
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
 * Học trước từ vựng (micro-learning) gói gọn trong một màn hình (100vh, không cuộn từ 1024px trở lên): thanh đầu gọn
 * kèm dải từ trong chủ đề, hàng 1 (từ chính, nghĩa + từ gia đình, gõ thử + mẹo nhớ), hàng 2 (ví dụ tương tác,
 * cụm từ + tự đánh giá), thanh điều hướng đáy. Phím: ← → đổi từ, Space nghe, G gõ thử, B lưu Sổ tay, H hiện nghĩa, Enter chơi, Esc thoát.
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
      <div className="min-h-screen bg-bg text-ink">
        <main aria-label={t('Học trước từ vựng')} className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="text-[15px] font-medium text-muted">{t('Chủ đề này chưa có từ nào.')}</p>
          <button type="button" onClick={onClose} className={`${pill} h-12 bg-surface px-6 text-[14px]`}>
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

  return (
    <div className="min-h-screen bg-bg text-ink selection:bg-accent selection:text-white lg:h-screen lg:max-h-screen lg:overflow-hidden">
      <div className="pointer-events-none sticky top-0 z-50 px-3 pt-3">
        <DynamicIsland stats={stats} epoch={0} onContinue={onClose} notice={notice} />
      </div>

      <main aria-label={t('Học trước từ vựng')} className="mx-auto -mt-12 flex min-h-screen w-full max-w-[1320px] flex-col justify-between px-6 pb-4 pt-16 lg:h-screen lg:max-h-screen lg:min-h-0">
        {/* Thanh đầu gọn: tên chủ đề + tiêu đề, dải từ trong chủ đề, Thoát */}
        <header className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-4 gap-y-2 lg:h-12 lg:flex-nowrap">
          <div className="flex min-w-0 shrink-0 items-baseline gap-3 lg:max-w-[34%]">
            <p className="widget-label truncate" title={topic.title}>
              {topic.title}
            </p>
            <h1 className="shrink-0 text-[20px] font-extrabold tracking-[-0.02em]">{t('Học trước từ vựng')}</h1>
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="hidden shrink-0 text-[11px] font-bold uppercase tracking-[0.08em] text-muted xl:inline">
              {t('Các từ trong chủ đề')} ({words.length})
            </span>
            <ul className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto overflow-y-hidden py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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
                      className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition active:scale-95 ${i === index ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-surface text-muted hover:text-ink'}`}
                    >
                      {w.word}
                      {seen.has(w.id) && <span data-testid="fc-dot" aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: r ? DOT[r] : '#30D158' }} />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
          <button type="button" onClick={onClose} aria-label={t('Đóng')} className={`${pill} h-10 shrink-0 bg-surface px-4 text-[13px] font-semibold text-ink hover:bg-soft`}>
            {t('Thoát')} <span className="text-muted">(Esc)</span>
          </button>
        </header>

        {/* Lưới bento 12 cột, hai hàng vừa khít màn hình */}
        <div className="my-3 grid min-h-0 flex-1 grid-cols-1 gap-3.5 lg:grid-cols-12 lg:grid-rows-[58fr_42fr]">
          {/* Ô 1: từ chính */}
          <section data-testid="fc-word-card" aria-label={t('Từ đang học')} className="relative flex min-h-0 flex-col justify-between overflow-hidden rounded-[28px] bg-[#2B5CFF] p-6 text-white rise lg:col-span-5" style={{ '--i': 0 } as React.CSSProperties}>
            <span aria-hidden className="blob" style={{ width: 260, height: 260, right: -80, bottom: -100 }} />
            <div className="relative flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/20 px-3 py-1 text-[12px] font-bold tabular-nums">{t('Từ {n} trên {m}', { n: index + 1, m: words.length })}</span>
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
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition active:scale-95 ${saved ? 'bg-white text-[#1B3FD1]' : 'bg-white/20 hover:bg-white/30'}`}
              >
                <Bookmark aria-hidden className={`h-5 w-5 ${saved ? 'fill-current' : ''}`} />
              </button>
            </div>

            <div className="relative">
              <div className="flex items-center justify-between gap-3">
                <h2 data-testid="fc-word" className="min-w-0 break-words text-[44px] font-extrabold leading-none tracking-[-0.05em] xl:text-[52px]">
                  {word.word}
                </h2>
                <button type="button" onClick={() => say(word.word)} aria-label={t('Nghe phát âm chuẩn')} title={`${t('Nghe phát âm chuẩn')} (Space)`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-[#1B3FD1] transition hover:bg-white/90 active:scale-95">
                  <Volume2 aria-hidden className="h-5 w-5" />
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => say(word.word, 1)} className={`${pill} bg-white/20 hover:bg-white/30`}>
                  <Volume2 aria-hidden className="h-3.5 w-3.5" />
                  1.0x
                </button>
                <button type="button" onClick={() => say(word.word, 0.75)} aria-label={t('Nghe chậm 0.75x')} className={`${pill} bg-white/20 hover:bg-white/30`}>
                  <Turtle aria-hidden className="h-3.5 w-3.5" />
                  0.75x
                </button>
                <span role="group" aria-label={t('Giọng đọc')} className="ml-auto flex rounded-full bg-white/15 p-0.5">
                  {(['en-US', 'en-GB'] as const).map((a) => (
                    <button key={a} type="button" aria-pressed={accent === a} onClick={() => { setAccent(a); soundService.speakWord(word.word, a, stats.speechRate ?? 1); }} className={`h-8 rounded-full px-3 text-[12px] font-bold transition ${accent === a ? 'bg-white text-[#1B3FD1]' : 'text-white/85 hover:text-white'}`}>
                      {a === 'en-US' ? 'US' : 'UK'}
                    </button>
                  ))}
                </span>
              </div>
            </div>

            <div className="relative">
              <div className="flex items-center gap-2.5">
                <span className="text-[16px] font-medium text-white/90">{word.ipa}</span>
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold">{word.partOfSpeech}</span>
              </div>
              <div role="progressbar" aria-label={t('Tiến độ học')} aria-valuenow={Math.round(((index + 1) / words.length) * 100)} aria-valuemin={0} aria-valuemax={100} className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/25">
                <div className="h-full rounded-full bg-white transition-all duration-300" style={{ width: `${((index + 1) / words.length) * 100}%` }} />
              </div>
            </div>
          </section>

          {/* Ô 2: nghĩa + gợi ý + từ gia đình */}
          <section data-testid="fc-meaning-card" aria-label={t('Định nghĩa / Nghĩa tiếng Việt')} className={`${card} flex flex-col justify-between lg:col-span-4`} style={{ '--i': 1 } as React.CSSProperties}>
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="widget-label">{t('Nghĩa tiếng Việt')}</p>
                <button type="button" data-testid="fc-recall" onClick={toggleRecall} aria-pressed={recall} title={`${t('Chế độ che nghĩa')} (H)`} className={`${pill} h-8 ${recall ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-soft text-muted hover:text-ink'}`}>
                  {recall ? <EyeOff aria-hidden className="h-3.5 w-3.5" /> : <Eye aria-hidden className="h-3.5 w-3.5" />}
                  {t('Che nghĩa')}
                </button>
              </div>
              <div className="group mt-2" onClick={() => recall && setRevealed((r) => !r)}>
                <p data-testid="fc-meaning" data-hidden={hidden} className={`break-words text-[26px] font-extrabold leading-tight tracking-[-0.02em] text-[var(--meaning)] transition ${hidden ? 'select-none blur-md group-hover:blur-none' : ''}`}>
                  {mean}
                </p>
                {hidden && <p className="mt-1 text-[11px] font-medium text-muted">{t('Rê chuột hoặc bấm H để hiện nghĩa')}</p>}
              </div>
            </div>
            {locale === 'vi' && word.hint && (
              <div data-testid="fc-hint" className="rounded-[18px] bg-soft p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
                  <Lightbulb aria-hidden className="h-3.5 w-3.5 text-[var(--meaning)]" />
                  {t('Gợi ý phản xạ:')}
                </p>
                <p className="mt-1 text-[14px] font-semibold leading-snug">{word.hint}</p>
              </div>
            )}
            {family.words.length > 0 && (
              <div data-testid="fc-family">
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-muted">{family.kind === 'root' ? t('Từ cùng gốc') : t('Từ liên quan (cùng chủ đề)')}</p>
                <ul className="flex flex-wrap gap-1.5">
                  {family.words.map((f) => (
                    <li key={f.id}>
                      <button type="button" data-testid="fc-family-pill" onClick={() => say(f.word)} title={meaning(f)} className={`${pill} h-8 bg-soft text-ink hover:brightness-110`}>
                        {f.word} <span className="text-muted">({POS[f.partOfSpeech]})</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Ô 3: gõ thử + mẹo nhớ */}
          <section data-testid="fc-spell-card" aria-label={t('Gõ thử 1 lần cho nhớ mặt chữ')} className={`${card} flex flex-col justify-between lg:col-span-3`} style={{ '--i': 2 } as React.CSSProperties}>
            <div>
              <p className="widget-label">{t('Gõ thử 1 lần')}</p>
              <p data-testid="fc-spell-hint" className="mt-2 font-mono text-[18px] font-bold tracking-[0.12em] text-muted" aria-hidden>
                {spellHint(word.word)}
              </p>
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
                className={`mt-2 h-11 w-full rounded-full bg-soft px-4 text-[15px] font-bold outline-none transition placeholder:font-medium placeholder:text-muted focus:ring-2 focus:ring-[var(--accent)] ${spellOk ? 'text-[#30D158] ring-2 ring-[#30D158]' : ''}`}
              />
              <p role="status" className="mt-1.5 h-4 text-[12px] font-semibold text-[#30D158]">
                {spellOk ? t('Chính xác!') : ''}
              </p>
            </div>
            <div data-testid="fc-mnemonic" className="rounded-[18px] bg-soft p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
                <Sparkles aria-hidden className="h-3.5 w-3.5 text-accent" />
                {t('Mẹo nhớ nhanh')}
              </p>
              <p className="mt-1 text-[13px] font-semibold leading-snug">{mnemonicText}</p>
            </div>
          </section>

          {/* Ô 4: ví dụ ngữ cảnh tương tác */}
          <section data-testid="fc-example-card" aria-label={t('Ví dụ ngữ cảnh')} className={`${card} flex flex-col justify-between lg:col-span-7`} style={{ '--i': 3 } as React.CSSProperties}>
            <div className="flex items-center justify-between gap-2">
              <p className="widget-label">{t('Ví dụ ngữ cảnh')}</p>
              <div className="flex items-center gap-1.5">
                <button type="button" data-testid="fc-cloze" onClick={() => setShowCloze((v) => !v)} aria-pressed={showCloze} disabled={!cloze} title={t('Điền từ vào câu')} className={`${pill} h-8 disabled:opacity-40 ${showCloze ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-soft text-muted hover:text-ink'}`}>
                  [ ___ ] {t('Điền từ')}
                </button>
                <button type="button" onClick={() => say(word.example)} aria-label={t('Nghe cả câu ví dụ')} className="flex h-8 w-8 items-center justify-center rounded-full bg-soft transition hover:brightness-110 active:scale-95">
                  <Volume2 aria-hidden className="h-4 w-4" />
                </button>
              </div>
            </div>
            <p data-testid="fc-example" className="text-[16px] font-semibold leading-relaxed">
              &ldquo;
              {cloze ? (
                <>
                  {cloze.before}
                  {showCloze ? (
                    <span className="rounded-full bg-soft px-2 font-mono text-muted">[ ___ ]</span>
                  ) : (
                    <mark className="rounded-full bg-[color-mix(in_srgb,var(--meaning)_20%,transparent)] px-2 py-0.5 font-bold text-[var(--meaning)]">{cloze.token}</mark>
                  )}
                  {cloze.after}
                </>
              ) : (
                word.example
              )}
              &rdquo;
            </p>
            <p className="min-h-5 text-[14px] font-medium text-muted">{exTrans}</p>
          </section>

          {/* Ô 5: cụm từ + tự đánh giá */}
          <section data-testid="fc-collocation-card" aria-label={t('Cụm từ ghi điểm (Collocation):')} className={`${card} flex flex-col justify-between lg:col-span-5`} style={{ '--i': 4 } as React.CSSProperties}>
            <div>
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
                <Sparkles aria-hidden className="h-3.5 w-3.5 text-accent" />
                {t('Cụm từ ghi điểm (Collocation):')}
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <p data-testid="fc-collocation" className="min-w-0 truncate text-[20px] font-extrabold tracking-[-0.01em]" title={word.collocation ?? ''}>
                  {word.collocation ?? t('Chưa có cụm từ cho từ này')}
                </p>
                {word.collocation && (
                  <button type="button" onClick={() => say(word.collocation!)} aria-label={t('Nghe cụm từ')} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-soft transition hover:brightness-110 active:scale-95">
                    <Volume2 aria-hidden className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-muted">{t('Bạn nhớ từ này đến đâu?')}</p>
              <div role="radiogroup" aria-label={t('Tự đánh giá độ thuộc')} className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['hard', t('Quên / Khó'), '#FF453A', '#fff'],
                    ['meh', t('Hơi nhớ'), '#FFD60A', '#1C1400'],
                    ['sure', t('Đã thuộc lòng'), '#30D158', '#04210F'],
                  ] as const
                ).map(([id, label, bg, ink]) => (
                  <button key={id} type="button" role="radio" aria-checked={rating === id} data-testid={`fc-rate-${id}`} onClick={() => rate(id)} className="h-11 rounded-full text-[13px] font-extrabold transition active:scale-95" style={rating === id ? { background: bg, color: ink } : { background: `color-mix(in srgb, ${bg} 18%, transparent)`, color: bg === '#FFD60A' ? 'var(--meaning)' : bg }}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* Thanh điều hướng đáy gọn */}
        <footer data-testid="fc-bar" className="flex shrink-0 flex-wrap items-center justify-between gap-3 lg:h-14 lg:flex-nowrap">
          <div className="flex min-w-0 items-center gap-2.5">
            <button type="button" onClick={() => go(index - 1)} disabled={first} className={`${pill} h-11 bg-surface px-4 text-[13px] text-ink hover:bg-soft disabled:cursor-not-allowed disabled:opacity-40`}>
              <ArrowLeft aria-hidden className="h-4 w-4" />
              {t('Từ trước')}
            </button>
            <button
              type="button"
              data-testid="fc-next"
              onClick={() => go(index + 1)}
              disabled={last}
              className={`${pill} h-14 px-8 text-[17px] font-extrabold transition disabled:cursor-not-allowed disabled:opacity-40 ${finished ? 'bg-surface text-ink hover:bg-soft' : 'bg-[#2B5CFF] text-white shadow-[0_8px_24px_-6px_rgba(43,92,255,0.7)] hover:brightness-110'}`}
            >
              {t('Từ sau')}
              <ArrowRight aria-hidden className="h-5 w-5" />
              {!finished && <span className="text-[11px] font-semibold text-white/75">(Enter)</span>}
            </button>
            <span className="hidden text-[11px] font-medium text-muted xl:inline">{t('Space: Nghe • G: Gõ thử • B: Lưu sổ tay • H: Hiện nghĩa')}</span>
          </div>
          <span className="hidden text-[13px] font-bold tabular-nums text-muted sm:inline">
            {index + 1} / {words.length}
          </span>
          <button
            type="button"
            data-testid="fc-ready"
            data-ready={finished}
            onClick={() => onStartShooting(words)}
            className={`${pill} px-5 font-extrabold transition ${finished ? 'h-14 bg-[#30D158] text-[#04210F] text-[16px] hover:brightness-110' : 'h-10 bg-transparent text-[12px] text-muted ring-1 ring-inset ring-[var(--line)] hover:text-ink'}`}
          >
            <Crosshair aria-hidden className="h-4 w-4" />
            {finished ? t('Đã xem hết, sẵn sàng chơi!') : t('Bỏ qua, chơi luôn')}
            {finished && <span className="text-[11px] font-semibold opacity-70">(Enter)</span>}
          </button>
        </footer>
      </main>
    </div>
  );
};
