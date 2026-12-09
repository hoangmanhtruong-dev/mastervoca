export type LaneBiomeId = 'neon' | 'canyon' | 'glacier' | 'rainbow' | 'starlight';

export type LaneBiomeAmbientKind = 'neon-rain' | 'sand-dust' | 'snow' | 'prism' | 'starlight';

export interface LaneBiomeTheme {
  id: LaneBiomeId;
  minDistanceM: number;
  maxDistanceM: number | null;
  distanceRangeLabel: string;
  emoji: string;
  name: string;
  subtitle: string;
  // Sky & background palette
  skyBands: readonly [string, string, string, string];
  horizonGlow: string;
  celestialColor: string;
  silhouetteColor: string;
  silhouetteHighlight: string;
  // Road & stripe palette
  groundLeft: string;
  groundRight: string;
  roadBody: string;
  roadAlt: string;
  roadBorder: string;
  shoulderLight: string;
  shoulderDark: string;
  stripeColor: string;
  laneHighlight: string;
  // Accent, glow & FX palette
  accent: string;
  accentHi: string;
  glow: string;
  pillBg: string;
  bannerColors: readonly [string, string, string];
  particleColors: readonly [string, string, string];
  ambientKind: LaneBiomeAmbientKind;
}

export const CHECKPOINT_INTERVAL_M = 500;

export const LANE_BIOME_ORDER: readonly LaneBiomeId[] = [
  'neon',
  'canyon',
  'glacier',
  'rainbow',
  'starlight',
] as const;

export const LANE_BIOMES: Record<LaneBiomeId, LaneBiomeTheme> = {
  neon: {
    id: 'neon',
    minDistanceM: 0,
    maxDistanceM: 500,
    distanceRangeLabel: '0–500m',
    emoji: '🌆',
    name: 'Phố Đêm Neon',
    subtitle: 'Đường cao tốc ánh đèn cyberpunk và những tòa tháp rực rỡ',
    skyBands: ['#080b1f', '#12163a', '#1d1c52', '#2f1c5e'],
    horizonGlow: 'rgba(236, 72, 153, 0.42)',
    celestialColor: '#fde047',
    silhouetteColor: '#0e1029',
    silhouetteHighlight: '#38bdf8',
    groundLeft: '#120f2b',
    groundRight: '#1a1236',
    roadBody: '#1e2238',
    roadAlt: '#262b47',
    roadBorder: '#38bdf8',
    shoulderLight: '#f43f5e',
    shoulderDark: '#fde047',
    stripeColor: '#38bdf8',
    laneHighlight: 'rgba(56, 189, 248, 0.24)',
    accent: '#38bdf8',
    accentHi: '#f472b6',
    glow: 'rgba(56, 189, 248, 0.45)',
    pillBg: 'rgba(15, 18, 46, 0.92)',
    bannerColors: ['#38bdf8', '#f59e0b', '#f472b6'],
    particleColors: ['#38bdf8', '#f472b6', '#fde047'],
    ambientKind: 'neon-rain',
  },
  canyon: {
    id: 'canyon',
    minDistanceM: 500,
    maxDistanceM: 1000,
    distanceRangeLabel: '500–1.000m',
    emoji: '🏜️',
    name: 'Sa Mạc Cát Vàng',
    subtitle: 'Hẻm núi hoàng hôn rực nắng và bão cát tốc độ cao',
    skyBands: ['#3b1219', '#7c2d12', '#c2410c', '#f59e0b'],
    horizonGlow: 'rgba(251, 146, 60, 0.48)',
    celestialColor: '#fef08a',
    silhouetteColor: '#5c1f0e',
    silhouetteHighlight: '#fb923c',
    groundLeft: '#9a3412',
    groundRight: '#b45309',
    roadBody: '#3d281f',
    roadAlt: '#4f3327',
    roadBorder: '#fbbf24',
    shoulderLight: '#f97316',
    shoulderDark: '#fef3c7',
    stripeColor: '#fde047',
    laneHighlight: 'rgba(251, 191, 36, 0.25)',
    accent: '#f59e0b',
    accentHi: '#fde047',
    glow: 'rgba(245, 158, 11, 0.44)',
    pillBg: 'rgba(67, 20, 7, 0.92)',
    bannerColors: ['#f59e0b', '#fb7185', '#38bdf8'],
    particleColors: ['#fde047', '#fb923c', '#fed7aa'],
    ambientKind: 'sand-dust',
  },
  glacier: {
    id: 'glacier',
    minDistanceM: 1000,
    maxDistanceM: 1500,
    distanceRangeLabel: '1.000–1.500m',
    emoji: '❄️',
    name: 'Đèo Băng Tuyết',
    subtitle: 'Đỉnh đèo cực quang băng giá và mặt đường pha lê trơn mượt',
    skyBands: ['#041424', '#082a45', '#0e4668', '#1c6d8c'],
    horizonGlow: 'rgba(125, 211, 252, 0.45)',
    celestialColor: '#e0f2fe',
    silhouetteColor: '#0c2c47',
    silhouetteHighlight: '#7dd3fc',
    groundLeft: '#cbd5e1',
    groundRight: '#e2e8f0',
    roadBody: '#1e3a5f',
    roadAlt: '#264b78',
    roadBorder: '#bae6fd',
    shoulderLight: '#38bdf8',
    shoulderDark: '#f0f9ff',
    stripeColor: '#e0f2fe',
    laneHighlight: 'rgba(186, 230, 253, 0.28)',
    accent: '#38bdf8',
    accentHi: '#e0f2fe',
    glow: 'rgba(56, 189, 248, 0.46)',
    pillBg: 'rgba(8, 36, 62, 0.92)',
    bannerColors: ['#38bdf8', '#a78bfa', '#34d399'],
    particleColors: ['#e0f2fe', '#7dd3fc', '#bae6fd'],
    ambientKind: 'snow',
  },
  rainbow: {
    id: 'rainbow',
    minDistanceM: 1500,
    maxDistanceM: 2000,
    distanceRangeLabel: '1.500–2.000m',
    emoji: '🌈',
    name: 'Cầu Vượt Cầu Vồng',
    subtitle: 'Đại lộ lăng kính trên tầng mây với dải màu rực rỡ',
    skyBands: ['#1d1145', '#3b1d7a', '#6d28d9', '#ec4899'],
    horizonGlow: 'rgba(244, 114, 182, 0.5)',
    celestialColor: '#fef9c3',
    silhouetteColor: '#311b66',
    silhouetteHighlight: '#f9a8d4',
    groundLeft: '#4c1d95',
    groundRight: '#701a75',
    roadBody: '#2b1b54',
    roadAlt: '#3b2470',
    roadBorder: '#f472b6',
    shoulderLight: '#34d399',
    shoulderDark: '#fde047',
    stripeColor: '#fef08a',
    laneHighlight: 'rgba(244, 114, 182, 0.28)',
    accent: '#ec4899',
    accentHi: '#fde047',
    glow: 'rgba(236, 72, 153, 0.48)',
    pillBg: 'rgba(46, 16, 101, 0.92)',
    bannerColors: ['#fb7185', '#facc15', '#34d399'],
    particleColors: ['#f472b6', '#fde047', '#34d399'],
    ambientKind: 'prism',
  },
  starlight: {
    id: 'starlight',
    minDistanceM: 2000,
    maxDistanceM: null,
    distanceRangeLabel: '2.000m+',
    emoji: '🌌',
    name: 'Đường Đua Vũ Trụ',
    subtitle: 'Siêu cao tốc giữa ngân hà, tinh vân tím và mưa sao băng',
    skyBands: ['#030412', '#0b0d2b', '#19144a', '#2e165e'],
    horizonGlow: 'rgba(167, 139, 250, 0.52)',
    celestialColor: '#c4b5fd',
    silhouetteColor: '#090920',
    silhouetteHighlight: '#a78bfa',
    groundLeft: '#09061a',
    groundRight: '#120a2e',
    roadBody: '#151233',
    roadAlt: '#201b4a',
    roadBorder: '#a78bfa',
    shoulderLight: '#c084fc',
    shoulderDark: '#38bdf8',
    stripeColor: '#c4b5fd',
    laneHighlight: 'rgba(167, 139, 250, 0.3)',
    accent: '#a78bfa',
    accentHi: '#fde047',
    glow: 'rgba(167, 139, 250, 0.5)',
    pillBg: 'rgba(14, 10, 42, 0.94)',
    bannerColors: ['#a78bfa', '#38bdf8', '#fde047'],
    particleColors: ['#c4b5fd', '#38bdf8', '#fde047'],
    ambientKind: 'starlight',
  },
};

/**
 * Lấy theme đường đua theo quãng đường hiện tại (m).
 * 0–500m: neon | 500–1000m: canyon | 1000–1500m: glacier | 1500–2000m: rainbow | 2000m+: starlight
 */
export function getLaneBiome(distanceM: number): LaneBiomeTheme {
  const safeDistance = Number.isFinite(distanceM) ? Math.max(0, distanceM) : 0;
  if (safeDistance < 500) return LANE_BIOMES.neon;
  if (safeDistance < 1000) return LANE_BIOMES.canyon;
  if (safeDistance < 1500) return LANE_BIOMES.glacier;
  if (safeDistance < 2000) return LANE_BIOMES.rainbow;
  return LANE_BIOMES.starlight;
}

/**
 * Mốc Checkpoint tiếp theo (bội số của 500m, luôn lớn hơn distanceM hiện tại).
 */
export function getNextCheckpointM(distanceM: number): number {
  const safeDistance = Number.isFinite(distanceM) ? Math.max(0, distanceM) : 0;
  return (Math.floor(safeDistance / CHECKPOINT_INTERVAL_M) + 1) * CHECKPOINT_INTERVAL_M;
}
