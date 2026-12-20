import { defineConfig } from '@playwright/test';

const port = 5317;

export default defineConfig({
    testDir: 'tests/smoke',
    // Every test has its own game server, so they can't affect each other.
    fullyParallel: true,
    workers: 3,
    use: {
        channel: 'chrome',
        baseURL: `http://localhost:${port}`,
        viewport: { width: 1280, height: 720 },
    },
    webServer: {
        command: `npx rsbuild dev --port ${port} --strict-port`,
        port,
        reuseExistingServer: false,
    },
});
