import { describe, expect, it } from 'vitest';
import { accountEligibility, ageFromBirthYear, buildSignupMeta, MIN_ACCOUNT_AGE, PARENT_CONSENT_UNDER } from '@/lib/core/ageGate';
import { isDailyGoal, isSpeechRate, withDailyGoal } from '@/lib/core/prefs';
import { buildStatsRow, mergePulled } from '@/services/syncService';
import { emptyStats } from './helpers';

describe('cổng tuổi', () => {
  const now = new Date('2026-11-16T10:00:00Z');
  it('tuổi tính thấp (chưa qua sinh nhật năm nay) và phân loại 10 / 16', () => {
    expect(ageFromBirthYear(2016, now)).toBe(9);
    expect(accountEligibility(9)).toBe('too_young');
    expect(accountEligibility(MIN_ACCOUNT_AGE)).toBe('needs_parent');
    expect(accountEligibility(PARENT_CONSENT_UNDER - 1)).toBe('needs_parent');
    expect(accountEligibility(PARENT_CONSENT_UNDER)).toBe('ok');
  });
  it('metadata đăng ký: có phụ huynh thì ghi email (chữ thường) và đồng ý', () => {
    expect(buildSignupMeta(2000, null, now)).toEqual({ birth_year: 2000, consent_at: now.toISOString() });
    expect(buildSignupMeta(2013, ' Mom@X.VN ', now)).toMatchObject({ parent_email: 'mom@x.vn', parent_consent: true });
  });
});

describe('cài đặt học tập', () => {
  it('chỉ nhận mục tiêu và tốc độ trong danh sách', () => {
    expect(isDailyGoal(30)).toBe(true);
    expect(isDailyGoal(25)).toBe(false);
    expect(isSpeechRate(0.75)).toBe(true);
    expect(isSpeechRate(2)).toBe(false);
  });
  it('đổi mục tiêu áp luôn cho hôm nay, giữ số từ đã học', () => {
    const s = emptyStats({ daily: { date: '2026-11-16', kills: 7, goal: 20, claimed: false } });
    const u = withDailyGoal(s, 50);
    expect(u.dailyGoal).toBe(50);
    expect(u.daily).toMatchObject({ kills: 7, goal: 50 });
    expect(withDailyGoal(s, 33)).toBe(s);
  });
  it('đồng bộ: cài đặt mới được đẩy lên và kéo về (bỏ giá trị lạ)', () => {
    const local = emptyStats({ voiceAccent: 'en-GB', speechRate: 0.75, dailyGoal: 30, autoSpeak: false, reduceMotion: true });
    expect(buildStatsRow(local).settings).toMatchObject({ voiceAccent: 'en-GB', speechRate: 0.75, dailyGoal: 30, autoSpeak: false, reduceMotion: true });
    const row = { ...buildStatsRow(local), settings: { voiceAccent: 'en-GB', speechRate: 9, dailyGoal: 30, reduceMotion: true }, updated_at: new Date(Date.now() + 60_000).toISOString() };
    const merged = mergePulled(emptyStats(), [], { words: [], stats: row, history: [], topics: [] }).stats;
    expect(merged.voiceAccent).toBe('en-GB');
    expect(merged.dailyGoal).toBe(30);
    expect(merged.reduceMotion).toBe(true);
    expect(merged.speechRate).toBeUndefined();
  });
});
