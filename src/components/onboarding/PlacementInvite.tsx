'use client';

import React, { useEffect, useState } from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import { EXAM_INFO, loadPaper, PAPERS, type PaperEntry } from '@/lib/exam/catalog';
import { examAccess } from '@/lib/exam/access';
import { rowsOf } from '@/lib/exam/scoring';
import { minutesOf, type ExamStart } from '@/components/examroom/ExamRoom';
import type { ExamId, ExamPaper } from '@/lib/exam/types';
import { Timer } from 'lucide-react';

/** Lời mời ở màn Kế hoạch: làm đề ngắn để biết mình đang ở đâu. Không tải được đề thì không hiện gì */
export const PlacementInvite: React.FC<{ exam: ExamId; onTake: (start: ExamStart) => void }> = ({ exam, onTake }) => {
  const { t } = useLocale();
  const [found, setFound] = useState<{ entry: PaperEntry; paper: ExamPaper } | null>(null);

  useEffect(() => {
    let alive = true;
    const entry = PAPERS.find((p) => p.exam === exam && p.kind === 'mini');
    if (entry)
      loadPaper(entry).then(
        // Người mới chưa mua gì: chỉ mời khi đề này mở được ở gói Free
        (paper) => alive && examAccess(entry, paper, undefined, false, 0) === 'ok' && setFound({ entry, paper }),
        () => {}
      );
    return () => {
      alive = false;
    };
  }, [exam]);

  if (!found || found.paper.exam !== exam) return null;
  return (
    <div data-testid="onb-placement" className="mt-3 flex flex-wrap items-center gap-4 rounded-[28px] bg-surface p-6">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FF9F0A]/20 text-[#C27400] dark:text-[#FFB340]">
        <Timer aria-hidden className="h-5 w-5" />
      </span>
      <div className="min-w-[200px] flex-1">
        <p className="text-[17px] font-extrabold">{t('Muốn biết mình đang ở đâu?')}</p>
        <p className="mt-1 text-[13px] font-medium text-muted">
          {t('Làm đề ngắn {exam}: {n} câu, khoảng {m} phút. Phần Nghe cần loa hoặc tai nghe. Làm sau ở Phòng thi cũng được.', { exam: EXAM_INFO[exam].title, n: rowsOf(found.paper).length, m: minutesOf(found.paper) })}
        </p>
      </div>
      <button type="button" data-testid="onb-placement-start" onClick={() => onTake({ ...found, mode: 'exam' })} className="fx-lift h-11 rounded-full bg-[var(--pill-on-bg)] px-5 text-[14px] font-bold text-[var(--pill-on-fg)] active:scale-95">
        {t('Làm đề ngắn ngay')}
      </button>
    </div>
  );
};
