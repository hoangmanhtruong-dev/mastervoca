export type TowerBiomeId = 'stone' | 'frost' | 'magma' | 'sky' | 'cosmic';

export type TowerAmbientKind = 'sparks' | 'snow' | 'embers' | 'clouds' | 'starlight';

export type TowerMeteorStyle = 'slime' | 'icicle' | 'magma' | 'storm' | 'comet';

export interface TowerBiomeTheme {
  id: TowerBiomeId;
  minWave: number;
  maxWave: number | null;
  floorRangeLabel: string;
  emoji: string;
  name: string;
  subtitle: string;
  accent: string;
  accentHi: string;
  glow: string;
  pillBg: string;
  skyBands: readonly [string, string, string, string];
  starBright: string;
  starDim: string;
  celestialColor: string;
  celestialCutout?: string;
  mountainColor: string;
  mountainHighlight: string;
  towerShaft: string;
  towerShaftHi: string;
  towerTrim: string;
  towerRoof: readonly [string, string, string];
  wallBody: string;
  wallBrick: string;
  wallParapet: string;
  wallParapetHi: string;
  battlement: string;
  battlementHi: string;
  torchPrimary: string;
  torchCore: string;
  meteorStyle: TowerMeteorStyle;
  meteorTail: string;
  meteorTailCore: string;
  meteorOuter: string;
  meteorInner: string;
  meteorEye: string;
  ambientKind: TowerAmbientKind;
  ambientColors: readonly [string, string, string];
  explosionColors: readonly string[];
}

export const TOWER_BIOMES: Record<TowerBiomeId, TowerBiomeTheme> = {
  stone: {
    id: 'stone',
    minWave: 1,
    maxWave: 5,
    floorRangeLabel: 'Tầng 1–5',
    emoji: '🏰',
    name: 'Pháo Đài Đá Cổ',
    subtitle: 'Bầu trời chạng vạng, tường đá cổ và thiên thạch slime lửa',
    accent: '#f59e0b',
    accentHi: '#ffd46b',
    glow: 'rgba(245, 158, 11, 0.36)',
    pillBg: 'rgba(38, 22, 12, 0.9)',
    skyBands: ['#090e21', '#111834', '#1a2142', '#241e35'],
    starBright: '#fff6d6',
    starDim: '#94a3b8',
    celestialColor: '#fde68a',
    celestialCutout: '#090e21',
    mountainColor: '#141930',
    mountainHighlight: '#242b4a',
    towerShaft: '#3b4256',
    towerShaftHi: '#4e5872',
    towerTrim: '#5c3a24',
    towerRoof: ['#7c2d12', '#9a3412', '#b45309'],
    wallBody: '#374151',
    wallBrick: '#4b5563',
    wallParapet: '#5c3a24',
    wallParapetHi: '#7c4f31',
    battlement: '#4b5563',
    battlementHi: '#64748b',
    torchPrimary: '#f97316',
    torchCore: '#fde047',
    meteorStyle: 'slime',
    meteorTail: '#f97316',
    meteorTailCore: '#fde047',
    meteorOuter: '#4c1d95',
    meteorInner: '#a855f7',
    meteorEye: '#fffbeb',
    ambientKind: 'sparks',
    ambientColors: ['#ffd46b', '#f59e0b', '#fb923c'],
    explosionColors: ['#ffd46b', '#f59e0b', '#38bdf8', '#fff3de', '#fb7185'],
  },
  frost: {
    id: 'frost',
    minWave: 6,
    maxWave: 10,
    floorRangeLabel: 'Tầng 6–10',
    emoji: '❄️',
    name: 'Tháp Băng Giá',
    subtitle: 'Cực quang Bắc Cực, tháp pha lê băng và mưa băng giá',
    accent: '#38bdf8',
    accentHi: '#bae6fd',
    glow: 'rgba(56, 189, 248, 0.4)',
    pillBg: 'rgba(8, 31, 56, 0.9)',
    skyBands: ['#061326', '#0a2240', '#12365c', '#1a496b'],
    starBright: '#e0f2fe',
    starDim: '#7dd3fc',
    celestialColor: '#e0f2fe',
    mountainColor: '#0f2944',
    mountainHighlight: '#38bdf8',
    towerShaft: '#2b557c',
    towerShaftHi: '#7dd3fc',
    towerTrim: '#1e3a5f',
    towerRoof: ['#0369a1', '#0ea5e9', '#bae6fd'],
    wallBody: '#1e3a5f',
    wallBrick: '#2c5282',
    wallParapet: '#0c4a6e',
    wallParapetHi: '#38bdf8',
    battlement: '#2b557c',
    battlementHi: '#bae6fd',
    torchPrimary: '#38bdf8',
    torchCore: '#e0f2fe',
    meteorStyle: 'icicle',
    meteorTail: '#0ea5e9',
    meteorTailCore: '#e0f2fe',
    meteorOuter: '#0369a1',
    meteorInner: '#67e8f9',
    meteorEye: '#ffffff',
    ambientKind: 'snow',
    ambientColors: ['#ffffff', '#e0f2fe', '#bae6fd'],
    explosionColors: ['#bae6fd', '#38bdf8', '#67e8f9', '#ffffff', '#818cf8'],
  },
  magma: {
    id: 'magma',
    minWave: 11,
    maxWave: 15,
    floorRangeLabel: 'Tầng 11–15',
    emoji: '🌋',
    name: 'Lò Rèn Dung Nham',
    subtitle: 'Bầu trời núi lửa, đá bazan nứt dung nham và bom magma',
    accent: '#f97316',
    accentHi: '#fdba74',
    glow: 'rgba(249, 115, 22, 0.44)',
    pillBg: 'rgba(48, 15, 10, 0.92)',
    skyBands: ['#18070a', '#2b0b10', '#451214', '#631a14'],
    starBright: '#fed7aa',
    starDim: '#fb923c',
    celestialColor: '#fb7185',
    mountainColor: '#260c0e',
    mountainHighlight: '#ea580c',
    towerShaft: '#292524',
    towerShaftHi: '#44403c',
    towerTrim: '#7c2d12',
    towerRoof: ['#991b1b', '#dc2626', '#f97316'],
    wallBody: '#1c1917',
    wallBrick: '#292524',
    wallParapet: '#7c2d12',
    wallParapetHi: '#ea580c',
    battlement: '#292524',
    battlementHi: '#f97316',
    torchPrimary: '#ef4444',
    torchCore: '#fef08a',
    meteorStyle: 'magma',
    meteorTail: '#dc2626',
    meteorTailCore: '#fde047',
    meteorOuter: '#7f1d1d',
    meteorInner: '#f97316',
    meteorEye: '#fef08a',
    ambientKind: 'embers',
    ambientColors: ['#f97316', '#ef4444', '#fde047'],
    explosionColors: ['#fde047', '#f97316', '#ef4444', '#fff7ed', '#fb923c'],
  },
  sky: {
    id: 'sky',
    minWave: 16,
    maxWave: 20,
    floorRangeLabel: 'Tầng 16–20',
    emoji: '☁️',
    name: 'Pháo Đài Mây',
    subtitle: 'Bình minh vàng óng, cẩm thạch ngà viền vàng và mây bão',
    accent: '#fbbf24',
    accentHi: '#fef08a',
    glow: 'rgba(251, 191, 36, 0.4)',
    pillBg: 'rgba(38, 30, 62, 0.9)',
    skyBands: ['#1e2a5a', '#354986', '#6b6ba8', '#c48a69'],
    starBright: '#fef9c3',
    starDim: '#fed7aa',
    celestialColor: '#fde047',
    mountainColor: '#565985',
    mountainHighlight: '#fed7aa',
    towerShaft: '#d6d3d1',
    towerShaftHi: '#f5f5f4',
    towerTrim: '#d97706',
    towerRoof: ['#b45309', '#d97706', '#fde047'],
    wallBody: '#a8a29e',
    wallBrick: '#d6d3d1',
    wallParapet: '#b45309',
    wallParapetHi: '#fbbf24',
    battlement: '#d6d3d1',
    battlementHi: '#fef9c3',
    torchPrimary: '#fbbf24',
    torchCore: '#fffbeb',
    meteorStyle: 'storm',
    meteorTail: '#6366f1',
    meteorTailCore: '#fde047',
    meteorOuter: '#334155',
    meteorInner: '#94a3b8',
    meteorEye: '#fde047',
    ambientKind: 'clouds',
    ambientColors: ['#fff7ed', '#fed7aa', '#fde68a'],
    explosionColors: ['#fef08a', '#fbbf24', '#93c5fd', '#ffffff', '#f59e0b'],
  },
  cosmic: {
    id: 'cosmic',
    minWave: 21,
    maxWave: null,
    floorRangeLabel: 'Tầng 21+',
    emoji: '🌌',
    name: 'Đỉnh Vũ Trụ',
    subtitle: 'Tinh vân huyền ảo, hắc thạch tinh tú và sao chổi hư không',
    accent: '#c084fc',
    accentHi: '#f0abfc',
    glow: 'rgba(192, 132, 252, 0.44)',
    pillBg: 'rgba(24, 10, 48, 0.92)',
    skyBands: ['#050414', '#12082e', '#240f4c', '#3b1566'],
    starBright: '#f5d0fe',
    starDim: '#818cf8',
    celestialColor: '#e879f9',
    mountainColor: '#1a0c38',
    mountainHighlight: '#a855f7',
    towerShaft: '#1e1b4b',
    towerShaftHi: '#312e81',
    towerTrim: '#7e22ce',
    towerRoof: ['#581c87', '#9333ea', '#e879f9'],
    wallBody: '#17143a',
    wallBrick: '#2e1065',
    wallParapet: '#581c87',
    wallParapetHi: '#a855f7',
    battlement: '#312e81',
    battlementHi: '#c084fc',
    torchPrimary: '#c084fc',
    torchCore: '#f5d0fe',
    meteorStyle: 'comet',
    meteorTail: '#a855f7',
    meteorTailCore: '#67e8f9',
    meteorOuter: '#3b0764',
    meteorInner: '#d946ef',
    meteorEye: '#67e8f9',
    ambientKind: 'starlight',
    ambientColors: ['#e879f9', '#38bdf8', '#fef08a'],
    explosionColors: ['#f0abfc', '#c084fc', '#38bdf8', '#ffffff', '#fde047'],
  },
};

export function getTowerBiomeForWave(wave: number): TowerBiomeTheme {
  const safeWave = Number.isFinite(wave) ? Math.max(1, Math.floor(wave)) : 1;
  if (safeWave <= 5) return TOWER_BIOMES.stone;
  if (safeWave <= 10) return TOWER_BIOMES.frost;
  if (safeWave <= 15) return TOWER_BIOMES.magma;
  if (safeWave <= 20) return TOWER_BIOMES.sky;
  return TOWER_BIOMES.cosmic;
}
