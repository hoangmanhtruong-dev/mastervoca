'use client';

import React, { useState } from 'react';
import { useDialog } from '@/hooks/useDialog';
import { UserStats } from '@/types/vocab';
import { StorageService } from '@/services/storageService';
import { Download, Upload, Copy, Check, X, RotateCcw } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';

interface DataBackupModalProps {
  onImported?: () => void;
  onStatsUpdate: (stats: UserStats) => void;
  onClose: () => void;
}

export const DataBackupModal: React.FC<DataBackupModalProps> = ({
  onImported,
  onStatsUpdate,
  onClose,
}) => {
  const dialogRef = useDialog(onClose);
  const { t } = useLocale();
  const [jsonInput, setJsonInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleCopyJSON = () => {
    const jsonStr = StorageService.exportJSON();
    navigator.clipboard
      .writeText(jsonStr)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => setStatusMsg({ type: 'error', text: t('Không thể sao chép. Hãy dùng nút Tải file .json.') }));
  };

  const handleDownloadFile = () => {
    const jsonStr = StorageService.exportJSON();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `study_voca_backup_${new Date().toLocaleDateString('sv-SE')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    if (!jsonInput.trim()) {
      setStatusMsg({ type: 'error', text: t('Vui lòng dán chuỗi JSON hợp lệ để khôi phục!') });
      return;
    }
    const success = StorageService.importJSON(jsonInput);
    if (success) {
      const updated = StorageService.getStats();
      onStatsUpdate(updated);
      onImported?.();
      setStatusMsg({ type: 'success', text: t('Khôi phục tiến độ học tập thành công!') });
      setJsonInput('');
    } else {
      setStatusMsg({ type: 'error', text: t('Chuỗi JSON không đúng định dạng. Vui lòng kiểm tra lại!') });
    }
  };

  const handleReset = () => {
    if (confirm(t('Bạn có chắc chắn muốn làm mới toàn bộ tiến trình học tập không?'))) {
      const defaultStats: UserStats = StorageService.getDefaultStats();
      StorageService.saveStats(defaultStats);
      onStatsUpdate(defaultStats);
      setStatusMsg({ type: 'success', text: t('Đã làm mới dữ liệu về mặc định!') });
    }
  };

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t('Sao lưu và khôi phục dữ liệu')} tabIndex={-1} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 outline-none backdrop-blur-sm">
      <div className="relative flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-[36px] bg-surface text-ink shadow-2xl">
        <div className="flex items-start justify-between gap-3 px-7 pb-2 pt-7">
          <div>
            <h2 className="text-[30px] font-extrabold leading-tight tracking-[-0.03em]">{t('Sao Lưu & Khôi Phục Dữ Liệu')}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label={t('Đóng')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-soft transition hover:brightness-110 active:scale-95">
            <X aria-hidden className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-7 pb-7 pt-3">
          {statusMsg && (
            <div
              className={`rounded-[22px] p-4 text-xs font-bold ${
                statusMsg.type === 'success'
                  ? 'bg-[color-mix(in_srgb,var(--ok)_16%,transparent)] text-ok'
                  : 'bg-[color-mix(in_srgb,var(--bad)_16%,transparent)] text-bad'
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          <div className="rounded-[26px] bg-soft p-5">
            <p className="widget-label">{t('Xuất dữ liệu tiến độ')}</p>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              {t('Lưu trữ chuỗi JSON để sao lưu sang máy khác hoặc bảo toàn XP, chuỗi ngày học và bộ từ tùy chỉnh.')}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleCopyJSON}
                className="flex h-11 min-h-[44px] items-center gap-2 rounded-full bg-surface px-5 text-xs font-bold text-ink shadow-sm transition hover:brightness-105 active:scale-95"
              >
                {copied ? <Check className="h-4 w-4 text-ok" /> : <Copy className="h-4 w-4" />}
                <span>{copied ? t('Đã sao chép!') : t('Sao chép JSON')}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadFile}
                className="flex h-11 min-h-[44px] items-center gap-2 rounded-full bg-surface px-5 text-xs font-bold text-ink shadow-sm transition hover:brightness-105 active:scale-95"
              >
                <Download className="h-4 w-4" />
                <span>{t('Tải file .json')}</span>
              </button>
            </div>
          </div>

          <div className="rounded-[26px] bg-soft p-5">
            <p className="widget-label">{t('Khôi phục tiến độ')}</p>
            <textarea
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              placeholder={t('Dán mã JSON sao lưu của bạn vào đây...')}
              className="mt-3 h-24 w-full rounded-[20px] bg-surface p-4 font-mono text-xs text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-[#2B5CFF]"
            />

            <button
              type="button"
              onClick={handleImport}
              className="mt-3 flex h-11 min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#2B5CFF] px-6 text-xs font-bold text-white transition hover:brightness-110 active:scale-95"
            >
              <Upload className="h-4 w-4" />
              <span>{t('Nạp Dữ Liệu')}</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[26px] bg-soft p-5">
            <span className="text-xs font-medium text-muted">{t('Xóa trắng và làm lại từ đầu')}</span>
            <button
              type="button"
              onClick={handleReset}
              className="flex h-11 min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-full bg-[color-mix(in_srgb,var(--bad)_14%,transparent)] px-5 text-xs font-bold text-bad transition hover:brightness-105 active:scale-95"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{t('Làm mới dữ liệu')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
