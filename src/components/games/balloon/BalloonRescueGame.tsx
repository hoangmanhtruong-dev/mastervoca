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
import { PixelBurst } from '@/components/fx/PixelBurst';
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

/** Cảnh Voxel Sky-Island Balloon Adventure 3D-Pixel: trời hoàng hôn phân tầng, đảo bay, khinh khí cầu voxel, phi công 5 biểu cảm, bãi gai pha lê & thước đo độ cao */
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

  // Vị trí con trỏ thước đo độ cao (34px ở mức cao nhất, 168px ở mức nguy hiểm sát gai)
  const gaugePointerY = Math.min(168, 34 + wrong * 22);
  const gaugeColor = wrong >= 5 ? '#ef4444' : wrong >= 3 ? '#f59e0b' : '#22c55e';
  const altitudeSegColors = [
    '#22c55e',
    '#34d399',
    '#38bdf8',
    '#38bdf8',
    '#fbbf24',
    '#f97316',
    '#ef4444',
  ];

  return (
    <svg
      viewBox="0 0 320 240"
      className="h-full w-full select-none"
      role="img"
      aria-label={`${left}/${MAX_WRONG}`}
      shapeRendering="crispEdges"
    >
      {/* ================= BẦU TRỜI HOÀNG HÔN STEPPED-PIXEL ================= */}
      <rect x="0" y="0" width="320" height="40" fill="#140f2d" />
      <rect x="0" y="40" width="320" height="36" fill="#2c1646" />
      <rect x="0" y="76" width="320" height="36" fill="#5b1c50" />
      <rect x="0" y="112" width="320" height="36" fill="#9f2a4b" />
      <rect x="0" y="148" width="320" height="34" fill="#d94e2a" />
      <rect x="0" y="182" width="320" height="58" fill="#f59e0b" />

      {/* Dải pixel dither chuyển màu chân trời */}
      <g opacity="0.55">
        <rect x="44" y="38" width="16" height="4" fill="#2c1646" />
        <rect x="128" y="38" width="24" height="4" fill="#2c1646" />
        <rect x="232" y="38" width="18" height="4" fill="#2c1646" />
        <rect x="64" y="74" width="22" height="4" fill="#5b1c50" />
        <rect x="196" y="74" width="28" height="4" fill="#5b1c50" />
        <rect x="92" y="110" width="24" height="4" fill="#9f2a4b" />
        <rect x="248" y="110" width="20" height="4" fill="#9f2a4b" />
        <rect x="52" y="146" width="26" height="4" fill="#d94e2a" />
        <rect x="210" y="146" width="30" height="4" fill="#d94e2a" />
      </g>

      {/* ================= MẶT TRỜI PIXEL KHỐI VUÔNG ================= */}
      <g>
        <rect x="143" y="156" width="64" height="46" fill="#f97316" opacity="0.32" />
        <rect x="151" y="162" width="48" height="40" fill="#fb923c" opacity="0.55" />
        <rect x="157" y="168" width="36" height="34" fill="#fbbf24" />
        <rect x="161" y="164" width="28" height="4" fill="#fbbf24" />
        <rect x="163" y="172" width="24" height="24" fill="#fef08a" />
        <rect x="167" y="176" width="8" height="6" fill="#ffffff" opacity="0.85" />
      </g>

      {/* ================= SAO PIXEL LẤP LÁNH ================= */}
      <rect x="46" y="18" width="3" height="3" fill="#ffffff" className="bl-star-1" />
      <rect x="108" y="12" width="2" height="2" fill="#fef08a" className="bl-star-2" />
      <rect x="214" y="16" width="3" height="3" fill="#ffffff" className="bl-star-3" />
      <rect x="278" y="24" width="3" height="3" fill="#fef08a" className="bl-star-4" />
      <rect x="294" y="56" width="2" height="2" fill="#ffffff" className="bl-star-5" />
      <rect x="84" y="30" width="2" height="2" fill="#fda4af" className="bl-star-3" />

      {/* ================= ĐẢO BAY VOXEL XA Ở CHÂN TRỜI ================= */}
      <g opacity="0.88">
        {/* Đảo bay trái */}
        <rect x="44" y="158" width="36" height="5" fill="#22c55e" />
        <rect x="44" y="158" width="36" height="2" fill="#4ade80" />
        <rect x="48" y="163" width="28" height="7" fill="#78350f" />
        <rect x="54" y="170" width="16" height="6" fill="#475569" />
        <rect x="58" y="176" width="8" height="4" fill="#334155" />
        {/* Cây pixel nhỏ trên đảo trái */}
        <rect x="54" y="152" width="4" height="6" fill="#78350f" />
        <rect x="50" y="144" width="12" height="8" fill="#16a34a" />
        <rect x="52" y="142" width="8" height="3" fill="#4ade80" />

        {/* Đảo bay phải */}
        <rect x="250" y="144" width="42" height="5" fill="#22c55e" />
        <rect x="250" y="144" width="42" height="2" fill="#4ade80" />
        <rect x="254" y="149" width="34" height="8" fill="#78350f" />
        <rect x="260" y="157" width="22" height="6" fill="#475569" />
        <rect x="266" y="163" width="10" height="5" fill="#334155" />
        {/* Cây pixel trên đảo phải */}
        <rect x="274" y="138" width="4" height="6" fill="#78350f" />
        <rect x="270" y="130" width="12" height="8" fill="#15803d" />
        <rect x="272" y="128" width="8" height="3" fill="#4ade80" />
      </g>

      {/* ================= MÂY VOXEL 3D TRÔI PARALLAX ================= */}
      <g className="bl-cloud-far" opacity="0.45">
        <rect x="46" y="42" width="36" height="10" fill="#fda4af" />
        <rect x="54" y="36" width="20" height="6" fill="#ffe4e6" />
        <rect x="46" y="50" width="36" height="3" fill="#be123c" opacity="0.45" />

        <rect x="236" y="66" width="44" height="10" fill="#fda4af" />
        <rect x="246" y="60" width="24" height="6" fill="#ffe4e6" />
        <rect x="236" y="74" width="44" height="3" fill="#be123c" opacity="0.45" />
      </g>
      <g className="bl-cloud-mid" opacity="0.52">
        <rect x="116" y="84" width="48" height="11" fill="#fed7aa" />
        <rect x="128" y="78" width="26" height="6" fill="#fff7ed" />
        <rect x="116" y="93" width="48" height="3" fill="#c2410c" opacity="0.4" />
      </g>

      {/* ================= THƯỚC ĐO KHOẢNG CÁCH VOXEL (AN TOÀN -> NGUY HIỂM) ================= */}
      <g aria-label={t('Thước đo khoảng cách')}>
        {/* Khung hộp pixel 3D */}
        <rect x="9" y="23" width="18" height="164" fill="#050811" />
        <rect x="8" y="22" width="18" height="162" fill="#0f172a" stroke="#475569" strokeWidth="1.5" />

        {/* Các đốt pixel phân đoạn độ cao */}
        {altitudeSegColors.map((segCol, idx) => (
          <g key={idx}>
            <rect
              x="14"
              y={32 + idx * 20}
              width="6"
              height="16"
              fill={segCol}
              opacity="0.92"
            />
            <rect
              x="14"
              y={32 + idx * 20}
              width="2"
              height="16"
              fill="#ffffff"
              opacity="0.28"
            />
          </g>
        ))}

        {/* Chữ nhãn: An toàn ở trên, Nguy hiểm ở đáy */}
        <text
          x="18"
          y="17"
          textAnchor="middle"
          fill="#4ade80"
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
          fill="#f87171"
          fontSize="5.5"
          fontWeight="bold"
          letterSpacing="0.2"
        >
          {t('Nguy hiểm')}
        </text>

        {/* Con trỏ pixel độ cao khinh khí cầu */}
        <g
          style={{
            transform: `translateY(${gaugePointerY - 34}px)`,
            transition: 'transform 0.55s cubic-bezier(.3,1.3,.5,1)',
          }}
        >
          <polygon
            points="31,34 25,30 25,38"
            fill={gaugeColor}
            className={wrong >= 5 ? 'bl-gauge-danger' : ''}
          />
          <rect
            x="13"
            y="30"
            width="8"
            height="8"
            fill={gaugeColor}
            stroke="#ffffff"
            strokeWidth="1.2"
            className={wrong >= 5 ? 'bl-gauge-danger' : ''}
          />
        </g>
      </g>

      {/* ================= HẺM NÚI GAI PHA LÊ VOXEL Ở ĐÁY ================= */}
      <g>
        {/* Sương đỏ pixel */}
        <rect x="0" y="196" width="320" height="24" fill="#881337" opacity="0.28" />
        {/* Nền đá obsidian voxel */}
        <rect x="0" y="218" width="320" height="22" fill="#11091f" />
        <rect x="0" y="218" width="320" height="3" fill="#2e1065" />

        {/* 15 trụ gai pha lê voxel bậc thang */}
        {Array.from({ length: 15 }, (_, i) => {
          const sx = 32 + i * 19;
          const tier = i % 3;
          const baseH = 14 + tier * 5;
          const topY = 220 - baseH - 12;
          return (
            <g key={i}>
              {/* Tầng đáy gai */}
              <rect x={sx - 7} y={220 - baseH} width="7" height={baseH} fill="#701a75" />
              <rect x={sx} y={220 - baseH} width="7" height={baseH} fill="#2e1065" />
              {/* Tầng giữa gai */}
              <rect x={sx - 4} y={topY + 4} width="4" height="8" fill="#be185d" />
              <rect x={sx} y={topY + 4} width="4" height="8" fill="#4c0519" />
              {/* Đỉnh pha lê phát sáng */}
              <rect x={sx - 2} y={topY} width="4" height="4" fill="#fb7185" />
              <rect x={sx - 2} y={topY} width="2" height="2" fill="#ffe4e6" />
            </g>
          );
        })}
      </g>

      {/* ================= CỤM KHINH KHÍ CẦU 3D-PIXEL VOXEL ================= */}
      <g
        className={basketClass}
        style={{
          transform: `translateY(${balloonYOffset}px)`,
          transition: 'transform 0.55s cubic-bezier(.3,1.3,.5,1)',
        }}
      >
        {/* 6 bóng pixel mini trên đỉnh */}
        <g id="bl-top-balloons">
          {Array.from({ length: MAX_WRONG }, (_, i) => {
            const popped = i < wrong;
            const isJustPopped = i === lastPoppedIndex;
            const bx = 135 + i * 16;
            const by = 24 + Math.abs(i - 2.5) * 3.5;
            const balloonColor = BALLOON_COLORS[i % BALLOON_COLORS.length];

            return (
              <g
                key={i}
                className={popped ? 'bl-balloon-popped' : ''}
                style={{ transformOrigin: `${bx}px ${by}px` }}
              >
                {/* Dây buộc pixel */}
                <line
                  x1={bx}
                  y1={by + 8}
                  x2="175"
                  y2="50"
                  stroke="#e2e8f0"
                  strokeWidth="1.1"
                  opacity="0.55"
                />

                {/* Khối bóng voxel vuông vát góc */}
                <rect x={bx - 7} y={by - 7} width="14" height="14" fill="#0f172a" />
                <rect x={bx - 6} y={by - 6} width="12" height="12" fill={balloonColor} />
                {/* Highlight góc trên trái */}
                <rect x={bx - 5} y={by - 5} width="4" height="3" fill="#ffffff" opacity="0.65" />
                {/* Bóng đổ đáy phải */}
                <rect x={bx - 6} y={by + 3} width="12" height="3" fill="#0f172a" opacity="0.25" />
                {/* Nút buộc pixel */}
                <rect x={bx - 2} y={by + 6} width="4" height="2" fill={balloonColor} />

                {/* Mảnh vỡ pixel vuông văng tung toé khi nổ */}
                {isJustPopped && (
                  <g className="bl-shards-group">
                    <g className="bl-burst-ray">
                      {Array.from({ length: 8 }, (_, rayIdx) => {
                        const angle = (rayIdx * 45 * Math.PI) / 180;
                        const r1 = 8;
                        const r2 = 20;
                        return (
                          <line
                            key={rayIdx}
                            x1={bx + Math.cos(angle) * r1}
                            y1={by + Math.sin(angle) * r1}
                            x2={bx + Math.cos(angle) * r2}
                            y2={by + Math.sin(angle) * r2}
                            stroke={balloonColor}
                            strokeWidth="2"
                          />
                        );
                      })}
                    </g>

                    {Array.from({ length: 6 }, (_, sIdx) => {
                      const sAngle = (sIdx * 60 * Math.PI) / 180;
                      const dist = 26;
                      const sx = Math.cos(sAngle) * dist;
                      const sy = Math.sin(sAngle) * dist;
                      const sz = sIdx % 2 === 0 ? 5 : 3.5;
                      return (
                        <rect
                          key={sIdx}
                          x={bx - sz / 2}
                          y={by - sz / 2}
                          width={sz}
                          height={sz}
                          fill={balloonColor}
                          stroke="#0f172a"
                          strokeWidth="0.6"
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

        {/* Tán khinh khí cầu 3D-Pixel Voxel */}
        <g id="bl-main-envelope">
          {/* Nắp đỉnh vàng khối pixel */}
          <rect x="163" y="46" width="24" height="5" fill="#0f172a" />
          <rect x="165" y="47" width="20" height="4" fill="#fbbf24" />
          <rect x="167" y="47" width="8" height="2" fill="#fef08a" />

          {/* Viền đen ngoài khối cầu bậc thang */}
          <rect x="151" y="51" width="48" height="8" fill="#0f172a" />
          <rect x="143" y="59" width="64" height="34" fill="#0f172a" />
          <rect x="149" y="93" width="52" height="16" fill="#0f172a" />
          <rect x="157" y="109" width="36" height="12" fill="#0f172a" />
          <rect x="163" y="121" width="24" height="5" fill="#0f172a" />

          {/* Tầng 1 (Trên: y=53..59) */}
          <rect x="153" y="53" width="11" height="6" fill="#f43f5e" />
          <rect x="164" y="53" width="11" height="6" fill="#fbbf24" />
          <rect x="175" y="53" width="11" height="6" fill="#8b5cf6" />
          <rect x="186" y="53" width="11" height="6" fill="#10b981" />

          {/* Tầng 2 (Thân rộng: y=59..93) */}
          <rect x="145" y="59" width="12" height="34" fill="#f43f5e" />
          <rect x="157" y="59" width="12" height="34" fill="#fbbf24" />
          <rect x="169" y="59" width="12" height="34" fill="#8b5cf6" />
          <rect x="181" y="59" width="12" height="34" fill="#10b981" />
          <rect x="193" y="59" width="12" height="34" fill="#38bdf8" />

          {/* Tầng 3 (Thu gọn: y=93..109) */}
          <rect x="151" y="93" width="10" height="16" fill="#e11d48" />
          <rect x="161" y="93" width="10" height="16" fill="#f59e0b" />
          <rect x="171" y="93" width="10" height="16" fill="#7c3aed" />
          <rect x="181" y="93" width="10" height="16" fill="#059669" />
          <rect x="191" y="93" width="8" height="16" fill="#0284c7" />

          {/* Tầng 4 (Cổ bầu: y=109..121) */}
          <rect x="159" y="109" width="8" height="12" fill="#be123c" />
          <rect x="167" y="109" width="8" height="12" fill="#d97706" />
          <rect x="175" y="109" width="8" height="12" fill="#6d28d9" />
          <rect x="183" y="109" width="8" height="12" fill="#047857" />

          {/* Dải highlight pixel bên trái & bóng tối 3D bên phải */}
          <rect x="148" y="62" width="4" height="24" fill="#ffffff" opacity="0.42" />
          <rect x="154" y="55" width="4" height="4" fill="#ffffff" opacity="0.35" />
          <rect x="199" y="59" width="6" height="34" fill="#0f172a" opacity="0.28" />
          <rect x="193" y="93" width="6" height="16" fill="#0f172a" opacity="0.28" />
          <rect x="185" y="109" width="6" height="12" fill="#0f172a" opacity="0.28" />

          {/* Vành cổ tán khí cầu (Skirt) */}
          <rect x="165" y="121" width="20" height="4" fill="#f59e0b" />
          <rect x="165" y="124" width="20" height="2" fill="#92400e" />

          {/* Đầu đốt & ngọn lửa pixel bập bùng */}
          <g>
            <rect x="171" y="129" width="8" height="4" fill="#334155" stroke="#0f172a" strokeWidth="1" />
            <g className="bl-flame">
              <rect x="172" y="124" width="6" height="5" fill="#f97316" />
              <rect x="173" y="121" width="4" height="4" fill="#fde047" />
              <rect x="174" y="126" width="2" height="3" fill="#38bdf8" />
            </g>
          </g>

          {/* 4 dây cáp chịu lực nối tán với giỏ */}
          <line x1="164" y1="125" x2="160" y2="142" stroke="#cbd5e1" strokeWidth="1.2" />
          <line x1="169" y1="125" x2="165" y2="142" stroke="#cbd5e1" strokeWidth="1" />
          <line x1="181" y1="125" x2="185" y2="142" stroke="#cbd5e1" strokeWidth="1" />
          <line x1="186" y1="125" x2="190" y2="142" stroke="#cbd5e1" strokeWidth="1.2" />
        </g>

        {/* ================= GIỎ VOXEL VÀ PHI CÔNG KHỐI VUÔNG ================= */}
        <g id="bl-basket-group">
          {/* Bao cát pixel hai bên giỏ */}
          <rect x="154" y="148" width="5" height="7" fill="#d97706" stroke="#0f172a" strokeWidth="1" />
          <rect x="191" y="148" width="5" height="7" fill="#d97706" stroke="#0f172a" strokeWidth="1" />

          {/* Phi công Voxel 5 biểu cảm */}
          <g id="bl-character">
            {/* Đầu khối vuông voxel */}
            <rect x="165" y="126" width="20" height="17" fill="#0f172a" />
            <rect x="166" y="127" width="18" height="15" fill="#38bdf8" />
            <rect x="166" y="127" width="4" height="15" fill="#7dd3fc" opacity="0.5" />

            {/* Mũ phi công pixel */}
            <rect x="165" y="125" width="20" height="5" fill="#1e293b" />
            <rect x="165" y="128" width="3" height="6" fill="#1e293b" />
            <rect x="182" y="128" width="3" height="6" fill="#1e293b" />

            {/* Kính phi công pixel */}
            <rect x="168" y="126" width="6" height="4" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1" />
            <rect x="176" y="126" width="6" height="4" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1" />
            <rect x="169" y="127" width="2" height="2" fill="#38bdf8" />
            <rect x="177" y="127" width="2" height="2" fill="#38bdf8" />

            {mood === 'calm' && (
              <g>
                <rect x="170" y="133" width="3" height="3" fill="#0f172a" />
                <rect x="177" y="133" width="3" height="3" fill="#0f172a" />
                <rect x="170" y="133" width="1" height="1" fill="#ffffff" />
                <rect x="177" y="133" width="1" height="1" fill="#ffffff" />
                <rect x="172" y="138" width="6" height="2" fill="#0f172a" />
                <rect x="167" y="137" width="2" height="2" fill="#fb7185" opacity="0.7" />
                <rect x="181" y="137" width="2" height="2" fill="#fb7185" opacity="0.7" />
              </g>
            )}

            {mood === 'worried' && (
              <g>
                <rect x="169" y="131" width="4" height="1.5" fill="#0f172a" />
                <rect x="177" y="131" width="4" height="1.5" fill="#0f172a" />
                <rect x="170" y="134" width="3" height="3" fill="#0f172a" />
                <rect x="177" y="134" width="3" height="3" fill="#0f172a" />
                <rect x="172" y="139" width="6" height="1.5" fill="#0f172a" />
                <rect x="173" y="138" width="4" height="1" fill="#0f172a" />
                {/* Giọt mồ hôi pixel */}
                <rect x="185" y="130" width="3" height="4" fill="#38bdf8" stroke="#0f172a" strokeWidth="0.6" />
              </g>
            )}

            {mood === 'panicked' && (
              <g>
                <rect x="169" y="132" width="5" height="5" fill="#ffffff" stroke="#0f172a" strokeWidth="0.8" />
                <rect x="171" y="134" width="2" height="2" fill="#0f172a" />
                <rect x="176" y="132" width="5" height="5" fill="#ffffff" stroke="#0f172a" strokeWidth="0.8" />
                <rect x="178" y="134" width="2" height="2" fill="#0f172a" />
                {/* Miệng há vuông */}
                <rect x="173" y="138" width="4" height="4" fill="#881337" stroke="#0f172a" strokeWidth="0.8" />
                {/* Mồ hôi bắn hai bên */}
                <rect x="186" y="130" width="3" height="3" fill="#38bdf8" />
                <rect x="161" y="131" width="3" height="3" fill="#38bdf8" />
              </g>
            )}

            {mood === 'crashed' && (
              <g>
                {/* Mắt X pixel */}
                <path d="M 169 133 L 173 137 M 173 133 L 169 137" stroke="#0f172a" strokeWidth="1.6" />
                <path d="M 177 133 L 181 137 M 181 133 L 177 137" stroke="#0f172a" strokeWidth="1.6" />
                <rect x="172" y="139" width="6" height="2" fill="#0f172a" />
                {/* Sao choáng pixel */}
                <rect x="170" y="121" width="3" height="3" fill="#fbbf24" />
                <rect x="177" y="120" width="3" height="3" fill="#fde047" />
              </g>
            )}

            {mood === 'celebrating' && (
              <g>
                {/* Mắt sao vàng pixel */}
                <rect x="170" y="133" width="3" height="3" fill="#f59e0b" />
                <rect x="177" y="133" width="3" height="3" fill="#f59e0b" />
                <rect x="171" y="134" width="1" height="1" fill="#fef08a" />
                <rect x="178" y="134" width="1" height="1" fill="#fef08a" />
                {/* Nụ cười rộng */}
                <rect x="171" y="138" width="8" height="3" fill="#e11d48" stroke="#0f172a" strokeWidth="0.8" />
                {/* Hai tay pixel giơ cao ăn mừng */}
                <rect x="158" y="131" width="4" height="11" fill="#38bdf8" stroke="#0f172a" strokeWidth="1" />
                <rect x="188" y="131" width="4" height="11" fill="#38bdf8" stroke="#0f172a" strokeWidth="1" />
              </g>
            )}

            {/* Hai tay bám vành giỏ */}
            {mood !== 'celebrating' && (
              <g>
                <rect x="163" y="140" width="4" height="4" fill="#38bdf8" stroke="#0f172a" strokeWidth="0.9" />
                <rect x="183" y="140" width="4" height="4" fill="#38bdf8" stroke="#0f172a" strokeWidth="0.9" />
              </g>
            )}
          </g>

          {/* Thân giỏ mây đan 3D-Pixel */}
          <rect x="158" y="142" width="34" height="24" fill="#0f172a" />
          <rect x="160" y="144" width="30" height="20" fill="#92400e" />
          {/* Vành trên giỏ */}
          <rect x="157" y="141" width="36" height="5" fill="#b45309" stroke="#0f172a" strokeWidth="1.2" />
          <rect x="159" y="142" width="14" height="2" fill="#f59e0b" opacity="0.65" />
          {/* Hoạ tiết gạch đan pixel */}
          <rect x="162" y="148" width="6" height="4" fill="#b45309" />
          <rect x="172" y="148" width="6" height="4" fill="#b45309" />
          <rect x="182" y="148" width="6" height="4" fill="#78350f" />
          <rect x="167" y="154" width="6" height="4" fill="#b45309" />
          <rect x="177" y="154" width="6" height="4" fill="#78350f" />
          <rect x="162" y="159" width="6" height="4" fill="#78350f" />
          <rect x="172" y="159" width="6" height="4" fill="#b45309" />
          <rect x="182" y="159" width="6" height="4" fill="#78350f" />
        </g>
      </g>

      {/* ================= PHÁO HOA PIXEL ĂN MỪNG KHI THẮNG ================= */}
      {won && (
        <g id="bl-fireworks" className="bl-firework pointer-events-none">
          <g transform="translate(84, 58)">
            {Array.from({ length: 8 }, (_, fi) => {
              const fa = (fi * 45 * Math.PI) / 180;
              return (
                <rect
                  key={fi}
                  x={Math.cos(fa) * 16 - 2.5}
                  y={Math.sin(fa) * 16 - 2.5}
                  width="5"
                  height="5"
                  fill={fi % 2 === 0 ? '#fbbf24' : '#fb7185'}
                  stroke="#0f172a"
                  strokeWidth="0.6"
                />
              );
            })}
            <rect x="-3" y="-3" width="6" height="6" fill="#fef08a" />
          </g>

          <g transform="translate(264, 46)">
            {Array.from({ length: 8 }, (_, fi) => {
              const fa = (fi * 45 * Math.PI) / 180;
              return (
                <rect
                  key={fi}
                  x={Math.cos(fa) * 15 - 2.5}
                  y={Math.sin(fa) * 15 - 2.5}
                  width="5"
                  height="5"
                  fill={fi % 2 === 0 ? '#38bdf8' : '#a78bfa'}
                  stroke="#0f172a"
                  strokeWidth="0.6"
                />
              );
            })}
            <rect x="-3" y="-3" width="6" height="6" fill="#ffffff" />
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
  const [burstTick, setBurstTick] = useState(0);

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
          setBurstTick((n) => n + 1);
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
          className="bl-voxel-btn inline-flex h-9 items-center gap-1.5 bg-surface px-3.5 text-sm font-extrabold text-muted hover:text-ink"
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

        <div className="bl-voxel-cube flex items-center gap-3 px-3 py-1 text-sm font-extrabold tabular-nums text-ink">
          <span>{t('Từ {i} / {n}', { i: index + 1, n: queue.length })}</span>
        </div>
      </div>

      {imeWarning && (
        <div
          role="alert"
          className="mt-2 rounded-xl border-2 border-[#9a4f00] bg-sun px-4 py-2 text-center text-sm font-extrabold text-[#262c57] shadow-[0_3px_0_#9a4f00]"
        >
          {t('Bàn phím đang ở chế độ bộ gõ (IME). Hãy chuyển sang bàn phím tiếng Anh để chơi.')}
        </div>
      )}

      {/* Lưới Bento Voxel 1 màn hình: Cột trái (Cảnh Voxel + Nghĩa + Ô chữ 3D-Pixel + Chữ sai) | Cột phải (Gợi ý + 6 Widgets Voxel + Bàn phím 3D-Pixel) */}
      <div className="mt-2.5 grid gap-2.5 lg:mt-6 lg:min-h-0 lg:flex-1 lg:grid-cols-12 lg:gap-3.5">
        {/* Cột trái */}
        <section className="bl-voxel-panel flex flex-col justify-between p-3.5 lg:col-span-7 xl:col-span-7 lg:min-h-0">
          {/* Cảnh Voxel Sky-Island */}
          <div className="relative flex min-h-[195px] flex-1 items-center justify-center overflow-hidden rounded-[14px] border-2 border-[var(--bl-border)] bg-[#140f2d] shadow-[inset_0_3px_0_rgba(255,255,255,0.12)] sm:min-h-[220px]">
            <Scene
              wrong={state.wrong}
              lost={state.status === 'lost'}
              won={state.status === 'won'}
              shake={shakeBasket}
              lastPoppedIndex={lastPoppedIndex}
              t={t}
            />

            <PixelBurst trigger={burstTick} color="#58cc02" />

            {/* Pháo giấy confetti vuông 3D-pixel khi thắng từ */}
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

          {/* Nghĩa tiếng Việt nổi bật trên dải ô chữ 3D-Pixel */}
          <div className="mt-2 flex items-center justify-center gap-2">
            <span className="rounded-lg border-2 border-[var(--bl-meaning-border)] bg-[var(--bl-meaning-bg)] px-3 py-0.5 text-center text-sm font-extrabold tracking-wide text-[var(--bl-meaning-ink)] sm:text-base">
              {meaning(current)}
            </span>
          </div>

          {/* Dòng trạng thái bóng còn lại */}
          <p className="mt-1 flex items-center justify-center gap-1.5 text-xs font-bold text-muted" aria-live="polite">
            <Heart className="h-3.5 w-3.5 fill-bad text-bad" />
            <span>{t('Còn {n} bóng', { n: hearts })}</span>
          </p>

          {/* Dải ô chữ cái 3D-Pixel */}
          <div className="mt-1.5 flex flex-wrap justify-center gap-1.5 sm:gap-2" aria-label={t('Từ cần đoán')}>
            {masked.map((m, i) =>
              m.ch === ' ' ? (
                <span key={i} className="w-3" />
              ) : (
                <span
                  key={i}
                  className={`bl-letter-slot relative flex h-10 w-8 items-center justify-center font-mono text-lg font-black uppercase transition-all sm:h-11 sm:w-9 sm:text-xl ${
                    m.revealed
                      ? state.status === 'lost' && !state.guessed.includes(m.ch)
                        ? 'bl-letter-slot-bad bg-bad/20 text-bad bl-flip'
                        : 'bl-letter-slot-ok bg-ok/20 text-ok bl-flip'
                      : 'text-transparent'
                  }`}
                  style={{ animationDelay: `${(i % 8) * 50}ms` }}
                >
                  {m.revealed ? m.ch : '_'}
                </span>
              )
            )}
          </div>

          {/* Dòng hướng dẫn một câu */}
          <div className="mx-auto mt-1.5 flex items-center justify-center gap-1.5 rounded-lg border-2 border-[var(--bl-border)]/40 bg-soft/80 px-3 py-0.5 text-[11px] font-semibold text-muted sm:text-xs">
            <Sparkles className="h-3 w-3 shrink-0 text-brand" />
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
                      className="delta-pop inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-bad/50 bg-bad/20 px-1 font-mono text-xs font-extrabold uppercase text-bad"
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
          {/* Thẻ Gợi ý Voxel */}
          <div className="bl-voxel-panel p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold uppercase tracking-wider text-muted">{t('Gợi ý')}</p>
                <p className="mt-0.5 text-base font-semibold text-[var(--bl-meaning-ink)]">{meaning(current)}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {current.partOfSpeech} · {current.ipa}
                </p>
              </div>
              <button
                type="button"
                onClick={() => soundService.speakWord(current.word)}
                aria-label={t('Nghe phát âm')}
                title={`${t('Nghe phát âm')} (L)`}
                className="bl-voxel-btn flex h-9 w-9 shrink-0 items-center justify-center bg-soft text-ink"
              >
                <Volume2 className="h-4 w-4" />
              </button>
            </div>

            {/* Hàng quyền trợ giúp */}
            <div className="mt-2 flex items-center justify-between border-t-2 border-[var(--bl-border)]/20 pt-2">
              <button
                type="button"
                onClick={giveHint}
                disabled={hintsRemaining <= 0 || state.status !== 'playing'}
                className="bl-voxel-btn flex h-8 items-center gap-1.5 bg-soft px-3 text-xs font-extrabold text-ink disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Sparkles className="h-3.5 w-3.5 text-brand" />
                <span>{t('Gợi ý chữ (H)')}</span>
                <span className="ml-1 rounded-md border border-[var(--bl-border)]/40 bg-surface px-1.5 py-0.2 text-[10px] font-black tabular-nums">
                  {hintsRemaining}
                </span>
              </button>
            </div>
          </div>

          {/* Lưới 6 khối thông số Voxel Bento */}
          <div className="grid grid-cols-3 gap-2">
            {/* 1: bl-stat-solved */}
            <div
              data-testid="bl-stat-solved"
              className="bl-voxel-cube flex flex-col justify-between p-2"
            >
              <WidgetLabel>{t('Đã cứu')}</WidgetLabel>
              <span className="text-sm font-black tabular-nums text-ink sm:text-base">
                {solvedWords} / {queue.length}
              </span>
            </div>

            {/* 2: bl-stat-balloons */}
            <div
              data-testid="bl-stat-balloons"
              className="bl-voxel-cube flex flex-col justify-between p-2"
            >
              <WidgetLabel>{t('Bóng còn lại')}</WidgetLabel>
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-black tabular-nums text-ink sm:text-base">{hearts}</span>
                <div className="flex items-center gap-0.5">
                  {BALLOON_COLORS.map((col, idx) => (
                    <span
                      key={idx}
                      className="h-2 w-2 rounded-[2px] border border-[#0f172a]/40 transition-opacity"
                      style={{ backgroundColor: col, opacity: idx < hearts ? 1 : 0.2 }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* 3: bl-stat-accuracy */}
            <div
              data-testid="bl-stat-accuracy"
              className="bl-voxel-cube flex flex-col justify-between p-2"
            >
              <WidgetLabel>{t('Đoán đúng')}</WidgetLabel>
              <div className="flex items-center gap-1.5">
                <Ring value={summary.accuracy / 100} size={26} stroke={3} color="var(--ok)">
                  <span className="text-[9px] font-bold text-ink">{summary.accuracy}%</span>
                </Ring>
                <span className="text-[11px] font-bold tabular-nums text-muted">
                  {summary.hits}/{summary.guesses}
                </span>
              </div>
            </div>

            {/* 4: bl-stat-streak */}
            <div
              data-testid="bl-stat-streak"
              className={`flex flex-col justify-between p-2 transition-colors ${
                combo >= 3 ? 'bl-voxel-cube-streak' : 'bl-voxel-cube text-ink'
              }`}
            >
              <WidgetLabel className={combo >= 3 ? '!text-[#1C1400]/75' : ''}>{t('Chuỗi')}</WidgetLabel>
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-black tabular-nums sm:text-base">
                  {combo >= 2 ? `×${combo}` : combo}
                </span>
                <span className="text-[10px] font-bold opacity-80 tabular-nums">
                  {t('Tốt nhất ×{n}', { n: bestStreak })}
                </span>
              </div>
            </div>

            {/* 5: bl-stat-xp */}
            <div
              data-testid="bl-stat-xp"
              className="bl-voxel-cube flex flex-col justify-between p-2"
            >
              <WidgetLabel>{t('XP')}</WidgetLabel>
              <span className="text-sm font-black tabular-nums text-ink sm:text-base">
                +{formatInt(tracker.xp, locale)}
              </span>
            </div>

            {/* 6: bl-stat-hints */}
            <div
              data-testid="bl-stat-hints"
              className="bl-voxel-cube flex flex-col justify-between p-2"
            >
              <WidgetLabel>{t('Gợi ý còn')}</WidgetLabel>
              <span className="text-sm font-black tabular-nums text-ink sm:text-base">
                {hintsRemaining} / {HINTS_PER_ROUND}
              </span>
            </div>
          </div>

          {/* Phản hồi khi xong từ hoặc Bàn phím ảo 3D-Pixel QWERTY */}
          {finishedWord ? (
            <div
              role="status"
              className={`bl-voxel-panel p-3.5 text-center transition-all ${
                state.status === 'won' ? '!border-[#15803d] bg-ok/15 text-ok' : '!border-[#b91c1c] bg-bad/15 text-bad'
              }`}
            >
              <p className="text-base font-black">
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
                  className="bl-voxel-btn mx-auto mt-2.5 flex h-9 items-center gap-2 !border-[#16308f] bg-brand px-5 text-sm font-extrabold text-white"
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
              className="bl-voxel-panel select-none space-y-1.5 p-2.5"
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
                        className={`bl-keycap h-8 flex-1 text-xs font-black uppercase sm:h-9 sm:text-sm ${
                          hit
                            ? 'bg-ok text-white bl-keycap-hit bl-key-hit'
                            : used
                              ? `bg-bad/20 text-bad opacity-65 bl-keycap-miss ${isLastMiss ? 'bl-key-miss' : ''}`
                              : 'bl-keycap-idle text-ink'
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
