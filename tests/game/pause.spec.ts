import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

const tick = (page: Page) => page.evaluate(() => window.game?.world.tick ?? 0);

/** The menu says so at once, but the game stops only once the server has heard of it. */
const untilPaused = (page: Page) => page.waitForFunction(() => window.game?.paused);

test('escape freezes the game and resumes where it left off', async ({ page }, testInfo) => {
    await page.goto('/');
    await expect.poll(() => tick(page), { timeout: 15_000 }).toBeGreaterThan(30);

    await page.keyboard.press('Escape');
    await expect(page.getByText('Paused')).toBeVisible();
    await untilPaused(page);
    const pausedAt = await tick(page);
    // Beside the classes to choose from.
    await page.mouse.click(60, 360);
    await page.waitForTimeout(600);
    expect(await tick(page)).toBe(pausedAt);
    await page.screenshot({ path: testInfo.outputPath('paused.png') });

    // Watch from inside the page, so nothing is missed between two reads.
    const resumed = await page.evaluate(async () => {
        const { world, playerId } = window.game ?? {};
        if (!world) throw new Error('No game');
        const nextFrame = () => new Promise(requestAnimationFrame);
        const start = world.tick;
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
        await nextFrame();
        await nextFrame();
        const jump = world.tick - start;
        let attacked = false;
        while (world.tick < start + 15) {
            await nextFrame();
            attacked ||= world.actors.some(({ id, action }) => id === playerId && action !== null);
        }
        return { jump, attacked };
    });
    await expect(page.getByText('Paused')).toBeHidden();
    expect(resumed.jump).toBeLessThan(10);
    expect(resumed.attacked).toBe(false);
});

test.describe('with a slow connection', () => {
    test.use({ lag: 400 });

    test('says at once that the game is paused, if nobody else plays', async ({ page }) => {
        await page.goto('/?renderer=flat');
        await expect.poll(() => tick(page), { timeout: 15_000 }).toBeGreaterThan(30);
        // Two frames are far too short for the server to answer.
        const shown = await page.evaluate(async () => {
            const nextFrame = () => new Promise(requestAnimationFrame);
            window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
            await nextFrame();
            await nextFrame();
            return document.body.innerText;
        });
        expect(shown).toContain('Paused');
        expect(shown).not.toContain('others are still playing');
    });
});

test('barely draws while paused', async ({ page }) => {
    // The flat renderer clears its canvas once per drawn frame, so count that.
    await page.addInitScript(() => {
        const counter = window as unknown as { draws: number };
        counter.draws = 0;
        const prototype = CanvasRenderingContext2D.prototype;
        const clearRect = Reflect.get(prototype, 'clearRect');
        prototype.clearRect = function (...args) {
            counter.draws++;
            clearRect.apply(this, args);
        };
    });
    const draws = () => page.evaluate(() => (window as unknown as { draws: number }).draws);

    await page.goto('/?renderer=flat');
    await expect.poll(draws).toBeGreaterThan(30);
    await page.keyboard.press('Escape');
    await expect(page.getByText('Paused')).toBeVisible();
    await untilPaused(page);
    const before = await draws();
    await page.waitForTimeout(2500);
    const whilePaused = (await draws()) - before;
    expect(whilePaused).toBeGreaterThanOrEqual(1);
    expect(whilePaused).toBeLessThanOrEqual(4);

    await page.keyboard.press('Escape');
    await expect.poll(draws).toBeGreaterThan(before + whilePaused + 30);
});

test('escape closes the menu before the inventory under it', async ({ page }) => {
    await page.goto('/?renderer=flat');
    await expect.poll(() => tick(page), { timeout: 15_000 }).toBeGreaterThan(30);
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory')).toBeVisible();
    // As when the player looks at another tab.
    await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: true, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        Reflect.deleteProperty(document, 'hidden');
    });
    await expect(page.locator('#menu')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.locator('#menu')).toBeHidden();
    await expect(page.locator('#inventory')).toBeVisible();
    // With nothing on top, Escape closes the inventory, and only then opens the menu.
    await page.keyboard.press('Escape');
    await expect(page.locator('#inventory')).toBeHidden();
    await expect(page.locator('#menu')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.locator('#menu')).toBeVisible();
});
