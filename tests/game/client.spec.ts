import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

const readPlayer = (page: Page) =>
    page.evaluate(() => {
        const { world, playerId } = window.game ?? {};
        const player = world?.actors.find(({ id }) => id === playerId);
        if (!player) throw new Error('No player');
        return player;
    });

const speed = async (page: Page) => {
    const { velocity } = await readPlayer(page);
    return Math.hypot(velocity.x, velocity.y);
};

// Both renderers must support the same game, which keeps the renderer swappable.
for (const renderer of ['three', 'flat']) {
    test(`moves and aims with the ${renderer} renderer`, async ({ page }, testInfo) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });

        await page.goto(`/?renderer=${renderer}`);
        await expect(page.locator('body[data-ready="true"]')).toBeAttached({ timeout: 15_000 });

        // The camera follows the player, so right of the window centre is always right of the player.
        await page.mouse.move(1000, 360);
        await page.keyboard.down('KeyD');
        await expect.poll(async () => (await readPlayer(page)).position.x).toBeGreaterThan(2);
        await page.keyboard.down('KeyW');
        await expect.poll(async () => (await readPlayer(page)).position.y).toBeLessThan(-2);
        // The camera follows softly, so what is under the cursor lags behind a little as well.
        expect(Math.abs((await readPlayer(page)).facing)).toBeLessThan(0.15);
        await page.screenshot({ path: testInfo.outputPath('moving.png') });

        await page.keyboard.up('KeyD');
        await page.keyboard.up('KeyW');
        await expect.poll(() => speed(page)).toBe(0);

        await page.mouse.move(640, 100);
        await expect.poll(async () => (await readPlayer(page)).facing).toBeCloseTo(-Math.PI / 2, 1);

        expect(errors).toEqual([]);
    });
}

test('keeps facing the same way while a menu is read, until it closes', async ({ page }) => {
    await page.goto('/?renderer=flat');
    await expect(page.locator('body[data-ready="true"]')).toBeAttached({ timeout: 15_000 });
    const getFacing = async () => (await readPlayer(page)).facing;
    await page.mouse.move(1000, 360);
    await expect.poll(getFacing).toBeCloseTo(0, 1);
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory')).toBeVisible();
    const before = await getFacing();
    for (const [x, y] of [
        [640, 100],
        [200, 360],
        [640, 700],
    ] as const) {
        await page.mouse.move(x, y);
        await page.waitForTimeout(150);
        expect(await getFacing()).toBeCloseTo(before, 3);
    }
    await page.keyboard.press('KeyI');
    await page.mouse.move(640, 100);
    await expect.poll(getFacing).toBeCloseTo(-Math.PI / 2, 1);
});

test('stops when the window loses focus', async ({ page }) => {
    await page.goto('/?renderer=flat');
    await page.keyboard.down('KeyD');
    await expect.poll(() => speed(page)).toBeGreaterThan(0);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect.poll(() => speed(page)).toBe(0);
});
