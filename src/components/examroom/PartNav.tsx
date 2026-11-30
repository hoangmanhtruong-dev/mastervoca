'use client';

import React, { useEffect, useRef } from 'react';
import { BookOpenText, Check, Headphones } from 'lucide-react';

export interface PartTab {
  key: string;
  label: string;
  section: 'listening' | 'reading';
  /** Nhóm câu đầu tiên của mục này */
  first: number;
  last: number;
  done: number;
  total: number;
}

/** Thanh chuyển nhanh giữa các phần nghe và từng bài đọc */
export const PartNav: React.FC<{ tabs: PartTab[]; view: number; canView: (gi: number) => boolean; onGo: (gi: number) => void; label: string }> = ({ tabs, view, canView, onGo, label }) => {
  const nav = useRef<HTMLElement>(null);
  const current = tabs.find((tab) => view >= tab.first && view <= tab.last)?.key;
  // Màn hẹp: cuộn ngang thanh này để mục đang làm luôn nhìn thấy (không cuộn cả trang)
  useEffect(() => {
    const box = nav.current;
    const on = box?.querySelector<HTMLElement>('[aria-current="step"]');
    if (box && on) box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
  }, [current]);
  return (
  <nav ref={nav} aria-label={label} data-testid="exam-partnav" className="relative flex gap-2 overflow-x-auto [scrollbar-width:none]">
    {tabs.map((tab) => {
      const on = view >= tab.first && view <= tab.last;
      const full = tab.done === tab.total;
      const Icon = full ? Check : tab.section === 'listening' ? Headphones : BookOpenText;
      return (
        <button
          key={tab.key}
          type="button"
          data-testid="exam-parttab"
          aria-current={on ? 'step' : undefined}
          disabled={!canView(tab.first)}
          onClick={() => onGo(tab.first)}
          className={`flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[13px] font-bold transition disabled:opacity-40 ${on ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-surface text-muted hover:text-ink'}`}
        >
          <Icon aria-hidden className={`h-3.5 w-3.5 ${full && !on ? 'text-[var(--ok)]' : ''}`} />
          {tab.label}
          <span className="tabular-nums opacity-70">
            {tab.done}/{tab.total}
          </span>
        </button>
      );
    })}
  </nav>
  );
};
