'use client';

import React from 'react';
import { useDialog } from '@/hooks/useDialog';
import { useLocale } from '@/i18n/LocaleProvider';
import { X } from 'lucide-react';

interface DrawerProps {
  /** Tên truy cập của hộp thoại (cũng là tiêu đề nếu không truyền `header`) */
  label: string;
  onClose: () => void;
  /** Phần đầu tuỳ chỉnh bên cạnh nút đóng */
  header?: React.ReactNode;
  /** Chân cố định ở đáy (nút hành động chính) */
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Bảng chi tiết trượt từ phải: không chiếm cột cố định. Esc hoặc bấm nền mờ để đóng; nhốt focus và trả focus khi đóng.
 * Nằm dưới đảo và các hộp thoại khác (z-45) để hộp mở khoá Pro hiện đè lên được.
 */
export const Drawer: React.FC<DrawerProps> = ({ label, onClose, header, footer, children }) => {
  const { t } = useLocale();
  const dialogRef = useDialog(onClose);

  return (
    <div className="fixed inset-0 z-[45] flex justify-end">
      <div aria-hidden onClick={onClose} className="drawer-scrim absolute inset-0 bg-black/55 backdrop-blur-[2px]" />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} className="drawer-panel relative flex h-full w-full max-w-[480px] flex-col bg-surface text-ink shadow-2xl outline-none sm:rounded-l-[36px]">
        <div className="flex items-start justify-between gap-3 px-6 pb-3 pt-6">
          <div className="min-w-0 flex-1">{header ?? <h2 className="text-[22px] font-extrabold tracking-tight">{label}</h2>}</div>
          <button type="button" onClick={onClose} aria-label={t('Đóng')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-soft text-ink transition hover:brightness-110 active:scale-95">
            <X aria-hidden className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">{children}</div>
        {footer && <div className="border-t border-line px-6 py-5">{footer}</div>}
      </div>
    </div>
  );
};
