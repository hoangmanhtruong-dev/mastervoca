import React from 'react';
import type { BossLook } from '@/lib/games/boss';

interface BossMonsterProps {
  look: BossLook;
  /** 0..1, phần máu còn lại */
  hp: number;
  mood: 'idle' | 'hit' | 'heal' | 'dead';
  className?: string;
}

/** Quái vật SVG tự vẽ: màu, số mắt, sừng và răng đổi theo hạt giống của tuần. */
export const BossMonster: React.FC<BossMonsterProps> = ({ look, hp, mood, className = 'h-44 w-44' }) => {
  const body = `hsl(${look.hue} 68% 55%)`;
  const dark = `hsl(${look.hue} 60% 36%)`;
  const light = `hsl(${look.hue} 75% 72%)`;
  const dead = mood === 'dead';
  const angry = hp < 0.35 && !dead;
  const eyeX = look.eyes === 1 ? [60] : look.eyes === 2 ? [44, 76] : [36, 60, 84];
  const eyeR = look.eyes === 1 ? 15 : look.eyes === 2 ? 10 : 8;

  return (
    <svg
      viewBox="0 0 120 120"
      className={`${className} ${mood === 'hit' ? 'animate-screen-shake' : ''} ${dead ? 'opacity-40 grayscale' : ''}`}
      style={{ transition: 'opacity 0.6s' }}
      role="img"
      aria-hidden="true"
    >
      {look.horns && (
        <>
          <path d="M30 34 L22 10 L44 26 Z" fill={dark} />
          <path d="M90 34 L98 10 L76 26 Z" fill={dark} />
        </>
      )}
      <ellipse cx="60" cy="112" rx="34" ry="5" fill="#000" opacity="0.18" />
      <path d="M18 78 C18 34 38 22 60 22 C82 22 102 34 102 78 C102 100 86 108 60 108 C34 108 18 100 18 78 Z" fill={body} />
      <ellipse cx="60" cy="84" rx="30" ry="20" fill={light} opacity="0.55" />
      <ellipse cx="42" cy="44" rx="10" ry="5" fill="#fff" opacity="0.25" />

      {/* mắt */}
      {eyeX.map((x) => (
        <g key={x}>
          <circle cx={x} cy="56" r={eyeR} fill="#fff" />
          {dead ? (
            <path d={`M${x - 5} 51 l10 10 M${x + 5} 51 l-10 10`} stroke="#0b1030" strokeWidth="2.6" strokeLinecap="round" />
          ) : (
            <circle cx={x + (mood === 'hit' ? 2 : 0)} cy={angry ? 58 : 57} r={eyeR * 0.45} fill="#0b1030" />
          )}
          {angry && <path d={`M${x - eyeR} ${56 - eyeR} L${x + eyeR} ${56 - eyeR * 0.4}`} stroke={dark} strokeWidth="3" strokeLinecap="round" />}
        </g>
      ))}

      {/* miệng */}
      {dead ? (
        <path d="M44 88 q16 -8 32 0" stroke="#0b1030" strokeWidth="3" fill="none" strokeLinecap="round" />
      ) : (
        <>
          <path d={mood === 'heal' ? 'M42 84 q18 22 36 0 z' : 'M40 82 q20 24 40 0 z'} fill="#3b0d1a" />
          {look.teeth && (
            <>
              <path d="M46 83 l4 9 l4 -9 z" fill="#fff" />
              <path d="M66 83 l4 9 l4 -9 z" fill="#fff" />
            </>
          )}
        </>
      )}
    </svg>
  );
};
