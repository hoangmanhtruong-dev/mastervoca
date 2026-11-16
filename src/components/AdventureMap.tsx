'use client';

import React, { Suspense, useMemo, useState } from 'react';
import type { GameProps } from '@/games/types';
import type { LevelBand, RoundResult, Topic } from '@/types/vocab';
import { getGame } from '@/games/registry';
import { EntitlementService } from '@/services/entitlementService';
import { StorageService } from '@/services/storageService';
import { useLocale } from '@/i18n/LocaleProvider';
import { buildIslands, isIslandComplete, isIslandUnlocked, isStageUnlocked, islandStars, STAGES_PER_ISLAND, stageGame, starsFor, type Island } from '@/lib/adventure';
import { regionCount, regionNameKey, regionOf, REGION_SIZE } from '@/lib/adventureRegions';
import { AdventureMap3D, supportsWebGL, type MapIsland3D } from '@/components/AdventureMap3D';
import { useDialog } from '@/hooks/useDialog';
import { Check, HelpCircle, Lock, Map as MapIcon, Play, Star, X } from 'lucide-react';

const BANDS: LevelBand[] = ['0-3.0', '3.5-5.0', '5.5-6.5', '7.0-8.0'];
/** Số đảo mỗi hàng trên bản đồ (hàng lẻ đi ngược chiều thành đường ngoằn ngoèo) */
const MAP_COLS = 4;
const ROW_H = 150;

const Stars: React.FC<{ n: number }> = ({ n }) => (
  <span className="inline-flex shrink-0" aria-label={`${n}/3`}>
    {[1, 2, 3].map((i) => (
      <Star key={i} className={`h-3.5 w-3.5 ${i <= n ? 'fill-sun text-sun' : 'text-line'}`} />
    ))}
  </span>
);

/**
 * Bản đồ phiêu lưu: các chủ đề là những đảo nối nhau bằng một con đường ngoằn ngoèo; người chơi đi lần lượt từ đảo 1.
 * Mỗi đảo có 5 chặng (mỗi chặng một mini game); xong cả 5 chặng thì đảo sáng xanh và mở đảo kế tiếp.
 */
const AdventureMap: React.FC<GameProps> = ({ words, band, stats, paused, onStatsUpdate, onExit }) => {
  const { t } = useLocale();
  const [curBand, setCurBand] = useState<LevelBand>(band ?? '0-3.0');
  const [selected, setSelected] = useState<string | null>(null);
  const [regionSel, setRegionSel] = useState<number | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [use3d] = useState(() => supportsWebGL());
  const [playing, setPlaying] = useState<{ island: Island; stage: number } | null>(null);
  const [outcome, setOutcome] = useState<{ island: Island; stage: number; stars: number; result: RoundResult } | null>(null);
  const isPro = EntitlementService.isPro();

  const islands = useMemo(() => buildIslands(words, curBand), [words, curBand]);
  const locked = useMemo(
    () => EntitlementService.getLockedTopicIds(islands.map((i) => ({ id: i.topicId, band: i.band }) as Topic), isPro),
    [islands, isPro]
  );

  // ---- Đang chơi một chặng ----
  if (playing) {
    const { island, stage } = playing;
    const gameId = stageGame(stage, island.words, isPro);
    const game = getGame(gameId);
    return (
      <Suspense fallback={<div className="flex flex-1 items-center justify-center text-muted">{t('Đang tải…')}</div>}>
        {React.createElement(game.Component, {
          words: island.words,
          band: island.band,
          stats,
          paused,
          onStatsUpdate,
          onExit: () => setPlaying(null),
          onFinishRound: (result: RoundResult) => {
            if (result.keys) StorageService.recordSession({ keys: result.keys, correct: result.correctKeys ?? 0, ms: result.durationMs ?? 0 });
            const stars = starsFor(result);
            onStatsUpdate(StorageService.recordAdventureStage(island.topicId, stage, stars));
            setPlaying(null);
            setOutcome({ island, stage, stars, result });
          },
        })}
      </Suspense>
    );
  }

  // ---- Kết quả một chặng ----
  if (outcome) {
    const { island, stage, stars, result } = outcome;
    const done = isIslandComplete(stats, island.topicId);
    const nextStage = stage + 1 < STAGES_PER_ISLAND ? stage + 1 : null;
    return (
      <main className="animate-fade-in mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
        <div className="rounded-[36px] bg-surface p-8 text-center" role="status">
          <h2 className="text-xl font-extrabold">{stars > 0 ? t('Qua chặng!') : t('Chưa qua chặng, thử lại nhé')}</h2>
          <div className="mt-3 flex justify-center">
            <Stars n={stars} />
          </div>
          <p className="mt-3 text-sm text-muted">
            {t('Chính xác')}: {result.accuracy}% · XP: {result.totalXp}
          </p>
          {done && <p className="mt-3 rounded-2xl bg-ok/10 p-3 text-sm font-bold text-ok">{t('Hoàn thành đảo "{n}"! Đảo kế tiếp đã mở.', { n: island.topicName })}</p>}
          <div className="mt-6 flex flex-col gap-2">
            {stars > 0 && nextStage !== null && (
              <button
                onClick={() => {
                  setOutcome(null);
                  setPlaying({ island, stage: nextStage });
                }}
                className="h-12 rounded-full bg-[#2B5CFF] text-sm font-bold text-white hover:brightness-110 active:scale-95"
              >
                {t('Chặng tiếp theo')}
              </button>
            )}
            {stars === 0 && (
              <button
                onClick={() => {
                  setOutcome(null);
                  setPlaying({ island, stage });
                }}
                className="h-12 rounded-full bg-[#2B5CFF] text-sm font-bold text-white hover:brightness-110 active:scale-95"
              >
                {t('Thử lại chặng này')}
              </button>
            )}
            <button onClick={() => setOutcome(null)} className="h-12 rounded-full bg-soft text-sm font-semibold hover:brightness-110 active:scale-95">
              {t('Về bản đồ')}
            </button>
          </div>
        </div>
      </main>
    );
  }

  // ---- Bản đồ ----
  const states = islands.map((island, idx) => {
    const planLocked = locked.has(island.topicId);
    const open = isIslandUnlocked(stats, islands, idx) && !planLocked;
    return { island, idx, planLocked, open, complete: isIslandComplete(stats, island.topicId), stars: islandStars(stats, island.topicId) };
  });
  // "Đang ở đây": đảo mở đầu tiên chưa xong
  const currentIdx = states.findIndex((x) => x.open && !x.complete);
  const doneCount = states.filter((x) => x.complete).length;
  const starTotal = states.reduce((a, x) => a + x.stars.reduce((p, n) => p + n, 0), 0);
  const pickedIdx = states.findIndex((x) => x.island.topicId === selected);
  const selIdx = pickedIdx >= 0 ? pickedIdx : Math.max(0, currentIdx);
  const sel = states[selIdx];

  // Chia vùng: mỗi vùng tối đa 10 đảo
  const regionTotal = regionCount(states.length);
  const region = Math.min(regionTotal - 1, regionSel ?? regionOf(selIdx));
  const view = states.slice(region * REGION_SIZE, (region + 1) * REGION_SIZE);
  const regionInfo = Array.from({ length: regionTotal }, (_, r) => {
    const part = states.slice(r * REGION_SIZE, (r + 1) * REGION_SIZE);
    const nm = regionNameKey(curBand, r);
    return { r, name: t(nm.key, { n: nm.n ?? 0 }), done: part.filter((x) => x.complete).length, total: part.length, open: part.some((x) => x.open) };
  });
  const view3d: MapIsland3D[] = view.map((x) => ({
    id: x.island.topicId,
    number: x.idx + 1,
    name: x.island.topicName,
    state: x.complete ? 'done' : x.idx === currentIdx ? 'current' : x.open ? 'open' : 'locked',
    stars: x.complete ? Math.max(1, Math.min(3, Math.round(x.stars.reduce((p, n) => p + n, 0) / STAGES_PER_ISLAND))) : Math.min(3, Math.floor(x.stars.reduce((p, n) => p + n, 0) / STAGES_PER_ISLAND)),
  }));
  const rows = Math.max(1, Math.ceil(view.length / MAP_COLS));
  const pos = view.map((_, i) => {
    const row = Math.floor(i / MAP_COLS);
    const c = i % MAP_COLS;
    const col = row % 2 === 0 ? c : MAP_COLS - 1 - c;
    return { x: ((col + 0.5) / MAP_COLS) * 100, y: row * ROW_H + ROW_H / 2 };
  });
  const seg = (i: number) => {
    const a = pos[i];
    const b = pos[i + 1];
    const my = (a.y + b.y) / 2;
    return a.y === b.y ? `M${a.x},${a.y} L${b.x},${b.y}` : `M${a.x},${a.y} C${a.x},${my} ${b.x},${my} ${b.x},${b.y}`;
  };

  const rule = (n: number, text: string) => (
    <li className="flex gap-3 text-[14px] font-medium leading-snug">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-soft text-[12px] font-extrabold">{n}</span>
      <span>{text}</span>
    </li>
  );

  return (
    <main className="animate-fade-in mx-auto flex w-full max-w-[1480px] flex-1 flex-col gap-3 px-4 py-3 sm:px-5 lg:h-screen lg:flex-none lg:overflow-hidden">
      {/* Hàng đầu: thoát, tiêu đề, chọn cấp độ (một hàng gọn) */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button onClick={onExit} className="inline-flex h-10 items-center gap-2 rounded-full bg-surface px-4 text-sm font-semibold transition hover:bg-soft active:scale-95">
          <X className="h-4 w-4" />
          {t('Thoát')}
        </button>
        <h1 className="inline-flex items-center gap-2 text-[22px] font-extrabold tracking-[-0.03em]">
          <MapIcon className="h-5 w-5 text-ok" />
          {t('Bản đồ phiêu lưu')}
        </h1>
        <div className="flex flex-wrap gap-1.5 lg:ml-auto" role="tablist" aria-label={t('Cấp độ')}>
          {BANDS.map((b) => (
            <button
              key={b}
              role="tab"
              aria-selected={b === curBand}
              onClick={() => {
                setCurBand(b);
                setSelected(null);
                setRegionSel(null);
              }}
              className={`h-9 rounded-full px-3.5 text-[13px] font-bold transition ${b === curBand ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-surface text-muted hover:text-ink'}`}
            >
              {b}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Bản đồ co giãn theo chiều cao còn lại của màn hình */}
        <section aria-label={t('Bản đồ')} className="flex flex-col rounded-[28px] bg-surface p-3 sm:p-4 lg:min-h-0">
          {states.length > 0 && (
            <div className="mb-3 shrink-0">
              <div className="flex items-baseline justify-between gap-3">
                <div className="flex min-w-0 items-baseline gap-2.5">
                  <p className="widget-label whitespace-nowrap">{t('Vùng {n}/{m}', { n: region + 1, m: regionTotal })}</p>
                  <h2 data-testid="region-name" className="truncate text-[20px] font-extrabold leading-tight tracking-[-0.03em]">{regionInfo[region].name}</h2>
                </div>
                <span className="shrink-0 text-[13px] font-bold tabular-nums text-muted">{t('{n}/{m} đảo', { n: regionInfo[region].done, m: regionInfo[region].total })}</span>
              </div>
              {regionTotal > 1 && (
                <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5" aria-label={t('Chọn vùng')} role="group">
                  {regionInfo.map((ri) => (
                    <button
                      key={ri.r}
                      type="button"
                      data-testid="region-btn"
                      aria-pressed={ri.r === region}
                      onClick={() => {
                        setRegionSel(ri.r);
                        const first = states[ri.r * REGION_SIZE];
                        const cur = states.slice(ri.r * REGION_SIZE, (ri.r + 1) * REGION_SIZE).find((x) => x.idx === currentIdx);
                        setSelected((cur ?? first).island.topicId);
                      }}
                      className={`flex h-9 shrink-0 items-center gap-2 rounded-full px-3.5 text-left transition active:scale-95 ${ri.r === region ? 'bg-[var(--pill-on-bg)] text-[var(--pill-on-fg)]' : 'bg-soft hover:brightness-110'} ${ri.open ? '' : 'opacity-60'}`}
                    >
                      <span className="whitespace-nowrap text-[13px] font-extrabold">{ri.name}</span>
                      <span className="text-[11px] font-semibold tabular-nums opacity-75">{ri.done}/{ri.total}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {states.length === 0 ? (
            <p className="py-16 text-center text-sm font-medium text-muted">{t('Cấp độ này chưa có đảo nào.')}</p>
          ) : use3d ? (
            <div className="lg:min-h-0 lg:flex-1">
              <AdventureMap3D
                className="h-[400px] sm:h-[460px] lg:h-full"
                islands={view3d}
                selectedId={states[selIdx]?.island.topicId ?? null}
                onSelect={setSelected}
                ariaLabel={t('Bản đồ 3D')}
                band={curBand}
                region={region}
                labels={{ zoomIn: t('Phóng to'), zoomOut: t('Thu nhỏ'), rotateLeft: t('Xoay trái'), rotateRight: t('Xoay phải'), tiltUp: t('Nghiêng lên'), tiltDown: t('Nghiêng xuống'), reset: t('Đặt lại camera'), focusCurrent: t('Về đảo đang học'), locked: t('Đảo đang khoá') }}
              />
              {/* Danh sách đảo cho bàn phím và trình đọc màn hình (bản đồ 3D chỉ để nhìn và bấm) */}
              <ol className="sr-only">
                {view.map((x) => (
                  <li key={x.island.topicId} data-testid="island" data-open={x.open} data-current={x.idx === currentIdx}>
                    <button type="button" onClick={() => setSelected(x.island.topicId)} aria-pressed={x.idx === selIdx}>
                      {x.idx + 1}. {x.island.topicName}
                      {x.complete ? ` — ${t('Đã hoàn thành')}` : x.planLocked ? ` — ${t('Cần Pro')}` : x.idx === currentIdx ? ` — ${t('Đang ở đây')}` : ''}
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
              <ol className="relative m-0 list-none p-0" style={{ height: rows * ROW_H }}>
                <svg aria-hidden className="absolute inset-0 h-full w-full" viewBox={`0 0 100 ${rows * ROW_H}`} preserveAspectRatio="none">
                  {view.slice(0, -1).map((x, i) => (
                    <path
                      key={x.island.topicId}
                      d={seg(i)}
                      fill="none"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                      strokeWidth={x.complete ? 6 : 4}
                      strokeDasharray={x.complete ? undefined : '2 10'}
                      stroke={x.complete ? 'var(--ok)' : 'var(--line)'}
                    />
                  ))}
                </svg>
                {view.map((x, i) => {
                  const isCur = x.idx === currentIdx;
                  const isSel = x.idx === selIdx;
                  const total = x.stars.reduce((p, n) => p + n, 0);
                  return (
                    <li
                      key={x.island.topicId}
                      data-testid="island"
                      data-open={x.open}
                      data-current={isCur}
                      className="absolute flex w-[22%] -translate-x-1/2 -translate-y-7 flex-col items-center text-center sm:-translate-y-[38px]"
                      style={{ left: `${pos[i].x}%`, top: pos[i].y }}
                    >
                      <button
                        type="button"
                        onClick={() => setSelected(x.island.topicId)}
                        aria-label={`${x.idx + 1}. ${x.island.topicName}`}
                        aria-pressed={isSel}
                        className={`relative flex h-14 w-14 items-center justify-center rounded-full text-[18px] font-extrabold transition active:scale-95 sm:h-[76px] sm:w-[76px] sm:text-[22px] ${
                          x.complete ? 'bg-ok text-[#04210F]' : x.open ? 'bg-[#2B5CFF] text-white' : 'bg-soft text-muted'
                        } ${isSel ? 'ring-4 ring-[var(--ink)] ring-offset-4 ring-offset-[var(--surface)]' : ''} ${isCur ? 'shadow-[0_0_0_8px_rgba(43,92,255,0.28)]' : ''}`}
                      >
                        {x.complete ? <Check aria-hidden className="h-6 w-6 sm:h-8 sm:w-8" strokeWidth={3} /> : x.open ? x.idx + 1 : <Lock aria-hidden className="h-6 w-6" />}
                        {x.open && !x.complete && total > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-[var(--sun)] px-1.5 text-[11px] font-extrabold text-[#1C1400]">{total}★</span>}
                      </button>
                      <span className="mt-2 line-clamp-2 text-[12px] font-bold leading-tight">
                        {x.idx + 1}. {x.island.topicName}
                      </span>
                      {x.complete ? (
                        <span className="mt-0.5 text-[11px] font-bold text-ok">{t('Đã hoàn thành')}</span>
                      ) : x.planLocked ? (
                        <span className="mt-0.5 text-[11px] font-semibold text-muted">{t('Cần Pro')}</span>
                      ) : isCur ? (
                        <span className="mt-0.5 text-[11px] font-bold text-[#5B8CFF]">{t('Đang ở đây')}</span>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </section>

        {/* Cột phải gọn: tiến độ, 5 chặng của đảo đang chọn, nút Luật chơi */}
        <div className="flex flex-col gap-3 lg:min-h-0 lg:overflow-y-auto">
          <section aria-label={t('Hành trình')} className="shrink-0 rounded-[28px] bg-[#2B5CFF] px-5 py-4 text-white">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="widget-label whitespace-nowrap" style={{ color: 'rgb(255 255 255 / 0.78)' }}>
                  {t('Hành trình cấp {band}', { band: curBand })}
                </p>
                <p className="mt-0.5 text-[30px] font-extrabold leading-none tracking-[-0.04em]">
                  {doneCount}
                  <span className="text-[17px] font-bold text-white/70">
                    {' '}
                    / {states.length} {t('đảo')}
                  </span>
                </p>
              </div>
              <p className="whitespace-nowrap pb-0.5 text-[12px] font-semibold text-white/85">★ {starTotal}</p>
            </div>
            <div title={t('{n} sao đã thu được', { n: starTotal })} className="mt-3 h-2 overflow-hidden rounded-full bg-white/25" role="progressbar" aria-valuemin={0} aria-valuemax={states.length} aria-valuenow={doneCount}>
              <div className="h-full rounded-full bg-white transition-all" style={{ width: `${states.length ? (doneCount / states.length) * 100 : 0}%` }} />
            </div>
          </section>

          {sel && (
            <section aria-label={t('Chi tiết đảo')} className="shrink-0 rounded-[28px] bg-surface p-4">
              <div className="flex items-baseline justify-between gap-2">
                <p className="widget-label">{t('Đảo {n}', { n: sel.idx + 1 })}</p>
                <p className="text-[12px] font-medium text-muted">{t('{n} từ', { n: sel.island.words.length })}</p>
              </div>
              <h2 className="mt-0.5 text-[19px] font-extrabold leading-tight tracking-[-0.02em]">{sel.island.topicName}</h2>
              {sel.open ? (
                <ol className="mt-3 space-y-1.5">
                  {Array.from({ length: STAGES_PER_ISLAND }, (_, s) => {
                    const stageOpen = isStageUnlocked(stats, sel.island.topicId, s);
                    const game = getGame(stageGame(s, sel.island.words, isPro));
                    const isNext = stageOpen && sel.stars[s] === 0;
                    return (
                      <li key={s}>
                        <button
                          data-testid="stage"
                          disabled={!stageOpen}
                          onClick={() => setPlaying({ island: sel.island, stage: s })}
                          className={`flex w-full items-center gap-2.5 rounded-[18px] px-2.5 py-1.5 text-left transition enabled:hover:brightness-110 enabled:active:scale-[0.98] disabled:opacity-45 ${isNext ? 'bg-[#2B5CFF] text-white' : 'bg-soft'}`}
                        >
                          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${isNext ? 'bg-white/20' : 'bg-surface'}`}>
                            {stageOpen ? <game.icon className="h-4 w-4" /> : <Lock className="h-3.5 w-3.5" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className={`block text-[10px] font-bold uppercase leading-none tracking-wider ${isNext ? 'text-white/75' : 'text-muted'}`}>{t('Chặng {n}', { n: s + 1 })}</span>
                            <span className="mt-0.5 block truncate text-[13px] font-bold leading-tight">{t(game.nameKey)}</span>
                          </span>
                          {isNext ? <Play aria-hidden className="h-4 w-4 shrink-0 fill-current" /> : <Stars n={sel.stars[s]} />}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="mt-3 flex items-start gap-2 rounded-[18px] bg-soft p-3 text-[13px] font-semibold text-muted">
                  <Lock aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                  {sel.planLocked ? t('Đảo này thuộc gói Pro. Nâng cấp để mở.') : t('Hoàn thành đảo trước để mở')}
                </p>
              )}
            </section>
          )}

          <button type="button" onClick={() => setShowRules(true)} className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-surface text-[14px] font-bold transition hover:bg-soft active:scale-95">
            <HelpCircle aria-hidden className="h-4 w-4" />
            {t('Luật chơi')}
          </button>
        </div>
      </div>

      {showRules && <RulesDialog title={t('Luật chơi')} closeLabel={t('Đóng')} onClose={() => setShowRules(false)}>{[
        rule(1, t('Mỗi chủ đề là một đảo trên bản đồ. Đi lần lượt từ đảo 1.')),
        rule(2, t('Mỗi đảo có 5 chặng, mỗi chặng một mini game. Đạt ít nhất 1 sao để qua chặng.')),
        rule(3, t('Xong cả 5 chặng thì đảo sáng xanh và mở đảo kế tiếp.')),
        rule(4, t('Sao: 1 sao khi hoàn thành, 2 sao từ 70% chính xác, 3 sao từ 90%.')),
      ]}</RulesDialog>}
    </main>
  );
};

/** Hộp thoại luật chơi (thay cho thẻ luật luôn hiện, để trang gọn trong một màn hình) */
const RulesDialog: React.FC<{ title: string; closeLabel: string; onClose: () => void; children: React.ReactNode }> = ({ title, closeLabel, onClose, children }) => {
  const dialogRef = useDialog(onClose);
  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 outline-none backdrop-blur-sm">
      <div className="w-full max-w-md rounded-[36px] bg-surface p-7 text-ink shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-[26px] font-extrabold tracking-[-0.03em]">{title}</h2>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-soft transition hover:brightness-110 active:scale-95">
            <X aria-hidden className="h-5 w-5" />
          </button>
        </div>
        <ul className="mt-5 space-y-3.5">{children}</ul>
      </div>
    </div>
  );
};

export default AdventureMap;
