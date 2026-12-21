import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

/** Resolves once our player's skill has taken effect. Checked every frame, because it is short. */
const untilUsed = (page: Page, skill: string) =>
    page.waitForFunction((wanted) => {
        const { world, playerId } = window.game ?? {};
        const action = world?.actors.find(({ id }) => id === playerId)?.action;
        return action?.skill === wanted && action.executed;
    }, skill);

const untilFree = (page: Page) =>
    page.waitForFunction(() => {
        const { world, playerId } = window.game ?? {};
        return world?.actors.find(({ id }) => id === playerId)?.action === null;
    });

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
    await page.mouse.click(900, 300);
    await page.mouse.click(900, 300);
    const { tick } = game.world;
    while (game.world.tick < tick + 90) {
        const action = game.world.actors.find(({ kind }) => kind === 'player')?.action ?? null;
        if (action && action !== last) strikes++;
        last = action;
        await new Promise((resolve) => setTimeout(resolve, 4));
    }
    expect(strikes).toBeLessThanOrEqual(2);
    expect(strikes).toBeGreaterThan(0);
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
    await expect(grenade.getByRole('tooltip')).toContainText('8, 16, 24 damage');
    await expect(grenade.getByRole('tooltip')).toContainText('Cooldown3 s');
    await page.waitForTimeout(400);
    await page.screenshot({ path: testInfo.outputPath('tooltip.png') });
    await leech.hover();
    await expect(leech.getByRole('tooltip')).toContainText('Cast time0.8 s');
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
