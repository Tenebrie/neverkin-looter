import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

test.use({ lag: 100 });

const ownId = (page: Page) => page.evaluate(() => window.game?.playerId);
const positionOf = (page: Page, id: number | undefined) =>
    page.evaluate(
        (wanted) => window.game?.world.actors.find((actor) => actor.id === wanted)?.position,
        id,
    );

test('two players see each other move under lag', async ({ page, game, join }, testInfo) => {
    await page.goto('/');
    const friend = await join();
    const friendId = await ownId(friend);
    expect(friendId).not.toBe(await ownId(page));

    await friend.keyboard.down('KeyD');
    await expect
        .poll(async () => (await positionOf(page, friendId))?.x ?? 0, { timeout: 10_000 })
        .toBeGreaterThan(4);
    await friend.keyboard.up('KeyD');
    await page.screenshot({ path: testInfo.outputPath('together.png') });

    // Once everything has arrived, all three agree. We see others rounded to 1/256 of a unit.
    const offBy = async (viewer: Page) => {
        const actual = game.world.actors.find(({ id }) => id === friendId)?.position;
        const seen = await positionOf(viewer, friendId);
        return actual && seen ? Math.hypot(seen.x - actual.x, seen.y - actual.y) : Infinity;
    };
    await expect.poll(() => offBy(friend)).toBe(0);
    await expect.poll(() => offBy(page)).toBeLessThan(0.005);

    await friend.close();
    await expect.poll(() => positionOf(page, friendId)).toBeUndefined();
});

test('pauses only while every player is in the menu', async ({ page, game, join }) => {
    await page.goto('/?renderer=flat');
    const friend = await join();

    await page.keyboard.press('Escape');
    await expect(page.getByText('others are still playing')).toBeVisible();
    const before = game.world.tick;
    await expect.poll(() => game.world.tick).toBeGreaterThan(before + 30);

    await friend.keyboard.press('Escape');
    await expect(page.getByText('Paused')).toBeVisible();
    await expect(friend.getByText('Paused')).toBeVisible();
    const paused = game.world.tick;
    await page.waitForTimeout(300);
    expect(game.world.tick).toBe(paused);

    await friend.keyboard.press('Escape');
    await expect.poll(() => game.world.tick).toBeGreaterThan(paused);
    await expect(page.getByText('others are still playing')).toBeVisible();
});
