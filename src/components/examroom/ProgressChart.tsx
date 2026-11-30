'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import { progressPoints, SERIES, yDomain, type ProgressPoint, type SeriesKey } from '@/lib/exam/progress';
import { APPROX_SPREAD, toeicText } from '@/lib/exam/scoring';
import type { Attempt } from '@/lib/exam/attempts';
import type { ExamId } from '@/lib/exam/types';

interface ProgressChartProps {
  attempts: readonly Attempt[];
  exam: ExamId;
  /** Mục tiêu trên thang của biểu đồ: điểm TOEIC, hoặc điểm thang 10 ứng với bậc VSTEP */
  target?: { value: number; label: string };
}

// Hai màu đã kiểm tra bằng trình kiểm tra bảng màu trên nền thẻ sáng và tối
const COLOR: Record<SeriesKey, string> = {
  total: '[--series:#2b5cff] dark:[--series:#4c82ff]',
  listening: '[--series:#2b5cff] dark:[--series:#4c82ff]',
  reading: '[--series:#c25e00] dark:[--series:#c9760a]',
};
const NAME: Record<SeriesKey, string> = { total: 'Tổng điểm', listening: 'Nghe', reading: 'Đọc' };

const H = 220;
const PAD = { top: 18, right: 52, bottom: 26, left: 36 };

/** Điểm của các lượt thi thật theo thời gian, kèm đường mục tiêu */
export const ProgressChart: React.FC<ProgressChartProps> = ({ attempts, exam, target }) => {
  const { t, locale } = useLocale();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<number | null>(null);
  const points = progressPoints(attempts, exam);
  const has = points.length > 0;

  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.round(e.contentRect.width))));
    watch.observe(el);
    return () => watch.disconnect();
  }, [has]);

  if (!attempts.some((a) => a.exam === exam)) return null;

  const lang = locale === 'en' ? 'en-US' : 'vi-VN';
  const day = (iso: string) => new Date(iso).toLocaleDateString(lang, { day: 'numeric', month: 'numeric' });
  const num = (v: number) => v.toLocaleString(lang);
  const text = (p: ProgressPoint, key: SeriesKey) => {
    const v = p.values[key];
    if (v === undefined) return '—';
    return exam === 'toeic' ? toeicText(v, p.approx, 'total') : num(v);
  };
  const series = SERIES[exam].filter((k) => points.some((p) => p.values[k] !== undefined));
  const spread = (p: ProgressPoint) => (p.approx ? APPROX_SPREAD.total : 0);
  const domain = yDomain(exam, [...points.flatMap((p) => series.flatMap((k) => (p.values[k] === undefined ? [] : [p.values[k]! - spread(p), p.values[k]! + spread(p)]))), ...(target ? [target.value] : [])]);
  const plotW = width - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length === 1 ? plotW / 2 : (plotW * i) / (points.length - 1));
  const y = (v: number) => PAD.top + plotH * (1 - (Math.min(domain.max, Math.max(domain.min, v)) - domain.min) / (domain.max - domain.min));
  // Nhãn ngày: không chồng nhau, luôn có lượt đầu và lượt cuối
  const every = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor(plotW / 56))));
  const showDate = (i: number) => i === points.length - 1 || (i % every === 0 && points.length - 1 - i >= every);
  // Nhãn trực tiếp ở điểm cuối; hai đường sát nhau thì tách nhãn ra
  const ends = series
    .map((key) => {
      const i = points.reduce((last, p, at) => (p.values[key] === undefined ? last : at), 0);
      return { key, i, at: y(points[i].values[key] ?? 0) };
    })
    .sort((a, b) => a.at - b.at);
  if (ends.length === 2 && ends[1].at - ends[0].at < 14) {
    const mid = (ends[0].at + ends[1].at) / 2;
    ends[0].at = mid - 7;
    ends[1].at = mid + 7;
  }
  const shown = active !== null && points[active] ? active : null;

  return (
    <div data-testid="exam-progress" className="mt-8">
      <h2 className="mb-3 text-[20px] font-extrabold tracking-[-0.02em]">{t('Tiến bộ')}</h2>
      <div className="rounded-[26px] bg-surface p-5">
        {!has ? (
          <p className="text-[14px] font-medium text-muted">
            {exam === 'vstep' ? t('Biểu đồ hiện sau khi bạn thi thật trọn một đề đầy đủ, trả lời ít nhất nửa số câu.') : t('Biểu đồ hiện sau khi bạn thi thật trọn một đề, không bị gián đoạn và trả lời ít nhất nửa số câu.')}
          </p>
        ) : (
          <>
            {(series.length > 1 || target) && (
              <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] font-semibold text-muted">
                {series.length > 1 &&
                  series.map((k) => (
                    <li key={k} className={`flex items-center gap-1.5 ${COLOR[k]}`}>
                      <i aria-hidden className="block h-[3px] w-4 rounded-full bg-[var(--series)]" />
                      {t(NAME[k])}
                    </li>
                  ))}
                {target && (
                  <li className="flex items-center gap-1.5">
                    <i aria-hidden className="block w-4 border-t-2 border-dashed border-current" />
                    {target.label}
                  </li>
                )}
              </ul>
            )}
            <div ref={box} className="relative" onPointerLeave={() => setActive(null)}>
              <svg width={width} height={H} role="img" aria-label={t('Điểm ước lượng qua {n} lượt thi thật. Số liệu có trong bảng bên dưới.', { n: points.length })} className="block max-w-full">
                {domain.ticks.map((v) => (
                  <g key={v}>
                    <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={1} />
                    <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" className="fill-[var(--muted)] text-[11px] tabular-nums">{num(v)}</text>
                  </g>
                ))}
                {target && <line data-testid="exam-progress-target" x1={PAD.left} x2={width - PAD.right} y1={y(target.value)} y2={y(target.value)} stroke="var(--muted)" strokeWidth={2} strokeDasharray="5 5" />}
                {shown !== null && <line x1={x(shown)} x2={x(shown)} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--muted)" strokeWidth={1} />}
                {series.map((key) => {
                  const marks = points.map((p, i) => ({ p, i, v: p.values[key] })).filter((m): m is { p: ProgressPoint; i: number; v: number } => m.v !== undefined);
                  return (
                    <g key={key} className={COLOR[key]}>
                      {marks.length > 1 && <polyline points={marks.map((m) => `${x(m.i)},${y(m.v)}`).join(' ')} fill="none" stroke="var(--series)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
                      {marks.map((m) => (
                        <g key={m.p.id}>
                          {m.p.approx && <line x1={x(m.i)} x2={x(m.i)} y1={y(m.v + spread(m.p))} y2={y(m.v - spread(m.p))} stroke="var(--series)" strokeWidth={4} strokeLinecap="round" opacity={0.35} />}
                          <circle data-testid="exam-progress-mark" cx={x(m.i)} cy={y(m.v)} r={shown === m.i ? 6 : 4.5} fill={m.p.approx ? 'var(--surface)' : 'var(--series)'} stroke={m.p.approx ? 'var(--series)' : 'var(--surface)'} strokeWidth={2} />
                        </g>
                      ))}
                    </g>
                  );
                })}
                {ends.map((e) => (
                  <text key={e.key} x={x(e.i) + 10} y={e.at + 4} className="fill-[var(--ink)] text-[12px] font-bold tabular-nums">
                    {exam === 'toeic' ? num(points[e.i].values[e.key]!) : text(points[e.i], e.key)}
                  </text>
                ))}
                {points.map((p, i) =>
                  showDate(i) ? (
                    <text key={p.id} x={x(i)} y={H - 6} textAnchor="middle" className="fill-[var(--muted)] text-[11px] tabular-nums">{day(p.at)}</text>
                  ) : null
                )}
              </svg>
              {/* Vùng chạm rộng hơn điểm vẽ: mỗi lượt một cột, dùng được bằng bàn phím */}
              {points.map((p, i) => {
                const half = points.length === 1 ? plotW / 2 : plotW / (points.length - 1) / 2;
                const left = Math.max(0, x(i) - half);
                return (
                  <button
                    key={p.id}
                    type="button"
                    data-testid="exam-progress-hit"
                    aria-label={`${day(p.at)}, ${p.title}: ${series.map((k) => `${t(NAME[k])} ${text(p, k)}`).join(', ')}`}
                    onPointerEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    onClick={() => setActive(i)}
                    className="absolute top-0 rounded-[10px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                    style={{ left, width: Math.min(width, x(i) + half) - left, height: H }}
                  />
                );
              })}
              {shown !== null && (
                <div
                  role="status"
                  data-testid="exam-progress-tip"
                  className="pointer-events-none absolute top-0 z-10 w-max max-w-[220px] rounded-[14px] bg-[var(--pill-on-bg)] px-3 py-2 text-[12px] font-semibold text-[var(--pill-on-fg)] shadow-lg"
                  style={x(shown) > width / 2 ? { right: width - x(shown) + 10 } : { left: x(shown) + 10 }}
                >
                  <p className="truncate">{day(points[shown].at)} · {points[shown].title}</p>
                  {series.map((k) => (
                    <p key={k} className="tabular-nums">{t(NAME[k])}: <b>{text(points[shown], k)}</b></p>
                  ))}
                </div>
              )}
            </div>
            <p className="mt-2 text-[12px] font-medium text-muted">
              {t('Chỉ tính lượt thi thật làm trọn đề, không bị gián đoạn và đã trả lời ít nhất nửa số câu. Làm lại đề đã làm thường ra điểm cao hơn.')}
              {points.some((p) => p.approx) ? ` ${t('Chấm rỗng là đề ngắn; vạch mờ là khoảng điểm.')}` : ''}
            </p>
            <details className="mt-2">
              <summary className="cursor-pointer text-[13px] font-bold text-muted hover:text-ink">{t('Xem dạng bảng')}</summary>
              <table data-testid="exam-progress-table" className="mt-2 w-full text-left text-[13px]">
                <thead>
                  <tr className="text-muted">
                    <th className="py-1 pr-3 font-bold">{t('Ngày')}</th>
                    <th className="py-1 pr-3 font-bold">{t('Đề')}</th>
                    {series.map((k) => <th key={k} className="py-1 pr-3 text-right font-bold">{t(NAME[k])}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {points.map((p) => (
                    <tr key={p.id} className="border-t border-line">
                      <td className="py-1.5 pr-3 tabular-nums">{day(p.at)}</td>
                      <td className="py-1.5 pr-3">{p.title}</td>
                      {series.map((k) => <td key={k} className="whitespace-nowrap py-1.5 pr-3 text-right font-bold tabular-nums">{text(p, k)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        )}
      </div>
    </div>
  );
};
