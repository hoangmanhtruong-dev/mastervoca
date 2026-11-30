// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { ExamRunner } from '@/components/examroom/ExamRunner';
import { ExamRoom, type ExamStart } from '@/components/examroom/ExamRoom';
import { ExamGoalCard } from '@/components/examroom/ExamGoalCard';
import { addRound, countsTowardLimit, examAccess, roundsToday } from '@/lib/exam/access';
import { getDraft, sanitizeDraft, saveDraft, type ExamDraft } from '@/lib/exam/draft';
import { getAttempts, saveAttempt, type Attempt } from '@/lib/exam/attempts';
import { weakestPart } from '@/lib/exam/insights';
import { examOfGoal, targetText } from '@/lib/exam/target';
import type { PaperEntry } from '@/lib/exam/catalog';
import { buildGoal, answer } from '@/lib/onboarding';
import { sanitizeGoal } from '@/lib/roadmap';
import type { ExamPaper } from '@/lib/exam/types';

const ROOT = path.resolve(__dirname, '../public/exams');
const readPaper = (p: string) => JSON.parse(fs.readFileSync(path.join(ROOT, p, 'paper.json'), 'utf8')) as ExamPaper;
// Đề mẫu 20 câu cố định cho test màn làm bài (đề thật đã gộp vào đề đầy đủ)
const pilot = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'fixtures/exam-pilot.json'), 'utf8')) as ExamPaper;
const entry: PaperEntry = { path: 'toeic/pilot-01', exam: 'toeic', kind: 'pilot', access: 'free' };
const full = readPaper('toeic/full-01');
const TODAY = '2026-03-10';

vi.mock('@/lib/exam/catalog', async (original) => {
  const real = await original<typeof import('@/lib/exam/catalog')>();
  return { ...real, PAPERS: [...real.PAPERS, { path: 'toeic/pilot-01', exam: 'toeic', kind: 'pilot', access: 'free' }] };
});

beforeEach(() => {
  localStorage.clear();
  HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  HTMLMediaElement.prototype.pause = vi.fn();
  vi.stubGlobal('fetch', async (url: string) => ({ ok: true, json: async () => {
    const dir = String(url).replace('/exams/', '').replace('/paper.json', '');
    return dir === 'toeic/pilot-01' ? pilot : readPaper(dir);
  } }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const runner = (props: Partial<React.ComponentProps<typeof ExamRunner>> = {}) => {
  const onExit = vi.fn();
  const onBegin = vi.fn();
  const view = render(
    <LocaleProvider>
      <ExamRunner entry={entry} paper={pilot} mode="exam" onExit={onExit} onBegin={onBegin} onStatsUpdate={vi.fn()} {...props} />
    </LocaleProvider>
  );
  return { onExit, onBegin, view };
};

describe('bài đang làm dở', () => {
  it('lưu sau mỗi câu; tắt app rồi làm tiếp thì còn nguyên đáp án, thời gian, và được ghi là bị gián đoạn', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(`${TODAY}T09:00:00`));
    const first = runner();
    fireEvent.click(screen.getByTestId('exam-begin'));
    expect(first.onBegin).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getAllByTestId('exam-option')[1]);
    act(() => void vi.advanceTimersByTime(42_000));
    const saved = getDraft()!;
    expect(saved).toMatchObject({ paperPath: 'toeic/pilot-01', mode: 'exam', elapsed: 42, playIdx: 0 });
    expect(Object.values(saved.answers)).toEqual([1]);
    first.view.unmount(); // đóng app, không bấm Thoát

    act(() => void vi.advanceTimersByTime(3_600_000));
    const again = runner({ resume: saved });
    expect(screen.getByTestId('exam-resume-note').textContent).toContain('00:42');
    expect(screen.getByTestId('exam-begin').textContent).toContain('Làm tiếp');
    fireEvent.click(screen.getByTestId('exam-begin'));
    expect(again.onBegin).not.toHaveBeenCalled();
    expect(screen.getAllByTestId('exam-option')[1].dataset.state).toBe('picked');
    act(() => void vi.advanceTimersByTime(1_000));
    expect(getDraft()!.elapsed).toBe(43); // một giờ app tắt không tính
    expect(getDraft()!.startedAt).toBe(saved.startedAt);
    fireEvent.click(screen.getByTestId('exam-submit'));
    fireEvent.click(screen.getByTestId('exam-confirm'));
    expect(getDraft()).toBeNull();
    expect(getAttempts()[0]).toMatchObject({ interrupted: true, startedAt: saved.startedAt, seconds: 43, byPart: { 'toeic-l2': { correct: 1, total: 11 } } });
  });

  it('bấm Thoát có xác nhận thì bỏ bài dở', () => {
    const { onExit } = runner();
    fireEvent.click(screen.getByTestId('exam-begin'));
    fireEvent.click(screen.getByRole('button', { name: 'Thoát' }));
    fireEvent.click(screen.getByTestId('exam-confirm'));
    expect(onExit).toHaveBeenCalled();
    expect(getDraft()).toBeNull();
  });

  it('dữ liệu hỏng hoặc đề không còn thì bỏ qua', () => {
    const ok: ExamDraft = { paperPath: 'toeic/full-01', paperVersion: 1, paperTitle: 'x', mode: 'exam', startedAt: 'x', elapsed: 5, answers: { a: 1 }, flags: [], view: 0, playIdx: null };
    expect(sanitizeDraft(ok)).toEqual(ok);
    expect(sanitizeDraft({ ...ok, paperPath: 'toeic/khong-co' })).toBeNull();
    expect(sanitizeDraft({ ...ok, mode: 'hack' })).toBeNull();
    expect(sanitizeDraft({ ...ok, elapsed: -3, answers: { a: 'x', b: 2 } })).toMatchObject({ elapsed: 0, answers: { b: 2 } });
    expect(sanitizeDraft(null)).toBeNull();
  });

  it('Phòng thi mời làm tiếp; đề đã đổi phiên bản thì không mời', async () => {
    saveDraft({ paperPath: 'toeic/full-01', paperVersion: full.version, paperTitle: full.title, mode: 'practice', startedAt: 'x', elapsed: 9, answers: { 'pilot01-l2-01': 1 }, flags: [], view: 0, playIdx: null });
    const onStart = vi.fn<(s: ExamStart) => void>();
    const room = () =>
      render(
        <LocaleProvider>
          <ExamRoom isPro={false} onStart={onStart} onUpgrade={vi.fn()} vocab={null} />
        </LocaleProvider>
      );
    const a = room();
    fireEvent.click(await screen.findByTestId('examroom-resume-go'));
    expect(onStart.mock.calls[0][0]).toMatchObject({ mode: 'practice', resume: { elapsed: 9 } });
    a.unmount();
    saveDraft({ ...getDraft()!, paperVersion: 99 });
    room();
    await waitFor(() => expect(screen.getByTestId('examroom-papers').textContent).toContain(full.title));
    expect(screen.queryByTestId('examroom-resume')).toBeNull();
  });
});

describe('gói Free và Pro', () => {
  const published = { status: 'published' as const };
  const draftPaper = { status: 'draft' as const };

  it('làm cả đề đầy đủ cần Pro; luyện từng phần của Free giới hạn 2 lượt mỗi ngày; đề thử nghiệm không tính', () => {
    expect(examAccess({ access: 'free', kind: 'full' }, published, undefined, false, 0)).toBe('pro');
    expect(examAccess({ access: 'free', kind: 'full' }, published, undefined, true, 0)).toBe('ok');
    expect(examAccess({ access: 'free', kind: 'mini' }, published, undefined, false, 9)).toBe('ok');
    expect(examAccess({ access: 'free', kind: 'practice' }, published, 'toeic-l2', false, 1)).toBe('ok');
    expect(examAccess({ access: 'free', kind: 'practice' }, published, 'toeic-l2', false, 2)).toBe('limit');
    expect(examAccess({ access: 'free', kind: 'practice' }, published, 'toeic-l2', true, 20)).toBe('ok');
    expect(examAccess({ access: 'free', kind: 'practice' }, draftPaper, 'toeic-l2', false, 20)).toBe('ok');
    // Đề nháp chỉ có ở bản test: làm cả đề không cần Pro
    expect(examAccess({ access: 'pro', kind: 'full' }, draftPaper, undefined, false, 0)).toBe('ok');
    expect(countsTowardLimit(draftPaper, 'toeic-l2', false)).toBe(false);
  });

  it('đếm lượt theo ngày', () => {
    addRound('main', TODAY);
    addRound('main', TODAY);
    expect(roundsToday('main', TODAY)).toBe(2);
    expect(roundsToday('main', '2026-03-11')).toBe(0);
    expect(roundsToday('p1', TODAY)).toBe(0);
  });
});

describe('mục tiêu và phần yếu', () => {
  const attempt = (byPart: Attempt['byPart'], extra: Partial<Attempt> = {}): Attempt => ({ id: Math.random().toString(36), paperPath: 'toeic/pilot-01', paperId: 'x', paperVersion: 1, paperTitle: 'x', exam: 'toeic', mode: 'practice', startedAt: '', finishedAt: '2026-03-09T00:00:00Z', seconds: 1, correct: 1, total: 2, estimate: null, answers: {}, byPart, ...extra });

  it('phần yếu nhất cộng dồn các lượt gần đây; ít câu quá hoặc đã làm tốt thì không nhận xét', () => {
    expect(weakestPart([attempt({ 'toeic-l2': { correct: 1, total: 3 } })], 'toeic')).toBeNull();
    expect(weakestPart([attempt({ 'toeic-l2': { correct: 1, total: 3 }, 'toeic-r5': { correct: 9, total: 10 } }), attempt({ 'toeic-l2': { correct: 1, total: 3 } })], 'toeic')).toEqual({ partId: 'toeic-l2', pct: 33, total: 6 });
    expect(weakestPart([attempt({ 'toeic-r5': { correct: 9, total: 10 } })], 'toeic')).toBeNull();
    expect(weakestPart([attempt({ 'toeic-l2': { correct: 0, total: 9 } })], 'vstep')).toBeNull();
  });

  it('điểm mục tiêu đi từ onboarding tới mục tiêu và qua được đồng bộ; giá trị lạ bị bỏ', () => {
    const g = buildGoal({ age: 'adult', goal: 'exam', pack: 'toeic', target: 750, level: '3.5-5.0', minutes: 10 }, TODAY)!;
    expect(g.targetScore).toBe(750);
    expect(sanitizeGoal(g)).toEqual(g);
    expect(sanitizeGoal({ ...g, targetScore: 5000 })).not.toHaveProperty('targetScore');
    expect(buildGoal({ age: 'adult', goal: 'exam', pack: 'vstep', target: 4, level: '3.5-5.0', minutes: 10 }, TODAY)!.targetLevel).toBe(4);
    expect(buildGoal({ age: 'adult', goal: 'exam', pack: 'ielts', target: 750, level: '3.5-5.0', minutes: 10 }, TODAY)).not.toHaveProperty('targetScore');
    expect(answer({ goal: 'exam', pack: 'toeic', target: 750 }, 'pack', 'vstep')).not.toHaveProperty('target');
    const t = (k: string, v?: Record<string, string | number>) => k.replace('{n}', String(v?.n));
    expect(targetText({ pack: 'vstep', targetLevel: 4 }, t)).toBe('Bậc 4');
    expect(examOfGoal({ pack: 'ielts' })).toBeNull();
  });

  it('thẻ luyện thi ở Tổng quan: ngày còn lại, mục tiêu, phần yếu, nút vào phòng thi; mục tiêu khác thì không hiện', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(`${TODAY}T09:00:00`));
    saveAttempt(attempt({ 'toeic-l2': { correct: 2, total: 10 } }));
    const onOpen = vi.fn();
    const goal = buildGoal({ age: 'adult', goal: 'exam', pack: 'toeic', target: 750, within: 1, level: '0-3.0', minutes: 10 }, TODAY)!;
    const view = render(
      <LocaleProvider>
        <ExamGoalCard goal={goal} onOpen={onOpen} />
      </LocaleProvider>
    );
    const card = screen.getByTestId('exam-goal-card');
    expect(card.textContent).toContain('Còn 30 ngày');
    expect(card.textContent).toContain('750');
    expect(card.textContent).toContain('Phần 2 · Hỏi – đáp (20% đúng)');
    fireEvent.click(screen.getByTestId('exam-goal-open'));
    expect(onOpen).toHaveBeenCalled();
    view.rerender(
      <LocaleProvider>
        <ExamGoalCard goal={{ ...goal, pack: undefined }} onOpen={onOpen} />
      </LocaleProvider>
    );
    expect(screen.queryByTestId('exam-goal-card')).toBeNull();
  });
});
