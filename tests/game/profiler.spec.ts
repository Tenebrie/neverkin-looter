import type { Page } from '@playwright/test';
import { expect, runCommand, test } from './fixtures.ts';

test.use({ spawns: false });

/** The milliseconds behind a line, or undefined as long as there are none. */
const read = async (page: Page, name: string): Promise<number | undefined> => {
    const line = page.locator('#profiler .line, #profiler .head', { hasText: name }).first();
    const found = /[\d.]+/.exec((await line.locator('.mean').textContent()) ?? '');
    return found ? Number(found[0]) : undefined;
};

for (const [name, query, isWebGpu] of [
    ['WebGPU', '', true],
    ['WebGL 2', '', false],
    ['the flat renderer', '?renderer=flat', true],
] as const)
    test(`the profiler tells where the time goes with ${name}`, async ({ page }, testInfo) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        if (!isWebGpu)
            await page.addInitScript(() =>
                Object.defineProperty(navigator, 'gpu', { value: undefined }),
            );
        await page.goto(`/${query}`);
        const panel = page.locator('#profiler');
        await expect(panel).toBeHidden();
        expect(await runCommand(page, 'profiler')).toBe('Shows the profiler');
        await expect(panel).toBeVisible();
        await expect.poll(() => read(page, 'CPU')).toBeGreaterThan(0);
        await expect.poll(() => read(page, 'Skill bar')).toBeGreaterThan(0);
        if (query) await expect(panel).toContainText('not told by this browser');
        else await expect.poll(() => read(page, 'Drawing the scene')).toBeGreaterThan(0);
        await page.screenshot({ path: testInfo.outputPath('profiler.png') });

        // It is still there after a reload, until it is sent away.
        await page.reload();
        await expect.poll(() => read(page, 'CPU')).toBeGreaterThan(0);
        expect(await runCommand(page, 'profiler')).toBe('Hides the profiler');
        await expect(panel).toBeHidden();
        expect(errors).toEqual([]);
    });
