import type { Page } from '@playwright/test';
import { expect, test, untilFree, untilUsed } from './fixtures.ts';

test.use({ spawns: false });

const slot = (page: Page, skill: string) => page.locator(`.slot[data-skill="${skill}"]`);

test('every skill has its own key, and cools down on the skill bar', async ({ page }, testInfo) => {
    await page.goto('/');
    await page.mouse.move(900, 300);

    await page.mouse.down();
    await untilUsed(page, 'strike');
    await page.mouse.up();
    await untilFree(page);

    for (const [key, skill] of [
        ['KeyQ', 'jumpingGrenade'],
        ['KeyE', 'leechBomb'],
        ['Space', 'dodgeRoll'],
    ] as const) {
        await expect(slot(page, skill)).toHaveAttribute('data-state', 'ready');
        await page.keyboard.press(key);
        await untilUsed(page, skill);
        await untilFree(page);
        await expect(slot(page, skill)).toHaveAttribute('data-state', 'cooling');
        await page.screenshot({ path: testInfo.outputPath(`${skill}.png`) });
    }
    await expect(slot(page, 'strike')).toHaveAttribute('data-state', 'ready');
    await expect(slot(page, 'jumpingGrenade')).toHaveAttribute('data-state', 'ready');
});

test('one press uses a skill once, even just before the last one ends', async ({ page, game }) => {
    await page.goto('/');
    await page.mouse.move(900, 300);
    let strikes = 0;
    let last: unknown = null;
    // Watches from before the clicks, as the first strike can be over by the time they return.
    let until = Infinity;
    const watch = async () => {
        while (game.world.tick < until) {
            const action = game.world.actors.find(({ kind }) => kind === 'player')?.action ?? null;
            if (action && action !== last) strikes++;
            last = action;
            await new Promise((resolve) => setTimeout(resolve, 4));
        }
    };
    const watching = watch();
    await page.mouse.click(900, 300);
    await page.mouse.click(900, 300);
    // The first pictures can hold the page up for longer than all of this takes.
    await expect.poll(() => strikes).toBeGreaterThan(0);
    until = game.world.tick + 90;
    await watching;
    expect(strikes).toBeLessThanOrEqual(2);
});

test('hovering over a skill explains it, and clicking there does not attack', async ({
    page,
}, testInfo) => {
    await page.goto('/');
    const grenade = slot(page, 'jumpingGrenade');
    const leech = slot(page, 'leechBomb');
    await expect(grenade.getByRole('tooltip')).toBeHidden();
    await grenade.hover();
    await expect(grenade.getByRole('tooltip')).toBeVisible();
    await expect(grenade.getByRole('tooltip')).toContainText(/\d+ \(\d+%\), \d+, \d+ damage/);
    await expect(grenade.getByRole('tooltip')).toContainText(/Cooldown[\d.]+ s/);
    await page.waitForTimeout(400);
    await page.screenshot({ path: testInfo.outputPath('tooltip.png') });
    await leech.hover();
    await expect(leech.getByRole('tooltip')).toContainText(/Cast time[\d.]+ s/);
    await page.waitForTimeout(400);
    await page.screenshot({ path: testInfo.outputPath('leech.png') });

    await page.mouse.down();
    await page.waitForTimeout(200);
    const action = await page.evaluate(() => {
        const { world, playerId } = window.game ?? {};
        return world?.actors.find(({ id }) => id === playerId)?.action;
    });
    expect(action).toBeNull();
});
