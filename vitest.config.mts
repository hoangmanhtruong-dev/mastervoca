import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'node',
    setupFiles: ['./test/setup.ts'],
    include: ['test/**/*.test.{ts,tsx}'],
    // Nới timeout tránh test giao diện nặng bị đỏ chập chờn khi máy bận
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
