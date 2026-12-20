import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: { target: 'esnext', chunkSizeWarningLimit: 2000 },
  test: { include: ['src/**/*.test.ts'] },
});
