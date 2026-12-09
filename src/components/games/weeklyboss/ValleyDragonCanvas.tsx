'use client';

import React, { useEffect, useRef } from 'react';
import type { BossDisplayMode } from '@/lib/games/weeklyBossArena';

export type BossCanvasId = 'ash-dragon' | 'frost-serpent' | 'stone-golem' | 'thunder-phoenix';

export interface ValleyDragonCanvasProps {
  mode: BossDisplayMode;
  bossId?: BossCanvasId;
  className?: string;
}

const DRAGON_ART = [
  '                   A          A',
  '                 ABB        ABB',
  '               ABBCB      ABBCB',
  '             ABBCCCB    ABBCCCB',
  '    A A     ABCCCCCB  ABBCCCCB',
  '   ABAB    ABCCBBBBB ABBCCCBB',
  '  ABBBBA  ABBCBB  BBBBBCCBB',
  'ABBBEBBBABBCBB    BBBBCBB',
  'BBBBBBBBBBBBB    BBBBBBB',
  '  CC ABBCCBBBBBBBBBBBBB',
  '      ABCCBBBBBBBBBBBBBB     AB',
  '       ACCCBBBBBBBBBBBBBBBBBBB',
  '         ACCCCBBBBBBBBBBBBBB',
  '             BBBB BBBB',
  '            ABB  ABB',
];

const SERPENT_ART = [
  '       AAA                     ',
  '     AACCCA         AAAA       ',
  '    ABCECCBA       ACBBCA      ',
  '   ABBBBBBBBA     ABBBBBBA     ',
  '    AABBBBBBA    ABBCBBBBA     ',
  '       ABBBBBA  ABBCBBBBBBA    ',
  '        ABBBBBAABBCBB  ABBBA   ',
  '         ABBBBBBBCBB    ABBBA  ',
  '     AAAA ABBBBBBBBA     ABBBA ',
  '   AACCCBA ABBBBBBBA    ABBBBA ',
  '  ABBBBBBA  ABBBBBBA   ABBBBBA ',
  '  ABBCBBBA   ABBBBBBBBBBBBBBA  ',
  '   ABBBBBBA   AABBBBBBBBBBAA   ',
  '     AABBBBA     AAAAAAAA      ',
  '        AAAA                   ',
];

const GOLEM_ART = [
  '           AAAAAAAAA           ',
  '         AABBBBBBBBBAA         ',
  '        ABBBCEBBECBBBBA        ',
  '        ABBBBBBBBBBBBBA        ',
  '     AAAAABBBCCCCBBBAAAAA      ',
  '   AABBBBBBBBBBBBBBBBBBBBAA    ',
  '  ABBCBBBBBBBBACABBBBBBBBCBA   ',
  '  ABBBBBBBBBBBACABBBBBBBBBBA   ',
  '  ABBBBAABBBBBBBBBBBBAABBBBA   ',
  '  ABBBBA ABBBBBBBBBBA ABBBBA   ',
  '  ABBBA  ABBBCCCCBBBA  ABBBA   ',
  '   AAA   ABBBBBBBBBBA   AAA    ',
  '         ABBBBAABBBBA          ',
  '        ABBBBA  ABBBBA         ',
  '        AAAAA    AAAAA         ',
];

const PHOENIX_ART = [
  '  A                         A  ',
  '  AA         AAA           AA  ',
  '  ACCA      AACCA        ACCA  ',
  '  ABCCAA   ABCECB      AACCBA  ',
  '   ABBCCAAAABBBBBA   AAACCBA   ',
  '   ABBBCCCBBBBBBBBAAACCCBBBA   ',
  '    ABBBBCCBBBBBBBBCCBBBBBA    ',
  '     ABBBBCCBBBBBBCCBBBBBA     ',
  '      AABBBCCBBBBCCBBBAA       ',
  '        AAABBBBBBBBAAA         ',
  '           ABBBBBBA            ',
  '          ACCB  BCCA           ',
  '         ACCA    ACCA          ',
  '        ACA        ACA         ',
  '        A            A         ',
];

interface BossVisualTheme {
  sky: [string, string];
  moon: string;
  halo: string | null;
  mountains: [string, string, string];
  palette: Record<string, string>;
  art: string[];
  accentEffect?: 'aurora' | 'runes' | 'lightning';
}

function getBossVisualTheme(bossId: BossCanvasId, mode: BossDisplayMode): BossVisualTheme {
  const explore = mode === 0;

  switch (bossId) {
    case 'frost-serpent':
      return {
        sky: explore ? ['#3b82b8', '#b8f0ff'] : ['#0f1e3d', '#1d5b7a'],
        moon: explore ? '#e8fbff' : '#d8f6ff',
        halo: explore ? 'rgba(184, 240, 255, 0.34)' : 'rgba(103, 232, 249, 0.28)',
        mountains: explore ? ['#6fb8d6', '#4a8eb0', '#2c6180'] : ['#3b7ea1', '#245270', '#132f47'],
        palette: explore
          ? { A: '#e0fcff', B: '#1e5b7a', C: '#5eead4', E: '#ffffff' }
          : { A: '#a5f3fc', B: '#164e63', C: '#38bdf8', E: '#f0fdfa' },
        art: SERPENT_ART,
        accentEffect: 'aurora',
      };
    case 'stone-golem':
      return {
        sky: explore ? ['#4e8c6f', '#c9e8b5'] : ['#132a1e', '#2d5a3f'],
        moon: explore ? '#a7f3d0' : '#6ee7b7',
        halo: explore ? 'rgba(167, 243, 208, 0.3)' : 'rgba(52, 211, 153, 0.24)',
        mountains: explore ? ['#68a378', '#467a58', '#2c523c'] : ['#3f7354', '#284d38', '#173022'],
        palette: explore
          ? { A: '#6ee7b7', B: '#4b5563', C: '#34d399', E: '#fef08a' }
          : { A: '#34d399', B: '#475569', C: '#64748b', E: '#a7f3d0' },
        art: GOLEM_ART,
        accentEffect: 'runes',
      };
    case 'thunder-phoenix':
      return {
        sky: explore ? ['#6c4d99', '#fcd34d'] : ['#1e1136', '#581c6b'],
        moon: explore ? '#fef08a' : '#fde047',
        halo: explore ? 'rgba(253, 224, 71, 0.36)' : 'rgba(250, 204, 21, 0.32)',
        mountains: explore ? ['#8b63a8', '#624182', '#3f2859'] : ['#6b3b82', '#47255c', '#291438'],
        palette: explore
          ? { A: '#fde047', B: '#dc2626', C: '#f97316', E: '#ffffff' }
          : { A: '#facc15', B: '#b91c1c', C: '#f97316', E: '#fef9c3' },
        art: PHOENIX_ART,
        accentEffect: 'lightning',
      };
    case 'ash-dragon':
    default:
      return {
        sky: explore ? ['#6eb5af', '#ffda99'] : ['#463754', '#e9a27e'],
        moon: '#ffce9d',
        halo: explore ? null : 'rgba(255, 206, 157, 0.2)',
        mountains: explore ? ['#7ab5a6', '#558b82', '#39615e'] : ['#a77c91', '#735e78', '#453e59'],
        palette: explore
          ? { A: '#ffe2a8', B: '#2a4c4b', C: '#62a898', E: '#fff9c4' }
          : { A: '#f7c495', B: '#302b40', C: '#985c73', E: '#fff4a3' },
        art: DRAGON_ART,
      };
  }
}

/**
 * Sân khấu Pixel-Art 4 Trùm cuối tuần (Canvas 2D siêu nhẹ, 0 WebGL).
 * Tự đổi bảng màu theo bossId (ash-dragon / frost-serpent / stone-golem / thunder-phoenix)
 * và 3 phong cách hiển thị: 0 = Khám phá, 1 = Đấu trường, 2 = Tối giản.
 */
export const ValleyDragonCanvas: React.FC<ValleyDragonCanvasProps> = ({
  mode,
  bossId = 'ash-dragon',
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = c.getContext('2d');
    } catch {
      return;
    }
    if (!ctx) return;

    const theme = getBossVisualTheme(bossId, mode);
    const W = (c.width = 480);
    const H = (c.height = 160);

    // Bầu trời gradient
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, theme.sky[0]);
    g.addColorStop(1, theme.sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Hiệu ứng khí quyển đặc trưng theo Trùm
    if (theme.accentEffect === 'aurora') {
      ctx.fillStyle = 'rgba(94, 234, 212, 0.22)';
      for (let i = 0; i < W; i += 8) {
        const y = 18 + Math.round(8 * Math.sin(i / 40));
        ctx.fillRect(i, y, 8, 12);
      }
      ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
      for (let i = 0; i < W; i += 8) {
        const y = 32 + Math.round(6 * Math.cos(i / 32));
        ctx.fillRect(i, y, 8, 8);
      }
    } else if (theme.accentEffect === 'runes') {
      ctx.fillStyle = 'rgba(110, 231, 183, 0.24)';
      const dots: [number, number][] = [
        [44, 34],
        [92, 58],
        [156, 28],
        [224, 46],
        [272, 24],
        [428, 38],
      ];
      for (const [dx, dy] of dots) {
        ctx.fillRect(dx, dy, 4, 4);
      }
    } else if (theme.accentEffect === 'lightning') {
      ctx.fillStyle = 'rgba(253, 224, 71, 0.72)';
      const bolt1: [number, number][] = [
        [72, 8],
        [68, 16],
        [64, 24],
        [72, 28],
        [68, 36],
        [64, 44],
      ];
      const bolt2: [number, number][] = [
        [220, 12],
        [216, 20],
        [224, 24],
        [220, 32],
        [216, 40],
      ];
      for (const [bx, by] of [...bolt1, ...bolt2]) {
        ctx.fillRect(bx, by, 4, 8);
      }
    }

    // Hào quang & Mặt trăng / Mặt trời (căn giữa để không bị cắt khi object-cover)
    if (theme.halo) {
      ctx.fillStyle = theme.halo;
      ctx.beginPath();
      ctx.arc(W / 2, 56, 44, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = theme.moon;
    ctx.beginPath();
    ctx.arc(W / 2, 56, 28, 0, Math.PI * 2);
    ctx.fill();

    // 3 lớp núi / địa hình
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = theme.mountains[k];
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let i = 0; i <= W; i += 4) {
        ctx.lineTo(i, 95 + 17 * k + 14 * Math.sin(i / (17 + k * 3)) + 7 * Math.cos(i / 12));
      }
      ctx.lineTo(W, H);
      ctx.fill();
    }

    // Pixel-art Trùm (căn giữa khung để hiển thị trọn vẹn tay/cánh trên mọi tỷ lệ khung)
    const pixelSize = 4;
    const spriteCols = theme.art.reduce((max, r) => Math.max(max, r.length), 0);
    const spriteRows = theme.art.length;
    const startX = Math.round((W - spriteCols * pixelSize) / 2);
    const startY = Math.max(16, Math.round((H - spriteRows * pixelSize) / 2) - 4);
    theme.art.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const col = theme.palette[row[i]];
        if (col) {
          ctx!.fillStyle = col;
          ctx!.fillRect(startX + i * pixelSize, startY + j * pixelSize, pixelSize, pixelSize);
        }
      }
    });
  }, [mode, bossId]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-boss-id={bossId}
      className={`h-full w-full object-cover ${className}`}
      style={{ imageRendering: 'pixelated' }}
    />
  );
};
