'use client';

import React from 'react';
import type { ChapterTheme } from '@/config/chapters';

interface ChapterArtProps {
  theme: ChapterTheme;
  accent?: string;
  className?: string;
}

/**
 * Bộ minh họa vector SVG đồng bộ theo nhóm chương:
 * chạy 100% offline, sắc nét ở mọi mức scale, dùng bảng màu tối + xanh thương hiệu (#2B5CFF) + màu nhấn cấp độ.
 */
export const ChapterArt: React.FC<ChapterArtProps> = ({ theme, accent = 'var(--accent)', className = '' }) => {
  return (
    <svg
      viewBox="0 0 220 150"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Nền lưới chấm tinh tế + vòng hào quang nhẹ */}
      <circle cx="152" cy="74" r="56" fill={accent} fillOpacity="0.14" />
      <circle cx="92" cy="96" r="42" fill="#2B5CFF" fillOpacity="0.14" />
      <g opacity="0.22" fill="currentColor">
        <circle cx="26" cy="24" r="1.5" />
        <circle cx="42" cy="24" r="1.5" />
        <circle cx="58" cy="24" r="1.5" />
        <circle cx="26" cy="40" r="1.5" />
        <circle cx="42" cy="40" r="1.5" />
        <circle cx="192" cy="116" r="1.5" />
        <circle cx="176" cy="116" r="1.5" />
        <circle cx="192" cy="132" r="1.5" />
      </g>

      {renderThemeArt(theme, accent)}
    </svg>
  );
};

function renderThemeArt(theme: ChapterTheme, accent: string) {
  switch (theme) {
    case 'greetings':
      return (
        <g>
          {/* Bong bóng hội thoại chính */}
          <rect x="40" y="34" width="96" height="54" rx="18" fill="#2B5CFF" />
          <path d="M58 88 L50 104 L74 88 Z" fill="#2B5CFF" />
          <rect x="56" y="52" width="48" height="6" rx="3" fill="white" fillOpacity="0.92" />
          <rect x="56" y="65" width="32" height="5" rx="2.5" fill="white" fillOpacity="0.55" />
          {/* Bong bóng phản hồi */}
          <rect x="96" y="72" width="84" height="44" rx="16" fill="var(--surface)" stroke={accent} strokeWidth="2.5" />
          <path d="M162 116 L170 128 L148 116 Z" fill={accent} />
          <circle cx="122" cy="94" r="4" fill={accent} />
          <circle cx="138" cy="94" r="4" fill={accent} fillOpacity="0.7" />
          <circle cx="154" cy="94" r="4" fill={accent} fillOpacity="0.4" />
        </g>
      );

    case 'family':
      return (
        <g>
          {/* Ba vòng người kết nối */}
          <path d="M62 104 C62 88 94 88 94 104" stroke="#2B5CFF" strokeWidth="4" strokeLinecap="round" />
          <circle cx="78" cy="64" r="14" fill="#2B5CFF" />
          <path d="M126 104 C126 88 158 88 158 104" stroke={accent} strokeWidth="4" strokeLinecap="round" />
          <circle cx="142" cy="64" r="14" fill={accent} />
          <circle cx="110" cy="52" r="17" fill="var(--surface)" stroke="var(--ink)" strokeOpacity="0.32" strokeWidth="2.5" />
          <path d="M84 114 C84 90 136 90 136 114" fill="#2B5CFF" fillOpacity="0.3" stroke="var(--ink)" strokeOpacity="0.35" strokeWidth="2.5" strokeLinecap="round" />
          {/* Đường nối gia đình */}
          <path d="M92 64 H100 M120 64 H128" stroke={accent} strokeWidth="2" strokeDasharray="3 3" />
        </g>
      );

    case 'food':
      return (
        <g>
          {/* Đĩa và bát */}
          <circle cx="110" cy="82" r="44" fill="var(--surface)" stroke={accent} strokeWidth="2.5" />
          <circle cx="110" cy="82" r="28" fill="#2B5CFF" fillOpacity="0.22" stroke="#2B5CFF" strokeWidth="2" />
          {/* Hơi ấm */}
          <path d="M98 32 C94 24 102 20 98 14" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
          <path d="M112 28 C108 20 116 16 112 10" stroke="#2B5CFF" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M126 32 C122 24 130 20 126 14" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
          {/* Dụng cụ ăn */}
          <path d="M46 46 V114 M40 46 V66 C40 70 52 70 52 66 V46" stroke="var(--ink)" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M174 46 V114 M174 46 C182 52 182 72 174 78" stroke="var(--ink)" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="102" cy="78" r="6" fill={accent} />
          <circle cx="118" cy="86" r="5" fill="#2B5CFF" />
        </g>
      );

    case 'home':
      return (
        <g>
          {/* Mái nhà và khung nhà */}
          <path d="M52 76 L110 30 L168 76" stroke={accent} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="66" y="72" width="88" height="52" rx="10" fill="var(--surface)" stroke="#2B5CFF" strokeWidth="2.5" />
          <rect x="98" y="92" width="24" height="32" rx="6" fill="#2B5CFF" />
          <rect x="76" y="84" width="14" height="14" rx="4" fill={accent} fillOpacity="0.85" />
          <rect x="130" y="84" width="14" height="14" rx="4" fill={accent} fillOpacity="0.85" />
          <circle cx="116" cy="108" r="2" fill="white" />
        </g>
      );

    case 'travel':
      return (
        <g>
          {/* Tuyến đường cong và điểm ghim */}
          <path d="M36 116 C64 116 68 56 110 68 C148 80 156 42 184 42" stroke="#2B5CFF" strokeWidth="3.5" strokeDasharray="6 6" strokeLinecap="round" />
          <circle cx="36" cy="116" r="7" fill={accent} />
          <circle cx="184" cy="42" r="7" fill="#2B5CFF" />
          {/* Ghim địa điểm giữa */}
          <path d="M110 34 C96 34 86 44 86 58 C86 76 110 98 110 98 C110 98 134 76 134 58 C134 44 124 34 110 34 Z" fill="var(--surface)" stroke={accent} strokeWidth="3" />
          <circle cx="110" cy="57" r="9" fill="#2B5CFF" />
        </g>
      );

    case 'nature':
      return (
        <g>
          {/* Mặt trời & núi/lá */}
          <circle cx="148" cy="44" r="16" fill={accent} fillOpacity="0.88" />
          <path d="M36 118 L86 54 L126 118 Z" fill="#2B5CFF" fillOpacity="0.35" stroke="#2B5CFF" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M96 118 L138 66 L184 118 Z" fill="var(--surface)" stroke={accent} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M30 118 H190" stroke="var(--ink)" strokeOpacity="0.22" strokeWidth="2" strokeLinecap="round" />
        </g>
      );

    case 'verbs':
      return (
        <g>
          {/* Tia năng lượng hành động + 3 nhịp chuyển động */}
          <rect x="44" y="42" width="132" height="68" rx="20" fill="var(--surface)" stroke="#2B5CFF" strokeWidth="2.5" />
          <path d="M114 48 L92 80 H110 L104 104 L130 72 H112 L114 48 Z" fill={accent} />
          <path d="M58 64 H78 M58 78 H72 M144 74 H164 M148 88 H164" stroke="#2B5CFF" strokeWidth="3" strokeLinecap="round" />
        </g>
      );

    case 'work':
      return (
        <g>
          {/* Biểu đồ cột tăng trưởng & cặp công việc */}
          <rect x="46" y="44" width="128" height="78" rx="16" fill="var(--surface)" stroke="#2B5CFF" strokeWidth="2.5" />
          <rect x="68" y="88" width="16" height="20" rx="5" fill="#2B5CFF" fillOpacity="0.5" />
          <rect x="94" y="74" width="16" height="34" rx="5" fill="#2B5CFF" />
          <rect x="120" y="60" width="16" height="48" rx="5" fill={accent} />
          <path d="M68 78 L98 62 L128 50 L152 40" stroke="var(--ink)" strokeOpacity="0.55" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="152" cy="40" r="4" fill={accent} />
        </g>
      );

    case 'society':
      return (
        <g>
          {/* Địa cầu kết nối */}
          <circle cx="110" cy="75" r="42" fill="var(--surface)" stroke="#2B5CFF" strokeWidth="2.5" />
          <ellipse cx="110" cy="75" rx="20" ry="42" stroke={accent} strokeWidth="2" />
          <path d="M68 75 H152 M74 55 H146 M74 95 H146" stroke="#2B5CFF" strokeOpacity="0.65" strokeWidth="2" />
          <circle cx="152" cy="44" r="6" fill={accent} />
          <circle cx="64" cy="102" r="5" fill="#2B5CFF" />
        </g>
      );

    case 'tech':
      return (
        <g>
          {/* Vi mạch & nút kết nối AI */}
          <rect x="78" y="44" width="64" height="64" rx="14" fill="var(--surface)" stroke={accent} strokeWidth="2.5" />
          <rect x="94" y="60" width="32" height="32" rx="8" fill="#2B5CFF" />
          <path d="M94 30 V44 M110 30 V44 M126 30 V44 M94 108 V122 M110 108 V122 M126 108 V122" stroke="#2B5CFF" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M60 60 H78 M60 76 H78 M60 92 H78 M142 60 H160 M142 76 H160 M142 92 H160" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
        </g>
      );

    case 'policy':
      return (
        <g>
          {/* Cột kiến trúc học thuật / pháp quyền */}
          <path d="M54 54 L110 30 L166 54 Z" fill="#2B5CFF" fillOpacity="0.35" stroke="#2B5CFF" strokeWidth="2.5" strokeLinejoin="round" />
          <rect x="56" y="108" width="108" height="12" rx="6" fill={accent} />
          <rect x="68" y="62" width="14" height="42" rx="4" fill="var(--surface)" stroke="var(--ink)" strokeOpacity="0.3" strokeWidth="2" />
          <rect x="103" y="62" width="14" height="42" rx="4" fill="var(--surface)" stroke="var(--ink)" strokeOpacity="0.3" strokeWidth="2" />
          <rect x="138" y="62" width="14" height="42" rx="4" fill="var(--surface)" stroke="var(--ink)" strokeOpacity="0.3" strokeWidth="2" />
        </g>
      );

    case 'science':
      return (
        <g>
          {/* Quỹ đạo nguyên tử / tương lai */}
          <ellipse cx="110" cy="75" rx="52" ry="20" transform="rotate(-24 110 75)" stroke="#2B5CFF" strokeWidth="2.5" />
          <ellipse cx="110" cy="75" rx="52" ry="20" transform="rotate(24 110 75)" stroke={accent} strokeWidth="2.5" />
          <circle cx="110" cy="75" r="12" fill="#2B5CFF" />
          <circle cx="154" cy="54" r="5" fill={accent} />
          <circle cx="68" cy="96" r="5" fill="var(--ink)" fillOpacity="0.55" />
        </g>
      );

    case 'custom':
      return (
        <g>
          {/* Thư mục bộ từ cá nhân */}
          <path d="M52 50 C52 44 56 40 62 40 H94 L106 52 H158 C164 52 168 56 168 62 V108 C168 114 164 118 158 118 H62 C56 118 52 114 52 108 V50 Z" fill="var(--surface)" stroke={accent} strokeWidth="2.5" />
          <rect x="70" y="72" width="44" height="6" rx="3" fill="#2B5CFF" />
          <rect x="70" y="86" width="64" height="6" rx="3" fill={accent} fillOpacity="0.7" />
        </g>
      );

    case 'academic':
    default:
      return (
        <g>
          {/* Sách mở học thuật */}
          <path d="M52 46 C72 40 94 44 110 54 C126 44 148 40 168 46 V108 C148 102 126 106 110 116 C94 106 72 102 52 108 V46 Z" fill="var(--surface)" stroke="#2B5CFF" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M110 54 V116" stroke={accent} strokeWidth="2.5" />
          <rect x="66" y="64" width="28" height="5" rx="2.5" fill={accent} />
          <rect x="66" y="76" width="22" height="5" rx="2.5" fill="#2B5CFF" fillOpacity="0.6" />
          <rect x="124" y="64" width="28" height="5" rx="2.5" fill="#2B5CFF" />
          <rect x="124" y="76" width="22" height="5" rx="2.5" fill={accent} fillOpacity="0.7" />
        </g>
      );
  }
}
