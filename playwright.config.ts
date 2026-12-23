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

/** Chrome, unless `BROWSER=firefox` is set, for problems that only Firefox may have. */
const isFirefox = process.env.BROWSER === 'firefox';

export default defineConfig({
    testDir: 'tests/game',
    // Every test has its own game server, so they can't affect each other.
    fullyParallel: true,
    workers: 3,
    // Tests wait for what the game does rather than for a time, so a busy machine only makes them
    // slower. These deadlines are for a test that is stuck, not for one that is slow.
    timeout: 90_000,
    expect: { timeout: 15_000 },
    use: {
        ...(isFirefox ? { browserName: 'firefox' } : { channel: 'chrome' }),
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
