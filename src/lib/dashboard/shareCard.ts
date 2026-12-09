import type { UserStats } from '@/types/vocab';
import { recentAccuracy } from '@/lib/dashboard/dashboardStats';
import { memorySnapshot } from '@/lib/learning/memory';
import { learnedCount } from '@/lib/learning/learned';
import { StorageService } from '@/services/storageService';
import type { MascotMood } from '@/components/widgets/Mascot';
import { DEFAULT_CARD_ID, shopItem } from '@/config/shop';
import { buildSiteUrl } from '@/config/site';
import { drawMasterVocaBrandFooter } from '@/lib/viral/cardPrimitives';

/** Thẻ khoe thành tích ("Bento Card"): ảnh PNG vuông 4:5 để chia sẻ. Vẽ bằng canvas 2D, không gửi dữ liệu lên đâu cả */

export const CARD_W = 1080;
export const CARD_H = 1350;

export interface ShareData {
  nickname: string;
  avatar: string;
  mood: MascotMood;
  streak: number;
  /** Độ chính xác 7 ngày (null nếu chưa có dữ liệu) */
  accuracy: number | null;
  /** Số từ đang thực sự nhớ */
  remembered: number;
  learned: number;
  level: number;
  levelTitle: string;
  xp: number;
  /** Ngày hiển thị (YYYY-MM-DD) */
  date: string;
}

export interface ShareLabels {
  streakUnit: string;
  remembered: string;
  accuracy: string;
  learned: string;
  level: string;
  tagline: string;
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 20);

export function buildShareData(stats: UserStats, opts: { nickname: string; avatar: string; today: string }): ShareData {
  const lvl = StorageService.getLevelInfo(stats.xp);
  const acc = recentAccuracy(stats.history, opts.today).pct;
  const streak = Math.max(0, stats.streak);
  return {
    nickname: clean(opts.nickname) || 'MasterVoca',
    avatar: opts.avatar,
    mood: streak >= 7 ? 'cheer' : (stats.history?.[opts.today]?.words ?? 0) > 0 ? 'happy' : 'wave',
    streak,
    accuracy: acc,
    remembered: memorySnapshot(stats.srs, opts.today).remembered,
    learned: learnedCount(stats.completedWordIds),
    level: lvl.level,
    levelTitle: lvl.title,
    xp: stats.xp,
    date: opts.today,
  };
}

const FONT = '"Inter","Segoe UI",system-ui,sans-serif';

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function tile(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string | CanvasGradient) {
  ctx.save();
  ctx.shadowColor = 'rgba(30, 40, 90, 0.18)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 16;
  ctx.fillStyle = fill;
  rr(ctx, x, y, w, h, 56);
  ctx.fill();
  ctx.restore();
}

const fmt = (n: number) => n.toLocaleString('en-US');

/** Vẽ thẻ lên canvas 1080×1350. `mascot` là hình Mo đã tải (có thể null) */
export function drawShareCard(ctx: CanvasRenderingContext2D, d: ShareData, labels: ShareLabels, mascot: CanvasImageSource | null, theme?: string): void {
  // Nền (theo vật phẩm "nền thẻ" đang dùng)
  const colors = shopItem(theme)?.card ?? shopItem(DEFAULT_CARD_ID)!.card!;
  const bg = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  bg.addColorStop(0, colors.from);
  bg.addColorStop(0.55, colors.mid);
  bg.addColorStop(1, colors.to);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.fillStyle = colors.circle;
  ctx.beginPath();
  ctx.arc(960, 120, 260, 0, Math.PI * 2);
  ctx.fill();

  const pad = 64;
  ctx.textBaseline = 'alphabetic';

  // Thương hiệu + ngày
  ctx.fillStyle = '#2B5CFF';
  rr(ctx, pad, 64, 72, 72, 24);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = `800 40px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('M', pad + 36, 114);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#111113';
  ctx.font = `800 40px ${FONT}`;
  ctx.fillText('MasterVoca', pad + 92, 114);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#6B6B73';
  ctx.font = `600 32px ${FONT}`;
  ctx.fillText(d.date, CARD_W - pad, 112);
  ctx.textAlign = 'left';

  // Hồ sơ
  tile(ctx, pad, 190, CARD_W - pad * 2, 230, '#FFFFFF');
  ctx.font = `400 120px ${FONT}`;
  ctx.fillStyle = '#111113';
  ctx.fillText(d.avatar, pad + 44, 340);
  ctx.font = `800 68px ${FONT}`;
  ctx.fillText(d.nickname, pad + 210, 304);
  ctx.fillStyle = '#6B6B73';
  ctx.font = `600 34px ${FONT}`;
  ctx.fillText(`${labels.level} ${d.level} · ${d.levelTitle}`, pad + 210, 356);
  ctx.fillText(`${fmt(d.xp)} XP`, pad + 210, 400);

  // Hai ô lớn: chuỗi ngày (vàng) và từ đang nhớ (xanh)
  const tw = (CARD_W - pad * 2 - 32) / 2;
  const y1 = 452;
  tile(ctx, pad, y1, tw, 360, '#FFD60A');
  ctx.fillStyle = '#1C1400';
  ctx.font = `800 190px ${FONT}`;
  ctx.fillText(String(d.streak), pad + 48, y1 + 230);
  ctx.font = `700 36px ${FONT}`;
  ctx.fillText(labels.streakUnit, pad + 52, y1 + 292);
  ctx.font = `400 64px ${FONT}`;
  ctx.fillText('🔥', pad + tw - 120, y1 + 100);

  const blue = ctx.createLinearGradient(pad + tw + 32, y1, pad + tw * 2 + 32, y1 + 360);
  blue.addColorStop(0, '#2B5CFF');
  blue.addColorStop(1, '#7A5CFF');
  tile(ctx, pad + tw + 32, y1, tw, 360, blue);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 190px ${FONT}`;
  ctx.fillText(fmt(d.remembered), pad + tw + 80, y1 + 230);
  ctx.font = `700 36px ${FONT}`;
  ctx.fillText(labels.remembered, pad + tw + 84, y1 + 292);

  // Hai ô nhỏ: độ chính xác, từ đã học
  const y2 = y1 + 360 + 32;
  tile(ctx, pad, y2, tw, 230, '#FFFFFF');
  ctx.fillStyle = '#111113';
  ctx.font = `800 112px ${FONT}`;
  ctx.fillText(d.accuracy === null ? '—' : `${d.accuracy}%`, pad + 48, y2 + 140);
  ctx.fillStyle = '#6B6B73';
  ctx.font = `700 32px ${FONT}`;
  ctx.fillText(labels.accuracy, pad + 52, y2 + 192);

  tile(ctx, pad + tw + 32, y2, tw, 230, '#FFFFFF');
  ctx.fillStyle = '#111113';
  ctx.font = `800 112px ${FONT}`;
  ctx.fillText(fmt(d.learned), pad + tw + 80, y2 + 140);
  ctx.fillStyle = '#6B6B73';
  ctx.font = `700 32px ${FONT}`;
  ctx.fillText(labels.learned, pad + tw + 84, y2 + 192);

  // Linh vật + chân trang thương hiệu MasterVoca kèm QR ngoại tuyến
  const footerHeight = 210;
  const footerY = CARD_H - footerHeight;
  if (mascot) ctx.drawImage(mascot, CARD_W - pad - 360, footerY - 170, 170, 170);

  const shareUrl = buildSiteUrl('/', { utm_source: 'share_card', utm_medium: 'card' });
  drawMasterVocaBrandFooter(ctx, {
    width: CARD_W,
    y: footerY,
    height: footerHeight,
    url: shareUrl,
    qrUrl: shareUrl,
    tagline: labels.tagline,
    dark: false,
  });
}
