// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { ExamRunner } from '@/components/examroom/ExamRunner';
import { estimateOf, grade, MIN_ITEMS_FOR_ESTIMATE, rowsOf, toeicScale, toeicText, vstepBand, vstepScale, wrongWordIds } from '@/lib/exam/scoring';
import { getAttempts, saveAttempt, type Attempt } from '@/lib/exam/attempts';
import { PAPERS } from '@/lib/exam/catalog';
import { diffWords, gapOf, pickSentences, tokens } from '@/lib/skills/dictation';
import type { ExamPaper } from '@/lib/exam/types';
import { makeWord } from './helpers';

const ROOT = path.resolve(__dirname, '../public/exams');
// Đề mẫu 20 câu cố định cho test chấm điểm và màn làm bài (đề thật đã gộp vào đề đầy đủ)
const pilot = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'fixtures/exam-pilot.json'), 'utf8')) as ExamPaper;

beforeEach(() => {
  localStorage.clear();
  HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  HTMLMediaElement.prototype.pause = vi.fn();
});
afterEach(() => cleanup());

describe('danh mục đề', () => {
  it('mọi đề trên ổ đĩa đều được khai báo và ngược lại', () => {
    const onDisk: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.isDirectory()) walk(path.join(dir, e.name));
        else if (e.name === 'paper.json') onDisk.push(path.relative(ROOT, dir).replaceAll('\\', '/'));
      }
    };
    walk(ROOT);
    expect(PAPERS.map((p) => p.path).sort()).toEqual(onDisk.sort());
    for (const p of PAPERS) {
      const paper = JSON.parse(fs.readFileSync(path.join(ROOT, p.path, 'paper.json'), 'utf8')) as ExamPaper;
      expect(paper.exam).toBe(p.exam);
      expect(paper.kind).toBe(p.kind);
    }
  });
});

describe('chấm điểm', () => {
  it('đề ngắn TOEIC cho khoảng điểm; luyện một phần không quy đổi', () => {
    const read = (p: string) => JSON.parse(fs.readFileSync(path.join(ROOT, p, 'paper.json'), 'utf8')) as ExamPaper;
    expect(grade(read('toeic/mini-01'), {}).estimate).toMatchObject({ exam: 'toeic', approx: true });
    expect([toeicText(600, true, 'total'), toeicText(300, true, 'section'), toeicText(600, false, 'total')]).toEqual(['550–650', '275–325', '600']);
    expect([toeicText(10, true, 'total'), toeicText(495, true, 'section')]).toEqual(['10–60', '470–495']);
    const full = read('toeic/full-01');
    expect(grade(full, {}).estimate).not.toHaveProperty('approx');
    expect(grade(full, {}, rowsOf(full, 'toeic-l2')).estimate).toBeNull();
  });

  it('đánh số câu theo đề, lọc theo phần vẫn giữ số gốc', () => {
    expect(rowsOf(pilot).map((r) => r.no)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    const part3 = rowsOf(pilot, 'toeic-l3');
    expect(part3).toHaveLength(9);
    expect(part3[0].no).toBe(12);
  });

  it('đếm đúng theo phần, dạng câu; câu bỏ trống là sai; từ của câu sai không trùng', () => {
    const rows = rowsOf(pilot);
    const answers = Object.fromEntries(rows.slice(0, 5).map((r) => [r.item.id, r.item.answer]));
    const g = grade(pilot, answers);
    expect(g).toMatchObject({ correct: 5, total: 20, answered: 5 });
    expect(g.byPart['toeic-l2']).toEqual({ correct: 5, total: 11 });
    expect(g.byPart['toeic-l3']).toEqual({ correct: 0, total: 9 });
    expect(g.wrongIds).toHaveLength(15);
    const words = wrongWordIds(pilot, g.wrongIds);
    expect(new Set(words).size).toBe(words.length);
  });

  it('quy đổi ước lượng: TOEIC 5–495 bội số 5, VSTEP thang 10 bước 0,5; đề quá ngắn thì không quy đổi', () => {
    expect(toeicScale(0, 100)).toBe(5);
    expect(toeicScale(100, 100)).toBe(495);
    expect(toeicScale(50, 100) % 5).toBe(0);
    expect(vstepScale(35, 35)).toBe(10);
    expect(vstepScale(18, 35)).toBe(5);
    expect([3.5, 4, 5.5, 6, 8, 8.5, 10].map(vstepBand)).toEqual([null, 3, 3, 4, 4, 5, 5]);
    expect(estimateOf('toeic', { listening: { correct: 3, total: MIN_ITEMS_FOR_ESTIMATE - 1 } })).toBeNull();
    expect(estimateOf('toeic', { listening: { correct: 20, total: 20 }, reading: { correct: 20, total: 20 } })).toEqual({ exam: 'toeic', listening: 495, reading: 495, total: 990 });
  });

  it('lịch sử: mới nhất đứng đầu, bỏ bản ghi hỏng', () => {
    const a: Attempt = { id: 'a', paperPath: 'toeic/pilot-01', paperId: 'x', paperVersion: 1, paperTitle: 'X', exam: 'toeic', mode: 'exam', startedAt: '', finishedAt: '2026-11-30T00:00:00Z', seconds: 1, correct: 1, total: 2, estimate: null, answers: {} };
    saveAttempt(a);
    saveAttempt({ ...a, id: 'b' });
    expect(getAttempts().map((x) => x.id)).toEqual(['b', 'a']);
    localStorage.setItem('mastervoca_exam_attempts_v1', JSON.stringify([{ id: 1 }, a]));
    expect(getAttempts().map((x) => x.id)).toEqual(['a']);
  });
});

describe('nghe chép', () => {
  it('so từng từ, bỏ qua hoa thường và dấu câu, chỉ ra từ thiếu và từ thừa', () => {
    expect(tokens("It's a NEW day!")).toEqual(["it's", 'a', 'new', 'day']);
    const d = diffWords('The meeting was postponed.', 'the meeting is postponed');
    expect(d.correct).toBe(3);
    expect(d.total).toBe(4);
    expect(d.tokens.filter((t) => t.state === 'missing').map((t) => t.word)).toEqual(['was']);
    expect(d.tokens.filter((t) => t.state === 'extra').map((t) => t.word)).toEqual(['is']);
  });

  it('chọn câu vừa độ dài, không trùng; chỗ trống đúng nguyên dạng từ', () => {
    const words = [
      makeWord('a', 'budget', { example: 'The budget was approved by the board yesterday.' }),
      makeWord('b', 'run', { example: 'He runs every morning before work.' }),
      makeWord('c', 'x', { example: 'Too short.' }),
    ];
    const picked = pickSentences(words, 5, 's');
    expect(picked.map((p) => p.word.id).sort()).toEqual(['a', 'b']);
    expect(gapOf(picked.find((p) => p.word.id === 'a')!)).toEqual({ before: 'The ', answer: 'budget', after: ' was approved by the board yesterday.' });
    expect(gapOf(picked.find((p) => p.word.id === 'b')!)).toBeNull();
  });
});

describe('màn làm đề', () => {
  const show = (mode: 'exam' | 'practice', partId?: string) => {
    const onExit = vi.fn();
    const onSaved = vi.fn();
    render(
      <LocaleProvider>
        <ExamRunner entry={PAPERS[0]} paper={pilot} mode={mode} partId={partId} onExit={onExit} onSaved={onSaved} onStatsUpdate={vi.fn()} />
      </LocaleProvider>
    );
    return { onExit, onSaved };
  };
  const phase = () => screen.getByTestId('exam-runner').dataset.phase;

  it('luyện: chọn đáp án thấy ngay đúng sai và giải thích; nộp ra kết quả, xem lại, lưu lịch sử', () => {
    const { onSaved } = show('practice');
    expect(phase()).toBe('intro');
    fireEvent.click(screen.getByTestId('exam-begin'));
    expect(phase()).toBe('run');
    const item = screen.getAllByTestId('exam-item')[0];
    // Câu phần 2: trước khi trả lời không thấy chữ của lựa chọn
    expect(item.textContent).not.toContain('postponed');
    fireEvent.click(within(item).getAllByTestId('exam-option')[1]);
    expect(within(item).getAllByTestId('exam-option')[1].dataset.state).toBe('right');
    expect(screen.getByTestId('exam-explain').textContent).toContain('Chính xác');
    fireEvent.click(screen.getByTestId('exam-submit'));
    fireEvent.click(screen.getByTestId('exam-confirm'));
    expect(phase()).toBe('result');
    expect(screen.getByTestId('exam-result-stats').textContent).toContain('1');
    expect(onSaved).toHaveBeenCalled();
    expect(getAttempts()[0]).toMatchObject({ mode: 'practice', correct: 1, total: 20 });
    fireEvent.click(screen.getByTestId('exam-review'));
    expect(screen.getAllByTestId('exam-review-item')).toHaveLength(20);
  });

  it('thi thật: tự phát âm thanh, không xem trước bài chưa tới lượt, không hiện đáp án khi chọn', () => {
    show('exam');
    fireEvent.click(screen.getByTestId('exam-begin'));
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
    expect(screen.getByTestId('exam-audio-panel').dataset.status).toBe('playing');
    expect((screen.getByTestId('exam-next') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getAllByTestId('exam-option')[0]);
    expect(screen.getAllByTestId('exam-option')[0].dataset.state).toBe('picked');
    expect(screen.queryByTestId('exam-explain')).toBeNull();
  });

  it('luyện một phần: chỉ có câu của phần đó, giữ số câu gốc', () => {
    show('practice', 'toeic-l3');
    fireEvent.click(screen.getByTestId('exam-begin'));
    expect(screen.getAllByTestId('exam-item')[0].textContent).toContain('12.');
    expect(within(screen.getByTestId('exam-sheet')).getAllByRole('button')).toHaveLength(9);
  });
});
