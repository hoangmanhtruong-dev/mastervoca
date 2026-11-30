/** Kho nhỏ dùng với useSyncExternalStore: giữ một giá trị, báo cho người nghe khi đổi */
export function createStore<T>(initial: () => T) {
  let value: T | undefined;
  const listeners = new Set<() => void>();
  const get = (): T => {
    if (value === undefined) value = initial();
    return value;
  };
  return {
    get,
    set(next: T) {
      if (Object.is(next, get())) return;
      value = next;
      listeners.forEach((fn) => fn());
    },
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    /** Quên giá trị đang giữ để lần sau đọc lại từ nguồn (dùng trong test) */
    reset() {
      value = undefined;
    },
  };
}

export function readJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export function writeJson(key: string, v: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    // bỏ qua (chế độ riêng tư)
  }
}
