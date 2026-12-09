'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './bossLeaderboard.css';
import { loadArenaMeta } from '@/lib/games/pixelArenaMeta';
import { drawMasterVocaBrandFooter } from '@/lib/viral/cardPrimitives';
import {
  buildChallengeCaption,
  buildChallengeUrl,
  type ChallengePayloadV1,
} from '@/lib/viral/challengeLink';
import { shareCanvasOrLink } from '@/services/shareService';

export interface BossCertificateStage {
  name: string;
  correct: number;
  total: number;
  pct: number;
}

export interface BossCertificateModalProps {
  open: boolean;
  bossName: string;
  bossZone: string;
  bossEmoji: string;
  bossAccent: string;
  playerName: string;
  playerTitle?: string | null;
  score: number;
  maxStreak: number;
  weekNum: number;
  dateLabel: string;
  stages: BossCertificateStage[];
  onClose: () => void;
}

function stageStars(pct: number): number {
  if (pct >= 85) return 3;
  if (pct >= 55) return 2;
  if (pct > 0) return 1;
  return 0;
}

function drawCertificateToCanvas(
  canvas: HTMLCanvasElement,
  props: Omit<BossCertificateModalProps, 'open' | 'onClose'>,
  challengeUrl: string
): boolean {
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
    return false;
  }

  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    return false;
  }
  if (!ctx) return false;

  const W = (canvas.width = 960);
  const FOOTER_H = 128;
  const BODY_H = 600;
  const H = (canvas.height = BODY_H + FOOTER_H);
  const accent = props.bossAccent || '#f2a84b';

  // 1. Nền gỗ Quán Trọ RPG
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#241610');
  bg.addColorStop(0.5, '#1b110c');
  bg.addColorStop(1, '#120a07');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Hào quang trên đầu theo màu Trùm
  const glow = ctx.createLinearGradient(0, 0, W, 0);
  glow.addColorStop(0, 'rgba(255, 213, 115, 0.05)');
  glow.addColorStop(0.5, 'rgba(255, 213, 115, 0.16)');
  glow.addColorStop(1, 'rgba(255, 213, 115, 0.05)');
  ctx.fillStyle = glow;
  ctx.fillRect(28, 28, W - 56, 110);

  // 2. Khung gỗ viền đôi + đinh tán đồng 4 góc
  ctx.fillStyle = '#332118';
  ctx.fillRect(24, 24, W - 48, BODY_H - 48);

  if (typeof ctx.strokeRect === 'function') {
    ctx.strokeStyle = '#d98e3b';
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, W - 48, BODY_H - 48);

    ctx.strokeStyle = '#ffd573';
    ctx.lineWidth = 2;
    ctx.strokeRect(38, 38, W - 76, BODY_H - 76);
  }

  // Dải màu Trùm trên đỉnh khung
  ctx.fillStyle = accent;
  ctx.fillRect(42, 42, W - 84, 8);

  // 4 đinh tán đồng
  const rivets: [number, number][] = [
    [48, 48],
    [W - 60, 48],
    [48, BODY_H - 60],
    [W - 60, BODY_H - 60],
  ];
  for (const [rx, ry] of rivets) {
    ctx.fillStyle = '#d98e3b';
    ctx.fillRect(rx, ry, 12, 12);
    ctx.fillStyle = '#ffe099';
    ctx.fillRect(rx + 2, ry + 2, 4, 4);
  }

  if (typeof ctx.fillText !== 'function') {
    return true;
  }

  // 3. Tiêu đề Chứng nhận
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd573';
  ctx.font = 'bold 16px monospace';
  ctx.fillText(
    `MASTERVOCA ARENA  ·  CHỨNG NHẬN HẠ TRÙM  ·  TUẦN ${props.weekNum}`,
    W / 2,
    84
  );

  // Huy hiệu Trùm
  ctx.fillStyle = '#21150f';
  ctx.beginPath();
  ctx.arc(W / 2, 146, 42, 0, Math.PI * 2);
  ctx.fill();
  if (typeof ctx.stroke === 'function') {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.font = '44px serif';
  ctx.fillStyle = '#fff2d6';
  ctx.fillText(props.bossEmoji || '🐉', W / 2, 162);

  // Tên Trùm & Vùng đất
  ctx.fillStyle = '#fff2d6';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(`ĐÃ CHINH PHỤC: ${props.bossName.toUpperCase()}`, W / 2, 224);

  ctx.fillStyle = '#c9b095';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(props.bossZone, W / 2, 248);

  // Tên người chơi & Danh hiệu
  ctx.fillStyle = '#ffd573';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(props.playerName || 'Chiến binh MasterVoca', W / 2, 298);

  if (props.playerTitle) {
    ctx.fillStyle = '#4e3224';
    ctx.fillRect(W / 2 - 150, 312, 300, 28);
    if (typeof ctx.strokeRect === 'function') {
      ctx.strokeStyle = '#ffd573';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(W / 2 - 150, 312, 300, 28);
    }
    ctx.fillStyle = '#ffe599';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`✦ ${props.playerTitle.toUpperCase()} ✦`, W / 2, 331);
  }

  // 4. Hàng 3 chỉ số chính (Điểm / Chuỗi / Ngày)
  const metrics = [
    { label: 'ĐIỂM SỐ', value: `${props.score}` },
    { label: 'CHUỖI CAO NHẤT', value: `x${props.maxStreak}` },
    { label: 'NGÀY HOÀN THÀNH', value: props.dateLabel },
  ];
  const metricY = 358;
  const metricW = 250;
  const metricGap = 24;
  const metricStartX = (W - (metricW * 3 + metricGap * 2)) / 2;

  metrics.forEach((m, idx) => {
    const x = metricStartX + idx * (metricW + metricGap);
    ctx!.fillStyle = '#21150f';
    ctx!.fillRect(x, metricY, metricW, 66);
    if (typeof ctx!.strokeRect === 'function') {
      ctx!.strokeStyle = '#5a3a2a';
      ctx!.lineWidth = 2;
      ctx!.strokeRect(x, metricY, metricW, 66);
    }
    ctx!.fillStyle = '#c9b095';
    ctx!.font = 'bold 12px monospace';
    ctx!.fillText(m.label, x + metricW / 2, metricY + 22);

    ctx!.fillStyle = '#ffd573';
    ctx!.font = 'bold 24px monospace';
    ctx!.fillText(m.value, x + metricW / 2, metricY + 52);
  });

  // 5. Hàng 3 sao chặng
  const stageList = props.stages.slice(0, 3);
  if (stageList.length > 0) {
    const stageY = 442;
    const stageW = 250;
    const stageGap = 24;
    const stageStartX = (W - (stageW * stageList.length + stageGap * (stageList.length - 1))) / 2;

    stageList.forEach((st, idx) => {
      const x = stageStartX + idx * (stageW + stageGap);
      const stars = stageStars(st.pct);
      const starText = '★'.repeat(stars) + '☆'.repeat(3 - stars);

      ctx!.fillStyle = '#261812';
      ctx!.fillRect(x, stageY, stageW, 84);
      if (typeof ctx!.strokeRect === 'function') {
        ctx!.strokeStyle = stars === 3 ? '#ffd573' : '#4e3224';
        ctx!.lineWidth = 2;
        ctx!.strokeRect(x, stageY, stageW, 84);
      }

      ctx!.fillStyle = '#fff2d6';
      ctx!.font = 'bold 14px sans-serif';
      ctx!.fillText(st.name, x + stageW / 2, stageY + 24);

      ctx!.fillStyle = '#ffd573';
      ctx!.font = 'bold 22px serif';
      ctx!.fillText(starText, x + stageW / 2, stageY + 52);

      ctx!.fillStyle = '#c9b095';
      ctx!.font = 'bold 12px monospace';
      ctx!.fillText(`${st.correct}/${st.total} đúng (${st.pct}%)`, x + stageW / 2, stageY + 73);
    });
  }

  // Chân chứng nhận trong khung gỗ
  ctx.fillStyle = '#9a7b61';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('CHỨNG NHẬN BỞI QUÁN TRỌ MASTERVOCA · ĐẤU TRƯỜNG TRÙM CUỐI TUẦN', W / 2, BODY_H - 52);

  // Dải thương hiệu MasterVoca + mã QR thách đấu ngoại tuyến
  drawMasterVocaBrandFooter(ctx, {
    width: W,
    y: BODY_H,
    height: FOOTER_H,
    url: challengeUrl,
    qrUrl: challengeUrl,
    tagline: 'Quét QR thách đấu Trùm Cuối Tuần · Miễn phí 100%',
    dark: true,
  });

  return true;
}

export const BossCertificateModal: React.FC<BossCertificateModalProps> = ({
  open,
  bossName,
  bossZone,
  bossEmoji,
  bossAccent,
  playerName,
  playerTitle,
  score,
  maxStreak,
  weekNum,
  dateLabel,
  stages,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);

  const challengePayload = useMemo<ChallengePayloadV1>(() => {
    const year = new Date().getFullYear();
    const weekKey = `${year}-W${String(Math.max(1, weekNum)).padStart(2, '0')}`;
    return {
      v: 1,
      g: 'wb',
      n: playerName || 'Chiến binh',
      a: bossEmoji || '🐉',
      s: Math.max(0, Math.round(score)),
      m: 'điểm',
      ag: loadArenaMeta('weekly-boss').ageGroup,
      b: bossName.slice(0, 24),
      k: weekKey,
    };
  }, [bossEmoji, bossName, playerName, score, weekNum]);

  const challengeUrl = useMemo(
    () => buildChallengeUrl(challengePayload, undefined, 'boss_cert'),
    [challengePayload]
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleDownloadPng = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      setDownloadNote('Chưa sẵn sàng xuất ảnh trên trình duyệt này.');
      return;
    }

    const ok = drawCertificateToCanvas(
      canvas,
      {
        bossName,
        bossZone,
        bossEmoji,
        bossAccent,
        playerName,
        playerTitle,
        score,
        maxStreak,
        weekNum,
        dateLabel,
        stages,
      },
      challengeUrl
    );

    if (!ok) {
      setDownloadNote('Trình duyệt hiện không hỗ trợ xuất ảnh PNG trực tiếp.');
      return;
    }

    try {
      const dataUrl = canvas.toDataURL('image/png');
      if (!dataUrl || !dataUrl.startsWith('data:image/png')) {
        setDownloadNote('Không thể tạo dữ liệu ảnh PNG.');
        return;
      }
      const link = document.createElement('a');
      link.download = `mastervoca-boss-week-${weekNum}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setDownloadNote(`Đã tải mastervoca-boss-week-${weekNum}.png!`);
    } catch {
      setDownloadNote('Không thể tải ảnh PNG trên môi trường hiện tại.');
    }
  }, [
    bossAccent,
    bossEmoji,
    bossName,
    bossZone,
    challengeUrl,
    dateLabel,
    maxStreak,
    playerName,
    playerTitle,
    score,
    stages,
    weekNum,
  ]);

  const handleChallengeShare = useCallback(async () => {
    const canvas = canvasRef.current;
    const drawnOk = canvas
      ? drawCertificateToCanvas(
          canvas,
          {
            bossName,
            bossZone,
            bossEmoji,
            bossAccent,
            playerName,
            playerTitle,
            score,
            maxStreak,
            weekNum,
            dateLabel,
            stages,
          },
          challengeUrl
        )
      : false;

    const caption = buildChallengeCaption(challengePayload, challengeUrl);
    const res = await shareCanvasOrLink({
      canvas: drawnOk ? canvas : null,
      filename: `mastervoca-boss-week-${weekNum}.png`,
      title: `Thách đấu ${bossName} trên MasterVoca`,
      text: caption,
      url: challengeUrl,
    });

    if (res.ok) {
      if (res.method === 'clipboard-image') {
        setDownloadNote('Đã sao chép ảnh thách đấu! Dán ngay để thách bạn bè.');
      } else if (res.method === 'clipboard-text') {
        setDownloadNote('Đã sao chép lời mời & liên kết thách đấu!');
      } else if (res.method === 'native-file' || res.method === 'native-link') {
        setDownloadNote('Đã mở bảng chia sẻ thách đấu!');
      } else {
        setDownloadNote(`Đã lưu ảnh mastervoca-boss-week-${weekNum}.png!`);
      }
    } else if (res.method !== 'cancelled') {
      setDownloadNote('Không thể chia sẻ trên trình duyệt hiện tại.');
    }
  }, [
    bossAccent,
    bossEmoji,
    bossName,
    bossZone,
    challengePayload,
    challengeUrl,
    dateLabel,
    maxStreak,
    playerName,
    playerTitle,
    score,
    stages,
    weekNum,
  ]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#120a07]/85 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Chứng nhận hạ Trùm"
        data-testid="boss-certificate-modal"
        className="px-board relative w-full max-w-2xl overflow-y-auto p-5 text-[#fff2d6] sm:p-7"
        style={{ maxHeight: '92vh' }}
      >
        {/* 4 đinh tán đồng phong cách Quán Trọ RPG */}
        <span className="px-rivet left-2.5 top-2.5" aria-hidden="true" />
        <span className="px-rivet right-2.5 top-2.5" aria-hidden="true" />
        <span className="px-rivet bottom-2.5 left-2.5" aria-hidden="true" />
        <span className="px-rivet bottom-2.5 right-2.5" aria-hidden="true" />

        {/* Thanh nhấn màu theo Trùm */}
        <div
          className="mb-4 h-2 w-full border border-[#120a07]"
          style={{ backgroundColor: bossAccent || '#f2a84b' }}
          aria-hidden="true"
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] font-black uppercase tracking-[0.16em] text-[#ffd573]">
              ✦ CHỨNG NHẬN HẠ TRÙM · TUẦN {weekNum} ✦
            </p>
            <h2 className="px-title-shadow mt-1 text-2xl font-black tracking-tight text-[#fff2d6] sm:text-3xl">
              {bossName}
            </h2>
            <p className="mt-0.5 text-xs font-bold text-[#c9b095]">{bossZone}</p>
          </div>
          <button
            type="button"
            data-testid="boss-cert-close"
            onClick={onClose}
            aria-label="Đóng chứng nhận"
            className="px-btn shrink-0 px-3 py-1.5 font-mono text-xs"
          >
            ✕
          </button>
        </div>

        {/* Huy hiệu Trùm + Tên người chơi + Danh hiệu */}
        <div className="px-inset mt-4 flex flex-col items-center p-5 text-center">
          <div
            className="flex h-16 w-16 items-center justify-center rounded-full border-[3px] bg-[#2c1b13] text-3xl shadow-inner"
            style={{ borderColor: bossAccent || '#ffd573' }}
            aria-hidden="true"
          >
            {bossEmoji}
          </div>

          <p className="mt-3 text-xs font-bold uppercase tracking-widest text-[#c9b095]">
            Trao tặng chiến binh
          </p>
          <p
            data-testid="boss-cert-player"
            className="px-title-shadow mt-1 text-2xl font-black text-[#ffd573] sm:text-3xl"
          >
            {playerName}
          </p>

          {playerTitle && (
            <span
              data-testid="boss-cert-title"
              className="mt-2 inline-flex items-center gap-1.5 border-2 border-[#ffd573] bg-[#4e3224] px-3 py-1 font-mono text-xs font-black uppercase text-[#ffe599]"
            >
              <span>🏅</span>
              {playerTitle}
            </span>
          )}
        </div>

        {/* 3 chỉ số chính: Điểm · Chuỗi cao nhất · Ngày */}
        <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
          <div className="px-inset p-3">
            <p className="font-mono text-[10px] font-bold uppercase text-[#c9b095]">Điểm số</p>
            <p
              data-testid="boss-cert-score"
              className="mt-1 font-mono text-xl font-black text-[#ffd573] tabular-nums sm:text-2xl"
            >
              {score}
            </p>
          </div>
          <div className="px-inset p-3">
            <p className="font-mono text-[10px] font-bold uppercase text-[#c9b095]">Chuỗi cao nhất</p>
            <p
              data-testid="boss-cert-streak"
              className="mt-1 font-mono text-xl font-black text-[#ffd573] tabular-nums sm:text-2xl"
            >
              x{maxStreak}
            </p>
          </div>
          <div className="px-inset p-3">
            <p className="font-mono text-[10px] font-bold uppercase text-[#c9b095]">Ngày hoàn thành</p>
            <p className="mt-1 font-mono text-sm font-black text-[#fff2d6] sm:text-base">{dateLabel}</p>
          </div>
        </div>

        {/* 3 sao chặng */}
        {stages.length > 0 && (
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3" data-testid="boss-cert-stages">
            {stages.slice(0, 3).map((st, idx) => {
              const stars = stageStars(st.pct);
              return (
                <div
                  key={`${st.name}-${idx}`}
                  className="border-2 border-[#4e3224] bg-[#261812] p-3 text-center"
                >
                  <p className="truncate text-xs font-extrabold text-[#fff2d6]">{st.name}</p>
                  <p
                    className="mt-1 text-lg tracking-widest text-[#ffd573]"
                    aria-label={`${stars} trên 3 sao`}
                  >
                    {'★'.repeat(stars)}
                    <span className="text-[#5a3a2a]">{'☆'.repeat(3 - stars)}</span>
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] font-bold text-[#c9b095] tabular-nums">
                    {st.correct}/{st.total} đúng · {st.pct}%
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {/* Canvas ẩn 960x728 dùng để kết xuất PNG kèm dải thương hiệu & QR */}
        <canvas ref={canvasRef} width={960} height={728} className="hidden" aria-hidden="true" />

        {/* Trạng thái tải ảnh */}
        {downloadNote && (
          <p
            role="status"
            data-testid="boss-cert-status"
            className="mt-3 text-center text-xs font-bold text-[#ffd573]"
          >
            {downloadNote}
          </p>
        )}

        {/* Thanh hành động */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#4e3224] pt-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="boss-cert-download"
              onClick={handleDownloadPng}
              className="px-btn-gold inline-flex items-center gap-2 px-5 py-2.5 text-sm"
            >
              <span aria-hidden="true">🖼️</span>
              Tải ảnh PNG
            </button>
            <button
              type="button"
              data-testid="boss-cert-challenge"
              onClick={() => void handleChallengeShare()}
              className="px-btn inline-flex items-center gap-2 border-[#ffd573] bg-[#5c2c16] px-4 py-2.5 text-sm font-black text-[#ffd573]"
            >
              <span aria-hidden="true">⚔️</span>
              Thách đấu bạn bè
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-btn px-4 py-2.5 text-xs sm:text-sm"
          >
            Đóng
          </button>
        </div>
      </section>
    </div>
  );
};
