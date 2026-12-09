'use client';

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { subscribeAppNotice, type AppNotice, type AppNoticeKind } from '@/lib/core/appEvents';
import { AlertTriangle, CheckCircle2, Info, WifiOff, X, XCircle } from 'lucide-react';

interface ActiveNotice extends AppNotice {
  key: string;
}

const AUTO_DISMISS_MS = 4500;

const subscribeOnline = (cb: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
};

const getOnlineSnapshot = () => (typeof navigator === 'undefined' ? true : navigator.onLine);
const getServerOnlineSnapshot = () => true;

const KIND_STYLES: Record<AppNoticeKind, { bar: string; icon: string }> = {
  info: {
    bar: 'border-line bg-surface/95 text-ink',
    icon: 'text-accent',
  },
  ok: {
    bar: 'border-[#1fa84a]/25 bg-[#1fa84a]/10 text-ink dark:border-[#30d158]/30 dark:bg-[#30d158]/12',
    icon: 'text-ok',
  },
  warn: {
    bar: 'border-amber-500/30 bg-amber-500/10 text-ink dark:border-amber-400/30 dark:bg-amber-400/12',
    icon: 'text-amber-600 dark:text-amber-400',
  },
  bad: {
    bar: 'border-[#e0352b]/30 bg-[#e0352b]/10 text-ink dark:border-[#ff453a]/35 dark:bg-[#ff453a]/14',
    icon: 'text-bad',
  },
};

function NoticeIcon({ kind }: { kind: AppNoticeKind }) {
  const cls = `h-4 w-4 shrink-0 ${KIND_STYLES[kind].icon}`;
  if (kind === 'ok') return <CheckCircle2 aria-hidden className={cls} />;
  if (kind === 'warn') return <AlertTriangle aria-hidden className={cls} />;
  if (kind === 'bad') return <XCircle aria-hidden className={cls} />;
  return <Info aria-hidden className={cls} />;
}

export const SystemNoticeBar: React.FC = () => {
  const online = useSyncExternalStore(subscribeOnline, getOnlineSnapshot, getServerOnlineSnapshot);
  const [notices, setNotices] = useState<ActiveNotice[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const seqRef = useRef(0);

  const dismiss = useCallback((key: string) => {
    const t = timersRef.current.get(key);
    if (t) {
      clearTimeout(t);
      timersRef.current.delete(key);
    }
    setNotices((prev) => prev.filter((item) => item.key !== key));
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    const unsubscribe = subscribeAppNotice((notice) => {
      const key = notice.id ?? `notice-${++seqRef.current}`;
      const existingTimer = timers.get(key);
      if (existingTimer) {
        clearTimeout(existingTimer);
        timers.delete(key);
      }

      setNotices((prev) => {
        const nextItem: ActiveNotice = { ...notice, key };
        const idx = prev.findIndex((item) => item.key === key);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = nextItem;
          return copy;
        }
        return [...prev.slice(-2), nextItem];
      });

      if (!notice.sticky) {
        const timer = setTimeout(() => {
          timers.delete(key);
          setNotices((prev) => prev.filter((item) => item.key !== key));
        }, AUTO_DISMISS_MS);
        timers.set(key, timer);
      }
    });

    return () => {
      unsubscribe();
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  if (online && notices.length === 0) return null;

  return (
    <div className="shrink-0 border-b border-line bg-bg/90 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-1.5 px-4 py-1.5 sm:px-6">
        {!online && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-ink dark:border-amber-400/30 dark:bg-amber-400/12"
          >
            <WifiOff aria-hidden className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span className="min-w-0 flex-1">
              Đang ngoại tuyến — tiến độ học vẫn được lưu an toàn trên máy.
            </span>
          </div>
        )}

        {notices.map((notice) => (
          <div
            key={notice.key}
            role="status"
            aria-live={notice.kind === 'bad' ? 'assertive' : 'polite'}
            data-notice-id={notice.id}
            className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium shadow-xs ${KIND_STYLES[notice.kind].bar}`}
          >
            <NoticeIcon kind={notice.kind} />
            <span className="min-w-0 flex-1 leading-snug">{notice.message}</span>
            {notice.actionLabel && notice.onAction && (
              <button
                type="button"
                onClick={() => {
                  notice.onAction?.();
                  dismiss(notice.key);
                }}
                className="shrink-0 rounded-lg bg-ink/8 px-2.5 py-1 text-[11px] font-semibold text-ink transition hover:bg-ink/14"
              >
                {notice.actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismiss(notice.key)}
              aria-label="Đóng thông báo"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted transition hover:bg-soft hover:text-ink"
            >
              <X aria-hidden className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
