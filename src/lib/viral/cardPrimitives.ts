import { drawQrToCanvas } from '@/lib/viral/qrCanvas';

const FONT = '"Inter","Segoe UI",system-ui,sans-serif';

export interface BrandFooterOptions {
  /** Chiều rộng thẻ canvas */
  width: number;
  /** Toạ độ Y bắt đầu của dải chân trang */
  y: number;
  /** Chiều cao dải chân trang */
  height: number;
  /** URL hiển thị tên miền (vd: https://mastervoca.vn) */
  url: string;
  /** URL mã hoá vào mã QR (mặc định dùng `url`) */
  qrUrl?: string;
  /** Khẩu hiệu phụ */
  tagline?: string;
  /** Dùng bảng màu nền tối */
  dark?: boolean;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function extractDomainLabel(url: string): string {
  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
    return parsed.host.replace(/^www\./, '');
  } catch {
    return url.replace(/^https?:\/\//, '').split('/')[0] || 'mastervoca.vn';
  }
}

/**
 * Vẽ dải thương hiệu MasterVoca + tên miền + mã QR quét thách đấu ở chân thẻ Canvas.
 */
export function drawMasterVocaBrandFooter(
  ctx: CanvasRenderingContext2D,
  options: BrandFooterOptions
): void {
  const {
    width,
    y,
    height,
    url,
    qrUrl,
    tagline = 'Học tiếng Anh qua Game • Miễn phí 100%',
    dark = false,
  } = options;

  const padX = Math.max(24, Math.round(width * 0.05));
  const qrPadding = Math.max(8, Math.round(height * 0.1));
  const qrBoxSize = Math.max(64, Math.min(height - qrPadding * 2, 160));
  const qrX = width - padX - qrBoxSize;
  const qrY = y + Math.round((height - qrBoxSize) / 2);

  ctx.save();

  // Dải nền chân trang
  ctx.fillStyle = dark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.94)';
  ctx.fillRect(0, y, width, height);

  // Đường kẻ phân cách tinh tế
  ctx.fillStyle = dark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(17, 17, 19, 0.08)';
  ctx.fillRect(0, y, width, 2);

  // Logo chữ M bo tròn
  const badgeSize = Math.max(36, Math.min(Math.round(height * 0.36), 60));
  const badgeY = y + Math.round((height - badgeSize) / 2) - Math.round(height * 0.06);
  ctx.fillStyle = '#2B5CFF';
  drawRoundedRect(ctx, padX, badgeY, badgeSize, badgeSize, Math.round(badgeSize * 0.3));
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${Math.round(badgeSize * 0.56)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('M', padX + badgeSize / 2, badgeY + badgeSize / 2 + 1);

  // Tên thương hiệu + khẩu hiệu + tên miền
  const textX = padX + badgeSize + Math.round(badgeSize * 0.35);
  const titleSize = Math.max(20, Math.min(Math.round(height * 0.22), 38));
  const subSize = Math.max(14, Math.min(Math.round(height * 0.14), 24));

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = dark ? '#F8FAFC' : '#111113';
  ctx.font = `800 ${titleSize}px ${FONT}`;
  ctx.fillText('MasterVoca', textX, badgeY + Math.round(badgeSize * 0.72));

  ctx.fillStyle = dark ? '#94A3B8' : '#52525B';
  ctx.font = `600 ${subSize}px ${FONT}`;
  ctx.fillText(tagline, padX, badgeY + badgeSize + Math.round(subSize * 1.25));

  ctx.fillStyle = dark ? '#60A5FA' : '#2B5CFF';
  ctx.font = `700 ${subSize}px ${FONT}`;
  ctx.fillText(extractDomainLabel(url), textX, badgeY + Math.round(badgeSize * 0.72) + Math.round(subSize * 1.15));

  // Khung QR trắng nổi bật
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, qrX - 6, qrY - 6, qrBoxSize + 12, qrBoxSize + 12, 14);
  ctx.fill();
  ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.2)' : 'rgba(17, 17, 19, 0.1)';
  ctx.lineWidth = 2;
  ctx.stroke();

  drawQrToCanvas(ctx, qrUrl || url, qrX, qrY, qrBoxSize, '#111113', '#FFFFFF');

  ctx.restore();
}
