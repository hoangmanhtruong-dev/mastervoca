'use client';

import React, { useState } from 'react';

export type VocabSvgScene =
  | 'nature'
  | 'family'
  | 'food'
  | 'school'
  | 'transport'
  | 'animals'
  | 'sports'
  | 'health'
  | 'weather'
  | 'home'
  | 'travel'
  | 'tech'
  | 'feelings'
  | 'actions';

export const VOCAB_SVG_SCENES: readonly VocabSvgScene[] = [
  'nature',
  'family',
  'food',
  'school',
  'transport',
  'animals',
  'sports',
  'health',
  'weather',
  'home',
  'travel',
  'tech',
  'feelings',
  'actions',
] as const;

interface PaletteTokens {
  bgFrom: string;
  bgTo: string;
  accent: string;
  soft: string;
}

const PALETTE_TOKENS: Record<string, PaletteTokens> = {
  amber: { bgFrom: '#FEF3C7', bgTo: '#FDE68A', accent: '#D97706', soft: '#F59E0B' },
  rose: { bgFrom: '#FFE4E6', bgTo: '#FECDD3', accent: '#E11D48', soft: '#FB7185' },
  orange: { bgFrom: '#FFEDD5', bgTo: '#FED7AA', accent: '#EA580C', soft: '#FB923C' },
  indigo: { bgFrom: '#E0E7FF', bgTo: '#C7D2FE', accent: '#4338CA', soft: '#6366F1' },
  emerald: { bgFrom: '#D1FAE5', bgTo: '#A7F3D0', accent: '#059669', soft: '#10B981' },
  violet: { bgFrom: '#EDE9FE', bgTo: '#DDD6FE', accent: '#7C3AED', soft: '#8B5CF6' },
  teal: { bgFrom: '#CCFBF1', bgTo: '#99F6E4', accent: '#0D9488', soft: '#14B8A6' },
  sky: { bgFrom: '#E0F2FE', bgTo: '#BAE6FD', accent: '#0284C7', soft: '#38BDF8' },
  blue: { bgFrom: '#DBEAFE', bgTo: '#BFDBFE', accent: '#2563EB', soft: '#3B82F6' },
};

const TOPIC_TO_SCENE: Record<string, VocabSvgScene> = {
  // SGK Lớp 1–2 & Cambridge Starters
  'sgk1-classroom-commands': 'school',
  'sgk1-toys-games': 'sports',
  'sgk1-zoo-farm': 'animals',
  'sgk2-playground-park': 'sports',
  'sgk2-birthday-party': 'family',
  'sgk2-days-calendar': 'school',
  'starters-body-actions': 'health',
  'starters-home-furniture': 'home',
  'starters-food-snacks': 'food',
  'starters-phonics-cvc': 'school',
  // SGK Lớp 3–5 & Cambridge Movers/Flyers
  'sgk3-school-subjects': 'school',
  'sgk3-daily-routines': 'actions',
  'sgk4-seasons-festivals': 'weather',
  'sgk4-hobbies-outdoor': 'sports',
  'sgk4-hometown-countryside': 'nature',
  'sgk5-health-safety': 'health',
  'sgk5-future-jobs': 'school',
  'sgk5-folktales-stories': 'feelings',
  'sgk5-travel-directions': 'travel',
  'sgk5-environment-earth': 'nature',
  'movers-weather-nature': 'weather',
  'movers-sports-equipment': 'sports',
  'movers-town-places': 'travel',
  'flyers-space-planets': 'tech',
  'flyers-materials-shapes': 'tech',
  'flyers-camping-adventure': 'nature',
  'flyers-cooking-kitchen': 'food',
  'flyers-art-music-stage': 'sports',
  // Thiên nhiên
  'band-35-nature': 'nature',
  'band-35-geography': 'nature',
  'band-0-colors': 'nature',
  'band-0-shapes': 'nature',
  // Gia đình & Xã hội
  'band-0-family-basic': 'family',
  'band-0-family': 'family',
  'band-0-greetings': 'family',
  'band-35-society': 'family',
  'band-35-relationships': 'family',
  'band-35-cultures': 'family',
  // Ẩm thực
  'band-0-fruits': 'food',
  'band-0-basic-food': 'food',
  'band-0-food': 'food',
  'band-35-culinary': 'food',
  // Trường học & Nghề nghiệp
  'band-0-school-things': 'school',
  'band-0-school': 'school',
  'band-0-numbers': 'school',
  'band-0-quantity': 'school',
  'band-0-time': 'school',
  'band-35-education': 'school',
  'band-35-work': 'school',
  'band-35-workplace': 'school',
  'band-35-business': 'school',
  'band-35-banking': 'school',
  'band-35-law-basic': 'school',
  // Giao thông
  'band-0-transport': 'transport',
  'band-35-transport-adv': 'transport',
  // Động vật
  'band-0-pets': 'animals',
  'band-0-wild': 'animals',
  // Thể thao & Giải trí
  'band-35-sports': 'sports',
  'band-35-hobbies': 'sports',
  'band-35-arts': 'sports',
  'band-35-entertainment': 'sports',
  // Sức khỏe
  'band-0-body': 'health',
  'band-0-health': 'health',
  'band-35-health': 'health',
  'band-35-health-lifestyle': 'health',
  'band-35-emergency': 'health',
  // Thời tiết
  'band-0-weather': 'weather',
  'band-35-weather-climate': 'weather',
  // Nhà cửa & Mua sắm
  'band-0-home': 'home',
  'band-0-daily': 'home',
  'band-0-basic-clothes': 'home',
  'band-0-clothes': 'home',
  'band-0-jobs': 'home',
  'band-35-housing': 'home',
  'band-35-shopping': 'home',
  'band-35-fashion': 'home',
  // Du lịch & Địa điểm
  'band-0-basic-places': 'travel',
  'band-0-places': 'travel',
  'band-0-adverbs-place': 'travel',
  'band-0-prepositions': 'travel',
  'band-35-travel': 'travel',
  // Công nghệ & Phát minh
  'band-35-tech': 'tech',
  'band-35-media': 'tech',
  'band-35-inventions': 'tech',
  // Cảm xúc & Tâm lý
  'band-0-feelings': 'feelings',
  'band-0-adj-describe': 'feelings',
  'band-0-adj-opposites': 'feelings',
  'band-35-opinion': 'feelings',
  'band-35-psychology': 'feelings',
  'band-35-verbs-mind': 'feelings',
  // Hành động
  'band-0-actions': 'actions',
  'band-0-verbs-daily': 'actions',
  'band-0-verbs-move': 'actions',
  'band-0-verbs-school': 'actions',
  'band-0-verbs-social': 'actions',
  'band-0-verbs-hands': 'actions',
  'band-0-verbs-state': 'actions',
  'band-0-adverbs-frequency': 'actions',
  'band-35-verbs-communication': 'actions',
  'band-35-verbs-change': 'actions',
  'band-35-verbs-practical': 'actions',
  'band-35-adverbs': 'actions',
};

/**
 * Suy luận 1 trong 14 bối cảnh SVG Vector nhẹ từ topicId hoặc từ khóa chủ đề.
 */
export function resolveSvgScene(topicId?: string, topicName?: string): VocabSvgScene {
  if (topicId && TOPIC_TO_SCENE[topicId]) {
    return TOPIC_TO_SCENE[topicId];
  }
  const haystack = `${topicId ?? ''} ${topicName ?? ''}`.toLowerCase();
  if (/nature|geo|tree|plant|forest|thiên nhiên|địa lý/.test(haystack)) return 'nature';
  if (/family|society|relation|culture|greet|gia đình|xã hội|văn hóa/.test(haystack)) return 'family';
  if (/food|fruit|culinary|cook|eat|ẩm thực|đồ ăn/.test(haystack)) return 'food';
  if (/school|educat|work|business|bank|law|trường|giáo dục|công sở/.test(haystack)) return 'school';
  if (/transport|traffic|road|vehicle|giao thông/.test(haystack)) return 'transport';
  if (/pet|wild|animal|động vật|thú/.test(haystack)) return 'animals';
  if (/sport|hobby|hobbies|art|entertain|thể thao|nghệ thuật/.test(haystack)) return 'sports';
  if (/health|body|emergen|medical|sức khỏe|cơ thể|khẩn cấp/.test(haystack)) return 'health';
  if (/weather|climate|rain|storm|thời tiết|khí hậu/.test(haystack)) return 'weather';
  if (/home|hous|cloth|shop|fashion|daily|nhà|mua sắm|thời trang/.test(haystack)) return 'home';
  if (/travel|place|trip|tour|du lịch|địa điểm/.test(haystack)) return 'travel';
  if (/tech|media|invent|cyber|công nghệ|phát minh|truyền thông/.test(haystack)) return 'tech';
  if (/feel|psych|opinion|mind|emotion|cảm xúc|tâm lý|quan điểm/.test(haystack)) return 'feelings';
  return 'actions';
}

function renderSceneBackdrop(scene: VocabSvgScene, tokens: PaletteTokens): React.ReactNode {
  switch (scene) {
    case 'nature':
      return (
        <>
          <circle cx="80" cy="22" r="10" fill={tokens.soft} opacity="0.5" />
          <path d="M0 82 Q28 54 58 76 T100 72 L100 100 L0 100 Z" fill={tokens.soft} opacity="0.35" />
          <path d="M0 90 Q42 66 100 86 L100 100 L0 100 Z" fill={tokens.accent} opacity="0.28" />
          <circle cx="20" cy="60" r="10" fill={tokens.accent} opacity="0.25" />
          <rect x="18.5" y="68" width="3" height="12" rx="1.5" fill={tokens.accent} opacity="0.3" />
        </>
      );
    case 'family':
      return (
        <>
          <path d="M12 52 L50 22 L88 52" fill="none" stroke={tokens.accent} strokeWidth="4" strokeLinecap="round" opacity="0.24" />
          <circle cx="22" cy="26" r="6" fill={tokens.soft} opacity="0.35" />
          <circle cx="78" cy="26" r="6" fill={tokens.soft} opacity="0.35" />
          <path d="M0 84 Q50 68 100 84 L100 100 L0 100 Z" fill={tokens.soft} opacity="0.28" />
        </>
      );
    case 'food':
      return (
        <>
          <circle cx="50" cy="54" r="34" fill="none" stroke={tokens.accent} strokeWidth="2.5" strokeDasharray="5 5" opacity="0.25" />
          <path d="M32 16 Q36 22 32 28" fill="none" stroke={tokens.soft} strokeWidth="3" strokeLinecap="round" opacity="0.45" />
          <path d="M68 16 Q72 22 68 28" fill="none" stroke={tokens.soft} strokeWidth="3" strokeLinecap="round" opacity="0.45" />
          <rect x="0" y="82" width="100" height="18" fill={tokens.accent} opacity="0.2" />
        </>
      );
    case 'school':
      return (
        <>
          <rect x="10" y="14" width="80" height="72" rx="12" fill="none" stroke={tokens.accent} strokeWidth="2.5" opacity="0.2" />
          <line x1="18" y1="30" x2="82" y2="30" stroke={tokens.soft} strokeWidth="2" opacity="0.3" />
          <line x1="18" y1="74" x2="82" y2="74" stroke={tokens.soft} strokeWidth="2" opacity="0.3" />
          <polygon points="82,16 84,21 89,21 85,24 86,29 82,26 78,29 79,24 75,21 80,21" fill={tokens.accent} opacity="0.35" />
        </>
      );
    case 'transport':
      return (
        <>
          <circle cx="24" cy="22" r="7" fill={tokens.soft} opacity="0.3" />
          <circle cx="33" cy="22" r="5" fill={tokens.soft} opacity="0.3" />
          <path d="M0 72 L100 72 L100 100 L0 100 Z" fill={tokens.accent} opacity="0.22" />
          <line x1="10" y1="86" x2="26" y2="86" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
          <line x1="42" y1="86" x2="58" y2="86" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
          <line x1="74" y1="86" x2="90" y2="86" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
        </>
      );
    case 'animals':
      return (
        <>
          <circle cx="20" cy="24" r="4" fill={tokens.accent} opacity="0.25" />
          <circle cx="29" cy="20" r="3" fill={tokens.accent} opacity="0.25" />
          <circle cx="80" cy="26" r="4" fill={tokens.accent} opacity="0.25" />
          <circle cx="72" cy="21" r="3" fill={tokens.accent} opacity="0.25" />
          <path d="M0 78 Q30 62 60 76 T100 74 L100 100 L0 100 Z" fill={tokens.soft} opacity="0.35" />
        </>
      );
    case 'sports':
      return (
        <>
          <path d="M6 86 Q50 56 94 86" fill="none" stroke={tokens.accent} strokeWidth="4" opacity="0.25" />
          <path d="M12 94 Q50 68 88 94" fill="none" stroke={tokens.soft} strokeWidth="3" opacity="0.35" />
          <line x1="16" y1="22" x2="26" y2="32" stroke={tokens.accent} strokeWidth="3" strokeLinecap="round" opacity="0.28" />
          <line x1="84" y1="22" x2="74" y2="32" stroke={tokens.accent} strokeWidth="3" strokeLinecap="round" opacity="0.28" />
        </>
      );
    case 'health':
      return (
        <>
          <path
            d="M6 76 L26 76 L34 62 L44 86 L54 66 L62 76 L94 76"
            fill="none"
            stroke={tokens.accent}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.32"
          />
          <rect x="76" y="14" width="10" height="4" rx="2" fill={tokens.accent} opacity="0.3" />
          <rect x="79" y="11" width="4" height="10" rx="2" fill={tokens.accent} opacity="0.3" />
        </>
      );
    case 'weather':
      return (
        <>
          <circle cx="78" cy="22" r="11" fill={tokens.soft} opacity="0.45" />
          <circle cx="24" cy="28" r="8" fill="#FFFFFF" opacity="0.65" />
          <circle cx="34" cy="28" r="6" fill="#FFFFFF" opacity="0.65" />
          <line x1="22" y1="76" x2="18" y2="86" stroke={tokens.accent} strokeWidth="3" strokeLinecap="round" opacity="0.35" />
          <line x1="50" y1="80" x2="46" y2="90" stroke={tokens.accent} strokeWidth="3" strokeLinecap="round" opacity="0.35" />
          <line x1="78" y1="76" x2="74" y2="86" stroke={tokens.accent} strokeWidth="3" strokeLinecap="round" opacity="0.35" />
        </>
      );
    case 'home':
      return (
        <>
          <polygon points="10,44 50,14 90,44" fill={tokens.soft} opacity="0.25" />
          <rect x="18" y="44" width="64" height="46" rx="6" fill={tokens.accent} opacity="0.14" />
          <rect x="0" y="88" width="100" height="12" fill={tokens.accent} opacity="0.22" />
        </>
      );
    case 'travel':
      return (
        <>
          <circle cx="50" cy="52" r="36" fill="none" stroke={tokens.accent} strokeWidth="2" opacity="0.22" />
          <ellipse cx="50" cy="52" rx="18" ry="36" fill="none" stroke={tokens.accent} strokeWidth="1.8" opacity="0.2" />
          <path d="M12 30 Q50 8 88 26" fill="none" stroke={tokens.accent} strokeWidth="2.5" strokeDasharray="4 4" opacity="0.4" />
        </>
      );
    case 'tech':
      return (
        <>
          <path d="M10 24 L28 24 L36 16" fill="none" stroke={tokens.accent} strokeWidth="2.5" strokeLinecap="round" opacity="0.3" />
          <path d="M90 76 L72 76 L64 84" fill="none" stroke={tokens.accent} strokeWidth="2.5" strokeLinecap="round" opacity="0.3" />
          <circle cx="10" cy="24" r="3.5" fill={tokens.accent} opacity="0.4" />
          <circle cx="90" cy="76" r="3.5" fill={tokens.accent} opacity="0.4" />
          <rect x="14" y="14" width="72" height="72" rx="16" fill="none" stroke={tokens.soft} strokeWidth="1.8" strokeDasharray="6 4" opacity="0.3" />
        </>
      );
    case 'feelings':
      return (
        <>
          <path d="M12 76 A38 38 0 0 1 88 76" fill="none" stroke={tokens.soft} strokeWidth="6" strokeLinecap="round" opacity="0.32" />
          <path d="M22 76 A28 28 0 0 1 78 76" fill="none" stroke={tokens.accent} strokeWidth="4" strokeLinecap="round" opacity="0.22" />
          <circle cx="22" cy="24" r="4" fill={tokens.accent} opacity="0.32" />
          <circle cx="78" cy="24" r="4" fill={tokens.accent} opacity="0.32" />
        </>
      );
    case 'actions':
    default:
      return (
        <>
          <circle cx="50" cy="50" r="36" fill="none" stroke={tokens.soft} strokeWidth="3" strokeDasharray="10 6" opacity="0.35" />
          <path d="M14 78 L28 64 L36 72" fill="none" stroke={tokens.accent} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity="0.3" />
          <path d="M86 22 L72 36 L64 28" fill="none" stroke={tokens.accent} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity="0.3" />
        </>
      );
  }
}

export interface VocabSvgArtProps {
  /** Emoji trung tâm cho thẻ SVG vector */
  emoji: string;
  /** Đường dẫn ảnh minh họa thật (/kids/<slug>.png) nếu có */
  imageUrl?: string;
  /** Alt text khi hiển thị ảnh thật (mặc định rỗng để không lộ từ ở chế độ truy hồi) */
  alt?: string;
  /** Nhóm màu ngữ cảnh Dual Coding (amber, rose, sky, emerald, ...) */
  palette?: string;
  /** topicId để chọn đúng 1 trong 14 bối cảnh SVG vector */
  topicId?: string;
  /** Tên chủ đề dự phòng khi không có topicId chuẩn */
  topicName?: string;
  /** Kích thước thẻ: sm (56px), md (68px), lg (84px), xl (144px–176px) */
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** className bổ sung */
  className?: string;
  /** data-testid tùy chọn */
  testId?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg' | 'xl', { box: string; emoji: string }> = {
  sm: { box: 'h-14 w-14 rounded-[16px]', emoji: 'text-[26px]' },
  md: { box: 'h-16 w-16 rounded-[20px]', emoji: 'text-[30px]' },
  lg: { box: 'h-20 w-20 rounded-[22px]', emoji: 'text-[36px]' },
  xl: { box: 'h-36 w-36 sm:h-44 sm:w-44 rounded-[28px]', emoji: 'text-[64px] sm:text-[76px]' },
};

export const VocabSvgArt: React.FC<VocabSvgArtProps> = ({
  emoji,
  imageUrl,
  alt = '',
  palette = 'sky',
  topicId,
  topicName,
  size = 'md',
  className = '',
  testId,
}) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(imageUrl && failedUrl !== imageUrl);
  const scene = resolveSvgScene(topicId, topicName);
  const tokens = PALETTE_TOKENS[palette] ?? PALETTE_TOKENS.sky;
  const dims = SIZE_CLASSES[size];

  if (showImage && imageUrl) {
    return (
      <div
        data-testid={testId}
        data-art-mode="image"
        data-scene={scene}
        className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-surface ring-1 ring-line/60 ${dims.box} ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageUrl}
          alt={alt}
          onError={() => setFailedUrl(imageUrl)}
          className="h-full w-full object-contain p-1"
        />
        {emoji && <span className="sr-only">{emoji}</span>}
      </div>
    );
  }

  return (
    <div
      data-testid={testId}
      data-art-mode="svg"
      data-scene={scene}
      className={`relative flex shrink-0 items-center justify-center overflow-hidden shadow-xs ring-1 ring-black/10 ${dims.box} ${className}`}
      style={{
        background: `linear-gradient(135deg, ${tokens.bgFrom} 0%, ${tokens.bgTo} 100%)`,
      }}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        {renderSceneBackdrop(scene, tokens)}
      </svg>
      <span
        aria-hidden="true"
        className={`relative z-10 select-none leading-none drop-shadow-xs ${dims.emoji}`}
      >
        {emoji}
      </span>
    </div>
  );
};
