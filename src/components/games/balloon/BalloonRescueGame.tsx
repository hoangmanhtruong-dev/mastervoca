'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameProps } from '@/games/types';
import { StorageService } from '@/services/storageService';
import { soundService } from '@/services/soundService';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatInt } from '@/lib/core/format';
import { isImeKey } from '@/lib/core/ime';
import { useImeWarning } from '@/hooks/useImeWarning';
import { prioritizeWords } from '@/lib/learning/questions';
import { RoundTracker } from '@/lib/learning/roundTracker';
import {
  MAX_WRONG,
  HINTS_PER_ROUND,
  applyHint,
  characterMood,
  guessLetter,
  initBalloon,
  levelForBalloons,
  maskWord,
  summarize,
  wordScoreWithHints,
  wrongLetters,
} from '@/lib/games/balloon';
import { AUTO_ADVANCE_MS, shouldAutoAdvance } from '@/lib/core/autoAdvance';
import {
  GameStatusIsland,
  IslandLives,
  IslandStreak,
} from '@/components/island/GameStatusIsland';
import { useIslandNotice } from '@/hooks/useIslandNotice';
import { Ring, WidgetLabel } from '@/components/widgets/primitives';
import { ArrowRight, Heart, Sparkles, Volume2, X } from 'lucide-react';
import './balloon.css';

const BALLOON_COLORS = ['#fb7185', '#fbbf24', '#34d399', '#38bdf8', '#a78bfa', '#f472b6'];
const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

const CONFETTI_PIECES = [
  { x: 5, delay: 0, duration: 1.2, color: '#fb7185', rot: 15 },
  { x: 12, delay: 0.15, duration: 1.4, color: '#fbbf24', rot: 45 },
  { x: 18, delay: 0.05, duration: 1.3, color: '#34d399', rot: 75 },
  { x: 25, delay: 0.25, duration: 1.5, color: '#38bdf8', rot: 120 },
  { x: 30, delay: 0.1, duration: 1.1, color: '#a78bfa', rot: 30 },
  { x: 38, delay: 0.3, duration: 1.6, color: '#f472b6', rot: 90 },
  { x: 44, delay: 0.08, duration: 1.3, color: '#fb7185', rot: 60 },
  { x: 50, delay: 0.22, duration: 1.4, color: '#fbbf24', rot: 135 },
  { x: 55, delay: 0.02, duration: 1.2, color: '#34d399', rot: 25 },
  { x: 62, delay: 0.18, duration: 1.5, color: '#38bdf8', rot: 80 },
  { x: 68, delay: 0.28, duration: 1.3, color: '#a78bfa', rot: 110 },
  { x: 74, delay: 0.12, duration: 1.4, color: '#f472b6', rot: 40 },
  { x: 80, delay: 0.04, duration: 1.2, color: '#fb7185', rot: 70 },
  { x: 86, delay: 0.2, duration: 1.5, color: '#fbbf24', rot: 150 },
  { x: 92, delay: 0.14, duration: 1.3, color: '#34d399', rot: 55 },
  { x: 96, delay: 0.26, duration: 1.6, color: '#38bdf8', rot: 95 },
  { x: 8, delay: 0.32, duration: 1.4, color: '#a78bfa', rot: 140 },
  { x: 22, delay: 0.16, duration: 1.2, color: '#f472b6', rot: 35 },
  { x: 35, delay: 0.24, duration: 1.5, color: '#fb7185', rot: 105 },
  { x: 48, delay: 0.34, duration: 1.3, color: '#fbbf24', rot: 65 },
  { x: 65, delay: 0.06, duration: 1.4, color: '#34d399', rot: 125 },
  { x: 78, delay: 0.36, duration: 1.6, color: '#38bdf8', rot: 85 },
  { x: 88, delay: 0.11, duration: 1.2, color: '#a78bfa', rot: 50 },
  { x: 94, delay: 0.21, duration: 1.5, color: '#f472b6', rot: 115 },
];

/** Rung nhẹ trên thiết bị hỗ trợ */
function haptic(pattern: number | number[]) {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    navigator.vibrate(pattern);
  } catch {
    // bỏ qua
  }
}

interface SceneProps {
  wrong: number;
  lost: boolean;
  won: boolean;
  shake: boolean;
  lastPoppedIndex: number | null;
  t: (key: string, params?: Record<string, string | number>) => string;
}

/** Cảnh khinh khí cầu hoàng hôn 3D: tán nhiều múi, giỏ mây, biểu cảm nhân vật, bãi gai và thước đo khoảng cách */
const Scene: React.FC<SceneProps> = ({ wrong, lost, won, shake, lastPoppedIndex, t }) => {
  const left = MAX_WRONG - wrong;
  const mood = characterMood(wrong, lost ? 'lost' : won ? 'won' : 'playing');

  // Cao độ khinh khí cầu: hạ dần theo số bóng mất
  const balloonYOffset = won ? -120 : lost ? 115 : wrong * 19;
  const basketClass = shake
    ? 'bl-basket-shake'
    : lost
      ? 'bl-basket-crash'
      : won
        ? 'bl-balloon-soar'
        : 'bl-balloon-sway';

  // Vị trí con trỏ thước đo độ cao (32px ở mức cao nhất, 168px ở mức nguy hiểm sát gai)
  const gaugePointerY = Math.min(168, 34 + wrong * 22);

  return (
    <svg
      viewBox="0 0 320 240"
      className="h-full w-full select-none"
      role="img"
      aria-label={`${left}/${MAX_WRONG}`}
    >
      <defs>
        {/* Bầu trời hoàng hôn rực rỡ */}
        <linearGradient id="bl-sunset-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#120e26" />
          <stop offset="35%" stopColor="#3b1647" />
          <stop offset="65%" stopColor="#84224c" />
          <stop offset="85%" stopColor="#d85028" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>

        {/* Quầng sáng mặt trời lặn ở chân trời */}
        <radialGradient id="bl-sun-glow" cx="55%" cy="80%" r="55%">
          <stop offset="0%" stopColor="#ffeaa7" stopOpacity="0.9" />
          <stop offset="35%" stopColor="#f39c12" stopOpacity="0.6" />
          <stop offset="70%" stopColor="#e74c3c" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#2c3e50" stopOpacity="0" />
        </radialGradient>

        {/* Thước đo khoảng cách an toàn -> nguy hiểm */}
        <linearGradient id="bl-altitude-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10b981" />
          <stop offset="35%" stopColor="#38bdf8" />
          <stop offset="70%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#ef4444" />
        </linearGradient>

        {/* Sương mù lượn trên bãi gai */}
        <linearGradient id="bl-fog-sunset" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f59e0b" stopOpacity="0" />
          <stop offset="50%" stopColor="#e11d48" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#160a1c" stopOpacity="0.65" />
        </linearGradient>

        {/* 3D Shading của quả cầu chính */}
        <radialGradient id="bl-envelope-volume" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
          <stop offset="45%" stopColor="#000000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.55" />
        </radialGradient>

        {/* Các múi khí cầu có bóng khối */}
        <linearGradient id="bl-gore-rose" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#e11d48" />
          <stop offset="50%" stopColor="#fb7185" />
          <stop offset="100%" stopColor="#be123c" />
        </linearGradient>
        <linearGradient id="bl-gore-amber" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#d97706" />
          <stop offset="50%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id="bl-gore-purple" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#7c3aed" />
          <stop offset="50%" stopColor="#a78bfa" />
          <stop offset="100%" stopColor="#6d28d9" />
        </linearGradient>
        <linearGradient id="bl-gore-teal" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#059669" />
          <stop offset="50%" stopColor="#34d399" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>

        {/* Ngọn lửa đầu đốt */}
        <linearGradient id="bl-flame-grad" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="40%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#ef4444" />
        </linearGradient>

        {/* Giỏ mây đan */}
        <linearGradient id="bl-basket-rim" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#78350f" />
          <stop offset="50%" stopColor="#b45309" />
          <stop offset="100%" stopColor="#78350f" />
        </linearGradient>
      </defs>

      {/* Bầu trời hoàng hôn */}
      <rect width="320" height="240" rx="20" fill="url(#bl-sunset-sky)" />

      {/* Mặt trời lặn đỏ rực */}
      <circle cx="175" cy="190" r="54" fill="url(#bl-sun-glow)" />
      <circle cx="175" cy="190" r="28" fill="#ffeaa7" opacity="0.6" />

      {/* Các ngôi sao sớm lấp lánh trên đỉnh trời */}
      <circle cx="45" cy="22" r="1.3" fill="#ffffff" className="bl-star-1" />
      <circle cx="110" cy="16" r="1.1" fill="#ffffff" className="bl-star-2" />
      <circle cx="215" cy="18" r="1.2" fill="#ffffff" className="bl-star-3" />
      <circle cx="280" cy="28" r="1.4" fill="#ffffff" className="bl-star-4" />
      <circle cx="295" cy="65" r="1" fill="#ffffff" className="bl-star-5" />

      {/* Dãy núi xa ở chân trời */}
      <path
        d="M 28 196 Q 70 178 120 188 T 210 180 T 290 186 T 320 192 L 320 240 L 28 240 Z"
        fill="#26102f"
        opacity="0.85"
      />

      {/* Các lớp mây hoàng hôn trôi parallax */}
      <g className="bl-cloud-far" opacity="0.35">
        <ellipse cx="65" cy="45" rx="32" ry="8" fill="#fda4af" />
        <ellipse cx="85" cy="40" rx="22" ry="7" fill="#fda4af" />
        <ellipse cx="250" cy="72" rx="36" ry="9" fill="#fda4af" />
        <ellipse cx="275" cy="68" rx="24" ry="8" fill="#fda4af" />
      </g>
      <g className="bl-cloud-mid" opacity="0.4">
        <ellipse cx="140" cy="85" rx="42" ry="10" fill="#fbcfe8" />
        <ellipse cx="165" cy="80" rx="28" ry="9" fill="#fed7aa" />
      </g>

      {/* ================= THƯỚC ĐO KHOẢNG CÁCH (AN TOÀN -> NGUY HIỂM) ================= */}
      <g aria-label={t('Thước đo khoảng cách')}>
        {/* Hộp rãnh kính mờ */}
        <rect
          x="10"
          y="22"
          width="16"
          height="164"
          rx="8"
          fill="#0c071a"
          fillOpacity="0.75"
          stroke="rgba(255, 255, 255, 0.2)"
          strokeWidth="1"
        />

        {/* Vạch gradient độ cao */}
        <rect
          x="16.5"
          y="34"
          width="3"
          height="138"
          rx="1.5"
          fill="url(#bl-altitude-grad)"
          opacity="0.9"
        />

        {/* Các nấc chia khoảng cách */}
        {Array.from({ length: 7 }, (_, idx) => (
          <line
            key={idx}
            x1="12"
            y1={34 + idx * 23}
            x2="15"
            y2={34 + idx * 23}
            stroke="#ffffff"
            strokeWidth="1"
            opacity="0.45"
          />
        ))}

        {/* Chữ nhãn: An toàn ở trên, Nguy hiểm ở đáy */}
        <text
          x="18"
          y="18"
          textAnchor="middle"
          fill="#34d399"
          fontSize="6"
          fontWeight="bold"
          letterSpacing="0.2"
        >
          {t('An toàn')}
        </text>
        <text
          x="18"
          y="198"
          textAnchor="middle"
          fill="#ef4444"
          fontSize="5.5"
          fontWeight="bold"
          letterSpacing="0.2"
        >
          {t('Nguy hiểm')}
        </text>

        {/* Mũi tên con trỏ độ cao của khinh khí cầu */}
        <g
          style={{
            transform: `translateY(${gaugePointerY - 34}px)`,
            transition: 'transform 0.6s cubic-bezier(.3,1.3,.5,1)',
          }}
        >
          <polygon
            points="29,34 23,31 23,37"
            fill={wrong >= 5 ? '#ef4444' : wrong >= 3 ? '#f59e0b' : '#34d399'}
            className={wrong >= 5 ? 'bl-gauge-danger' : ''}
          />
          <circle
            cx="18"
            cy="34"
            r="3"
            fill={wrong >= 5 ? '#ef4444' : wrong >= 3 ? '#f59e0b' : '#34d399'}
            stroke="#ffffff"
            strokeWidth="1"
            className={wrong >= 5 ? 'bl-gauge-danger' : ''}
          />
        </g>
      </g>

      {/* ================= BÃI GAI / NÚI NHỌN NGUY HIỂM Ở ĐÁY ================= */}
      {/* Sương mù dày quanh bãi gai */}
      <rect y="180" width="320" height="42" fill="url(#bl-fog-sunset)" />

      {/* Dãy gai / chông nhọn 3D */}
      <g>
        {/* Nền bãi đá tối */}
        <rect y="218" width="320" height="22" fill="#140a1c" />
        {/* Các mũi gai sắc nhọn đa giác hai mặt sáng tối */}
        {Array.from({ length: 15 }, (_, i) => {
          const sx = 28 + i * 19;
          const spikeH = 26 + (i % 3) * 6;
          const tipY = 222 - spikeH;
          return (
            <g key={i}>
              {/* Mặt trái nhận sáng hoàng hôn */}
              <polygon
                points={`${sx - 9},222 ${sx},${tipY} ${sx},222`}
                fill="#4a1f3d"
                stroke="#63254e"
                strokeWidth="0.5"
              />
              {/* Mặt phải chìm trong bóng tối */}
              <polygon
                points={`${sx},222 ${sx},${tipY} ${sx + 9},222`}
                fill="#200d23"
                stroke="#331437"
                strokeWidth="0.5"
              />
              {/* Tia sáng phản quang đỏ rực trên đỉnh nhọn */}
              <circle cx={sx} cy={tipY} r="1" fill="#f43f5e" opacity="0.8" />
            </g>
          );
        })}
      </g>

      {/* ================= CỤM KHINH KHÍ CẦU TO Ở GIỮA ================= */}
      <g
        className={basketClass}
        style={{
          transform: `translateY(${balloonYOffset}px)`,
          transition: 'transform 0.6s cubic-bezier(.3,1.3,.5,1)',
        }}
      >
        {/* Các quả bóng màu nhỏ xếp trên đỉnh giữ khinh khí cầu */}
        <g id="bl-top-balloons">
          {Array.from({ length: MAX_WRONG }, (_, i) => {
            const popped = i < wrong;
            const isJustPopped = i === lastPoppedIndex;
            // Vị trí 6 bóng xếp vòng cung trên đỉnh vòm khí cầu (từ x=135 đến x=215)
            const bx = 135 + i * 16;
            const by = 25 + Math.abs(i - 2.5) * 3.5;
            const balloonColor = BALLOON_COLORS[i % BALLOON_COLORS.length];

            return (
              <g
                key={i}
                className={popped ? 'bl-balloon-popped' : ''}
                style={{ transformOrigin: `${bx}px ${by}px` }}
              >
                {/* Dây buộc từ quả bóng xuống đỉnh nắp khí cầu */}
                <line
                  x1={bx}
                  y1={by + 11}
                  x2="175"
                  y2="50"
                  stroke="#ffffff"
                  strokeWidth="0.8"
                  opacity="0.4"
                />

                {/* Quả bóng 3D */}
                <ellipse cx={bx} cy={by} rx="7.5" ry="9.5" fill={balloonColor} />
                {/* Đốm phản quang tạo khối cầu tròn */}
                <ellipse
                  cx={bx - 2.5}
                  cy={by - 3}
                  rx="2.2"
                  ry="3.2"
                  fill="#ffffff"
                  opacity="0.55"
                />
                {/* Nút thắt bóng */}
                <polygon
                  points={`${bx - 1.5},${by + 10} ${bx + 1.5},${by + 10} ${bx},${by + 8.5}`}
                  fill={balloonColor}
                />

                {/* Mảnh vỡ nổ tung thật sự bụp văng ra các hướng */}
                {isJustPopped && (
                  <g className="bl-shards-group">
                    {/* Tia toả nhanh */}
                    <g className="bl-burst-ray">
                      {Array.from({ length: 8 }, (_, rayIdx) => {
                        const angle = (rayIdx * 45 * Math.PI) / 180;
                        const r1 = 8;
                        const r2 = 22;
                        return (
                          <line
                            key={rayIdx}
                            x1={bx + Math.cos(angle) * r1}
                            y1={by + Math.sin(angle) * r1}
                            x2={bx + Math.cos(angle) * r2}
                            y2={by + Math.sin(angle) * r2}
                            stroke={balloonColor}
                            strokeWidth="1.8"
                            strokeLinecap="round"
                          />
                        );
                      })}
                    </g>

                    {/* Các mảnh vụn đa giác bay văng */}
                    {Array.from({ length: 6 }, (_, sIdx) => {
                      const sAngle = (sIdx * 60 * Math.PI) / 180;
                      const dist = 26;
                      const sx = Math.cos(sAngle) * dist;
                      const sy = Math.sin(sAngle) * dist;
                      return (
                        <circle
                          key={sIdx}
                          cx={bx}
                          cy={by}
                          r={sIdx % 2 === 0 ? 2 : 1.2}
                          fill={balloonColor}
                          className="bl-shard"
                          style={
                            {
                              '--sx': `${sx}px`,
                              '--sy': `${sy}px`,
                              '--srot': `${sIdx * 90}deg`,
                            } as React.CSSProperties
                          }
                        />
                      );
                    })}
                  </g>
                )}
              </g>
            );
          })}
        </g>

        {/* Tán khí cầu to ở giữa nhiều múi 3D */}
        <g id="bl-main-envelope">
          {/* Nắp đỉnh khí cầu (Crown cap) */}
          <ellipse cx="175" cy="51" rx="14" ry="4" fill="#fbbf24" stroke="#d97706" strokeWidth="1" />

          {/* Vỏ tán khí cầu - Hình dáng quả lê 3D đặc trưng */}
          <g>
            {/* Múi 1 (Trái cùng - Đỏ hoa hồng chìm trong bóng) */}
            <path
              d="M 175 51 C 148 51 138 72 142 96 C 145 109 158 122 165 125 L 175 125 Z"
              fill="url(#bl-gore-rose)"
            />
            {/* Múi 2 (Trái giữa - Vàng hoàng hôn rực rỡ) */}
            <path
              d="M 175 51 C 158 51 150 72 153 96 C 156 109 164 122 170 125 L 175 125 Z"
              fill="url(#bl-gore-amber)"
            />
            {/* Múi 3 (Múi chính giữa - Tím hoàng gia) */}
            <path
              d="M 175 51 C 168 51 164 72 166 96 C 168 109 172 122 175 125 C 178 122 182 109 184 96 C 186 72 182 51 175 51 Z"
              fill="url(#bl-gore-purple)"
            />
            {/* Múi 4 (Phải giữa - Xanh ngọc) */}
            <path
              d="M 175 51 C 192 51 200 72 197 96 C 194 109 186 122 180 125 L 175 125 Z"
              fill="url(#bl-gore-teal)"
            />
            {/* Múi 5 (Phải cùng - Hồng thắm) */}
            <path
              d="M 175 51 C 202 51 212 72 208 96 C 205 109 192 122 185 125 L 175 125 Z"
              fill="url(#bl-gore-rose)"
            />

            {/* Lớp phủ khối cầu 3D (Ánh sáng & bóng đổ cong) */}
            <path
              d="M 175 51 C 142 51 135 74 140 98 C 144 113 162 124 175 125 C 188 124 206 113 210 98 C 215 74 208 51 175 51 Z"
              fill="url(#bl-envelope-volume)"
              style={{ mixBlendMode: 'multiply' }}
            />

            {/* Viền bóng sáng cong theo tán */}
            <path
              d="M 152 64 C 146 76 146 94 150 108"
              stroke="#ffffff"
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity="0.35"
              fill="none"
            />
          </g>

          {/* Vành cổ tán khí cầu (Skirt) */}
          <path
            d="M 163 124 Q 175 127 187 124 L 186 128 Q 175 131 164 128 Z"
            fill="#d97706"
            stroke="#92400e"
            strokeWidth="0.8"
          />

          {/* Đầu đốt lửa (Burner) và ngọn lửa bập bùng */}
          <g>
            <rect x="171" y="131" width="8" height="4" rx="1.5" fill="#4b5563" stroke="#1f2937" strokeWidth="0.8" />
            {/* Ngọn lửa bốc lên tán */}
            <path
              d="M 173 131 Q 175 121 177 131 Z"
              fill="url(#bl-flame-grad)"
              className="bl-flame"
            />
          </g>

          {/* 4 dây cáp chịu lực nối tán với 4 góc giỏ mây */}
          <line x1="164" y1="126" x2="161" y2="142" stroke="#e5e7eb" strokeWidth="1.1" opacity="0.8" />
          <line x1="168" y1="126" x2="165" y2="142" stroke="#e5e7eb" strokeWidth="0.9" opacity="0.8" />
          <line x1="182" y1="126" x2="185" y2="142" stroke="#e5e7eb" strokeWidth="0.9" opacity="0.8" />
          <line x1="186" y1="126" x2="189" y2="142" stroke="#e5e7eb" strokeWidth="1.1" opacity="0.8" />
        </g>

        {/* ================= GIỎ MÂY ĐAN VÀ NHÂN VẬT ================= */}
        <g id="bl-basket-group">
          {/* Bao cát giữ thăng bằng treo hai bên giỏ */}
          <ellipse cx="157" cy="151" rx="2.5" ry="4" fill="#d97706" />
          <ellipse cx="193" cy="151" rx="2.5" ry="4" fill="#d97706" />

          {/* Nhân vật nhỏ đứng trong giỏ thò đầu lên */}
          <g id="bl-character">
            {/* Đầu nhân vật */}
            <circle cx="175" cy="136" r="10.5" fill="#38bdf8" />

            {/* Mũ phi công / tóc */}
            <path
              d="M 166 134 C 166 127 175 125 184 134 Z"
              fill="#1e293b"
            />
            {/* Kính phi công trên trán */}
            <g>
              <rect x="169" y="128" width="5.5" height="4" rx="1.5" fill="#e2e8f0" stroke="#0f172a" strokeWidth="0.8" />
              <rect x="175.5" y="128" width="5.5" height="4" rx="1.5" fill="#e2e8f0" stroke="#0f172a" strokeWidth="0.8" />
              <line x1="174" y1="130" x2="176" y2="130" stroke="#0f172a" strokeWidth="0.8" />
            </g>

            {/* BIỂU CẢM MẶT THAY ĐỔI THEO SỐ BÓNG CÒN LẠI (bình thản -> lo -> hoảng) */}
            {mood === 'calm' && (
              <g>
                {/* Mắt bình thản vui vẻ */}
                <circle cx="171.5" cy="136" r="1.6" fill="#0f172a" />
                <circle cx="178.5" cy="136" r="1.6" fill="#0f172a" />
                <circle cx="171" cy="135.5" r="0.6" fill="#ffffff" />
                <circle cx="178" cy="135.5" r="0.6" fill="#ffffff" />
                {/* Miệng mỉm cười */}
                <path d="M 172.5 140 Q 175 142.5 177.5 140" stroke="#0f172a" strokeWidth="1.3" fill="none" strokeLinecap="round" />
                {/* Má hồng nhẹ */}
                <circle cx="168" cy="139" r="1.5" fill="#f43f5e" opacity="0.45" />
                <circle cx="182" cy="139" r="1.5" fill="#f43f5e" opacity="0.45" />
              </g>
            )}

            {mood === 'worried' && (
              <g>
                {/* Lông mày nhíu lo lắng */}
                <path d="M 169.5 133 L 173 134.5 M 180.5 133 L 177 134.5" stroke="#0f172a" strokeWidth="1.1" strokeLinecap="round" />
                <circle cx="171.5" cy="136.5" r="1.5" fill="#0f172a" />
                <circle cx="178.5" cy="136.5" r="1.5" fill="#0f172a" />
                {/* Miệng lượn sóng lo lắng */}
                <path d="M 172.5 141 Q 175 138.5 177.5 141" stroke="#0f172a" strokeWidth="1.4" fill="none" strokeLinecap="round" />
                {/* Giọt mồ hôi lo sợ trên trán */}
                <path d="M 183 131 Q 185 128 185 132 Q 185 135 183 135 Q 181 135 181 132 Z" fill="#38bdf8" />
              </g>
            )}

            {mood === 'panicked' && (
              <g>
                {/* Mắt mở to hoảng sợ */}
                <circle cx="171.5" cy="135.5" r="2.6" fill="#ffffff" stroke="#0f172a" strokeWidth="0.8" />
                <circle cx="171.5" cy="135.5" r="1.1" fill="#0f172a" />
                <circle cx="178.5" cy="135.5" r="2.6" fill="#ffffff" stroke="#0f172a" strokeWidth="0.8" />
                <circle cx="178.5" cy="135.5" r="1.1" fill="#0f172a" />
                {/* Miệng há hốc hoảng loạn */}
                <ellipse cx="175" cy="141" rx="2.4" ry="3.2" fill="#881337" stroke="#0f172a" strokeWidth="0.9" />
                {/* Mồ hôi bắn ra hai bên */}
                <circle cx="185" cy="131" r="1.2" fill="#38bdf8" />
                <circle cx="165" cy="132" r="1.2" fill="#38bdf8" />
              </g>
            )}

            {mood === 'crashed' && (
              <g>
                {/* Mắt chữ X chóng mặt vì đâm trúng gai */}
                <path d="M 169.5 134.5 L 173.5 138.5 M 173.5 134.5 L 169.5 138.5" stroke="#0f172a" strokeWidth="1.4" strokeLinecap="round" />
                <path d="M 176.5 134.5 L 180.5 138.5 M 180.5 134.5 L 176.5 138.5" stroke="#0f172a" strokeWidth="1.4" strokeLinecap="round" />
                {/* Miệng mếu ngất xỉu */}
                <path d="M 172.5 142 Q 175 139 177.5 142" stroke="#0f172a" strokeWidth="1.4" fill="none" strokeLinecap="round" />
                {/* Vòng xoay sao trên đầu */}
                <path d="M 172 124 Q 175 121 178 124 T 175 127" fill="none" stroke="#fbbf24" strokeWidth="1" strokeLinecap="round" />
              </g>
            )}

            {mood === 'celebrating' && (
              <g>
                {/* Mắt sao ăn mừng chiến thắng */}
                <path d="M 171.5 134 L 171.5 138 M 169.5 136 L 173.5 136" stroke="#f59e0b" strokeWidth="1.5" strokeLinecap="round" />
                <path d="M 178.5 134 L 178.5 138 M 176.5 136 L 180.5 136" stroke="#f59e0b" strokeWidth="1.5" strokeLinecap="round" />
                {/* Nụ cười tươi rạng rỡ */}
                <path d="M 172 139.5 Q 175 144 178 139.5 Z" fill="#e11d48" stroke="#0f172a" strokeWidth="0.8" />
                {/* Hai tay giơ cao reo hò */}
                <path d="M 164 144 Q 160 137 158 131 M 186 144 Q 190 137 192 131" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
              </g>
            )}

            {/* Hai bàn tay bám vành giỏ khi không reo hò */}
            {mood !== 'celebrating' && (
              <g>
                <circle cx="166" cy="143" r="2" fill="#38bdf8" stroke="#0f172a" strokeWidth="0.7" />
                <circle cx="184" cy="143" r="2" fill="#38bdf8" stroke="#0f172a" strokeWidth="0.7" />
              </g>
            )}
          </g>

          {/* Thân giỏ mây đan 3D */}
          <rect x="159" y="142" width="32" height="23" rx="4" fill="#92400e" stroke="#451a03" strokeWidth="1.2" />
          {/* Thanh vành giỏ phía trên */}
          <rect x="158" y="141" width="34" height="4" rx="2" fill="url(#bl-basket-rim)" stroke="#451a03" strokeWidth="0.8" />
          {/* Họa tiết nan mây đan đan chéo */}
          <path
            d="M 159 148 h 32 M 159 154 h 32 M 159 160 h 32"
            stroke="#5c2605"
            strokeWidth="1.2"
          />
          <path
            d="M 165 144 v 21 M 171 144 v 21 M 179 144 v 21 M 185 144 v 21"
            stroke="#5c2605"
            strokeWidth="1"
            opacity="0.7"
          />
        </g>
      </g>

      {/* ================= PHÁO HOA ĂN MỪNG KHI THẮNG ================= */}
      {won && (
        <g id="bl-fireworks" className="bl-firework pointer-events-none">
          {/* Pháo hoa trái: Vàng & Hồng */}
          <g transform="translate(85, 60)">
            {Array.from({ length: 8 }, (_, fi) => {
              const fa = (fi * 45 * Math.PI) / 180;
              return (
                <line
                  key={fi}
                  x1={Math.cos(fa) * 4}
                  y1={Math.sin(fa) * 4}
                  x2={Math.cos(fa) * 22}
                  y2={Math.sin(fa) * 22}
                  stroke="#fbbf24"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              );
            })}
            <circle cx="0" cy="0" r="3" fill="#fb7185" />
          </g>

          {/* Pháo hoa phải: Xanh & Tím */}
          <g transform="translate(265, 45)">
            {Array.from({ length: 8 }, (_, fi) => {
              const fa = (fi * 45 * Math.PI) / 180;
              return (
                <line
                  key={fi}
                  x1={Math.cos(fa) * 4}
                  y1={Math.sin(fa) * 4}
                  x2={Math.cos(fa) * 20}
                  y2={Math.sin(fa) * 20}
                  stroke="#38bdf8"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              );
            })}
            <circle cx="0" cy="0" r="3" fill="#a78bfa" />
          </g>
        </g>
      )}
    </svg>
  );
};

/** Cứu khinh khí cầu: kiểu treo cổ nhẹ nhàng, Dynamic Island, Bento iOS */
const BalloonRescueGame: React.FC<GameProps> = ({
  words,
  stats,
  paused = false,
  onStatsUpdate,
  onFinishRound,
  onExit,
}) => {
  const { t, locale, meaning } = useLocale();
  const { imeWarning, reportIme } = useImeWarning();
  const { notice, notify } = useIslandNotice();

  // Hàng đợi từ chỉ khởi tạo một lần mỗi ván
  const [queue] = useState(() => prioritizeWords(words, stats));
  const [tracker] = useState(() => new RoundTracker());
  const [index, setIndex] = useState(0);
  const [state, setState] = useState(() => initBalloon(queue[0]?.word ?? ''));
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [hintsRemaining, setHintsRemaining] = useState(HINTS_PER_ROUND);
  const [history, setHistory] = useState<{ hit: boolean }[]>([]);
  const [solvedWords, setSolvedWords] = useState(0);
  const [lostWords, setLostWords] = useState(0);

  // Hiệu ứng cảnh
  const [shakeBasket, setShakeBasket] = useState(false);
  const [lastPoppedIndex, setLastPoppedIndex] = useState<number | null>(null);
  const [repeatedKey, setRepeatedKey] = useState<string | null>(null);

  const stateRef = useRef(state);
  const pausedRef = useRef(paused);
  const settled = useRef(false);
  const hintsUsedThisWord = useRef(0);
  const autoAdvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextRef = useRef<() => void>(() => {});

  useEffect(() => {
    pausedRef.current = paused;
  });

  useEffect(() => {
    tracker.begin(performance.now());
    return () => {
      if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
    };
  }, [tracker]);

  const current = queue[index];
  const finishedWord = state.status !== 'playing';

  const guess = useCallback(
    (letter: string) => {
      if (pausedRef.current || !current) return;
      const { state: next, result } = guessLetter(stateRef.current, letter);
      if (result === 'ignored') return;

      if (result === 'repeat') {
        const raw = letter.toLowerCase();
        setRepeatedKey(raw);
        setTimeout(() => setRepeatedKey(null), 300);
        return;
      }

      stateRef.current = next;
      setState(next);
      setHistory((prev) => [...prev, { hit: result === 'hit' }]);

      if (result === 'hit') {
        soundService.playHitSound(next.guessed.length);
        haptic(15);
        const remainingCount = next.word
          .split('')
          .filter((c) => /^[a-z]$/.test(c) && !next.guessed.includes(c)).length;

        if (next.status === 'playing') {
          notify({
            kind: 'good',
            title: t('Đúng chữ {x}!', { x: letter.toUpperCase() }),
            detail: t('Còn {n} chữ phải đoán', { n: remainingCount }),
          });
        }
      } else {
        soundService.playErrorSound();
        setShakeBasket(true);
        setTimeout(() => setShakeBasket(false), 450);
        setLastPoppedIndex(next.wrong - 1);
        const leftBalloons = MAX_WRONG - next.wrong;

        if (leftBalloons === 1) {
          haptic([30, 20, 30]);
          notify({
            kind: 'warn',
            title: t('Còn 1 bóng thôi!'),
            detail: t('Còn {n} bóng', { n: 1 }),
          });
        } else {
          haptic(30);
          notify({
            kind: 'life',
            title: t('Nổ bóng!'),
            detail: t('Còn {n} bóng', { n: leftBalloons }),
          });
        }
      }

      // Ghi nhận khi từ này kết thúc
      if (next.status !== 'playing' && !settled.current) {
        settled.current = true;
        if (next.status === 'won') {
          const wordPoints = wordScoreWithHints(
            next.wrong,
            tracker.combo,
            hintsUsedThisWord.current
          );
          const c = tracker.hit(wordPoints);
          setCombo(c);
          setBestStreak((b) => Math.max(b, c));
          setScore(tracker.score);
          setSolvedWords((s) => s + 1);
          onStatsUpdate(StorageService.recordWordSuccess(current.id, c));
          soundService.playVictorySound();
          haptic([30, 50, 30]);

          if (c === 3 || c === 5 || c === 8) {
            notify({
              kind: 'streak',
              title: t('Chuỗi ×{n}!', { n: c }),
              delta: wordPoints,
            });
          } else {
            notify({
              kind: 'finish',
              title: t('Giải cứu thành công!'),
              delta: wordPoints,
            });
          }

          if (shouldAutoAdvance(true)) {
            if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
            autoAdvanceTimerRef.current = setTimeout(() => {
              autoAdvanceTimerRef.current = null;
              if (pausedRef.current) return;
              nextRef.current();
            }, AUTO_ADVANCE_MS);
          }
        } else {
          tracker.miss(current);
          setCombo(0);
          setLostWords((l) => l + 1);
          onStatsUpdate(StorageService.recordWordError(current.id));
          haptic([60, 40, 60]);
          notify({
            kind: 'bad',
            title: t('Khinh khí cầu đã rơi!'),
            detail: t('Đáp án: {w}', { w: current.word }),
          });
        }
        soundService.speakWord(current.word);
      }
    },
    [current, tracker, onStatsUpdate, notify, t]
  );

  const giveHint = useCallback(() => {
    if (pausedRef.current || !current || stateRef.current.status !== 'playing' || hintsRemaining <= 0) return;
    const { state: next, letter } = applyHint(stateRef.current);
    if (!letter) return;

    setHintsRemaining((r) => r - 1);
    hintsUsedThisWord.current += 1;
    stateRef.current = next;
    setState(next);
    haptic(20);

    if (next.status === 'won' && !settled.current) {
      settled.current = true;
      const wordPoints = wordScoreWithHints(
        next.wrong,
        tracker.combo,
        hintsUsedThisWord.current
      );
      const c = tracker.hit(wordPoints);
      setCombo(c);
      setBestStreak((b) => Math.max(b, c));
      setScore(tracker.score);
      setSolvedWords((s) => s + 1);
      onStatsUpdate(StorageService.recordWordSuccess(current.id, c));
      soundService.playVictorySound();
      haptic([30, 50, 30]);

      if (c === 3 || c === 5 || c === 8) {
        notify({
          kind: 'streak',
          title: t('Chuỗi ×{n}!', { n: c }),
          delta: wordPoints,
        });
      } else {
        notify({
          kind: 'finish',
          title: t('Giải cứu thành công!'),
          delta: wordPoints,
        });
      }

      if (shouldAutoAdvance(true)) {
        if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = setTimeout(() => {
          autoAdvanceTimerRef.current = null;
          if (pausedRef.current) return;
          nextRef.current();
        }, AUTO_ADVANCE_MS);
      }
      soundService.speakWord(current.word);
    } else {
      notify({
        kind: 'info',
        title: t('Gợi ý chữ'),
        detail: t('Trừ 25 điểm từ này'),
      });
    }
  }, [current, hintsRemaining, tracker, onStatsUpdate, notify, t]);

  const next = useCallback(() => {
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    if (index + 1 >= queue.length) {
      onFinishRound(tracker.result(performance.now()));
      return;
    }
    const nextState = initBalloon(queue[index + 1].word);
    stateRef.current = nextState;
    settled.current = false;
    hintsUsedThisWord.current = 0;
    setLastPoppedIndex(null);
    setState(nextState);
    setIndex(index + 1);
  }, [index, queue, onFinishRound, tracker]);

  useEffect(() => {
    nextRef.current = next;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isImeKey(e)) {
        reportIme();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (stateRef.current.status !== 'playing') {
          if (autoAdvanceTimerRef.current) {
            clearTimeout(autoAdvanceTimerRef.current);
            autoAdvanceTimerRef.current = null;
          }
          next();
        }
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        giveHint();
        return;
      }
      if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        if (current) soundService.speakWord(current.word);
        return;
      }
      if (e.key.length === 1 && /^[a-zA-Z]$/.test(e.key)) {
        guess(e.key);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [guess, next, reportIme, giveHint, current]);

  if (!current) {
    return (
      <main className="animate-fade-in mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-8 sm:px-6">
        <button
          onClick={onExit}
          className="self-start rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-semibold text-muted hover:text-ink"
        >
          {t('Thoát')}
        </button>
        <p className="mt-10 rounded-2xl border border-line bg-surface p-6 text-center text-muted">
          {t('Không có từ nào để chơi.')}
        </p>
      </main>
    );
  }

  const masked = maskWord(state);
  const wrongs = wrongLetters(state);
  const hearts = MAX_WRONG - state.wrong;
  const summary = summarize(history, solvedWords, lostWords);

  return (
    <main
      className="animate-fade-in mx-auto flex w-full max-w-5xl flex-1 flex-col px-3 py-2 sm:px-6 lg:h-screen lg:max-h-[768px] lg:overflow-hidden lg:py-2.5"
      aria-label={t('Cứu khinh khí cầu')}
    >
      {/* Hàng đầu: Nút thoát, Dynamic Island, Chỉ số tiến trình từ */}
      <div className="relative flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <button
          onClick={onExit}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-sm font-semibold text-muted transition hover:text-ink active:scale-95"
        >
          <X className="h-4 w-4" />
          {t('Thoát')}
        </button>

        <div className="max-sm:order-3 max-sm:flex max-sm:w-full max-sm:justify-center sm:absolute sm:left-1/2 sm:top-0 sm:-translate-x-1/2">
          <GameStatusIsland
            testIdPrefix="bl"
            ariaLabel={t('Trạng thái trò chơi')}
            left={<IslandLives lives={hearts} max={MAX_WRONG} />}
            center={<IslandStreak combo={combo} />}
            score={score}
            level={levelForBalloons(hearts)}
            progress={(index / queue.length) * 100}
            progressColor="#38bdf8"
            notice={notice}
          />
        </div>

        <div className="flex items-center gap-3 text-sm font-semibold tabular-nums text-ink">
          <span>{t('Từ {i} / {n}', { i: index + 1, n: queue.length })}</span>
        </div>
      </div>

      {imeWarning && (
        <div
          role="alert"
          className="mt-2 rounded-xl border border-sun/60 bg-sun px-4 py-2 text-center text-sm font-bold text-[#262c57]"
        >
          {t('Bàn phím đang ở chế độ bộ gõ (IME). Hãy chuyển sang bàn phím tiếng Anh để chơi.')}
        </div>
      )}

      {/* Lưới Bento 1 màn hình: Cột trái (Cảnh hoàng hôn 3D + Nghĩa vàng + Ô chữ gạch kính + Chữ sai) | Cột phải (Gợi ý + 6 Widgets + Bàn phím kính) */}
      <div className="mt-2.5 grid gap-2.5 lg:mt-6 lg:min-h-0 lg:flex-1 lg:grid-cols-12 lg:gap-3.5">
        {/* Cột trái */}
        <section className="flex flex-col justify-between rounded-[32px] bg-surface p-3.5 shadow-card lg:col-span-7 xl:col-span-7 lg:min-h-0">
          {/* Cảnh hoàng hôn 3D */}
          <div className="relative flex min-h-[195px] flex-1 items-center justify-center overflow-hidden rounded-[24px] bg-[#120e26] sm:min-h-[220px]">
            <Scene
              wrong={state.wrong}
              lost={state.status === 'lost'}
              won={state.status === 'won'}
              shake={shakeBasket}
              lastPoppedIndex={lastPoppedIndex}
              t={t}
            />

            {/* Pháo giấy confetti khi thắng từ */}
            {state.status === 'won' && (
              <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                {CONFETTI_PIECES.map((p, idx) => (
                  <span
                    key={idx}
                    className="bl-confetti"
                    style={{
                      '--x': `${p.x}%`,
                      '--delay': `${p.delay}s`,
                      '--duration': `${p.duration}s`,
                      '--color': p.color,
                      '--rot': `${p.rot}deg`,
                    } as React.CSSProperties}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Nghĩa tiếng Việt màu vàng hiển thị ngay trên các ô chữ gạch kính */}
          <div className="mt-2 flex items-center justify-center gap-2">
            <span className="text-center font-extrabold text-sm sm:text-base text-[var(--meaning,#FFD60A)] tracking-wide">
              {meaning(current)}
            </span>
          </div>

          {/* Dòng trạng thái bóng còn lại */}
          <p className="mt-1 flex items-center justify-center gap-1.5 text-xs font-semibold text-muted" aria-live="polite">
            <Heart className="h-3.5 w-3.5 fill-bad text-bad" />
            <span>{t('Còn {n} bóng', { n: hearts })}</span>
          </p>

          {/* Dải ô chữ cái như những viên gạch kính */}
          <div className="mt-1.5 flex flex-wrap justify-center gap-1.5 sm:gap-2" aria-label={t('Từ cần đoán')}>
            {masked.map((m, i) =>
              m.ch === ' ' ? (
                <span key={i} className="w-3" />
              ) : (
                <span
                  key={i}
                  className={`relative flex h-10 w-8 items-center justify-center rounded-xl font-mono text-lg font-extrabold uppercase transition-all backdrop-blur-md sm:h-11 sm:w-9 sm:text-xl ${
                    m.revealed
                      ? state.status === 'lost' && !state.guessed.includes(m.ch)
                        ? 'border-2 border-bad bg-bad/20 text-bad shadow-[0_0_12px_rgba(224,53,43,0.3)] bl-flip'
                        : 'border-2 border-ok bg-ok/20 text-ok shadow-[0_0_12px_rgba(31,168,74,0.3)] bl-flip'
                      : 'border-2 border-line/80 bg-surface/80 text-transparent shadow-sm'
                  }`}
                  style={{ animationDelay: `${(i % 8) * 50}ms` }}
                >
                  {m.revealed ? m.ch : '_'}
                </span>
              )
            )}
          </div>

          {/* Dòng hướng dẫn một câu */}
          <div className="mt-1.5 mx-auto flex items-center justify-center gap-1.5 px-3 py-0.5 rounded-full bg-soft/80 border border-line/50 text-[11px] text-muted font-medium sm:text-xs">
            <Sparkles className="h-3 w-3 text-brand shrink-0" />
            <span>{t('Đoán chữ cái. Sai một chữ sẽ nổ một bóng - giữ khinh khí cầu bay!')}</span>
          </div>

          {/* Chữ đã đoán sai */}
          <div className="mt-1 min-h-5 text-center text-xs text-muted">
            {wrongs.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <span>{t('Đã đoán sai')}:</span>
                <div data-testid="bl-wrong-letters" className="flex flex-wrap gap-1">
                  {wrongs.map((c) => (
                    <span
                      key={c}
                      className="delta-pop inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-bad/20 px-1 font-mono text-xs font-bold uppercase text-bad"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Cột phải */}
        <section className="flex flex-col justify-between gap-2 lg:col-span-5 xl:col-span-5 lg:min-h-0">
          {/* Thẻ Gợi ý Bento */}
          <div className="rounded-[24px] bg-surface p-3 shadow-card">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">{t('Gợi ý')}</p>
                <p className="mt-0.5 text-base font-semibold text-[var(--meaning,#FFD60A)]">{meaning(current)}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {current.partOfSpeech} · {current.ipa}
                </p>
              </div>
              <button
                type="button"
                onClick={() => soundService.speakWord(current.word)}
                aria-label={t('Nghe phát âm')}
                title={`${t('Nghe phát âm')} (L)`}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-soft text-ink transition hover:bg-line active:scale-95"
              >
                <Volume2 className="h-4 w-4" />
              </button>
            </div>

            {/* Hàng quyền trợ giúp */}
            <div className="mt-2 flex items-center justify-between border-t border-line/60 pt-2">
              <button
                type="button"
                onClick={giveHint}
                disabled={hintsRemaining <= 0 || state.status !== 'playing'}
                className="flex h-7 items-center gap-1.5 rounded-full bg-soft px-3 text-xs font-bold text-ink transition hover:bg-line active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Sparkles className="h-3.5 w-3.5 text-brand" />
                <span>{t('Gợi ý chữ (H)')}</span>
                <span className="ml-1 rounded-full bg-surface px-1.5 py-0.2 text-[10px] font-extrabold tabular-nums">
                  {hintsRemaining}
                </span>
              </button>
            </div>
          </div>

          {/* Lưới 6 widget thông số Bento */}
          <div className="grid grid-cols-3 gap-2">
            {/* 1: bl-stat-solved */}
            <div
              data-testid="bl-stat-solved"
              className="flex flex-col justify-between rounded-2xl bg-surface p-2 shadow-card"
            >
              <WidgetLabel>{t('Đã cứu')}</WidgetLabel>
              <span className="text-sm font-extrabold tabular-nums text-ink sm:text-base">
                {solvedWords} / {queue.length}
              </span>
            </div>

            {/* 2: bl-stat-balloons */}
            <div
              data-testid="bl-stat-balloons"
              className="flex flex-col justify-between rounded-2xl bg-surface p-2 shadow-card"
            >
              <WidgetLabel>{t('Bóng còn lại')}</WidgetLabel>
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-extrabold tabular-nums text-ink sm:text-base">{hearts}</span>
                <div className="flex items-center gap-0.5">
                  {BALLOON_COLORS.map((col, idx) => (
                    <span
                      key={idx}
                      className="h-1.5 w-1.5 rounded-full transition-opacity sm:h-2 sm:w-2"
                      style={{ backgroundColor: col, opacity: idx < hearts ? 1 : 0.2 }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* 3: bl-stat-accuracy */}
            <div
              data-testid="bl-stat-accuracy"
              className="flex flex-col justify-between rounded-2xl bg-surface p-2 shadow-card"
            >
              <WidgetLabel>{t('Đoán đúng')}</WidgetLabel>
              <div className="flex items-center gap-1.5">
                <Ring value={summary.accuracy / 100} size={26} stroke={3} color="var(--ok)">
                  <span className="text-[9px] font-bold text-ink">{summary.accuracy}%</span>
                </Ring>
                <span className="text-[11px] tabular-nums text-muted">
                  {summary.hits}/{summary.guesses}
                </span>
              </div>
            </div>

            {/* 4: bl-stat-streak */}
            <div
              data-testid="bl-stat-streak"
              className={`flex flex-col justify-between rounded-2xl p-2 shadow-card transition-colors ${
                combo >= 3 ? 'bg-[#FFD60A] text-[#1C1400]' : 'bg-surface text-ink'
              }`}
            >
              <WidgetLabel className={combo >= 3 ? '!text-[#1C1400]/70' : ''}>{t('Chuỗi')}</WidgetLabel>
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-extrabold tabular-nums sm:text-base">
                  {combo >= 2 ? `×${combo}` : combo}
                </span>
                <span className="text-[10px] font-semibold opacity-75 tabular-nums">
                  {t('Tốt nhất ×{n}', { n: bestStreak })}
                </span>
              </div>
            </div>

            {/* 5: bl-stat-xp */}
            <div
              data-testid="bl-stat-xp"
              className="flex flex-col justify-between rounded-2xl bg-surface p-2 shadow-card"
            >
              <WidgetLabel>{t('XP')}</WidgetLabel>
              <span className="text-sm font-extrabold tabular-nums text-ink sm:text-base">
                +{formatInt(tracker.xp, locale)}
              </span>
            </div>

            {/* 6: bl-stat-hints */}
            <div
              data-testid="bl-stat-hints"
              className="flex flex-col justify-between rounded-2xl bg-surface p-2 shadow-card"
            >
              <WidgetLabel>{t('Gợi ý còn')}</WidgetLabel>
              <span className="text-sm font-extrabold tabular-nums text-ink sm:text-base">
                {hintsRemaining} / {HINTS_PER_ROUND}
              </span>
            </div>
          </div>

          {/* Phản hồi khi xong từ hoặc Bàn phím ảo bằng phím kính */}
          {finishedWord ? (
            <div
              role="status"
              className={`rounded-[24px] p-3.5 text-center shadow-card transition-all ${
                state.status === 'won' ? 'bg-ok/15 text-ok' : 'bg-bad/15 text-bad'
              }`}
            >
              <p className="text-base font-extrabold">
                {state.status === 'won'
                  ? t('Giải cứu thành công!')
                  : t('Khinh khí cầu đã rơi! Đáp án là "{w}".', { w: current.word })}
              </p>
              <p className="mt-0.5 text-xs italic text-muted">&quot;{current.example}&quot;</p>
              {!shouldAutoAdvance(state.status === 'won') ? (
                <button
                  onClick={() => {
                    if (autoAdvanceTimerRef.current) {
                      clearTimeout(autoAdvanceTimerRef.current);
                      autoAdvanceTimerRef.current = null;
                    }
                    next();
                  }}
                  className="mx-auto mt-2.5 flex h-9 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-white hover:brightness-110 active:scale-95"
                >
                  {index + 1 < queue.length ? t('Từ tiếp theo (Enter)') : t('Xem kết quả (Enter)')}
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <div className="mt-2 h-9" aria-hidden="true" />
              )}
            </div>
          ) : (
            <div
              className="select-none space-y-1 rounded-[24px] bg-surface/90 backdrop-blur-md p-2 shadow-card"
              aria-label={t('Bàn phím ảo')}
            >
              {KEYS.map((row) => (
                <div key={row} className="flex justify-center gap-1">
                  {row.split('').map((k) => {
                    const used = state.guessed.includes(k);
                    const hit = used && state.word.includes(k);
                    const isLastMiss = used && !hit && wrongs[wrongs.length - 1] === k;
                    const isRepeat = repeatedKey === k;

                    return (
                      <button
                        key={k}
                        disabled={used}
                        onClick={() => guess(k)}
                        className={`h-8 flex-1 rounded-xl text-xs font-bold uppercase backdrop-blur-sm transition active:scale-95 sm:h-9 sm:text-sm ${
                          hit
                            ? 'bg-ok text-white bl-key-hit border border-ok/80 shadow-[0_0_10px_rgba(31,168,74,0.35)]'
                            : used
                              ? `bg-bad/20 text-bad opacity-60 border border-bad/30 ${isLastMiss ? 'bl-key-miss' : ''}`
                              : 'bg-soft/75 text-ink border border-line/60 hover:-translate-y-0.5 hover:bg-line/80'
                        } ${isRepeat ? 'bl-key-repeat ring-2 ring-sun' : ''}`}
                      >
                        {k}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
};

export default BalloonRescueGame;
