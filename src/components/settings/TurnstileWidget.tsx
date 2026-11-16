'use client';

import React, { useEffect, useRef } from 'react';

/** Khoá công khai của Cloudflare Turnstile (không có thì bỏ qua captcha, ví dụ khi phát triển) */
export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let scriptPromise: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SCRIPT_SRC;
      s.async = true;
      s.defer = true;
      s.onload = () => resolve();
      s.onerror = () => {
        scriptPromise = null;
        reject(new Error('turnstile_load_failed'));
      };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

interface TurnstileWidgetProps {
  /** Nhận mã sau khi xác minh xong; null khi mã hết hạn hoặc lỗi */
  onToken: (token: string | null) => void;
  /** Đổi giá trị này để làm mới widget (mỗi mã chỉ dùng được một lần) */
  resetKey?: number;
  theme?: 'light' | 'dark' | 'auto';
  language?: string;
}

/** Ô xác minh "tôi không phải robot" của Cloudflare Turnstile */
export const TurnstileWidget: React.FC<TurnstileWidgetProps> = ({ onToken, resetKey = 0, theme = 'auto', language }) => {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const idRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);

  useEffect(() => {
    onTokenRef.current = onToken;
  });

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return;
    let cancelled = false;
    loadScript()
      .then(() => {
        if (cancelled || !boxRef.current || !window.turnstile) return;
        idRef.current = window.turnstile.render(boxRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          theme,
          language: language ?? 'auto',
          callback: (token: string) => onTokenRef.current(token),
          'expired-callback': () => onTokenRef.current(null),
          'error-callback': () => onTokenRef.current(null),
        });
      })
      .catch(() => onTokenRef.current(null));
    return () => {
      cancelled = true;
      if (idRef.current && window.turnstile) window.turnstile.remove(idRef.current);
      idRef.current = null;
    };
  }, [theme, language]);

  useEffect(() => {
    if (resetKey > 0 && idRef.current && window.turnstile) {
      window.turnstile.reset(idRef.current);
      onTokenRef.current(null);
    }
  }, [resetKey]);

  if (!TURNSTILE_SITE_KEY) return null;
  return <div ref={boxRef} data-testid="turnstile" className="min-h-[65px]" />;
};
