'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { UserStats } from '@/types/vocab';
import { useDialog } from '@/hooks/useDialog';
import { useLocale } from '@/i18n/LocaleProvider';
import { buildShareData, CARD_H, CARD_W, drawShareCard, type ShareLabels } from '@/lib/dashboard/shareCard';
import { todayLocal } from '@/lib/dashboard/reportDate';
import type { World } from '@/lib/core/profiles';
import { buildSiteUrl } from '@/config/site';
import { copyCanvasImageToClipboard, shareCanvasOrLink } from '@/services/shareService';
import { Check, Copy, Download, Share2, X } from 'lucide-react';

interface ShareCardModalProps {
  stats: UserStats;
  profile: { name: string; avatar: string; world: World } | null;
  onClose: () => void;
}

/** Chia sẻ thành tích: xem trước thẻ, đặt biệt danh, tải ảnh PNG, sao chép hoặc chia sẻ. Ảnh tạo ngay trên máy */
export const ShareCardModal: React.FC<ShareCardModalProps> = ({ stats, profile, onClose }) => {
  const { t } = useLocale();
  const dialogRef = useDialog(onClose);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isKidish = profile?.world === 'arena';
  // Hồ sơ nhỏ tuổi: không dùng tên thật, mặc định là biệt danh chung
  const [nickname, setNickname] = useState(() => (isKidish ? t('Bạn nhỏ MasterVoca') : profile?.name ?? 'MasterVoca'));
  const [mascot, setMascot] = useState<HTMLImageElement | null>(null);
  const [notice, setNotice] = useState('');

  const data = useMemo(() => buildShareData(stats, { nickname, avatar: profile?.avatar ?? '🦊', today: todayLocal() }), [stats, nickname, profile]);
  const labels: ShareLabels = useMemo(
    () => ({
      streakUnit: t('ngày liên tiếp'),
      remembered: t('từ đang thực sự nhớ'),
      accuracy: t('độ chính xác 7 ngày'),
      learned: t('từ đã học'),
      level: t('Lv.'),
      tagline: t('Học từ vựng cùng MasterVoca'),
    }),
    [t]
  );

  useEffect(() => {
    let alive = true;
    const img = new Image();
    img.onload = () => {
      if (alive) setMascot(img);
    };
    img.src = `/mascot/mo-${data.mood}.svg`;
    return () => {
      alive = false;
    };
  }, [data.mood]);

  useEffect(() => {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    drawShareCard(ctx, data, labels, mascot, stats.equipped?.card);
  }, [data, labels, mascot, stats.equipped?.card]);

  const toBlob = (): Promise<Blob | null> => new Promise((resolve) => canvasRef.current?.toBlob((b) => resolve(b), 'image/png') ?? resolve(null));
  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 2500);
  };

  const download = async () => {
    const blob = await toBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mastervoca-${data.date}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    flash(t('Đã lưu ảnh'));
  };
  const copy = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ok = await copyCanvasImageToClipboard(canvas);
    flash(ok ? t('Đã sao chép ảnh') : t('Không sao chép được, hãy dùng Tải ảnh'));
  };
  const share = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const shareUrl = buildSiteUrl('/', { utm_source: 'share_card', utm_medium: 'card' });
    const res = await shareCanvasOrLink({
      canvas,
      filename: `mastervoca-${data.date}.png`,
      title: 'MasterVoca',
      text: `${data.avatar} ${data.nickname} · ${data.streak} ${labels.streakUnit} · ${data.learned} ${labels.learned} trên MasterVoca!`,
      url: shareUrl,
      downloadOnFallback: true,
    });
    if (!res.ok) return;
    if (res.method === 'clipboard-image') flash(t('Đã sao chép ảnh'));
    else if (res.method === 'clipboard-text') flash(t('Đã sao chép liên kết'));
    else if (res.method === 'download') flash(t('Đã lưu ảnh'));
  };

  const btn = 'inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold transition active:scale-95';
  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t('Chia sẻ thành tích')} tabIndex={-1} className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm outline-none sm:items-center sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[36px] bg-bg text-ink shadow-2xl sm:rounded-[36px]">
        <div className="flex items-start justify-between gap-3 px-6 pb-3 pt-6 sm:px-8 sm:pt-8">
          <div className="min-w-0">
            <p className="widget-label">{t('Thẻ thành tích')}</p>
            <h2 className="mt-1 text-[28px] font-extrabold leading-tight tracking-[-0.03em]">{t('Chia sẻ thành tích')}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label={t('Đóng')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface transition hover:bg-soft active:scale-95">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-5 overflow-y-auto px-6 pb-6 pt-2 sm:grid-cols-[minmax(0,260px)_1fr] sm:px-8 sm:pb-8">
          <canvas ref={canvasRef} data-testid="share-canvas" width={CARD_W} height={CARD_H} aria-label={t('Xem trước thẻ thành tích')} role="img" className="mx-auto w-full max-w-[260px] rounded-[20px] shadow-xl" />
          <div className="space-y-4">
            <label className="block">
              <span className="text-[13px] font-semibold text-muted">{t('Biệt danh trên thẻ')}</span>
              <input data-testid="share-nickname" value={nickname} maxLength={20} onChange={(e) => setNickname(e.target.value)} className="mt-1.5 h-12 w-full rounded-[16px] bg-surface px-4 text-[16px] font-semibold outline-none focus:ring-2 focus:ring-[var(--accent)]" />
            </label>
            <p className="text-[12px] font-medium text-muted">{isKidish ? t('Hãy dùng biệt danh, không ghi tên thật hay thông tin cá nhân.') : t('Thẻ chỉ chứa tên bạn nhập, chuỗi ngày và số liệu học. Ảnh được tạo ngay trên máy của bạn.')}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" data-testid="share-download" onClick={() => void download()} className={`${btn} bg-[#2B5CFF] text-white shadow-[0_8px_22px_-8px_rgba(43,92,255,0.8)] hover:brightness-110`}>
                <Download aria-hidden className="h-4 w-4" />
                {t('Tải ảnh PNG')}
              </button>
              <button type="button" data-testid="share-copy" onClick={() => void copy()} className={`${btn} bg-surface`}>
                <Copy aria-hidden className="h-4 w-4" />
                {t('Sao chép ảnh')}
              </button>
              <button type="button" data-testid="share-native" onClick={() => void share()} className={`${btn} bg-surface`}>
                <Share2 aria-hidden className="h-4 w-4" />
                {t('Chia sẻ')}
              </button>
            </div>
            <p role="status" data-testid="share-notice" className="flex h-5 items-center gap-1.5 text-[13px] font-semibold text-ok">
              {notice && <Check aria-hidden className="h-4 w-4" />}
              {notice}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
