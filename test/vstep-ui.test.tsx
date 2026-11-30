// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { ExamRunner } from '@/components/examroom/ExamRunner';
import { numberedParagraphs } from '@/components/examroom/Passage';
import { VstepOverview } from '@/components/examroom/VstepOverview';
import { PAPERS } from '@/lib/exam/catalog';
import { nextBand } from '@/lib/exam/vstep';
import { rowsOf } from '@/lib/exam/scoring';
import { itemsOf, type ExamPaper } from '@/lib/exam/types';
import type { ExamDraft } from '@/lib/exam/draft';

const read = (p: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, '../public/exams', p, 'paper.json'), 'utf8')) as ExamPaper;
const full = read('vstep/full-01');
const entry = PAPERS.find((p) => p.path === 'vstep/full-01')!;
const firstReading = full.sections.filter((s) => s.id === 'listening').flatMap((s) => s.parts.flatMap((p) => p.groups)).length;

beforeEach(() => {
  localStorage.clear();
  HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  HTMLMediaElement.prototype.pause = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('bài đọc VSTEP', () => {
  it('tách tiêu đề, đoạn đầu ngắn kết thúc bằng dấu chấm không phải tiêu đề', () => {
    expect(numberedParagraphs('My Title\n\nOne.\n\nTwo.')).toEqual({ title: 'My Title', paragraphs: ['One.', 'Two.'] });
    expect(numberedParagraphs('A short opening line.\n\nTwo.')).toEqual({ title: null, paragraphs: ['A short opening line.', 'Two.'] });
  });

  // Câu hỏi trích một từ "in paragraph N" thì từ đó phải nằm đúng đoạn được đánh số N
  it.each(['vstep/full-01', 'vstep/mini-01'])('%s: số đoạn khớp với câu hỏi', (p) => {
    let checked = 0;
    for (const { group, item } of itemsOf(read(p))) {
      if (!group.passage) continue;
      const { title, paragraphs } = numberedParagraphs(group.passage);
      expect(title, group.id).toBeTruthy();
      const n = /paragraph (\d+)/i.exec(item.prompt ?? '');
      if (n) expect(Number(n[1]), item.id).toBeLessThanOrEqual(paragraphs.length);
      const quoted = /(?:word|phrase) "([^"]+)" in paragraph (\d+)/i.exec(item.prompt ?? '');
      if (!quoted) continue;
      expect(paragraphs[Number(quoted[2]) - 1].toLowerCase(), item.id).toContain(quoted[1].toLowerCase());
      checked++;
    }
    if (p === 'vstep/full-01') expect(checked).toBeGreaterThan(3);
  });
});

describe('bậc VSTEP', () => {
  it('tính số câu còn thiếu theo điểm làm tròn nửa; bậc 5 thì hết', () => {
    // 40 câu: 4,0 cần 15 câu (3,75 làm tròn thành 4); 6,0 cần 23; 8,5 cần 33
    expect(nextBand(11, 40)).toEqual({ band: 3, more: 4 });
    expect(nextBand(15, 40)).toEqual({ band: 4, more: 8 });
    expect(nextBand(23, 40)).toEqual({ band: 5, more: 10 });
    expect(nextBand(40, 40)).toBeNull();
    expect(nextBand(0, 0)).toBeNull();
  });

  it('sảnh hiện đủ số câu của hai kỹ năng và ba mốc bậc', () => {
    render(
      <LocaleProvider>
        <VstepOverview />
      </LocaleProvider>
    );
    const text = screen.getByTestId('vstep-overview').textContent;
    expect(text).toContain('35 câu');
    expect(text).toContain('40 câu');
    expect(text).toContain('4,0–5,5');
    expect(text).toContain('8,5–10,0');
  });
});

describe('màn làm đề VSTEP', () => {
  const draft = (over: Partial<ExamDraft> = {}): ExamDraft => ({ paperPath: entry.path, paperVersion: full.version, paperTitle: full.title, mode: 'exam', startedAt: '2026-12-01T00:00:00Z', elapsed: 1500, answers: {}, flags: [], view: firstReading, playIdx: null, ...over });
  const show = (resume?: ExamDraft) => {
    render(
      <LocaleProvider>
        <ExamRunner entry={entry} paper={full} mode="exam" resume={resume} onExit={vi.fn()} onStatsUpdate={vi.fn()} />
      </LocaleProvider>
    );
  };
  const begin = () => fireEvent.click(screen.getByTestId('exam-begin'));

  it('quy tắc đúng của VSTEP, không lấy quy tắc câu không in của TOEIC', () => {
    show();
    const text = screen.getByTestId('exam-runner').textContent;
    expect(text).toContain('Câu hỏi được in sẵn');
    expect(text).not.toContain('chỉ được đọc, không in ra');
  });

  it('thanh chuyển phần có 3 phần nghe và 4 bài đọc; bấm thì sang đúng bài; phiếu chia theo bài', () => {
    show(draft());
    begin();
    const tabs = screen.getAllByTestId('exam-parttab');
    expect(tabs.map((b) => b.textContent)).toEqual(['Nghe 10/8', 'Nghe 20/12', 'Nghe 30/15', 'Bài 10/10', 'Bài 20/10', 'Bài 30/10', 'Bài 40/10']);
    fireEvent.click(tabs[5]);
    expect(screen.getByTestId('exam-group').textContent).toContain('Đọc · Bài 3/4');
    expect(screen.getAllByTestId('exam-item')[0].textContent).toContain('56.');
    expect(screen.getByTestId('exam-sheet').textContent).toContain('Đọc · Bài 4');
    expect(within(screen.getByTestId('exam-sheet')).getAllByRole('button')).toHaveLength(75);
  });

  it('đổi cỡ chữ bài đọc và nhớ lại', () => {
    show(draft());
    begin();
    const size = () => (screen.getByTestId('exam-passage') as HTMLElement).style.fontSize;
    expect(size()).toBe('15px');
    fireEvent.click(screen.getByTestId('exam-text-larger'));
    expect(size()).toBe('17px');
    expect(localStorage.getItem('mastervoca_exam_text')).toBe('2');
  });

  it('hộp nộp bài chỉ ra phần còn thiếu và nhảy tới câu đầu tiên chưa làm', () => {
    const answers = Object.fromEntries(rowsOf(full).slice(0, 47).map((r) => [r.item.id, 0]));
    show(draft({ answers }));
    begin();
    fireEvent.click(screen.getByTestId('exam-submit'));
    const box = screen.getByTestId('exam-unanswered').textContent;
    expect(box).toContain('Bài 2còn 8 câu');
    expect(box).not.toContain('Nghe 1');
    fireEvent.click(screen.getByTestId('exam-goto-open'));
    expect(screen.queryByTestId('exam-unanswered')).toBeNull();
    expect(screen.getByTestId('exam-group').textContent).toContain('Đọc · Bài 2/4');
  });

  it('gần hết giờ thì cảnh báo', () => {
    vi.useFakeTimers();
    // Tổng thời gian đề khoảng 77 phút: đã làm 70 phút thì còn dưới 10 phút
    show(draft({ elapsed: 70 * 60 }));
    begin();
    expect(['5', '10']).toContain(screen.getByTestId('exam-time-warning').dataset.minutes);
  });

  it('kết quả có thang bậc và số câu còn thiếu; xem lại lọc được theo phần', () => {
    const answers = Object.fromEntries(rowsOf(full).filter((r) => r.section === 'listening').map((r) => [r.item.id, r.item.answer]));
    show(draft({ answers }));
    begin();
    fireEvent.click(screen.getByTestId('exam-submit'));
    fireEvent.click(screen.getByTestId('exam-confirm'));
    const scores = screen.getByTestId('exam-vstep-scores').textContent;
    expect(scores).toContain('Đã đạt mức cao nhất');
    expect(scores).toContain('Đúng thêm 15 câu nữa là đạt bậc 3.');
    fireEvent.click(screen.getByTestId('exam-review'));
    const parts = within(screen.getByTestId('exam-review-parts')).getAllByRole('button');
    fireEvent.click(parts[1]);
    expect(screen.getAllByTestId('exam-review-item')).toHaveLength(8);
    fireEvent.click(screen.getByRole('button', { name: /^Sai/ }));
    expect(screen.getByTestId('exam-review-empty')).toBeTruthy();
  });
});
