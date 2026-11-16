import type { LevelBand } from '@/types/vocab';

/** Cấu hình môi trường (biome) của từng vùng trên bản đồ 3D: bảng màu, cây cối, hiệu ứng khí quyển. Không chứa logic dựng hình. */

export type BiomeId =
  | 'village' | 'meadow' | 'town' | 'bay'
  | 'jade' | 'glowForest' | 'highland' | 'starValley' | 'volcano' | 'swamp'
  | 'fogCity' | 'library' | 'desert' | 'port' | 'snow' | 'echo'
  | 'crystal' | 'ruins' | 'cloud' | 'abyss' | 'summit' | 'timeTemple';

export type FloraKind = 'pine' | 'oak' | 'bush' | 'flower' | 'palm' | 'coral' | 'crystal' | 'rock' | 'mushroom' | 'cactus' | 'iceSpike' | 'lantern' | 'anchor' | 'fence' | 'reed';

export interface BiomePalette {
  /** Mặt trên của đảo (cỏ/cát/tuyết...) */
  top: string;
  /** Viền vát sáng của mặt trên */
  topEdge: string;
  /** Vách đá phía dưới (sáng/ tối) */
  cliff: string;
  cliffDark: string;
  /** Mặt nước gần và xa */
  water: string;
  waterDeep: string;
  /** Bầu trời: màu đỉnh và màu chân trời (gradient nền) */
  skyTop: string;
  skyBottom: string;
  /** Sương mù/khí quyển và ánh sáng chính */
  fog: string;
  light: string;
  /** Màu nhấn: cầu phát sáng, hào quang, hạt năng lượng */
  accent: string;
  /** Màu mái nhà/ điểm nhấn kiến trúc */
  roof: string;
}

export interface BiomeFx {
  /** Thác nước nhỏ chảy qua mép đảo */
  waterfall: boolean;
  /** Mạch dung nham phát sáng trên vách đá */
  lava: boolean;
  /** Sương mù dày thấp quanh chân đảo */
  mist: boolean;
  /** Mây low-poly trôi ngang */
  clouds: boolean;
  /** Đom đóm / hạt phát sáng */
  fireflies: boolean;
  /** Tuyết rơi */
  snow: boolean;
  /** Sóng vỗ quanh chân đảo */
  surf: boolean;
}

export interface Biome {
  id: BiomeId;
  palette: BiomePalette;
  /** Các loại cây/vật trang trí rải trên đảo, theo thứ tự ưu tiên */
  flora: FloraKind[];
  fx: BiomeFx;
}

const fx = (o: Partial<BiomeFx> = {}): BiomeFx => ({ waterfall: false, lava: false, mist: false, clouds: true, fireflies: false, snow: false, surf: false, ...o });

export const BIOMES: Record<BiomeId, Biome> = {
  village: { id: 'village', flora: ['oak', 'flower', 'bush', 'rock', 'fence'], fx: fx({ waterfall: true, fireflies: true }), palette: { top: '#3FBF6B', topEdge: '#8DEBA8', cliff: '#8A7F78', cliffDark: '#5A524D', water: '#3FA9D9', waterDeep: '#0F3F6B', skyTop: '#102A5C', skyBottom: '#F29B6B', fog: '#7FB6D8', light: '#FFE2B0', accent: '#FFD60A', roof: '#C8452F' } },
  meadow: { id: 'meadow', flora: ['bush', 'flower', 'oak', 'fence', 'rock'], fx: fx(), palette: { top: '#58D36F', topEdge: '#B5F2A5', cliff: '#9A8B73', cliffDark: '#625644', water: '#4FB5E6', waterDeep: '#134C84', skyTop: '#1B4E9B', skyBottom: '#BFE6FF', fog: '#A9D6F2', light: '#FFF4D6', accent: '#FFFFFF', roof: '#B5502F' } },
  town: { id: 'town', flora: ['lantern', 'bush', 'rock', 'oak'], fx: fx({ fireflies: true }), palette: { top: '#B7A892', topEdge: '#E8DCC6', cliff: '#7B7570', cliffDark: '#4B4743', water: '#3C86B8', waterDeep: '#122F55', skyTop: '#1A1A3D', skyBottom: '#E58F5A', fog: '#7A86A8', light: '#FFD08A', accent: '#FFB347', roof: '#A8472F' } },
  bay: { id: 'bay', flora: ['palm', 'coral', 'anchor', 'rock', 'bush'], fx: fx({ surf: true }), palette: { top: '#F2D88F', topEdge: '#FFF1BF', cliff: '#B9946B', cliffDark: '#7A5C3C', water: '#2EDBD3', waterDeep: '#0A5E7A', skyTop: '#0E4D8C', skyBottom: '#9CEBFF', fog: '#8FE0F0', light: '#FFF7DC', accent: '#4DF0E0', roof: '#E0572F' } },
  jade: { id: 'jade', flora: ['palm', 'bush', 'coral', 'rock'], fx: fx({ surf: true, waterfall: true }), palette: { top: '#2FCB9A', topEdge: '#8FF5D3', cliff: '#5F8A86', cliffDark: '#35524F', water: '#25C9C0', waterDeep: '#07525F', skyTop: '#08405E', skyBottom: '#7FE3D0', fog: '#6FD3C6', light: '#E8FFF5', accent: '#5CFFD0', roof: '#1F8F73' } },
  glowForest: { id: 'glowForest', flora: ['mushroom', 'pine', 'bush', 'flower'], fx: fx({ fireflies: true, mist: true }), palette: { top: '#1F8F5E', topEdge: '#58F5B0', cliff: '#3F4B5A', cliffDark: '#202833', water: '#1B6C8A', waterDeep: '#06222F', skyTop: '#07122B', skyBottom: '#1F5E6B', fog: '#2D7C7A', light: '#9CFFE0', accent: '#4DFFC4', roof: '#2E6F4F' } },
  highland: { id: 'highland', flora: ['pine', 'rock', 'bush', 'fence'], fx: fx({ clouds: true }), palette: { top: '#9CC45A', topEdge: '#D8F08F', cliff: '#8F8574', cliffDark: '#5A5348', water: '#5AA9D6', waterDeep: '#1B4A7A', skyTop: '#2A5CA8', skyBottom: '#DDEBFF', fog: '#C0D8EE', light: '#FFFFFF', accent: '#E8F4FF', roof: '#8F5A3C' } },
  starValley: { id: 'starValley', flora: ['crystal', 'flower', 'bush', 'rock'], fx: fx({ fireflies: true }), palette: { top: '#4F7FD9', topEdge: '#A8C8FF', cliff: '#4A4F8A', cliffDark: '#262A52', water: '#4F5FD0', waterDeep: '#10163F', skyTop: '#0A0B2E', skyBottom: '#5A3FA0', fog: '#5A4FB0', light: '#CFC8FF', accent: '#FFE27A', roof: '#7A5AE0' } },
  volcano: { id: 'volcano', flora: ['rock', 'cactus', 'bush'], fx: fx({ lava: true, clouds: false }), palette: { top: '#4A3F3A', topEdge: '#8A7A70', cliff: '#2B2522', cliffDark: '#15110F', water: '#5A2E2A', waterDeep: '#1A0A0A', skyTop: '#2A0A0A', skyBottom: '#FF7A3A', fog: '#8A3A2A', light: '#FFB070', accent: '#FF6A1F', roof: '#7A2A1F' } },
  swamp: { id: 'swamp', flora: ['reed', 'mushroom', 'oak', 'bush'], fx: fx({ mist: true, fireflies: true }), palette: { top: '#5A7F4F', topEdge: '#A0C08A', cliff: '#4F4A5F', cliffDark: '#2A2735', water: '#4A3F7A', waterDeep: '#150F2F', skyTop: '#1F1040', skyBottom: '#8A5FB0', fog: '#7A5FA0', light: '#D8B8FF', accent: '#C08AFF', roof: '#5A3F7A' } },
  fogCity: { id: 'fogCity', flora: ['lantern', 'rock', 'bush'], fx: fx({ mist: true }), palette: { top: '#8A93A3', topEdge: '#C8D0DE', cliff: '#5A6070', cliffDark: '#303644', water: '#4A6F90', waterDeep: '#14233A', skyTop: '#1C2433', skyBottom: '#9AA8BA', fog: '#9AA6B8', light: '#E0E8F5', accent: '#8FC8FF', roof: '#4A5A78' } },
  library: { id: 'library', flora: ['oak', 'lantern', 'bush', 'flower'], fx: fx({ fireflies: true }), palette: { top: '#6FA85A', topEdge: '#B8E39F', cliff: '#7A6A58', cliffDark: '#483D31', water: '#4A8FB8', waterDeep: '#112F4F', skyTop: '#1A2A5C', skyBottom: '#F2B87A', fog: '#9AA8C8', light: '#FFE6B8', accent: '#FFC857', roof: '#6F3F2F' } },
  desert: { id: 'desert', flora: ['cactus', 'rock', 'bush'], fx: fx({ clouds: false }), palette: { top: '#E8B85A', topEdge: '#FFE29A', cliff: '#B5733F', cliffDark: '#744522', water: '#3FB8C8', waterDeep: '#0F4F6A', skyTop: '#B5481F', skyBottom: '#FFD08A', fog: '#F0B878', light: '#FFE8B8', accent: '#FFD60A', roof: '#C8742F' } },
  port: { id: 'port', flora: ['anchor', 'lantern', 'rock', 'palm'], fx: fx({ surf: true }), palette: { top: '#9C8A6F', topEdge: '#D8C8A8', cliff: '#6F5F4A', cliffDark: '#3F3528', water: '#3A8FC0', waterDeep: '#0F3358', skyTop: '#142A5C', skyBottom: '#F09A5A', fog: '#8AA8C8', light: '#FFD8A0', accent: '#FFB347', roof: '#8A3A2A' } },
  snow: { id: 'snow', flora: ['pine', 'iceSpike', 'rock'], fx: fx({ snow: true }), palette: { top: '#EAF4FF', topEdge: '#FFFFFF', cliff: '#7FA0C0', cliffDark: '#4A6482', water: '#6FB8E8', waterDeep: '#15416F', skyTop: '#16306A', skyBottom: '#BFE0FF', fog: '#C8E0F5', light: '#F0F8FF', accent: '#8FE0FF', roof: '#5A8AC0' } },
  echo: { id: 'echo', flora: ['crystal', 'mushroom', 'rock'], fx: fx({ mist: true, clouds: false }), palette: { top: '#5A5F7A', topEdge: '#9AA0C0', cliff: '#33364A', cliffDark: '#171827', water: '#2A3F78', waterDeep: '#0A1030', skyTop: '#07081A', skyBottom: '#2F3A78', fog: '#2F3A78', light: '#9FB0FF', accent: '#7FA8FF', roof: '#4A4F8A' } },
  crystal: { id: 'crystal', flora: ['crystal', 'iceSpike', 'rock'], fx: fx({ fireflies: true }), palette: { top: '#9F7FFF', topEdge: '#E0D0FF', cliff: '#4F3FA0', cliffDark: '#2A2060', water: '#6F5FE0', waterDeep: '#1A1060', skyTop: '#120A40', skyBottom: '#9F5FD8', fog: '#7F5FD0', light: '#E8D8FF', accent: '#5AF5FF', roof: '#7F5FE0' } },
  ruins: { id: 'ruins', flora: ['rock', 'bush', 'lantern', 'oak'], fx: fx({ mist: true }), palette: { top: '#7F8F6A', topEdge: '#B8C8A0', cliff: '#6A645A', cliffDark: '#3A362F', water: '#3F7F8F', waterDeep: '#0F2F3A', skyTop: '#1A2A2F', skyBottom: '#8FB8A0', fog: '#7FA090', light: '#E0F0D0', accent: '#8FFFC0', roof: '#6A8A5A' } },
  cloud: { id: 'cloud', flora: ['bush', 'flower', 'crystal'], fx: fx({ clouds: true }), palette: { top: '#F5F8FF', topEdge: '#FFFFFF', cliff: '#B8C8E8', cliffDark: '#7F8FB8', water: '#8FC8F5', waterDeep: '#3F7FC0', skyTop: '#3F7FE0', skyBottom: '#F0F8FF', fog: '#E0EEFF', light: '#FFFFFF', accent: '#FFE27A', roof: '#7FA8E8' } },
  abyss: { id: 'abyss', flora: ['crystal', 'coral', 'mushroom', 'rock'], fx: fx({ mist: true, fireflies: true, clouds: false }), palette: { top: '#2F4F8A', topEdge: '#6F9FF0', cliff: '#1F2A4A', cliffDark: '#0A0F22', water: '#0F2F6A', waterDeep: '#030A1F', skyTop: '#02030F', skyBottom: '#102A5A', fog: '#10285A', light: '#7FB0FF', accent: '#3FF0FF', roof: '#2F5FA8' } },
  summit: { id: 'summit', flora: ['pine', 'iceSpike', 'rock', 'lantern'], fx: fx({ snow: true }), palette: { top: '#DCE8F5', topEdge: '#FFFFFF', cliff: '#6F85A8', cliffDark: '#3A4A68', water: '#5FA8E0', waterDeep: '#10305A', skyTop: '#0A1A4A', skyBottom: '#F0A878', fog: '#A8C0E0', light: '#FFE8D0', accent: '#FFB347', roof: '#B5502F' } },
  timeTemple: { id: 'timeTemple', flora: ['lantern', 'rock', 'crystal', 'bush'], fx: fx({ fireflies: true }), palette: { top: '#C8A85A', topEdge: '#F5E0A0', cliff: '#7F6A3F', cliffDark: '#46391F', water: '#3F8F9F', waterDeep: '#0F3A4A', skyTop: '#1A1040', skyBottom: '#F0C878', fog: '#C8A878', light: '#FFE8B0', accent: '#FFD60A', roof: '#A87A2F' } },
};

/** Biome theo (cấp độ, vùng). Khớp thứ tự tên vùng trong REGION_NAMES (adventureRegions.ts). Vùng vượt quá danh sách dùng lại theo vòng. */
const BY_BAND: Record<LevelBand, BiomeId[]> = {
  '0-3.0': ['village', 'meadow', 'town', 'bay', 'bay', 'bay'],
  '3.5-5.0': ['jade', 'glowForest', 'highland', 'starValley', 'volcano', 'swamp'],
  '5.5-6.5': ['fogCity', 'library', 'desert', 'port', 'snow', 'echo'],
  '7.0-8.0': ['crystal', 'ruins', 'cloud', 'abyss', 'summit', 'timeTemple'],
};

export function biomeFor(band: LevelBand, region: number): Biome {
  const list = BY_BAND[band] ?? BY_BAND['0-3.0'];
  return BIOMES[list[Math.abs(region) % list.length]];
}

export type LandmarkKind = 'lighthouse' | 'windmill' | 'crystalTower' | 'camp' | 'temple' | 'observatory' | 'archway' | 'clockTower' | 'fortress';

export interface Landmark {
  kind: LandmarkKind;
  /** Hệ số kích thước so với đảo thường */
  scale: number;
  /** Có vòng hào quang xoay quanh (đảo cuối vùng) */
  halo: boolean;
  /** Đảo "boss" (giữa vùng / cuối vùng) */
  boss: 'none' | 'mid' | 'final';
}

/** Công trình đặc trưng theo thứ tự đảo trong vùng (0..9, vòng lại nếu lớn hơn) */
export function landmarkFor(indexInRegion: number): Landmark {
  const i = ((indexInRegion % 10) + 10) % 10;
  const L: Landmark[] = [
    { kind: 'lighthouse', scale: 1, halo: false, boss: 'none' },
    { kind: 'windmill', scale: 1, halo: false, boss: 'none' },
    { kind: 'crystalTower', scale: 1, halo: false, boss: 'none' },
    { kind: 'camp', scale: 1, halo: false, boss: 'none' },
    { kind: 'temple', scale: 1.1, halo: false, boss: 'mid' },
    { kind: 'observatory', scale: 1, halo: false, boss: 'none' },
    { kind: 'archway', scale: 1, halo: false, boss: 'none' },
    { kind: 'clockTower', scale: 1, halo: false, boss: 'none' },
    { kind: 'observatory', scale: 1, halo: false, boss: 'none' },
    { kind: 'fortress', scale: 1.25, halo: true, boss: 'final' },
  ];
  return L[i];
}
