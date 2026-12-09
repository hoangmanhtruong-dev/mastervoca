'use client';

import React, { useMemo, useState } from 'react';
import { useDialog } from '@/hooks/useDialog';
import { LEVEL_BANDS } from '@/data/vocabData';
import { LevelBand, Topic, VocabWord } from '@/types/vocab';
import { PlusCircle, X, FileText, CheckCircle2, AlertCircle, Sparkles, Upload } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';

/** Số từ tối đa trong một bộ từ tự nạp */
export const MAX_CUSTOM_WORDS = 500;

const POS_LIST = ['noun', 'verb', 'adjective', 'adverb', 'phrase'] as const;
type POS = (typeof POS_LIST)[number];

/** Tách một dòng CSV/TSV/dấu chấm phẩy, hỗ trợ ô đặt trong dấu ngoặc kép */
const splitLine = (line: string): string[] => {
  const delim = line.includes('\t') ? '\t' : line.includes(';') && !line.includes(',') ? ';' : ',';
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === delim && !quoted) {
      out.push(cur.trim());
      cur = '';
    } else cur += c;
  }
  out.push(cur.trim());
  return out;
};

interface CustomVocabModalProps {
  onAddCustomTopic: (newTopic: Topic) => void;
  onClose: () => void;
}

export const CustomVocabModal: React.FC<CustomVocabModalProps> = ({
  onAddCustomTopic,
  onClose,
}) => {
  const dialogRef = useDialog(onClose);
  const { t, locale } = useLocale();
  const [band, setBand] = useState<LevelBand>(LEVEL_BANDS[0]?.id ?? '0-3.0');
  const [topicName, setTopicName] = useState('');
  const [topicNameVi, setTopicNameVi] = useState('');
  const [inputText, setInputText] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const parseSummary = useMemo(() => {
    if (!inputText.trim()) return { validCount: 0, malformedLines: [] as number[], cappedCount: 0 };
    const rawLines = inputText.split(/\r?\n/);
    let seenFirstNonEmpty = false;
    let validCount = 0;
    let cappedCount = 0;
    const malformedLines: number[] = [];

    for (let idx = 0; idx < rawLines.length; idx++) {
      const line = rawLines[idx];
      if (!line.trim()) continue;
      const parts = splitLine(line);
      if (!seenFirstNonEmpty) {
        seenFirstNonEmpty = true;
        if (/^(word|từ|tu|english)$/i.test(parts[0])) continue;
      }
      if (parts.length >= 2 && parts[0] && parts[1]) {
        if (validCount < MAX_CUSTOM_WORDS) validCount++;
        else cappedCount++;
      } else {
        malformedLines.push(idx + 1);
      }
    }
    return { validCount, malformedLines, cappedCount };
  }, [inputText]);

  const sampleTemplate = `sustainable, bền vững, /səˈsteɪ.nə.bəl/, Sustainable development is vital., Phát triển bền vững là điều thiết yếu.
deliberate, có chủ đích, /dɪˈlɪb.ər.ət/, It was a deliberate decision., Đó là một quyết định có chủ đích.`;

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setStatusMsg({ type: 'error', text: t('File quá lớn (tối đa 2MB).') });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '').replace(/^﻿/, '');
      setInputText(text);
      if (!topicName.trim()) setTopicName(file.name.replace(/\.[^.]+$/, ''));
      setStatusMsg(null);
    };
    reader.onerror = () => setStatusMsg({ type: 'error', text: t('Không đọc được file.') });
    reader.readAsText(file);
  };

  const handleImport = () => {
    if (!topicName.trim()) {
      setStatusMsg({ type: 'error', text: t('Vui lòng nhập tên chủ đề (ví dụ: Marketing Vocab, Từ mới hôm nay)') });
      return;
    }

    if (!inputText.trim()) {
      setStatusMsg({ type: 'error', text: t('Vui lòng dán danh sách từ vựng cần nạp') });
      return;
    }

    // Giới hạn kích thước bộ từ (máy chủ đồng bộ chỉ nhận ~400KB mỗi bộ) và độ dài mỗi ô
    const lines = inputText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const clip = (s: string, max = 200) => s.trim().slice(0, max);
    const parsedWords: VocabWord[] = [];
    const topicId = `custom-${Date.now()}`;
    let skippedCount = 0;
    let cappedCount = 0;

    for (let i = 0; i < lines.length; i++) {
      const parts = splitLine(lines[i]);
      // bỏ dòng tiêu đề (word, meaning, ...)
      if (i === 0 && /^(word|từ|tu|english)$/i.test(parts[0])) continue;
      if (parts.length >= 2 && parts[0] && parts[1]) {
        if (parsedWords.length >= MAX_CUSTOM_WORDS) {
          cappedCount++;
          continue;
        }
        const word = clip(parts[0], 60).toLowerCase();
        const vietnamese = clip(parts[1]);
        const ipa = clip(parts[2] || `/${word}/`, 80);
        const example = clip(parts[3] || `This is a practical example sentence with ${word}.`, 300);
        const exampleVi = clip(parts[4] || `Đây là câu ví dụ thực tế chứa từ ${word}.`, 300);
        const posRaw = (parts[5] || '').toLowerCase() as POS;
        const partOfSpeech: POS = POS_LIST.includes(posRaw) ? posRaw : 'noun';

        parsedWords.push({
          id: `cw-${Date.now()}-${i}`,
          word,
          ipa,
          vietnamese,
          partOfSpeech,
          example,
          exampleVi,
          band,
          topicId,
          topicName: topicName.trim(),
          hint: vietnamese,
        });
      } else {
        skippedCount++;
      }
    }

    if (parsedWords.length === 0) {
      setStatusMsg({
        type: 'error',
        text: t('Không nhận diện được từ nào. Mỗi dòng: từ, nghĩa (tuỳ chọn: ipa, ví dụ, dịch ví dụ, loại từ).'),
      });
      return;
    }

    const newTopic: Topic = {
      id: topicId,
      band,
      title: topicName.trim(),
      titleVi: topicNameVi.trim() || topicName.trim(),
      description: `Bộ từ vựng cá nhân gồm ${parsedWords.length} từ tùy chỉnh.`,
      icon: 'Sparkles',
      words: parsedWords,
    };

    onAddCustomTopic(newTopic);
    const notes: string[] = [];
    if (skippedCount > 0) {
      notes.push(locale === 'en' ? `${skippedCount} malformed line(s) skipped` : `đã bỏ qua ${skippedCount} dòng sai định dạng`);
    }
    if (cappedCount > 0) {
      notes.push(
        locale === 'en'
          ? `capped at ${MAX_CUSTOM_WORDS} words (${cappedCount} extra omitted)`
          : `giới hạn tối đa ${MAX_CUSTOM_WORDS} từ (bỏ ${cappedCount} từ vượt quá)`
      );
    }
    const baseMsg = t('Đã nạp {n} từ vào chủ đề "{name}"!', { n: parsedWords.length, name: topicName });
    setStatusMsg({
      type: 'success',
      text: notes.length > 0 ? `${baseMsg} (${notes.join(' · ')})` : baseMsg,
    });

    setTimeout(() => {
      onClose();
    }, notes.length > 0 ? 1800 : 1200);
  };

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t('Nạp bộ từ vựng mới')} tabIndex={-1} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 outline-none">
      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col rounded-3xl border border-line bg-surface shadow-card p-6 sm:p-8">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent border border-accent/30">
              <PlusCircle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-ink">
                {t('Tự Nạp Thêm Bộ Từ Vựng Mới')}
              </h2>
              <p className="text-xs text-muted">
                {t('Nhập từ vựng cá nhân từ file CSV (xuất từ Excel) hoặc ghi chú')}
              </p>
            </div>
          </div>
          <button onClick={onClose} aria-label={t('Đóng')} className="rounded-lg p-1.5 text-muted hover:text-ink transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Message */}
        {statusMsg && (
          <div
            className={`mt-4 rounded-xl p-3 text-xs font-semibold flex items-center gap-2 ${
              statusMsg.type === 'success'
                ? 'bg-ok/10 text-ok border border-ok/25'
                : 'bg-bad/10 text-bad border border-bad/25'
            }`}
          >
            {statusMsg.type === 'success' ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
            <span>{statusMsg.text}</span>
          </div>
        )}

        {/* Form Body */}
        <div className="mt-4 flex-1 overflow-y-auto space-y-4">
          {/* Chọn Band */}
          <div>
            <label className="text-xs font-semibold text-ink block mb-1.5">
              {t('Cấp độ mục tiêu:')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {LEVEL_BANDS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBand(b.id)}
                  className={`rounded-xl border px-3 py-2 text-left transition-all ${
                    band === b.id
                      ? 'border-accent bg-accent/15 text-accent shadow-sm'
                      : 'border-line bg-surface text-muted hover:border-accent/50'
                  }`}
                >
                  <span className="block text-xs font-bold">{b.title}</span>
                  <span className="block truncate text-[11px] opacity-80">{b.subtitle}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Tên chủ đề */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-ink block mb-1">
                {t('Tên chủ đề tiếng Anh:')}
              </label>
              <input
                type="text"
                placeholder="VD: Business & Marketing"
                value={topicName}
                onChange={(e) => setTopicName(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-ink block mb-1">
                {t('Tên tiếng Việt (tùy chọn):')}
              </label>
              <input
                type="text"
                placeholder={t('VD: Kinh doanh & Tiếp thị')}
                value={topicNameVi}
                onChange={(e) => setTopicNameVi(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          {/* Dán từ vựng */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-ink">
                {t('Mỗi dòng một từ:')} <code className="text-accent">{t('từ, nghĩa, ipa, ví dụ, dịch ví dụ, loại từ')}</code>
              </label>
              <label className="mr-3 ml-auto flex cursor-pointer items-center gap-1 text-[11px] text-accent hover:underline">
                <Upload className="h-3 w-3" />
                {t('Chọn file CSV / TSV / TXT')}
                <input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" onChange={handleFile} className="sr-only" />
              </label>
              <button
                type="button"
                onClick={() => setInputText(sampleTemplate)}
                className="text-[11px] text-accent hover:underline flex items-center gap-1"
              >
                <FileText className="h-3 w-3" />
                {t('Dán mẫu thử')}
              </button>
            </div>
            <textarea
              rows={6}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="VD:&#10;resilient, kiên cường, /rɪˈzɪl.jənt/, She is resilient in adversity., Cô ấy kiên cường trước nghịch cảnh.&#10;scrutinize, xem xét kỹ lưỡng, /ˈskruː.tɪ.naɪz/"
              className="w-full rounded-xl border border-line bg-surface p-3 font-mono text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none leading-relaxed"
            />
            {(parseSummary.malformedLines.length > 0 || parseSummary.cappedCount > 0) && (
              <div
                data-testid="custom-vocab-validation"
                role="status"
                className="mt-2 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs font-medium text-amber-800 dark:text-amber-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <div className="space-y-0.5">
                  <p className="font-bold">
                    {locale === 'en'
                      ? `Ready to import ${parseSummary.validCount} valid word(s).`
                      : `Sẽ nạp ${parseSummary.validCount} từ hợp lệ.`}
                  </p>
                  {parseSummary.malformedLines.length > 0 && (
                    <p>
                      {locale === 'en'
                        ? `Skipping ${parseSummary.malformedLines.length} malformed line(s) missing word/meaning (line ${parseSummary.malformedLines.slice(0, 5).join(', ')}${parseSummary.malformedLines.length > 5 ? '…' : ''}).`
                        : `Bỏ qua ${parseSummary.malformedLines.length} dòng sai định dạng/thiếu nghĩa (dòng ${parseSummary.malformedLines.slice(0, 5).join(', ')}${parseSummary.malformedLines.length > 5 ? '…' : ''}).`}
                    </p>
                  )}
                  {parseSummary.cappedCount > 0 && (
                    <p>
                      {locale === 'en'
                        ? `Limit is ${MAX_CUSTOM_WORDS} words per pack: ${parseSummary.cappedCount} extra line(s) will not be imported.`
                        : `Giới hạn tối đa ${MAX_CUSTOM_WORDS} từ mỗi bộ: ${parseSummary.cappedCount} dòng vượt quá sẽ không được nạp.`}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="mt-5 border-t border-line pt-4 flex items-center justify-end gap-2.5">
          <button
            onClick={onClose}
            className="rounded-xl border border-line bg-soft px-4 py-2.5 text-xs font-semibold text-ink hover:bg-line transition-colors"
          >
            {t('Hủy')}
          </button>
          <button
            onClick={handleImport}
            className="flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:brightness-110 active:scale-95"
          >
            <Sparkles className="h-4 w-4" />
            <span>{t('Nạp Vào Ngay')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
