import { defineConfig } from '@playwright/test';

const port = 5317;

export default defineConfig({
  testDir: 'tests/smoke',
  use: {
    channel: 'chrome',
    baseURL: `http://localhost:${port}`,
    viewport: { width: 1280, height: 720 },
  },
  webServer: {
    command: `npx vite --port ${port} --strictPort`,
    port,
    reuseExistingServer: false,
  },
});
