'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type { LevelBand, Topic, UserStats, VocabWord } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { SPELL_XP } from '@/lib/learning/flashcard';
import {
  getCustomMnemonic,
  getWordEnrichmentSync,
  loadBandEnrichment,
  saveCustomMnemonic,
  type BandEnrichmentMap,
} from '@/lib/learning/vocabLoader';
import {
  buildSafeCloze,
  canAwardWordXp,
  clearStudySession,
  createInitialSession,
  evaluateAnswer,
  getCollapsibleTips,
  getSpellingHint,
  resolveAvailableTestFormat,
  saveStudySession,
  summarizeSession,
  type DiffChar,
  type StudyModeTab,
  type StudyRating,
  type StudySessionState,
  type TestFormat,
  type WordTestResult,
} from '@/lib/learning/studySession';
import { DynamicIsland } from '@/components/island/DynamicIsland';
import { SpeakingCoach } from '@/components/study/SpeakingCoach';
import { AudioPopover } from '@/components/study/AudioPopover';
import { WordListPanel } from '@/components/study/WordListPanel';
import { StudySummary } from '@/components/study/StudySummary';
import { VocabSvgArt } from '@/components/study/VocabSvgArt';
import { getActiveProfile } from '@/lib/core/profiles';
import { KIDS_IMAGES } from '@/data/kidsImages';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Eye,
  HelpCircle,
  Keyboard,
  Lightbulb,
  List,
  MoreHorizontal,
  Network,
  Pencil,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  Square,
  Turtle,
  Volume2,
  X,
} from 'lucide-react';
import './flashcard.css';

const WordWebModal = dynamic(
  () => import('@/components/study/WordWebModal').then((m) => ({ default: m.WordWebModal })),
  { ssr: false }
);
const RootTreeExplorer = dynamic(
  () => import('@/components/study/RootTreeExplorer').then((m) => ({ default: m.RootTreeExplorer })),
  { ssr: false }
);

export type StudyAgeMode = '0-6' | '7-10';

export interface FlashcardScreenProps {
  topic: Topic;
  stats: UserStats;
  onStatsUpdate: (stats: UserStats) => void;
  /** Toàn bộ từ vựng, để tìm từ cùng gốc (nếu không truyền thì chỉ dùng các từ cùng chủ đề) */
  familyPool?: VocabWord[];
  onStartShooting: (words: VocabWord[]) => void;
  onClose: () => void;
  onOpenNotebook?: () => void;
  onPractice?: (words: VocabWord[]) => void;
  /** Chế độ thích ứng độ tuổi mặc định ('0-6' hoặc '7-10'); mặc định suy từ hồ sơ hoạt động hoặc '7-10' */
  defaultAgeMode?: StudyAgeMode;
}

interface AttemptFeedback {
  status: 'correct' | 'wrong' | 'revealed';
  input: string;
  diff: DiffChar[];
  usedHint: boolean;
  xpAwarded: number;
}

const POS_SHORT: Record<VocabWord['partOfSpeech'], string> = {
  noun: 'n',
  verb: 'v',
  adjective: 'adj',
  adverb: 'adv',
  phrase: 'phr',
};

const isTyping = (el: EventTarget | null) => {
  const e = el as HTMLElement | null;
  return !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT' || e.isContentEditable);
};

const isInteractive = (el: EventTarget | null) => {
  const e = el as HTMLElement | null;
  return !!e && (isTyping(e) || e.tagName === 'BUTTON' || e.tagName === 'A');
};

/**
 * Màn Học từ vựng tập trung cột giữa:
 * - Chế độ "Khám phá từ": từ, phát âm, IPA/loại từ, nghĩa, ví dụ (+ bật/tắt bản dịch), mục "Cách dùng & mẹo nhớ" thu gọn mặc định.
 * - Chế độ "Tự kiểm tra": 4 dạng bài (Nghĩa -> Từ, Điền câu, Nghe & gõ, Flashcard tự nhớ), tuyệt đối không lộ đáp án, chấm tại chỗ, đồng bộ SRS/XP.
 * - Màn Tổng kết phiên với số liệu thật và ôn lại từ cần chú ý.
 */
export const FlashcardScreen: React.FC<FlashcardScreenProps> = (props) => (
  <FlashcardScreenInner key={props.topic.id} {...props} />
);

const FlashcardScreenInner: React.FC<FlashcardScreenProps> = ({
  topic,
  stats,
  onStatsUpdate,
  familyPool,
  onStartShooting,
  onClose,
  onOpenNotebook,
  onPractice,
  defaultAgeMode,
}) => {
  const { t, locale, meaning, exampleMeaning } = useLocale();
  const [activeWords, setActiveWords] = useState<VocabWord[]>(() => topic.words);
  const [isReviewSubset, setIsReviewSubset] = useState(false);
  const [ageMode, setAgeMode] = useState<StudyAgeMode>(
    () => defaultAgeMode ?? (getActiveProfile()?.world === 'kid' ? '0-6' : '7-10')
  );

  const initial = useMemo(
    () => createInitialSession(topic.id, topic.words, stats.completedWordIds),
    // Chỉ khởi tạo một lần khi mở chủ đề (component được key theo topic.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [topic.id]
  );

  const [session, setSessionState] = useState<StudySessionState>(() => initial.session);
  const [restoredNotice, setRestoredNotice] = useState<boolean>(() => initial.restored);
  const [showSummary, setShowSummary] = useState(false);
  const [saveError, setSaveError] = useState<boolean>(() => !saveStudySession(topic.id, initial.session).ok);

  // Giao diện phụ: panel danh sách từ, popover âm thanh, menu ..., trợ giúp bàn phím, xác nhận thoát
  const [showWordList, setShowWordList] = useState(false);
  const [showAudioPopover, setShowAudioPopover] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showHelpDialog, setShowHelpDialog] = useState(false);
  const [showLeaveDialog, setShowLeaveDialog] = useState(false);
  const [showWordWeb, setShowWordWeb] = useState(false);
  const [showRootTree, setShowRootTree] = useState(false);

  // Dữ liệu làm giàu theo band (Dual Coding, Keyword Method, Etymology)
  const [bandEnrichments, setBandEnrichments] = useState<Partial<Record<LevelBand, BandEnrichmentMap>>>({});
  const fetchedBandsRef = useRef<Set<LevelBand>>(new Set());
  const [editingMnemonic, setEditingMnemonic] = useState(false);
  const [mnemonicDraft, setMnemonicDraft] = useState('');
  const [customNoteOverrides, setCustomNoteOverrides] = useState<Record<string, string>>({});

  // Trạng thái trong thẻ Khám phá
  const [showExampleTrans, setShowExampleTrans] = useState(false);
  const [tipsExpanded, setTipsExpanded] = useState(false);
  const [previewRelated, setPreviewRelated] = useState<VocabWord | null>(null);
  const [bookmarkToast, setBookmarkToast] = useState<{ wordId: string; added: boolean } | null>(null);

  // Trạng thái trong thẻ Tự kiểm tra
  const [answerInput, setAnswerInput] = useState('');
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [attempt, setAttempt] = useState<AttemptFeedback | null>(null);
  const [hadWrongThisWord, setHadWrongThisWord] = useState(false);
  const [recallFlipped, setRecallFlipped] = useState(false);
  const [combo, setCombo] = useState(0);

  // Trạng thái âm thanh
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [audioErrorId, setAudioErrorId] = useState<string | null>(null);
  const [listenAudioFailed, setListenAudioFailed] = useState(false);

  // Thông báo trên đảo động
  const [notice, setNotice] = useState<{ id: number; title: string; detail?: string } | null>(null);
  const noticeId = useRef(0);
  const answerInputRef = useRef<HTMLInputElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const statsRef = useRef(stats);
  useEffect(() => {
    statsRef.current = stats;
  }, [stats]);

  const words = activeWords;
  const word = words[session.index];
  const isFirst = session.index === 0;
  const isLast = session.index >= words.length - 1;

  const accent: 'en-US' | 'en-GB' = stats.voiceAccent ?? 'en-US';
  const speechRate: number = stats.speechRate ?? 1;
  const autoSpeak: boolean = stats.autoSpeak !== false;

  const persistSession = useCallback(
    (next: StudySessionState) => {
      if (isReviewSubset) return;
      const res = saveStudySession(topic.id, next);
      setSaveError(!res.ok);
    },
    [topic.id, isReviewSubset]
  );

  const setSession = useCallback(
    (updater: StudySessionState | ((prev: StudySessionState) => StudySessionState)) => {
      setSessionState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (!isReviewSubset) {
          const res = saveStudySession(topic.id, next);
          setSaveError(!res.ok);
        }
        return next;
      });
    },
    [topic.id, isReviewSubset]
  );

  // Tải enrichment 1 lần theo band của từ hiện tại (fallback mượt nếu lỗi mạng / trong test)
  const currentBand = word?.band;
  useEffect(() => {
    if (!currentBand || fetchedBandsRef.current.has(currentBand)) return;
    fetchedBandsRef.current.add(currentBand);
    let cancelled = false;
    loadBandEnrichment(currentBand)
      .then((data) => {
        if (!cancelled) {
          setBandEnrichments((prev) => ({ ...prev, [currentBand]: data }));
        }
      })
      .catch(() => {
        // Bỏ qua mượt khi đang offline hoặc chạy unit test không có server tĩnh
      });
    return () => {
      cancelled = true;
    };
  }, [currentBand]);

  const currentEnrichment = useMemo(() => {
    if (!word) return undefined;
    return bandEnrichments[word.band]?.[word.id] ?? getWordEnrichmentSync(word.id);
  }, [bandEnrichments, word]);

  const savedCustomNote = useMemo(() => {
    if (!word) return '';
    if (Object.prototype.hasOwnProperty.call(customNoteOverrides, word.id)) {
      return customNoteOverrides[word.id];
    }
    return getCustomMnemonic(word.id) ?? currentEnrichment?.mnemonic?.customNote ?? '';
  }, [word, customNoteOverrides, currentEnrichment]);

  const handleOpenMnemonicEditor = () => {
    setMnemonicDraft(savedCustomNote);
    setEditingMnemonic(true);
  };

  const handleSaveCustomMnemonic = () => {
    if (!word) return;
    const trimmed = mnemonicDraft.trim();
    saveCustomMnemonic(word.id, trimmed);
    setCustomNoteOverrides((prev) => ({ ...prev, [word.id]: trimmed }));
    setEditingMnemonic(false);
  };

  // Reset trạng thái theo từng từ khi đổi vị trí hoặc chế độ
  const resetCardLocalState = useCallback(() => {
    setShowExampleTrans(false);
    setTipsExpanded(false);
    setPreviewRelated(null);
    setEditingMnemonic(false);
    setMnemonicDraft('');
    setAnswerInput('');
    setHintLevel(0);
    setAttempt(null);
    setHadWrongThisWord(false);
    setRecallFlipped(false);
    setAudioErrorId(null);
    setListenAudioFailed(false);
    setPlayingId(null);
    soundService.stopSpeaking?.();
  }, []);

  // Đóng menu ... khi bấm ra ngoài
  useEffect(() => {
    if (!showMoreMenu) return;
    const onDown = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setShowMoreMenu(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [showMoreMenu]);

  // Phát âm có trạng thái đang phát / bấm lại để dừng / báo lỗi tại chỗ
  const playSpeech = useCallback(
    (id: string, text: string, rateOverride?: number) => {
      if (playingId === id) {
        soundService.stopSpeaking?.();
        setPlayingId(null);
        return;
      }
      setAudioErrorId((cur) => (cur === id ? null : cur));
      soundService.speakWord(text, accent, rateOverride ?? speechRate, {
        onStart: () => {
          setPlayingId(id);
          if (id === 'listen') setListenAudioFailed(false);
        },
        onEnd: () => {
          setPlayingId((cur) => (cur === id ? null : cur));
        },
        onError: () => {
          setPlayingId((cur) => (cur === id ? null : cur));
          setAudioErrorId(id);
          if (id === 'listen') setListenAudioFailed(true);
        },
      });
    },
    [playingId, accent, speechRate]
  );

  // Xác định dạng bài Tự kiểm tra thực tế cho từ hiện tại
  const resolvedFormat = useMemo(() => {
    if (!word) return { format: session.testKind as TestFormat };
    return resolveAvailableTestFormat(session.testKind, word, listenAudioFailed);
  }, [session.testKind, word, listenAudioFailed]);

  const effectiveFormat = resolvedFormat.format;

  // Tự động phát âm: chỉ trong Khám phá hoặc dạng Nghe & gõ (không tự đọc ở Nghĩa->Từ / Điền câu / Flashcard để tránh lộ đáp án)
  useEffect(() => {
    if (!word || showSummary || !autoSpeak) return;
    if (session.mode === 'explore') {
      soundService.speakWord(word.word, accent, speechRate, {
        onStart: () => setPlayingId('word'),
        onEnd: () => setPlayingId((cur) => (cur === 'word' ? null : cur)),
        onError: () => {
          setPlayingId((cur) => (cur === 'word' ? null : cur));
          setAudioErrorId('word');
        },
      });
    } else if (session.mode === 'test' && effectiveFormat === 'listen') {
      soundService.speakWord(word.word, accent, speechRate, {
        onStart: () => setPlayingId('listen'),
        onEnd: () => setPlayingId((cur) => (cur === 'listen' ? null : cur)),
        onError: () => {
          setPlayingId((cur) => (cur === 'listen' ? null : cur));
          setAudioErrorId('listen');
          setListenAudioFailed(true);
        },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word?.id, session.mode, effectiveFormat, showSummary]);

  // Dừng đọc khi unmount
  useEffect(() => {
    return () => {
      soundService.stopSpeaking?.();
    };
  }, []);

  const goToIndex = useCallback(
    (target: number) => {
      if (words.length === 0) return;
      const nextIdx = Math.max(0, Math.min(words.length - 1, target));
      if (nextIdx === session.index && !showSummary) return;
      resetCardLocalState();
      setShowSummary(false);
      setSession((prev) => {
        const nextWord = words[nextIdx];
        const seenIds = nextWord && !prev.seenIds.includes(nextWord.id)
          ? [...prev.seenIds, nextWord.id]
          : prev.seenIds;
        return { ...prev, index: nextIdx, seenIds };
      });
    },
    [words, session.index, showSummary, resetCardLocalState, setSession]
  );

  const switchMode = useCallback(
    (nextMode: StudyModeTab) => {
      if (session.mode === nextMode && !showSummary) return;
      resetCardLocalState();
      setShowSummary(false);
      setSession((prev) => ({ ...prev, mode: nextMode }));
    },
    [session.mode, showSummary, resetCardLocalState, setSession]
  );

  const switchTestFormat = useCallback(
    (nextKind: TestFormat) => {
      resetCardLocalState();
      setSession((prev) => ({ ...prev, testKind: nextKind }));
    },
    [resetCardLocalState, setSession]
  );

  const isSaved = word ? stats.mistypedWordIds.includes(word.id) : false;

  const toggleBookmark = useCallback(() => {
    if (!word) return;
    const currentlySaved = statsRef.current.mistypedWordIds.includes(word.id);
    const nextStats = currentlySaved
      ? StorageService.removeMistypedWord(word.id)
      : StorageService.addMistypedWord(word.id);
    onStatsUpdate(nextStats);
    setBookmarkToast({ wordId: word.id, added: !currentlySaved });
  }, [word, onStatsUpdate]);

  const undoBookmark = useCallback(() => {
    if (!bookmarkToast) return;
    const nextStats = bookmarkToast.added
      ? StorageService.removeMistypedWord(bookmarkToast.wordId)
      : StorageService.addMistypedWord(bookmarkToast.wordId);
    onStatsUpdate(nextStats);
    setBookmarkToast(null);
  }, [bookmarkToast, onStatsUpdate]);

  // Tự ẩn toast Sổ tay sau 4 giây
  useEffect(() => {
    if (!bookmarkToast) return;
    const timer = setTimeout(() => setBookmarkToast(null), 4000);
    return () => clearTimeout(timer);
  }, [bookmarkToast]);

  const handleCheckAnswer = useCallback(() => {
    if (!word || !answerInput.trim()) return;
    const evalRes = evaluateAnswer(answerInput, word.word);
    const usedHint = hintLevel > 0;

    if (evalRes.correct) {
      const prevResult = session.results[word.id];
      const isFirstTry =
        !usedHint &&
        !hadWrongThisWord &&
        prevResult !== 'wrong' &&
        prevResult !== 'revealed';

      let xpAwarded = 0;
      const canAward = canAwardWordXp(session, word.id);

      if (isFirstTry) {
        const nextCombo = combo + 1;
        setCombo(nextCombo);
        soundService.playHitSound?.(nextCombo);
        if (canAward) {
          const prevXp = StorageService.getStats().xp;
          const nextStats = StorageService.recordWordSuccess(word.id, nextCombo);
          xpAwarded = Math.max(0, nextStats.xp - prevXp);
          onStatsUpdate(nextStats);
          if (xpAwarded > 0) {
            noticeId.current += 1;
            setNotice({
              id: noticeId.current,
              title: t('+{n} XP', { n: xpAwarded }),
              detail: t('Đúng lần đầu: "{w}"', { w: word.word }),
            });
          }
        }
      } else {
        soundService.playHitSound?.(0);
        if (canAward) {
          const res = StorageService.awardSpellXp(word.id, SPELL_XP);
          xpAwarded = res.awarded;
          if (res.awarded > 0) {
            onStatsUpdate(res.stats);
            noticeId.current += 1;
            setNotice({
              id: noticeId.current,
              title: t('+{n} XP', { n: res.awarded }),
              detail: t('Hoàn thành "{w}"', { w: word.word }),
            });
          }
        }
      }

      setAttempt({
        status: 'correct',
        input: answerInput,
        diff: evalRes.diff,
        usedHint,
        xpAwarded,
      });

      setSession((prev) => {
        const nextOutcome: WordTestResult =
          prev.results[word.id] === 'first-try'
            ? 'first-try'
            : isFirstTry
            ? 'first-try'
            : 'with-hint';
        const nextResults: Record<string, WordTestResult> = {
          ...prev.results,
          [word.id]: nextOutcome,
        };
        const nextAwardedIds =
          canAward && !prev.xpAwardedIds.includes(word.id)
            ? [...prev.xpAwardedIds, word.id]
            : prev.xpAwardedIds;
        return {
          ...prev,
          results: nextResults,
          xpAwardedIds: nextAwardedIds,
          xpEarned: prev.xpEarned + xpAwarded,
        };
      });
    } else {
      setHadWrongThisWord(true);
      setCombo(0);
      soundService.playErrorSound?.();
      const nextStats = StorageService.recordWordError(word.id);
      onStatsUpdate(nextStats);

      setAttempt({
        status: 'wrong',
        input: answerInput,
        diff: evalRes.diff,
        usedHint,
        xpAwarded: 0,
      });

      setSession((prev) => ({
        ...prev,
        results: {
          ...prev.results,
          [word.id]: prev.results[word.id] === 'first-try' ? 'first-try' : 'wrong',
        },
      }));
    }
  }, [word, answerInput, hintLevel, session, hadWrongThisWord, combo, onStatsUpdate, t, setSession]);

  const handleRevealAnswer = useCallback(() => {
    if (!word) return;
    setCombo(0);
    setAttempt({
      status: 'revealed',
      input: answerInput,
      diff: [],
      usedHint: hintLevel > 0,
      xpAwarded: 0,
    });
    setSession((prev) => ({
      ...prev,
      results: {
        ...prev.results,
        [word.id]: prev.results[word.id] === 'first-try' ? 'first-try' : 'revealed',
      },
    }));
  }, [word, answerInput, hintLevel, setSession]);

  const handleRetryWord = useCallback(() => {
    setAttempt(null);
    setAnswerInput('');
    setTimeout(() => answerInputRef.current?.focus(), 0);
  }, []);

  const handleRateWord = useCallback(
    (rating: StudyRating) => {
      if (!word) return;
      setSession((prev) => ({
        ...prev,
        ratings: { ...prev.ratings, [word.id]: rating },
      }));
      if (rating === 'hard' && !statsRef.current.mistypedWordIds.includes(word.id)) {
        onStatsUpdate(StorageService.addMistypedWord(word.id));
      }
    },
    [word, onStatsUpdate, setSession]
  );

  const hasUnsavedWork =
    (!showSummary && session.mode === 'test' && answerInput.trim().length > 0 && !attempt) ||
    saveError;

  const requestClose = useCallback(() => {
    if (hasUnsavedWork) {
      setShowLeaveDialog(true);
    } else {
      onClose();
    }
  }, [hasUnsavedWork, onClose]);

  const handlePracticeAction = useCallback(() => {
    if (onPractice) onPractice(topic.words);
    else onStartShooting(topic.words);
  }, [onPractice, onStartShooting, topic.words]);

  const handleReviewMissed = useCallback(
    (missed: VocabWord[]) => {
      if (missed.length === 0) return;
      resetCardLocalState();
      setActiveWords(missed);
      setIsReviewSubset(true);
      setShowSummary(false);
      setSession({
        topicId: topic.id,
        index: 0,
        mode: 'test',
        testKind: session.testKind,
        seenIds: [missed[0].id],
        results: {},
        ratings: {},
        xpAwardedIds: session.xpAwardedIds,
        xpEarned: session.xpEarned,
        updatedAt: Date.now(),
      });
    },
    [resetCardLocalState, topic.id, session.testKind, session.xpAwardedIds, session.xpEarned, setSession]
  );

  const handleRestartFromScratch = useCallback(() => {
    resetCardLocalState();
    clearStudySession(topic.id);
    setActiveWords(topic.words);
    setIsReviewSubset(false);
    setShowSummary(false);
    setSession({
      topicId: topic.id,
      index: 0,
      mode: 'explore',
      testKind: 'meaning',
      seenIds: topic.words[0] ? [topic.words[0].id] : [],
      results: {},
      ratings: {},
      xpAwardedIds: session.xpAwardedIds,
      xpEarned: session.xpEarned,
      updatedAt: Date.now(),
    });
  }, [resetCardLocalState, topic.id, topic.words, session.xpAwardedIds, session.xpEarned, setSession]);

  // Phím tắt toàn màn hình (tuyệt đối chặn khi đang gõ trong ô nhập)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;

      if (e.key === 'Escape') {
        if (isTyping(e.target)) {
          e.preventDefault();
          (e.target as HTMLElement).blur();
          return;
        }
        if (showWordWeb) {
          e.preventDefault();
          setShowWordWeb(false);
          return;
        }
        if (showRootTree) {
          e.preventDefault();
          setShowRootTree(false);
          return;
        }
        if (showHelpDialog) {
          e.preventDefault();
          setShowHelpDialog(false);
          return;
        }
        if (showLeaveDialog) {
          e.preventDefault();
          setShowLeaveDialog(false);
          return;
        }
        if (showMoreMenu) {
          e.preventDefault();
          setShowMoreMenu(false);
          return;
        }
        if (previewRelated) {
          e.preventDefault();
          setPreviewRelated(null);
          return;
        }
        if (showWordList) {
          e.preventDefault();
          setShowWordList(false);
          return;
        }
        if (showAudioPopover) {
          e.preventDefault();
          setShowAudioPopover(false);
          return;
        }
        e.preventDefault();
        requestClose();
        return;
      }

      // Chặn toàn bộ phím tắt đơn chữ & điều hướng khi đang nhập liệu hoặc đang mở dialog
      if (isTyping(e.target) || showHelpDialog || showLeaveDialog || showWordList || showAudioPopover || showWordWeb || showRootTree) {
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        setShowHelpDialog((v) => !v);
        return;
      }

      if (showSummary) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (!isLast) goToIndex(session.index + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (!isFirst) goToIndex(session.index - 1);
      } else if (e.key === 'Enter' && !isInteractive(e.target)) {
        e.preventDefault();
        if (isLast) setShowSummary(true);
        else goToIndex(session.index + 1);
      } else if (e.key === ' ' && !isInteractive(e.target) && word) {
        // Chỉ cho Space đọc từ khi đang ở Khám phá hoặc dạng Nghe & gõ (không lộ đáp án ở các dạng Tự kiểm tra khác)
        if (session.mode === 'explore') {
          e.preventDefault();
          playSpeech('word', word.word);
        } else if (session.mode === 'test' && effectiveFormat === 'listen') {
          e.preventDefault();
          playSpeech('listen', word.word);
        }
      } else if (e.key.toLowerCase() === 'b' && session.mode === 'explore') {
        e.preventDefault();
        toggleBookmark();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showHelpDialog,
    showLeaveDialog,
    showMoreMenu,
    showWordList,
    showAudioPopover,
    showWordWeb,
    showRootTree,
    showSummary,
    previewRelated,
    requestClose,
    isFirst,
    isLast,
    goToIndex,
    session.index,
    session.mode,
    word,
    effectiveFormat,
    playSpeech,
    toggleBookmark,
  ]);

  const tips = useMemo(
    () => (word ? getCollapsibleTips(word, familyPool ?? topic.words, topic.words) : null),
    [word, familyPool, topic.words]
  );

  const safeCloze = useMemo(
    () => (word ? buildSafeCloze(word.word, word.example) : null),
    [word]
  );

  const summaryData = useMemo(() => summarizeSession(words, session), [words, session]);
  const seenSet = useMemo(() => new Set(session.seenIds), [session.seenIds]);
  const completedSet = useMemo(() => new Set(stats.completedWordIds), [stats.completedWordIds]);

  // Thanh tiến độ duy nhất: không tự cộng 10% khi mới mở từ đầu tiên
  const progressPct = useMemo(() => {
    if (words.length === 0) return 0;
    if (showSummary) return 100;
    if (session.mode === 'test') {
      return Math.round((summaryData.answeredCount / words.length) * 100);
    }
    const viewedBeyondStart = Math.max(0, summaryData.viewedCount - 1);
    return Math.round((viewedBeyondStart / words.length) * 100);
  }, [words.length, showSummary, session.mode, summaryData.answeredCount, summaryData.viewedCount]);

  if (!word) {
    return (
      <div className={`fc-stage flex h-dvh flex-col overflow-hidden text-ink ${stats.reduceMotion ? 'fc-reduce-motion' : ''}`}>
        <main
          aria-label={t('Học trước từ vựng')}
          className="mx-auto flex flex-1 max-w-md flex-col items-center justify-center gap-4 px-6 text-center"
        >
          <p className="text-[15px] font-medium text-muted">{t('Chủ đề này chưa có từ nào.')}</p>
          <button
            type="button"
            onClick={onClose}
            className="fc-glass inline-flex h-11 items-center justify-center rounded-full px-6 text-[14px] font-semibold"
          >
            {t('Quay lại')}
          </button>
        </main>
      </div>
    );
  }

  const mean = meaning(word);
  const exTrans = exampleMeaning(word);
  const vi = locale === 'vi';
  const currentRating = session.ratings[word.id];

  const renderMnemonicText = () => {
    if (!tips?.mnemonic) return null;
    const mn = tips.mnemonic;
    if (mn.kind === 'compound') {
      return `${mn.a}${vi ? ` (${mn.aVi})` : ''} + ${mn.b}${vi ? ` (${mn.bVi})` : ''} = ${mean}`;
    }
    if (mn.kind === 'suffix') {
      return `${mn.stem} + -${mn.part}${vi ? ` (${mn.vi})` : ''}`;
    }
    return `${mn.part}-${vi ? ` (${mn.vi})` : ''} + ${mn.rest}`;
  };

  return (
    <div
      className={`fc-stage flex h-dvh flex-col overflow-hidden text-ink selection:bg-accent selection:text-white ${
        stats.reduceMotion ? 'fc-reduce-motion' : ''
      }`}
    >
      {/* Đảo động: tuyệt đối không bật revealSpeech khi đang Tự kiểm tra để tránh lộ đáp án */}
      <div className="island-slot-wrap pointer-events-none fixed inset-x-0 top-0 z-50 px-3 pt-2.5">
        <DynamicIsland
          stats={stats}
          epoch={0}
          onContinue={requestClose}
          notice={notice}
          revealSpeech={session.mode === 'explore'}
        />
      </div>

      <main
        aria-label={t('Học trước từ vựng')}
        className="mx-auto flex h-full min-h-0 w-full max-w-[840px] flex-1 flex-col overflow-hidden px-4 pb-3 pt-12 sm:px-6"
      >
        {/* Header phiên học gọn (shrink-0) */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 pb-2">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              type="button"
              data-testid="study-back"
              onClick={requestClose}
              aria-label={t('Quay lại')}
              className="fc-glass inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold text-ink transition hover:brightness-105 active:scale-95"
            >
              <ArrowLeft aria-hidden className="h-4 w-4" />
              <span className="hidden sm:inline">{t('Quay lại')}</span>
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-bold leading-tight text-ink sm:text-[16px]" title={topic.title}>
                {topic.title}
              </h1>
              {topic.titleVi && topic.titleVi !== topic.title && (
                <p className="truncate text-[12px] font-medium text-muted" title={topic.titleVi}>
                  {topic.titleVi}
                </p>
              )}
            </div>
          </div>

          <div className="relative flex shrink-0 flex-wrap items-center gap-1.5">
            {/* Inline 1-tap Smart Age-Adaptive segmented toggle */}
            <div
              data-testid="study-age-toggle"
              role="group"
              aria-label="0–6t / 7–10t"
              className="fc-seg inline-grid grid-cols-2 gap-0.5 rounded-full p-0.5 ring-1 ring-line/70"
            >
              <button
                type="button"
                aria-pressed={ageMode === '0-6'}
                onClick={() => setAgeMode('0-6')}
                className={`h-8 rounded-full px-2.5 text-[11px] font-extrabold transition ${
                  ageMode === '0-6'
                    ? 'bg-amber-400 text-amber-950 shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                🧸 0–6t
              </button>
              <button
                type="button"
                aria-pressed={ageMode === '7-10'}
                onClick={() => setAgeMode('7-10')}
                className={`h-8 rounded-full px-2.5 text-[11px] font-extrabold transition ${
                  ageMode === '7-10'
                    ? 'bg-[#2B5CFF] text-white shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                🚀 7–10t
              </button>
            </div>

            <span
              data-testid="study-counter"
              className="rounded-full bg-soft px-3 py-1.5 text-[12px] font-bold tabular-nums text-ink"
            >
              {t('Từ {n}/{m}', { n: session.index + 1, m: words.length })}
            </span>

            <button
              type="button"
              data-testid="study-wordlist-btn"
              onClick={() => setShowWordList(true)}
              aria-label={t('Danh sách từ')}
              title={t('Danh sách từ')}
              className="fc-glass inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold text-ink transition hover:brightness-105 active:scale-95"
            >
              <List aria-hidden className="h-4 w-4" />
              <span className="hidden md:inline">{t('Danh sách từ')}</span>
            </button>

            <div className="relative">
              <button
                type="button"
                data-testid="study-audio-btn"
                onClick={() => setShowAudioPopover((v) => !v)}
                aria-expanded={showAudioPopover}
                aria-label={t('Tùy chọn âm thanh')}
                title={t('Tùy chọn âm thanh')}
                className="fc-glass flex h-10 w-10 items-center justify-center rounded-full text-ink transition hover:brightness-105 active:scale-95"
              >
                <SlidersHorizontal aria-hidden className="h-4 w-4" />
              </button>
              {showAudioPopover && (
                <AudioPopover
                  stats={stats}
                  onStatsUpdate={onStatsUpdate}
                  sampleText={session.mode === 'explore' ? word.word : 'hello'}
                  onClose={() => setShowAudioPopover(false)}
                />
              )}
            </div>

            <div ref={moreMenuRef} className="relative">
              <button
                type="button"
                data-testid="study-more-btn"
                onClick={() => setShowMoreMenu((v) => !v)}
                aria-expanded={showMoreMenu}
                aria-label={t('Thêm tùy chọn')}
                title={t('Thêm tùy chọn')}
                className="fc-glass flex h-10 w-10 items-center justify-center rounded-full text-ink transition hover:brightness-105 active:scale-95"
              >
                <MoreHorizontal aria-hidden className="h-4 w-4" />
              </button>
              {showMoreMenu && (
                <div
                  role="menu"
                  className="fc-glass absolute right-0 top-full z-40 mt-2 w-56 rounded-[18px] p-1.5 shadow-2xl"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowMoreMenu(false);
                      setShowHelpDialog(true);
                    }}
                    className="flex w-full items-center justify-between rounded-[12px] px-3 py-2.5 text-left text-[13px] font-semibold text-ink transition hover:bg-soft"
                  >
                    <span className="flex items-center gap-2">
                      <Keyboard aria-hidden className="h-4 w-4 text-muted" />
                      {t('Trợ giúp bàn phím')}
                    </span>
                    <kbd className="rounded bg-soft px-1.5 py-0.5 text-[11px] font-bold text-muted">?</kbd>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowMoreMenu(false);
                      handlePracticeAction();
                    }}
                    className="flex w-full items-center gap-2 rounded-[12px] px-3 py-2.5 text-left text-[13px] font-semibold text-ink transition hover:bg-soft"
                  >
                    <Crosshair aria-hidden className="h-4 w-4 text-muted" />
                    {t('Luyện phản xạ')}
                  </button>
                  {onOpenNotebook && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowMoreMenu(false);
                        onOpenNotebook();
                      }}
                      className="flex w-full items-center gap-2 rounded-[12px] px-3 py-2.5 text-left text-[13px] font-semibold text-ink transition hover:bg-soft"
                    >
                      <Bookmark aria-hidden className="h-4 w-4 text-muted" />
                      {t('Mở Sổ tay từ khó')}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Thanh tiến độ mỏng duy nhất cho toàn phiên (shrink-0) */}
        <div
          role="progressbar"
          aria-label={t('Tiến độ phiên học')}
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 w-full shrink-0 overflow-hidden rounded-full bg-soft"
        >
          <div
            className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Chuyển 2 chế độ: Khám phá từ | Tự kiểm tra (shrink-0) */}
        {!showSummary && (
          <div className="mt-2.5 flex shrink-0 flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label={t('Chế độ học')}
              className="fc-seg inline-grid grid-cols-2 gap-1 rounded-full p-0.5"
            >
              <button
                type="button"
                role="tab"
                data-testid="study-mode-explore"
                aria-selected={session.mode === 'explore'}
                onClick={() => switchMode('explore')}
                className={`h-8 rounded-full px-4 text-[12.5px] font-bold transition ${
                  session.mode === 'explore'
                    ? 'bg-[var(--accent)] text-white shadow-2xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {t('Khám phá từ')}
              </button>
              <button
                type="button"
                role="tab"
                data-testid="study-mode-test"
                aria-selected={session.mode === 'test'}
                onClick={() => switchMode('test')}
                className={`h-8 rounded-full px-4 text-[12.5px] font-bold transition ${
                  session.mode === 'test'
                    ? 'bg-[var(--accent)] text-white shadow-2xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {t('Tự kiểm tra')}
              </button>
            </div>

            {isReviewSubset && (
              <span className="rounded-full bg-[var(--accent)]/15 px-3 py-1 text-[12px] font-bold text-[var(--accent)]">
                {t('Đang ôn {n} từ cần chú ý', { n: words.length })}
              </span>
            )}
          </div>
        )}

        {/* Thông báo 1 lần khi khôi phục phiên cũ */}
        {restoredNotice && !showSummary && (
          <div
            data-testid="study-restored-notice"
            role="status"
            className="mt-2 flex shrink-0 items-center justify-between gap-2 rounded-xl border border-[var(--accent)]/25 bg-[var(--accent)]/10 px-3.5 py-1.5 text-[12px] font-semibold text-ink"
          >
            <span>{t('Đã tiếp tục từ vị trí bạn dừng')}</span>
            <button
              type="button"
              onClick={() => setRestoredNotice(false)}
              aria-label={t('Đóng thông báo')}
              className="rounded-full p-1 text-muted hover:text-ink"
            >
              <X aria-hidden className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Banner lỗi lưu tiến độ */}
        {saveError && (
          <div
            data-testid="study-save-error"
            role="alert"
            className="mt-2 flex shrink-0 items-center justify-between gap-3 rounded-xl border border-bad/30 bg-bad/10 px-3.5 py-2 text-[13px] font-semibold text-bad"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle aria-hidden className="h-4 w-4 shrink-0" />
              {t('Chưa lưu được tiến độ')}
            </span>
            <button
              type="button"
              onClick={() => persistSession(session)}
              className="rounded-full bg-bad px-3 py-1 text-[12px] font-bold text-white transition hover:brightness-110"
            >
              {t('Thử lại')}
            </button>
          </div>
        )}

        {/* Toast lưu Sổ tay kèm Hoàn tác */}
        {bookmarkToast && !showSummary && (
          <div
            data-testid="study-bookmark-toast"
            role="status"
            className="mt-2 flex shrink-0 items-center justify-between gap-3 rounded-xl bg-soft px-3.5 py-1.5 text-[12px] font-semibold text-ink"
          >
            <span>
              {bookmarkToast.added ? t('Đã lưu vào Sổ tay từ khó') : t('Đã bỏ khỏi Sổ tay từ khó')}
            </span>
            <button
              type="button"
              onClick={undoBookmark}
              className="font-bold text-[var(--accent)] hover:underline"
            >
              {t('Hoàn tác')}
            </button>
          </div>
        )}

        {/* Nội dung chính: Tổng kết / Khám phá từ / Tự kiểm tra (cuộn bên trong 100dvh) */}
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
          {showSummary ? (
            <StudySummary
              topicTitle={topic.title}
              topicTitleVi={topic.titleVi}
              summary={summaryData}
              onReviewMissed={handleReviewMissed}
              onStartSelfTest={() => {
                setShowSummary(false);
                goToIndex(0);
                switchMode('test');
              }}
              onPractice={handlePracticeAction}
              onBackToRoadmap={onClose}
              onRestart={handleRestartFromScratch}
            />
          ) : session.mode === 'explore' ? (
            ageMode === '0-6' ? (
              /* ==================== CHẾ ĐỘ KHÁM PHÁ TỪ (0–6t PLAYFUL BENTO 3D) ==================== */
              <article
                key={`explore-kid-${word.id}`}
                data-testid="study-explore-card"
                className="fc-bento-card fc-hero-kid fc-mode-enter overflow-hidden rounded-[32px] p-6 sm:p-8"
              >
                <div className="flex flex-col items-center text-center">
                  {/* Giant Illustration / SVG Art */}
                  <VocabSvgArt
                    testId="fc-visual-cue"
                    emoji={currentEnrichment?.visualCue?.emoji ?? '✨'}
                    imageUrl={KIDS_IMAGES[word.word.toLowerCase()] ?? currentEnrichment?.visualCue?.imageUrl}
                    alt={word.word}
                    palette={currentEnrichment?.visualCue?.palette ?? 'amber'}
                    topicId={word.topicId}
                    topicName={word.topicName}
                    size="xl"
                    className="border-4 border-white/80 shadow-xl dark:border-white/15"
                  />

                  {/* Huge Word & Meaning */}
                  <h2
                    data-testid="fc-word"
                    className="mt-5 break-words text-[44px] font-black leading-[1.05] tracking-[-0.03em] text-ink sm:text-[56px]"
                  >
                    {word.word}
                  </h2>
                  <p
                    data-testid="fc-meaning"
                    className="mt-2 break-words text-[24px] font-extrabold leading-snug text-[#2B5CFF] dark:text-[#60A5FA] sm:text-[30px]"
                  >
                    {mean}
                  </p>

                  {/* Oversized 3D Audio Bar */}
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      data-testid="study-word-speak"
                      onClick={() => playSpeech('word', word.word)}
                      aria-label={playingId === 'word' ? t('Dừng phát âm') : t('Nghe phát âm của từ')}
                      title={t('Nghe phát âm của từ')}
                      className={`fc-bento-3d-btn inline-flex h-16 items-center justify-center gap-3 rounded-[24px] border-2 px-7 text-[18px] font-black shadow-lg ${
                        playingId === 'word'
                          ? 'border-amber-500 border-b-amber-700 bg-amber-400 text-amber-950 ring-4 ring-amber-400/30'
                          : 'border-[#1d4ed8] border-b-[#1e3a8a] bg-[#2B5CFF] text-white hover:brightness-110'
                      }`}
                    >
                      {playingId === 'word' ? (
                        <Square aria-hidden className="h-5 w-5 fill-current" />
                      ) : (
                        <Volume2 aria-hidden className="h-6 w-6" />
                      )}
                      <span>{playingId === 'word' ? t('Dừng') : t('Nghe từ')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => playSpeech('word-slow', word.word, 0.7)}
                      aria-label="Nghe chậm 0.7x"
                      className={`fc-bento-3d-btn inline-flex h-16 items-center justify-center gap-2 rounded-[24px] border-2 px-6 text-[16px] font-extrabold ${
                        playingId === 'word-slow'
                          ? 'border-emerald-500 border-b-emerald-700 bg-emerald-400 text-emerald-950'
                          : 'border-amber-300 border-b-amber-500 bg-amber-100 text-amber-950 hover:brightness-105 dark:border-amber-400/40 dark:border-b-amber-600/60 dark:bg-amber-500/20 dark:text-amber-200'
                      }`}
                    >
                      <span aria-hidden>🐢</span>
                      <span>Nghe chậm</span>
                    </button>
                    <SpeakingCoach key={word.id} word={word.word} onSlowSpeak={() => playSpeech('word-slow', word.word, 0.7)} />
                  </div>

                  {audioErrorId === 'word' && (
                    <p role="alert" data-testid="audio-error-word" className="mt-3 text-[13px] font-bold text-bad">
                      {t('Chưa phát được âm thanh · Thử lại')}
                    </p>
                  )}

                  {/* Visual Story Cue (gentle, kid-friendly) */}
                  {currentEnrichment?.mnemonic?.visualStory && (
                    <div className="fc-bento-tile mt-6 w-full max-w-lg rounded-[24px] px-5 py-4 text-[16px] font-bold leading-relaxed text-ink">
                      {currentEnrichment.mnemonic.visualStory}
                    </div>
                  )}
                </div>
              </article>
            ) : (
              /* ==================== CHẾ ĐỘ KHÁM PHÁ TỪ (7–10t PLAYFUL BENTO 3D) ==================== */
              <article
                key={`explore-${word.id}`}
                data-testid="study-explore-card"
                className="fc-bento-card fc-mode-enter overflow-hidden rounded-[30px]"
              >
                {/* Vùng tiêu điểm trên cùng (Playful Bento 3D Hero) */}
                <div className="fc-hero-strip px-6 py-6 sm:px-8">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-3">
                        <h2
                          data-testid="fc-word"
                          className="min-w-0 break-words text-[34px] font-extrabold leading-[1.08] tracking-[-0.03em] sm:text-[44px]"
                        >
                          {word.word}
                        </h2>
                        <button
                          type="button"
                          data-testid="study-word-speak"
                          onClick={() => playSpeech('word', word.word)}
                          aria-label={playingId === 'word' ? t('Dừng phát âm') : t('Nghe phát âm của từ')}
                          title={t('Nghe phát âm của từ')}
                          className={`fc-bento-3d-btn flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-white/80 border-b-blue-900/35 shadow-md ${
                            playingId === 'word'
                              ? 'bg-amber-300 text-amber-950 ring-4 ring-white/30'
                              : 'bg-white text-[#1B3FD1] hover:scale-105'
                          }`}
                        >
                          {playingId === 'word' ? (
                            <Square aria-hidden className="h-4 w-4 fill-current" />
                          ) : (
                            <Volume2 aria-hidden className="h-5 w-5" />
                          )}
                        </button>
                      </div>

                      <div className="mt-2.5">
                        <SpeakingCoach key={word.id} compact word={word.word} onSlowSpeak={() => playSpeech('word-slow', word.word, 0.7)} />
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[15px] font-medium text-white/95">
                        <span className="font-mono text-[14px]">{word.ipa}</span>
                        <span aria-hidden className="opacity-60">·</span>
                        <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[12px] font-bold">
                          {word.partOfSpeech}
                        </span>
                        {currentEnrichment?.etymology && (
                          <span
                            data-testid="fc-etymology-badge"
                            className="inline-flex items-center gap-1 rounded-full bg-white/22 px-2.5 py-0.5 text-[12px] font-bold text-white ring-1 ring-white/25"
                          >
                            <Sprout aria-hidden className="h-3 w-3" />
                            {t('Gốc: {root} ({meaning})', {
                              root: currentEnrichment.etymology.root,
                              meaning: currentEnrichment.etymology.rootMeaning,
                            })}
                          </span>
                        )}
                      </div>

                      {audioErrorId === 'word' && (
                        <p role="alert" data-testid="audio-error-word" className="mt-2 text-[12px] font-semibold text-amber-200">
                          {t('Chưa phát được âm thanh · Thử lại')}
                        </p>
                      )}
                    </div>

                    {/* Dual Coding visualCue (size="md") + Tactile 3D Trigger Pills */}
                    <div className="flex shrink-0 flex-row items-center justify-between gap-3 sm:flex-col sm:items-end">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          data-testid="fc-word-web-btn"
                          onClick={() => setShowWordWeb(true)}
                          aria-label={t('Mạng lưới từ')}
                          title={t('Mạng lưới từ')}
                          className="fc-hero-btn fc-bento-3d-btn inline-flex h-10 items-center gap-1.5 rounded-2xl px-3 text-[12px] font-extrabold"
                        >
                          <Network aria-hidden className="h-4 w-4" />
                          <span className="hidden sm:inline">{t('Mạng lưới từ')}</span>
                        </button>
                        <button
                          type="button"
                          data-testid="fc-root-tree-btn"
                          onClick={() => setShowRootTree(true)}
                          aria-label="Cây gốc từ"
                          title="Cây gốc từ"
                          className="fc-hero-btn fc-bento-3d-btn inline-flex h-10 items-center gap-1.5 rounded-2xl px-3 text-[12px] font-extrabold"
                        >
                          <Sprout aria-hidden className="h-4 w-4" />
                          <span className="hidden md:inline">Gốc từ</span>
                        </button>
                        <button
                          type="button"
                          data-testid="fc-save"
                          onClick={toggleBookmark}
                          aria-pressed={isSaved}
                          aria-label={isSaved ? t('Đã lưu vào Sổ tay') : t('Lưu vào Sổ tay')}
                          className={`fc-bento-3d-btn inline-flex h-10 shrink-0 items-center gap-1.5 rounded-2xl px-3.5 text-[12px] font-extrabold ${
                            isSaved
                              ? 'border-2 border-white border-b-blue-900/35 bg-white text-[#1B3FD1] shadow-sm'
                              : 'fc-hero-btn'
                          }`}
                        >
                          <Bookmark aria-hidden className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
                          <span>{isSaved ? t('Đã lưu') : t('Lưu')}</span>
                        </button>
                      </div>

                      {currentEnrichment?.visualCue && (
                        <VocabSvgArt
                          testId="fc-visual-cue"
                          emoji={currentEnrichment.visualCue.emoji}
                          imageUrl={KIDS_IMAGES[word.word.toLowerCase()] ?? currentEnrichment.visualCue.imageUrl}
                          alt={word.word}
                          palette={currentEnrichment.visualCue.palette}
                          topicId={word.topicId}
                          topicName={word.topicName}
                          size="md"
                          className="ring-2 ring-white/35 shadow-md"
                        />
                      )}
                    </div>
                  </div>

                  {/* Nghĩa tiếng Việt ngay trong cùng vùng nhìn */}
                  <p
                    data-testid="fc-meaning"
                    className="mt-4 break-words text-[22px] font-extrabold leading-snug text-white sm:text-[26px]"
                  >
                    {mean}
                  </p>
                </div>

                {/* Vùng đọc Bento 3D tương phản cao bên dưới */}
                <div className="space-y-4 px-6 py-6 sm:px-8">
                  {/* Bilingual Example Bento Card */}
                  <section aria-label={t('Ví dụ ngữ cảnh')} className="fc-bento-tile rounded-[22px] p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
                          {t('Ví dụ')}
                        </p>
                        <p data-testid="fc-example" className="mt-1.5 text-[17px] font-semibold leading-relaxed sm:text-[19px]">
                          &ldquo;
                          {safeCloze
                            ? safeCloze.parts.map((part, i) =>
                                part.type === 'blank' ? (
                                  <mark
                                    key={i}
                                    className="rounded-md bg-[#2B5CFF]/15 px-1.5 py-0.5 font-bold text-[#2B5CFF] dark:bg-[#5AA2FF]/20 dark:text-[#5AA2FF]"
                                  >
                                    {part.value}
                                  </mark>
                                ) : (
                                  <React.Fragment key={i}>{part.value}</React.Fragment>
                                )
                              )
                            : word.example}
                          &rdquo;
                        </p>
                      </div>
                      <button
                        type="button"
                        data-testid="study-example-speak"
                        onClick={() => playSpeech('example', word.example)}
                        aria-label={playingId === 'example' ? t('Dừng câu ví dụ') : t('Nghe câu ví dụ')}
                        title={t('Nghe câu ví dụ')}
                        className={`fc-bento-3d-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border-2 ${
                          playingId === 'example'
                            ? 'border-[#1d4ed8] border-b-[#1e3a8a] bg-[#2B5CFF] text-white'
                            : 'border-line bg-soft text-ink hover:border-[#2B5CFF]/40'
                        }`}
                      >
                        {playingId === 'example' ? (
                          <Square aria-hidden className="h-3.5 w-3.5 fill-current" />
                        ) : (
                          <Volume2 aria-hidden className="h-4 w-4" />
                        )}
                      </button>
                    </div>

                    {audioErrorId === 'example' && (
                      <p role="alert" data-testid="audio-error-example" className="mt-2 text-[12px] font-medium text-bad">
                        {t('Chưa phát được âm thanh · Thử lại')}
                      </p>
                    )}

                    {exTrans && (
                      <div className="mt-3">
                        <button
                          type="button"
                          data-testid="study-toggle-trans"
                          aria-expanded={showExampleTrans}
                          onClick={() => setShowExampleTrans((v) => !v)}
                          className="text-[12px] font-bold text-[#2B5CFF] hover:underline dark:text-[#5AA2FF]"
                        >
                          {showExampleTrans ? t('Ẩn bản dịch') : t('Xem bản dịch')}
                        </button>
                        {showExampleTrans && (
                          <p data-testid="study-example-trans" className="mt-1.5 text-[14px] font-medium text-muted">
                            {exTrans}
                          </p>
                        )}
                      </div>
                    )}
                  </section>

                  {/* Ngăn Keyword Method Bento Card */}
                  <section
                    aria-label={t('Mẹo nhớ nhanh')}
                    data-testid="fc-keyword-mnemonic"
                    className="fc-bento-tile rounded-[22px] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[12px] font-extrabold uppercase tracking-wider text-ink">
                        <Sparkles aria-hidden className="h-3.5 w-3.5 text-[#2B5CFF]" />
                        {t('Mẹo nhớ nhanh')}
                      </span>
                      {!editingMnemonic && (
                        <button
                          type="button"
                          data-testid="fc-custom-mnemonic-btn"
                          onClick={handleOpenMnemonicEditor}
                          className="fc-bento-3d-btn inline-flex items-center gap-1 rounded-full border-2 border-line bg-surface px-3 py-1 text-[12px] font-bold text-[#2B5CFF] transition hover:brightness-105"
                        >
                          <Pencil aria-hidden className="h-3 w-3" />
                          {savedCustomNote ? t('Sửa mẹo của mình') : t('Tự viết mẹo của mình')}
                        </button>
                      )}
                    </div>

                    {currentEnrichment?.mnemonic && (
                      <div className="mt-2.5 space-y-1.5 text-[13px]">
                        {currentEnrichment.mnemonic.soundBridge && (
                          <p className="font-semibold text-ink">
                            <span className="text-muted">{t('Cầu âm thanh:')} </span>
                            {currentEnrichment.mnemonic.soundBridge}
                          </p>
                        )}
                        {currentEnrichment.mnemonic.visualStory && (
                          <p className="font-medium text-muted">
                            {currentEnrichment.mnemonic.visualStory}
                          </p>
                        )}
                      </div>
                    )}

                    {savedCustomNote && !editingMnemonic && (
                      <p
                        data-testid="fc-custom-mnemonic-text"
                        className="mt-2 rounded-[14px] bg-surface px-3 py-2 text-[13px] font-semibold text-ink ring-1 ring-line/70"
                      >
                        <span className="text-muted">{t('Mẹo của bạn:')} </span>
                        {savedCustomNote}
                      </p>
                    )}

                    {editingMnemonic && (
                      <div className="mt-2.5 space-y-2">
                        <textarea
                          rows={2}
                          data-testid="fc-custom-mnemonic-input"
                          value={mnemonicDraft}
                          onChange={(e) => setMnemonicDraft(e.target.value)}
                          placeholder={t('Viết câu chuyện hoặc âm thanh gợi nhớ của riêng bạn…')}
                          className="w-full rounded-[14px] bg-surface px-3 py-2 text-[13px] font-medium text-ink ring-1 ring-line outline-none focus:ring-2 focus:ring-[#2B5CFF]"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingMnemonic(false)}
                            className="rounded-full bg-soft px-3.5 py-1.5 text-[12px] font-bold text-muted hover:text-ink"
                          >
                            {t('Hủy')}
                          </button>
                          <button
                            type="button"
                            data-testid="fc-custom-mnemonic-save"
                            onClick={handleSaveCustomMnemonic}
                            className="rounded-full bg-[#2B5CFF] px-4 py-1.5 text-[12px] font-bold text-white transition hover:brightness-110"
                          >
                            {t('Lưu mẹo')}
                          </button>
                        </div>
                      </div>
                    )}
                  </section>

                  {/* Mục mở rộng "Cách dùng & mẹo nhớ" (mặc định thu gọn, chỉ hiện khi có dữ liệu thật) */}
                  {tips?.hasAny && (
                    <section className="fc-bento-tile overflow-hidden rounded-[22px]">
                      <button
                        type="button"
                        data-testid="study-tips-toggle"
                        aria-expanded={tipsExpanded}
                        onClick={() => setTipsExpanded((v) => !v)}
                        className="flex w-full items-center justify-between gap-2 px-4 py-3.5 text-left text-[14px] font-extrabold text-ink transition hover:bg-soft/60"
                      >
                        <span>{t('Cách dùng & mẹo nhớ')}</span>
                        {tipsExpanded ? (
                          <ChevronUp aria-hidden className="h-4 w-4 text-muted" />
                        ) : (
                          <ChevronDown aria-hidden className="h-4 w-4 text-muted" />
                        )}
                      </button>

                      {tipsExpanded && (
                        <div data-testid="study-tips-body" className="space-y-4 border-t border-line px-4 py-4">
                          {/* Cụm từ thường gặp */}
                          {tips.collocation && (
                            <div>
                              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                                {t('Cụm từ thường gặp')}
                              </p>
                              <div className="mt-1.5 flex items-center justify-between gap-2">
                                <span data-testid="fc-collocation" className="text-[16px] font-bold">
                                  {tips.collocation}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => playSpeech('collocation', tips.collocation!)}
                                  aria-label={t('Nghe cụm từ')}
                                  className="fc-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                                >
                                  {playingId === 'collocation' ? (
                                    <Square aria-hidden className="h-3 w-3 fill-current" />
                                  ) : (
                                    <Volume2 aria-hidden className="h-4 w-4" />
                                  )}
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Mẹo nhớ (chỉ compound / prefix / suffix) */}
                          {tips.mnemonic && (
                            <div data-testid="fc-mnemonic">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                                {t('Mẹo nhớ')}
                              </p>
                              <p className="mt-1 text-[14px] font-medium text-ink">
                                {renderMnemonicText()}
                              </p>
                            </div>
                          )}

                          {/* Từ liên quan (bấm mở popover xem nhanh, không rời từ hiện tại) */}
                          {tips.related.words.length > 0 && (
                            <div className="relative">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                                {tips.related.kind === 'root' ? t('Từ cùng gốc') : t('Từ liên quan')}
                              </p>
                              <ul className="mt-2 flex flex-wrap gap-1.5">
                                {tips.related.words.map((rel) => (
                                  <li key={rel.id}>
                                    <button
                                      type="button"
                                      data-testid="study-related-pill"
                                      aria-expanded={previewRelated?.id === rel.id}
                                      onClick={() =>
                                        setPreviewRelated((cur) => (cur?.id === rel.id ? null : rel))
                                      }
                                      className={`fc-btn inline-flex h-8 items-center gap-1 rounded-full px-3 text-[12px] font-semibold transition ${
                                        previewRelated?.id === rel.id ? 'ring-2 ring-[#2B5CFF]' : ''
                                      }`}
                                    >
                                      {rel.word}
                                      <span className="text-muted">({POS_SHORT[rel.partOfSpeech]})</span>
                                    </button>
                                  </li>
                                ))}
                              </ul>

                              {previewRelated && (
                                <div
                                  data-testid="study-related-popover"
                                  role="region"
                                  aria-label={previewRelated.word}
                                  className="mt-2.5 flex items-center justify-between gap-3 rounded-[16px] border border-line bg-surface p-3 shadow-lg"
                                >
                                  <div className="min-w-0">
                                    <p className="text-[14px] font-bold text-ink">
                                      {previewRelated.word}{' '}
                                      <span className="text-[12px] font-medium text-muted">
                                        {previewRelated.ipa}
                                      </span>
                                    </p>
                                    <p className="mt-0.5 text-[13px] text-muted">{meaning(previewRelated)}</p>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => playSpeech('related', previewRelated.word)}
                                      aria-label={t('Nghe phát âm')}
                                      className="fc-btn flex h-8 w-8 items-center justify-center rounded-full"
                                    >
                                      <Volume2 aria-hidden className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setPreviewRelated(null)}
                                      aria-label={t('Đóng')}
                                      className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-soft hover:text-ink"
                                    >
                                      <X aria-hidden className="h-4 w-4" />
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </section>
                  )}
                </div>
              </article>
            )
          ) : (
            /* ==================== CHẾ ĐỘ TỰ KIỂM TRA (ZERO ANSWER LEAKAGE · PLAYFUL BENTO 3D) ==================== */
            <article
              key={`test-${word.id}-${effectiveFormat}`}
              data-testid="study-test-card"
              className="fc-bento-card fc-mode-enter overflow-hidden rounded-[30px] p-6 sm:p-8"
            >
              {/* Thanh chọn nhanh 4 dạng bài */}
              <div
                role="group"
                aria-label={t('Dạng bài tự kiểm tra')}
                className="flex flex-wrap items-center gap-1.5 border-b border-line pb-4"
              >
                {(
                  [
                    ['meaning', t('Nghĩa → Từ')],
                    ['cloze', t('Điền câu')],
                    ['listen', t('Nghe & gõ')],
                    ['recall', t('Flashcard tự nhớ')],
                  ] as const
                ).map(([fmt, label]) => {
                  const active = session.testKind === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      data-testid={`test-format-${fmt}`}
                      aria-pressed={active}
                      onClick={() => switchTestFormat(fmt)}
                      className={`h-8 rounded-full px-3.5 text-[12px] font-bold transition ${
                        active
                          ? 'bg-[#2B5CFF] text-white shadow-sm'
                          : 'fc-btn text-muted hover:text-ink'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Thông báo tự chuyển dạng hợp lệ nếu thiếu dữ liệu Cloze hoặc lỗi phát âm */}
              {resolvedFormat.fallbackReason && (
                <p
                  data-testid="test-fallback-note"
                  role="status"
                  className="mt-3 rounded-[12px] bg-soft px-3 py-2 text-[12px] font-medium text-muted"
                >
                  {resolvedFormat.fallbackReason === 'no-cloze'
                    ? t('Từ này chưa có câu điền phù hợp — đã tạm chuyển sang Nghĩa → Từ.')
                    : t('Không phát được âm thanh — đã tạm chuyển sang Nghĩa → Từ.')}
                </p>
              )}

              {/* Vùng đề bài (không lộ đáp án) */}
              <div className="mt-5">
                {effectiveFormat === 'meaning' && (
                  <div>
                    <p className="text-[12px] font-semibold uppercase tracking-wider text-muted">
                      {t('Gõ từ tiếng Anh ứng với nghĩa sau')}
                    </p>
                    <p
                      data-testid="test-prompt-meaning"
                      className="mt-2 text-[24px] font-extrabold leading-snug text-ink sm:text-[28px]"
                    >
                      {mean}
                    </p>
                    <span className="mt-2 inline-block rounded-full bg-soft px-2.5 py-0.5 text-[12px] font-semibold text-muted">
                      {word.partOfSpeech}
                    </span>
                  </div>
                )}

                {effectiveFormat === 'cloze' && safeCloze && (
                  <div>
                    <p className="text-[12px] font-semibold uppercase tracking-wider text-muted">
                      {t('Điền từ còn thiếu vào chỗ trống')}
                    </p>
                    <p
                      data-testid="test-prompt-cloze"
                      className="mt-2 text-[20px] font-bold leading-relaxed text-ink sm:text-[23px]"
                    >
                      &ldquo;{safeCloze.maskedSentence}&rdquo;
                    </p>
                    <p className="mt-2 text-[14px] font-medium text-muted">
                      {t('Nghĩa gợi ý: {m}', { m: mean })}
                    </p>
                  </div>
                )}

                {effectiveFormat === 'listen' && (
                  <div>
                    <p className="text-[12px] font-semibold uppercase tracking-wider text-muted">
                      {t('Nghe phát âm và gõ lại từ tiếng Anh')}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        data-testid="test-listen-play"
                        onClick={() => playSpeech('listen', word.word)}
                        className="inline-flex h-12 items-center gap-2 rounded-full bg-[#2B5CFF] px-5 text-[14px] font-bold text-white shadow-md transition hover:brightness-110 active:scale-95"
                      >
                        {playingId === 'listen' ? (
                          <Square aria-hidden className="h-4 w-4 fill-current" />
                        ) : (
                          <Volume2 aria-hidden className="h-5 w-5" />
                        )}
                        {playingId === 'listen' ? t('Dừng') : t('Nghe từ')}
                      </button>
                      <button
                        type="button"
                        onClick={() => playSpeech('listen', word.word, 0.75)}
                        className="fc-btn inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold"
                      >
                        <Turtle aria-hidden className="h-4 w-4" />
                        0.75x
                      </button>
                    </div>
                    {audioErrorId === 'listen' && (
                      <p role="alert" className="mt-2 text-[12px] font-medium text-bad">
                        {t('Chưa phát được âm thanh · Thử lại')}
                      </p>
                    )}
                  </div>
                )}

                {effectiveFormat === 'recall' && (
                  <div className="fc-flip-scene">
                    <div className={`fc-flip-card ${recallFlipped ? 'is-flipped' : ''}`}>
                      {/* Mặt trước: Nghĩa & nút lật (tuyệt đối không lộ đáp án) */}
                      {!recallFlipped ? (
                        <div className="fc-flip-face fc-bento-tile rounded-[24px] p-6">
                          <p className="text-[12px] font-bold uppercase tracking-wider text-muted">
                            {t('Tự nhớ lại từ tiếng Anh rồi lật kiểm tra')}
                          </p>
                          <p className="mt-2 text-[26px] font-extrabold leading-snug text-ink sm:text-[30px]">
                            {mean}
                          </p>
                          <span className="mt-2.5 inline-block rounded-full bg-soft px-3 py-1 text-[12px] font-bold text-muted">
                            {word.partOfSpeech}
                          </span>

                          <div className="mt-6">
                            <button
                              type="button"
                              data-testid="test-recall-flip"
                              onClick={() => setRecallFlipped(true)}
                              className="fc-bento-3d-btn inline-flex h-12 items-center gap-2 rounded-2xl border-2 border-[#1d4ed8] border-b-[#1e3a8a] bg-[#2B5CFF] px-6 text-[14px] font-extrabold text-white shadow-md hover:brightness-110"
                            >
                              <Eye aria-hidden className="h-4 w-4" />
                              {t('Lật xem đáp án')}
                            </button>
                          </div>
                        </div>
                      ) : (
                        /* Mặt sau: Chỉ mount sau khi lật để đảm bảo 0% rò rỉ đáp án */
                        <div
                          data-testid="test-recall-back"
                          className="fc-flip-face fc-flip-back fc-bento-tile rounded-[24px] p-6"
                        >
                          <p className="text-[12px] font-bold uppercase tracking-wider text-muted">
                            {mean} · {word.partOfSpeech}
                          </p>
                          <div className="mt-3 flex items-center justify-between gap-3">
                            <div>
                              <p className="text-[28px] font-black text-ink sm:text-[32px]">{word.word}</p>
                              <p className="mt-0.5 font-mono text-[14px] text-muted">{word.ipa}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => playSpeech('word', word.word)}
                              aria-label={t('Nghe phát âm của từ')}
                              className="fc-bento-3d-btn flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-line bg-soft text-ink hover:border-[#2B5CFF]/50"
                            >
                              <Volume2 aria-hidden className="h-5 w-5" />
                            </button>
                          </div>
                          <p className="mt-3 text-[15px] font-medium text-muted">&ldquo;{word.example}&rdquo;</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Ô nhập văn bản 1 dòng cho 3 dạng gõ */}
              {effectiveFormat !== 'recall' && (
                <div className="mt-6">
                  {/* Gợi ý theo yêu cầu */}
                  {hintLevel > 0 && !attempt && (
                    <p
                      data-testid="study-hint-display"
                      className="mb-2.5 flex items-center gap-2 rounded-[12px] bg-soft px-3.5 py-2 font-mono text-[14px] font-semibold text-ink"
                    >
                      <Lightbulb aria-hidden className="h-4 w-4 shrink-0 text-sun-ink" />
                      <span>{getSpellingHint(word.word, hintLevel === 2 ? 2 : 1)}</span>
                    </p>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!attempt && answerInput.trim()) {
                        handleCheckAnswer();
                      }
                    }}
                    className="flex flex-col gap-2.5 sm:flex-row"
                  >
                    <input
                      ref={answerInputRef}
                      type="text"
                      data-testid="study-answer-input"
                      value={answerInput}
                      onChange={(e) => setAnswerInput(e.target.value)}
                      disabled={Boolean(attempt)}
                      autoComplete="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      aria-label={t('Nhập từ tiếng Anh')}
                      placeholder={t('Nhập từ tiếng Anh...')}
                      className="fc-inset h-12 min-w-0 flex-1 rounded-[16px] px-4 text-[16px] font-semibold text-ink outline-none transition placeholder:font-medium placeholder:text-muted focus:ring-2 focus:ring-[#2B5CFF] disabled:opacity-70"
                    />
                    <button
                      type="submit"
                      data-testid="study-check-btn"
                      disabled={Boolean(attempt) || !answerInput.trim()}
                      className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-[16px] bg-[#2B5CFF] px-6 text-[14px] font-bold text-white shadow-sm transition hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Check aria-hidden className="h-4 w-4" />
                      {t('Kiểm tra')}
                    </button>
                  </form>

                  {/* Nút Gợi ý & Xem đáp án (chỉ hiện trước khi chấm) */}
                  {!attempt && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-testid="study-hint-btn"
                        disabled={hintLevel >= 2}
                        onClick={() => setHintLevel((lvl) => (lvl === 0 ? 1 : 2))}
                        className="fc-btn inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold disabled:opacity-40"
                      >
                        <Lightbulb aria-hidden className="h-3.5 w-3.5" />
                        {hintLevel === 0 ? t('Gợi ý') : t('Thêm gợi ý')}
                      </button>
                      <button
                        type="button"
                        data-testid="study-reveal-btn"
                        onClick={handleRevealAnswer}
                        className="fc-btn inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold text-muted hover:text-ink"
                      >
                        <Eye aria-hidden className="h-3.5 w-3.5" />
                        {t('Xem đáp án')}
                      </button>
                    </div>
                  )}

                  {/* Phản hồi ngay dưới ô nhập */}
                  {attempt && (
                    <div
                      data-testid="study-feedback"
                      role="status"
                      className={`mt-4 rounded-[18px] border p-4 ${
                        attempt.status === 'correct'
                          ? 'border-ok/35 bg-ok/10'
                          : attempt.status === 'wrong'
                          ? 'border-bad/35 bg-bad/10'
                          : 'border-line bg-soft'
                      }`}
                    >
                      {attempt.status === 'correct' && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[15px] font-extrabold text-ok">
                              {t('Đúng rồi · {w}', { w: word.word })}
                            </span>
                            {attempt.usedHint && (
                              <span className="rounded-full bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-muted">
                                {t('Đã dùng gợi ý')}
                              </span>
                            )}
                            {attempt.xpAwarded > 0 && (
                              <span className="rounded-full bg-[#2B5CFF]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#2B5CFF]">
                                +{attempt.xpAwarded} XP
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => playSpeech('word', word.word)}
                            aria-label={t('Nghe phát âm của từ')}
                            className="fc-btn flex h-9 w-9 items-center justify-center rounded-full"
                          >
                            <Volume2 aria-hidden className="h-4 w-4" />
                          </button>
                        </div>
                      )}

                      {attempt.status === 'wrong' && (
                        <div className="space-y-2">
                          <p className="text-[14px] font-semibold text-ink">
                            <span className="text-muted">{t('Bạn nhập:')} </span>
                            <span data-testid="diff-input" className="font-mono">
                              {attempt.diff
                                .filter((d) => d.kind !== 'missing')
                                .map((d, idx) => (
                                  <span
                                    key={idx}
                                    className={
                                      d.kind === 'extra'
                                        ? 'rounded bg-bad/25 px-0.5 font-bold text-bad line-through'
                                        : ''
                                    }
                                  >
                                    {d.char}
                                  </span>
                                ))}
                            </span>
                          </p>
                          <p className="text-[15px] font-bold text-ink">
                            <span className="text-muted">{t('Đáp án:')} </span>
                            <span data-testid="diff-expected" className="font-mono">
                              {attempt.diff
                                .filter((d) => d.kind !== 'extra')
                                .map((d, idx) => (
                                  <span
                                    key={idx}
                                    className={
                                      d.kind === 'missing'
                                        ? 'rounded bg-ok/25 px-0.5 font-extrabold text-ok underline'
                                        : ''
                                    }
                                  >
                                    {d.char}
                                  </span>
                                ))}
                            </span>
                          </p>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              data-testid="study-retry-btn"
                              onClick={handleRetryWord}
                              className="fc-btn inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-bold"
                            >
                              <RotateCcw aria-hidden className="h-3.5 w-3.5" />
                              {t('Thử lại')}
                            </button>
                            <button
                              type="button"
                              onClick={() => playSpeech('word', word.word)}
                              aria-label={t('Nghe phát âm của từ')}
                              className="fc-btn inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold"
                            >
                              <Volume2 aria-hidden className="h-3.5 w-3.5" />
                              {t('Nghe từ')}
                            </button>
                          </div>
                        </div>
                      )}

                      {attempt.status === 'revealed' && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[15px] font-extrabold text-ink">
                              {t('Đáp án: {w}', { w: word.word })}
                            </span>
                            <span className="rounded-full bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-muted">
                              {t('Đã xem đáp án')}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => playSpeech('word', word.word)}
                            aria-label={t('Nghe phát âm của từ')}
                            className="fc-btn flex h-9 w-9 items-center justify-center rounded-full"
                          >
                            <Volume2 aria-hidden className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Thanh tự đánh giá: CHỈ hiện sau khi đã kiểm tra hoặc lật xem đáp án (Chunky 3D SRS Buttons) */}
              {((effectiveFormat !== 'recall' && attempt !== null) ||
                (effectiveFormat === 'recall' && recallFlipped)) && (
                <div
                  data-testid="study-rating-bar"
                  className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"
                >
                  <span className="text-[12px] font-bold text-muted">
                    {t('Mức độ ghi nhớ từ này:')}
                  </span>
                  <div
                    role="radiogroup"
                    aria-label={t('Tự đánh giá độ thuộc')}
                    className="inline-grid grid-cols-3 gap-2"
                  >
                    {(
                      [
                        ['hard', t('Khó'), 'border-rose-500 border-b-rose-700 bg-rose-500 text-white', 'border-line border-b-line bg-surface text-ink hover:border-rose-400'],
                        ['review', t('Cần ôn'), 'border-amber-400 border-b-amber-600 bg-amber-400 text-amber-950', 'border-line border-b-line bg-surface text-ink hover:border-amber-400'],
                        ['known', t('Đã nhớ'), 'border-emerald-500 border-b-emerald-700 bg-emerald-500 text-white', 'border-line border-b-line bg-surface text-ink hover:border-emerald-400'],
                      ] as const
                    ).map(([id, text, activeCls, idleCls]) => (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={currentRating === id}
                        data-testid={`study-rate-${id}`}
                        onClick={() => handleRateWord(id)}
                        className={`h-9 rounded-xl border px-3.5 text-[12.5px] font-extrabold transition active:scale-[0.98] ${
                          currentRating === id ? `${activeCls} shadow-2xs` : idleCls
                        }`}
                      >
                        {text}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </article>
          )}
        </div>

        {/* Thanh điều hướng đáy ghim cố định trong 100dvh (shrink-0) */}
        {!showSummary && (
          <footer
            data-testid="study-footer"
            className="mt-3 flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-t border-line/70 pt-2.5"
          >
            <button
              type="button"
              data-testid="study-prev"
              onClick={() => goToIndex(session.index - 1)}
              disabled={isFirst}
              className="fc-glass inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-4 text-[13px] font-semibold text-ink transition hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowLeft aria-hidden className="h-4 w-4" />
              {t('Từ trước')}
            </button>

            <button
              type="button"
              data-testid="study-switch-mode"
              onClick={() => switchMode(session.mode === 'explore' ? 'test' : 'explore')}
              className="fc-btn inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-4 text-[13px] font-semibold transition active:scale-[0.98]"
            >
              {session.mode === 'explore' ? t('Tự kiểm tra') : t('Về Khám phá')}
            </button>

            <button
              type="button"
              data-testid="study-next"
              onClick={() => {
                if (isLast) setShowSummary(true);
                else goToIndex(session.index + 1);
              }}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-[13.5px] font-bold text-white shadow-xs transition hover:brightness-105 active:scale-[0.98]"
            >
              <span>{isLast ? t('Xem tổng kết') : t('Từ tiếp theo')}</span>
              <ArrowRight aria-hidden className="h-4 w-4" />
              <kbd className="hidden rounded bg-white/20 px-1.5 py-0.5 text-[11px] font-semibold lg:inline">
                Enter
              </kbd>
            </button>
          </footer>
        )}
      </main>

      {/* Modal Mạng lưới từ (Word Web) */}
      {showWordWeb && (
        <WordWebModal
          word={word}
          allWords={familyPool ?? topic.words}
          onClose={() => setShowWordWeb(false)}
        />
      )}

      {/* Modal Cây gốc từ (Root Tree Explorer) */}
      {showRootTree && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            aria-hidden
            onClick={() => setShowRootTree(false)}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Cây gốc từ"
            data-testid="study-root-tree-dialog"
            className="relative z-10 max-h-[88vh] w-full max-w-4xl overflow-y-auto rounded-[30px]"
          >
            <button
              type="button"
              onClick={() => setShowRootTree(false)}
              aria-label={t('Đóng')}
              className="fc-bento-3d-btn absolute top-4 right-4 z-20 flex h-9 w-9 items-center justify-center rounded-full border-2 border-line bg-surface text-muted hover:text-ink"
            >
              <X aria-hidden className="h-4 w-4" />
            </button>
            <RootTreeExplorer
              allWords={familyPool ?? topic.words}
              stats={stats}
            />
          </div>
        </div>
      )}

      {/* Panel trượt Danh sách từ */}
      {showWordList && (
        <WordListPanel
          words={words}
          currentIndex={session.index}
          mode={session.mode}
          seenIds={seenSet}
          completedWordIds={completedSet}
          results={session.results}
          ratings={session.ratings}
          onSelect={(idx) => goToIndex(idx)}
          onClose={() => setShowWordList(false)}
        />
      )}

      {/* Hộp thoại Trợ giúp bàn phím */}
      {showHelpDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            aria-hidden
            onClick={() => setShowHelpDialog(false)}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('Trợ giúp bàn phím')}
            data-testid="study-help-dialog"
            className="fc-glass relative z-10 w-full max-w-md rounded-[24px] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-line">
              <h2 className="flex items-center gap-2 text-[17px] font-extrabold">
                <HelpCircle aria-hidden className="h-5 w-5 text-[#2B5CFF]" />
                {t('Trợ giúp bàn phím')}
              </h2>
              <button
                type="button"
                onClick={() => setShowHelpDialog(false)}
                aria-label={t('Đóng')}
                className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-soft hover:text-ink"
              >
                <X aria-hidden className="h-4 w-4" />
              </button>
            </div>
            <ul className="mt-4 space-y-2.5 text-[13px]">
              {(
                [
                  ['← / →', t('Chuyển từ trước / từ tiếp theo')],
                  ['Space', t('Nghe phát âm (ở Khám phá & Nghe & gõ)')],
                  ['Enter', t('Kiểm tra đáp án hoặc sang từ tiếp theo')],
                  ['B', t('Lưu / bỏ lưu Sổ tay từ khó (ở Khám phá)')],
                  ['?', t('Mở / đóng bảng trợ giúp bàn phím')],
                  ['Esc', t('Rời ô nhập, đóng hộp thoại hoặc quay lại')],
                ] as const
              ).map(([k, desc]) => (
                <li key={k} className="flex items-center justify-between gap-3">
                  <span className="text-muted">{desc}</span>
                  <kbd className="shrink-0 rounded-lg bg-soft px-2 py-1 font-mono text-[12px] font-bold text-ink">
                    {k}
                  </kbd>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Hộp thoại xác nhận rời màn khi có câu nhập dở hoặc lỗi lưu */}
      {showLeaveDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            aria-hidden
            onClick={() => setShowLeaveDialog(false)}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('Xác nhận rời màn học')}
            data-testid="study-leave-dialog"
            className="fc-glass relative z-10 w-full max-w-sm rounded-[24px] p-6 shadow-2xl"
          >
            <h2 className="text-[17px] font-extrabold text-ink">{t('Rời màn học?')}</h2>
            <p className="mt-2 text-[14px] text-muted">
              {saveError
                ? t('Tiến độ phiên học hiện chưa lưu được vào bộ nhớ máy. Nếu thoát ngay, dữ liệu chưa lưu có thể bị mất.')
                : t('Bạn đang nhập dở câu trả lời chưa kiểm tra. Nếu rời đi ngay, nội dung đang nhập sẽ bị mất.')}
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLeaveDialog(false)}
                className="fc-btn h-10 rounded-full px-4 text-[13px] font-semibold"
              >
                {t('Ở lại')}
              </button>
              <button
                type="button"
                data-testid="study-confirm-leave"
                onClick={() => {
                  setShowLeaveDialog(false);
                  onClose();
                }}
                className="h-10 rounded-full bg-bad px-4 text-[13px] font-bold text-white transition hover:brightness-110"
              >
                {t('Vẫn rời khỏi')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
