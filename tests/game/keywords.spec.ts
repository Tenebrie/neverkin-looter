import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

test('clicking a keyword explains it beside, deeper with each click, and Escape closes it', async ({
    page,
}) => {
    await page.addInitScript(() => localStorage.setItem('entailorment-class', 'hexdealer'));
    await page.goto('/?renderer=flat');
    const isBusy = () =>
        page.evaluate(() => {
            const { world, playerId } = window.game ?? {};
            return world?.actors.find(({ id }) => id === playerId)?.action !== null;
        });
    await page.keyboard.press('KeyI');
    const explanations = page.locator('#keyword-stack .explanation');

    // Pointing alone explains nothing.
    await page.locator('#character .keyword[data-keyword="Precision"]').hover();
    await expect(explanations).toHaveCount(0);

    await page.locator('#character .keyword[data-keyword="Precision"]').click();
    await expect(explanations).toHaveCount(1);
    await expect(explanations.first()).toContainText('critical hit');
    await explanations.first().locator('.keyword[data-keyword="Critical hit"]').click();
    await expect(explanations).toHaveCount(2);
    await expect(explanations.nth(1)).toContainText('Critical hit');
    await expect(explanations.nth(1)).toContainText('ferocity');
    // Clicking keywords does nothing in the game.
    expect(await isBusy()).toBe(false);

    await page.keyboard.press('Escape');
    await expect(explanations).toHaveCount(0);
    // Only the explanations close, and the inventory stays open.
    await expect(page.locator('#inventory')).toBeVisible();
});
