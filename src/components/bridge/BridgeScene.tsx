'use client';

import React from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import './bridge.css';

interface BridgeSceneProps {
  /** Tổng số ván cần đặt để sang bờ */
  target: number;
  /** Số ván đã đặt chắc */
  placed: number;
  /** Số ván đã gãy */
  broken: number;
  /** Tổng số ván gãy tối đa (mạng) */
  maxBroken: number;
  /** Chỉ số ô đang có ván vừa gãy rơi xuống */
  justBrokenPlank: number | null;
  /** Rung cả cảnh khi vừa sai */
  shake: boolean;
}

/** Cảnh 3D hẻm vực: hai vách đá, cầu ván gỗ, sông bên dưới, nhân vật đi qua cầu. */
export function BridgeScene({ target, placed, broken, maxBroken, justBrokenPlank, shake }: BridgeSceneProps) {
  const { t } = useLocale();
  const done = placed >= target;
  // Vị trí nhân vật theo % chiều dài mặt cầu: bờ trái (-6%) -> giữa ván cuối đã đặt -> bờ phải (106%)
  const walkerLeft = done ? 106 : placed === 0 ? -6 : ((placed - 0.5) / target) * 100;
  const danger = maxBroken - broken <= 1 && broken > 0;

  return (
    <div
      className={`brs-scene ${shake ? 'brs-shake' : ''} ${danger ? 'brs-danger' : ''}`}
      role="img"
      aria-label={t('Đã đặt {n}/{m} ván', { n: placed, m: target })}
    >
      {/* Trời, mặt trời, mây, núi xa nhiều lớp (parallax) */}
      <div className="brs-sky" aria-hidden>
        <div className="brs-sun" />
        <div className="brs-cloud brs-cloud-a" />
        <div className="brs-cloud brs-cloud-b" />
        <div className="brs-cloud brs-cloud-c" />
        <svg className="brs-mount brs-mount-far" viewBox="0 0 400 80" preserveAspectRatio="none">
          <polygon points="0,80 0,48 40,22 78,46 120,16 170,50 214,24 262,52 308,18 354,46 400,28 400,80" />
        </svg>
        <svg className="brs-mount brs-mount-near" viewBox="0 0 400 80" preserveAspectRatio="none">
          <polygon points="0,80 0,58 52,34 104,60 160,30 222,62 280,36 340,60 400,40 400,80" />
        </svg>
      </div>

      {/* Hai vách đá và vực sâu */}
      <div className="brs-canyon" aria-hidden>
        <div className="brs-cliff brs-cliff-left">
          <div className="brs-grass" />
          <div className="brs-rock" />
        </div>
        <div className="brs-gap">
          <div className="brs-mist" />
          <div className="brs-river">
            <div className="brs-wave brs-wave-a" />
            <div className="brs-wave brs-wave-b" />
          </div>
        </div>
        <div className="brs-cliff brs-cliff-right">
          <div className="brs-grass" />
          <div className="brs-rock" />
        </div>
      </div>

      {/* Lều xuất phát và cổng đích */}
      <div className="brs-camp" aria-hidden>
        <svg viewBox="0 0 48 40" className="h-full w-full">
          <polygon points="4,38 24,6 44,38" fill="#e8553d" />
          <polygon points="24,6 44,38 24,38" fill="#c43f2a" />
          <polygon points="18,38 24,22 30,38" fill="#3b1d12" />
          <line x1="24" y1="6" x2="24" y2="0" stroke="#5a3a1c" strokeWidth="1.5" />
        </svg>
      </div>
      <div className={`brs-goal ${done ? 'brs-goal-win' : ''}`} aria-hidden>
        <svg viewBox="0 0 48 52" className="h-full w-full">
          <rect x="6" y="20" width="36" height="30" fill="#c9b8a0" />
          <rect x="6" y="20" width="36" height="6" fill="#a8977d" />
          <rect x="6" y="14" width="8" height="8" fill="#c9b8a0" />
          <rect x="20" y="14" width="8" height="8" fill="#c9b8a0" />
          <rect x="34" y="14" width="8" height="8" fill="#c9b8a0" />
          <path d="M19 50 V36 a5 5 0 0 1 10 0 V50 Z" fill="#3b2a1a" />
          <line x1="24" y1="14" x2="24" y2="2" stroke="#5a3a1c" strokeWidth="1.5" />
          <polygon className="brs-flag" points="24,2 38,6 24,10" fill="#ffd60a" />
        </svg>
      </div>

      {/* Mặt cầu: dây thừng, cọc, các ván gỗ 3D */}
      <div className="brs-bridge">
        <div className="brs-post brs-post-l" aria-hidden />
        <div className="brs-post brs-post-r" aria-hidden />
        <div className="brs-rope brs-rope-back" aria-hidden />
        <div className="brs-deck">
          {Array.from({ length: target }, (_, i) => {
            const isPlaced = i < placed;
            const isJustBroken = justBrokenPlank === i;
            return (
              <div
                key={i}
                data-testid="plank"
                data-placed={isPlaced}
                className={`brs-plank ${isPlaced ? 'brs-plank-placed' : 'brs-plank-empty'} ${
                  i === placed && !done ? 'brs-plank-next' : ''
                }`}
              >
                {isPlaced && (
                  <>
                    <span className="brs-nail brs-nail-l" aria-hidden />
                    <span className="brs-nail brs-nail-r" aria-hidden />
                  </>
                )}
                {isJustBroken && (
                  <div className="brs-plank-snap" aria-hidden>
                    <span className="brs-half brs-half-l" />
                    <span className="brs-half brs-half-r" />
                    <span className="brs-splash" />
                  </div>
                )}
              </div>
            );
          })}

          {/* Nhân vật thám hiểm; luôn thẳng đứng, chỉ dịch chuyển ngang */}
          <div
            className={`brs-walker ${done ? 'brs-walker-win' : placed > 0 ? 'brs-walker-step' : ''}`}
            style={{ left: `${walkerLeft}%` }}
            aria-hidden
          >
            <svg viewBox="0 0 28 44" className="h-full w-full">
              <ellipse cx="14" cy="42" rx="9" ry="2" fill="rgba(0,0,0,0.25)" />
              <rect className="brs-leg brs-leg-a" x="9" y="28" width="4" height="12" rx="2" fill="#2b3a67" />
              <rect className="brs-leg brs-leg-b" x="15" y="28" width="4" height="12" rx="2" fill="#2b3a67" />
              <rect x="7" y="13" width="14" height="17" rx="5" fill="#2B5CFF" />
              <rect x="3" y="15" width="6" height="12" rx="3" fill="#8b5a2b" />
              <circle cx="14" cy="9" r="6" fill="#f3c9a0" />
              <path d="M7 8 a7 6 0 0 1 14 0 Z" fill="#ffd60a" />
              <rect x="6" y="7" width="16" height="2" rx="1" fill="#e0b300" />
              <circle cx="16.5" cy="10" r="0.9" fill="#222" />
            </svg>
          </div>
        </div>
        <div className="brs-rope brs-rope-front" aria-hidden />
      </div>

      {/* Nhãn kính hai đầu cầu */}
      <span className="brs-tag brs-tag-start">{t('Bờ xuất phát')}</span>
      <span className="brs-tag brs-tag-end">{t('Đích đến')}</span>
      {done && <span className="brs-sparkles" aria-hidden />}
      {broken > 0 && (
        <p className="brs-broken-note">{t('Ván gãy: {n}/{m}', { n: broken, m: maxBroken })}</p>
      )}
    </div>
  );
}
