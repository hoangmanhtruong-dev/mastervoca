// Môi trường tối thiểu giả lập trình duyệt (window + localStorage) cho các service thuần.
const store = new Map<string, string>();

const localStorageMock = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
};

// Môi trường node: giả lập tối thiểu. Môi trường jsdom (test giao diện) đã có sẵn window/localStorage nên bỏ qua.
const g = globalThis as unknown as Record<string, unknown>;
if (typeof g.window === 'undefined') {
  g.localStorage = localStorageMock;
  // window riêng (không ghi đè globalThis để khỏi phá runner của Vitest)
  g.window = {
    dispatchEvent: () => true,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
}

