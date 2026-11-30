// @vitest-environment jsdom
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { ProgressChart } from '@/components/examroom/ProgressChart';
import { PlacementInvite } from '@/components/onboarding/PlacementInvite';
import { MAX_POINTS, progressPoints, yDomain } from '@/lib/exam/progress';
import type { Attempt } from '@/lib/exam/attempts';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
beforeEach(() => localStorage.clear());

let n = 0;
const attempt = (over: Partial<Attempt> = {}): Attempt => ({
  id: `a${++n}`,
  paperPath: 'toeic/full-01',
  paperId: 'toeic-full-01',
  paperVersion: 1,
  paperTitle: 'Đề TOEIC',
  exam: 'toeic',
  mode: 'exam',
  startedAt: '2026-11-01T08:00:00Z',
  finishedAt: '2026-11-01T10:00:00Z',
  seconds: 100,
  correct: 100,
  total: 200,
  estimate: { exam: 'toeic', listening: 300, reading: 250, total: 550 },
  answers: Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`q${i}`, 0])),
  ...over,
});

describe('dữ liệu biểu đồ tiến bộ', () => {
  it('chỉ lấy lượt thi thật, trọn đề, không gián đoạn, có điểm; xếp từ cũ đến mới', () => {
    const list = [
      attempt({ id: 'moi' }),
      attempt({ id: 'luyen', mode: 'practice' }),
      attempt({ id: 'phan', partId: 'toeic-l2' }),
      attempt({ id: 'gian-doan', interrupted: true }),
      attempt({ id: 'khong-diem', estimate: null }),
      attempt({ id: 'gan-de-trong', answers: { q1: 0 } }),
      attempt({ id: 'thieu-tong', estimate: { exam: 'toeic', listening: 300 } }),
      attempt({ id: 'ky-khac', exam: 'vstep', estimate: { exam: 'vstep', listening: 6 } }),
      attempt({ id: 'cu', estimate: { exam: 'toeic', total: 500, approx: true } }),
    ];
    const points = progressPoints(list, 'toeic');
    expect(points.map((p) => p.id)).toEqual(['cu', 'moi']);
    expect(points.map((p) => p.approx)).toEqual([true, false]);
    expect(progressPoints(list, 'vstep')).toMatchObject([{ id: 'ky-khac', values: { listening: 6 } }]);
  });

  it('giữ số lượt gần nhất', () => {
    const points = progressPoints(Array.from({ length: MAX_POINTS + 3 }, (_, i) => attempt({ id: `p${i}` })), 'toeic');
    expect(points).toHaveLength(MAX_POINTS);
    expect(points.at(-1)!.id).toBe('p0');
  });

  it('khung dọc: VSTEP cố định; TOEIC làm tròn trăm, rộng tối thiểu 200, không vượt thang', () => {
    expect(yDomain('vstep', [3])).toMatchObject({ min: 0, max: 10 });
    expect(yDomain('toeic', [550])).toMatchObject({ min: 400, max: 600, ticks: [400, 500, 600] });
    expect(yDomain('toeic', [10])).toMatchObject({ min: 0, max: 200 });
    expect(yDomain('toeic', [990])).toMatchObject({ min: 800, max: 1000 });
    expect(yDomain('toeic', [220, 900])).toMatchObject({ min: 200, max: 900 });
  });
});

describe('biểu đồ tiến bộ', () => {
  const show = (attempts: Attempt[], exam: 'toeic' | 'vstep' = 'toeic', target?: { value: number; label: string }) =>
    render(
      <LocaleProvider>
        <ProgressChart attempts={attempts} exam={exam} target={target} />
      </LocaleProvider>
    );

  it('chưa làm đề nào thì ẩn; chỉ có lượt luyện thì giải thích cách có biểu đồ', () => {
    show([]);
    expect(screen.queryByTestId('exam-progress')).toBeNull();
    cleanup();
    show([attempt({ mode: 'practice' })]);
    expect(screen.getByTestId('exam-progress').textContent).toContain('không bị gián đoạn');
    expect(screen.queryByTestId('exam-progress-table')).toBeNull();
  });

  it('TOEIC: điểm, đường mục tiêu, bảng số liệu; đề ngắn hiện khoảng điểm', () => {
    show([attempt(), attempt({ estimate: { exam: 'toeic', total: 500, approx: true } })], 'toeic', { value: 750, label: 'Mục tiêu 750' });
    expect(screen.getAllByTestId('exam-progress-mark')).toHaveLength(2);
    expect(screen.getByTestId('exam-progress-target')).toBeTruthy();
    const table = screen.getByTestId('exam-progress-table').textContent;
    expect(table).toContain('450–550');
    expect(table).toContain('550');
    fireEvent.focus(screen.getAllByTestId('exam-progress-hit')[0]);
    expect(screen.getByTestId('exam-progress-tip').textContent).toContain('450–550');
  });

  it('VSTEP: hai đường Nghe và Đọc, có chú giải', () => {
    show([attempt({ exam: 'vstep', estimate: { exam: 'vstep', listening: 6.5, reading: 5 } })], 'vstep');
    expect(screen.getAllByTestId('exam-progress-mark')).toHaveLength(2);
    const head = screen.getByTestId('exam-progress-table').querySelector('thead')!.textContent;
    expect(head).toContain('Nghe');
    expect(head).toContain('Đọc');
    expect(screen.queryByTestId('exam-progress-target')).toBeNull();
  });
});

describe('lời mời làm đề ngắn', () => {
  const serve = (status?: string) =>
    vi.stubGlobal('fetch', async (url: string) => {
      const body = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../public', url.replace(/^\//, '')), 'utf8'));
      return new Response(JSON.stringify(status ? { ...body, status } : body), { status: 200 });
    });

  it.each([['toeic', 'toeic/mini-01'], ['vstep', 'vstep/mini-01']] as const)('%s: mở đề ngắn ở chế độ thi thật, kể cả khi đề đã phát hành và người dùng Free', async (exam, expected) => {
    serve('published');
    const onTake = vi.fn();
    render(
      <LocaleProvider>
        <PlacementInvite exam={exam} onTake={onTake} />
      </LocaleProvider>
    );
    fireEvent.click(await screen.findByTestId('onb-placement-start'));
    expect(onTake).toHaveBeenCalledWith({ entry: expect.objectContaining({ path: expected }), paper: expect.objectContaining({ exam }), mode: 'exam' });
  });
});
