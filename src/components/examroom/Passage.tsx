import React from 'react';

export type PassageBlock = { type: 'text'; text: string } | { type: 'table'; rows: string[][] };

/**
 * Tách bài đọc thành đoạn chữ và bảng. Trong paper.json, bảng là một khối (giữa hai dòng trống)
 * mà mọi dòng đều có các cột cách nhau từ hai khoảng trắng trở lên.
 */
export function passageBlocks(passage: string): PassageBlock[] {
  const out: PassageBlock[] = [];
  for (const block of passage.split(/\n[ \t]*\n/)) {
    const rows = block.split('\n').map((line) => line.trim().split(/ {2,}/));
    if (rows.length >= 2 && rows.every((r) => r.length >= 2)) out.push({ type: 'table', rows });
    else {
      const last = out[out.length - 1];
      if (last?.type === 'text') last.text += `\n\n${block}`;
      else out.push({ type: 'text', text: block });
    }
  }
  return out;
}

/**
 * Bài đọc có tiêu đề và các đoạn đánh số (câu hỏi VSTEP nhắc "paragraph 3").
 * Dòng đầu ngắn, đứng riêng, không kết thúc bằng dấu chấm là tiêu đề; nó không tính là một đoạn.
 */
export function numberedParagraphs(passage: string): { title: string | null; paragraphs: string[] } {
  const blocks = passage.split(/\n[ \t]*\n/).map((b) => b.trim()).filter(Boolean);
  const first = blocks[0] ?? '';
  const titled = blocks.length > 1 && !first.includes('\n') && first.length <= 90 && !/[.:,;]$/.test(first);
  return { title: titled ? first : null, paragraphs: titled ? blocks.slice(1) : blocks };
}

interface PassageProps {
  text: string;
  className?: string;
  testId?: string;
  /** Hiện tiêu đề đậm và đánh số từng đoạn */
  numbered?: boolean;
  /** Cỡ chữ (px) */
  size?: number;
}

/** Bài đọc hoặc bảng đi kèm câu hỏi */
export const Passage: React.FC<PassageProps> = ({ text, className = '', testId, numbered, size = 15 }) => {
  if (numbered) {
    const { title, paragraphs } = numberedParagraphs(text);
    return (
      <div data-testid={testId} className={`space-y-4 leading-relaxed ${className}`} style={{ fontSize: size }}>
        {title && <h3 className="text-[1.15em] font-extrabold leading-snug">{title}</h3>}
        <ol className="space-y-4">
          {paragraphs.map((p, i) => (
            <li key={i} className="flex gap-2.5">
              <span aria-hidden className="w-5 shrink-0 select-none pt-[0.15em] text-right text-[0.75em] font-extrabold tabular-nums opacity-55">{i + 1}</span>
              <p className="min-w-0 flex-1 whitespace-pre-line">{p}</p>
            </li>
          ))}
        </ol>
      </div>
    );
  }
  return (
  <div data-testid={testId} className={`space-y-4 leading-relaxed ${className}`} style={{ fontSize: size }}>
    {passageBlocks(text).map((b, i) => {
      if (b.type === 'text')
        return (
          <p key={i} className="whitespace-pre-line">
            {b.text}
          </p>
        );
      const [head, ...body] = b.rows;
      const cols = Math.max(...b.rows.map((r) => r.length));
      // Dòng ít cột hơn (ví dụ dòng tổng): ô đầu chiếm phần còn thiếu
      const span = (row: string[], at: number) => (at === 0 && row.length < cols ? cols - row.length + 1 : undefined);
      return (
        <div key={i} className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr>
                {head.map((c, k) => (
                  <th key={k} colSpan={span(head, k)} className="border-b-2 border-[color-mix(in_srgb,currentColor_25%,transparent)] px-2 py-1.5 font-extrabold first:pl-0">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((row, j) => (
                <tr key={j}>
                  {row.map((c, k) => (
                    <td key={k} colSpan={span(row, k)} className="border-b border-[color-mix(in_srgb,currentColor_15%,transparent)] px-2 py-1.5 align-top first:pl-0">
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    })}
  </div>
  );
};
