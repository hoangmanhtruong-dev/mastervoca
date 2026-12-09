'use client';

import React, { useState } from 'react';
import { Printer, X } from 'lucide-react';
import type { Topic } from '@/types/vocab';
import { useDialog } from '@/hooks/useDialog';

export interface PrintableDeckModalProps {
  topic: Topic;
  onClose: () => void;
}

const PER_PAGE = 8;

export const PrintableDeckModal: React.FC<PrintableDeckModalProps> = ({ topic, onClose }) => {
  const [tracing, setTracing] = useState(true);
  const dialogRef = useDialog<HTMLDivElement>(onClose);

  const pages: (typeof topic.words)[] = [];
  for (let i = 0; i < topic.words.length; i += PER_PAGE) pages.push(topic.words.slice(i, i + PER_PAGE));

  return (
    <div
      className="print-root fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-3 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <style>{`
        @media print {
          @page { size: A4; margin: 8mm; }
          body * { visibility: hidden !important; }
          .print-sheet-area, .print-sheet-area * { visibility: visible !important; }
          .print-root { position: static !important; background: none !important; padding: 0 !important; overflow: visible !important; backdrop-filter: none !important; }
          .print-sheet-area { position: absolute; left: 0; top: 0; width: 100%; }
          .print-no { display: none !important; }
          .print-page { break-after: page; height: 277mm; box-shadow: none !important; border: none !important; }
          .print-page:last-child { break-after: auto; }
        }
      `}</style>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="In thẻ Flashcard A4"
        tabIndex={-1}
        className="my-auto w-full max-w-3xl rounded-2xl border border-line bg-surface p-5 text-ink shadow-2xl outline-none"
      >
        <div className="print-no flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold">In thẻ Flashcard A4</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-soft"
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        </div>

        <div className="print-no mt-3 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-semibold">
            <input type="checkbox" checked={tracing} onChange={(e) => setTracing(e.target.checked)} />
            Hiện dòng tập viết nét đứt
          </label>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-2xl border border-[#1C41C7] bg-[#2B5CFF] px-4 py-2 text-[13px] font-extrabold text-white transition hover:brightness-110"
          >
            <Printer aria-hidden className="h-4 w-4" />
            In / Lưu PDF
          </button>
        </div>

        <div className="print-sheet-area mt-4 max-h-[60vh] space-y-4 overflow-y-auto print:max-h-none">
          {pages.map((page, pi) => (
            <div
              key={pi}
              data-testid="print-page"
              className="print-page grid grid-cols-2 grid-rows-4 gap-2 rounded-xl border border-line bg-white p-2 text-zinc-900"
              style={{ aspectRatio: '210 / 297' }}
            >
              {page.map((w) => (
                <div
                  key={w.id}
                  className="flex min-h-0 flex-col justify-between overflow-hidden rounded-xl border border-zinc-400 p-2"
                >
                  <div>
                    <p className="text-xl font-extrabold leading-tight">{w.word}</p>
                    <p className="text-[11px] text-zinc-500">{w.ipa}</p>
                    <p className="text-[13px] font-bold text-[#2B5CFF]">{w.vietnamese}</p>
                    <p className="mt-1 text-[10px] italic leading-snug text-zinc-700">{w.example}</p>
                  </div>
                  {tracing && (
                    <p
                      aria-hidden
                      data-testid="tracing-line"
                      className="mt-1 truncate border-b border-dashed border-zinc-400 text-2xl font-extrabold leading-none tracking-wider text-zinc-300"
                    >
                      {w.word} {w.word} {w.word}
                    </p>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
