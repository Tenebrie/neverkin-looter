import { createHash } from 'node:crypto';
import { defineConfig } from '@playwright/test';

// Each worktree has a port of its own, so that several can run their tests at once.
const port =
    5400 +
    (createHash('md5')
        .update(import.meta.dirname)
        .digest()
        .readUInt16BE() %
        500);

/**
 * Chrome, unless `BROWSER` says otherwise: `firefox` for problems that only Firefox may have, or `chromium` for
 * the one that Playwright brings, where Chrome isn't installed.
 */
const browser = process.env.BROWSER ?? 'chrome';

/** On Linux it draws on the processor unless told otherwise, which is far too slow for the game. */
const LINUX_GRAPHICS = [
    '--use-angle=vulkan',
    '--enable-features=Vulkan',
    '--enable-unsafe-webgpu',
    '--ignore-gpu-blocklist',
];

export default defineConfig({
    testDir: 'tests/game',
    // Every test has its own game server, so they can't affect each other.
    fullyParallel: true,
    // On another computer, `remoteBox.sh` says how many suit it.
    workers: Number(process.env.GAME_TEST_WORKERS ?? 3),
    // Tests wait for what the game does rather than for a time, so a busy machine only makes them
    // slower. These deadlines are for a test that is stuck, not for one that is slow.
    timeout: 90_000,
    expect: { timeout: 15_000 },
    use: {
        ...(browser === 'firefox'
            ? { browserName: 'firefox' }
            : {
                  channel: browser,
                  launchOptions: { args: process.platform === 'linux' ? LINUX_GRAPHICS : [] },
              }),
        baseURL: `http://localhost:${port}`,
        viewport: { width: 1280, height: 720 },
    },
    webServer: {
        command: `npx rsbuild dev --port ${port} --strict-port`,
        // Others may change the code while the tests run, which mustn't reload their pages.
        env: { STEADY_PAGES: '1' },
        port,
        // Its first build takes a few seconds, or minutes on a busy machine.
        timeout: 180_000,
        reuseExistingServer: false,
    },
});
