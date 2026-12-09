export type AppNoticeKind = 'info' | 'ok' | 'warn' | 'bad';

export interface AppNotice {
  id?: string;
  kind: AppNoticeKind;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  sticky?: boolean;
}

type NoticeListener = (notice: AppNotice) => void;

const listeners = new Set<NoticeListener>();

export function emitAppNotice(notice: AppNotice): void {
  if (typeof window === 'undefined') return;
  for (const cb of listeners) {
    try {
      cb(notice);
    } catch {
      // ignore listener errors
    }
  }
}

export function subscribeAppNotice(cb: NoticeListener): () => void {
  if (typeof window === 'undefined') return () => {};
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
