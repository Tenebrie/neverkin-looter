import type { Locator } from '@playwright/test';
import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

test('clicking a keyword explains it beside, deeper with each click, and Escape closes the last', async ({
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
    await explanations.first().locator('.keyword[data-keyword="Critical Hit"]').click();
    await expect(explanations).toHaveCount(2);
    await expect(explanations.nth(1)).toContainText('Critical Hit');
    await expect(explanations.nth(1)).toContainText('ferocity');
    // Clicking keywords does nothing in the game.
    expect(await isBusy()).toBe(false);

    await page.keyboard.press('Escape');
    await expect(explanations).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(explanations).toHaveCount(0);
    // Only the explanations close, and the inventory stays open.
    await expect(page.locator('#inventory')).toBeVisible();

    // They go with what they came from.
    await page.locator('#character .keyword[data-keyword="Precision"]').click();
    await expect(explanations).toHaveCount(1);
    await page.keyboard.press('KeyB');
    await expect(page.locator('#inventory')).toBeHidden();
    await expect(explanations).toHaveCount(0);
});

test('explanations stay until a click elsewhere, which closes the last and does nothing else, and open level with their word', async ({
    page,
}, testInfo) => {
    await page.addInitScript(() => localStorage.setItem('entailorment-class', 'hexdealer'));
    await page.goto('/?renderer=flat');
    const isBusy = () =>
        page.evaluate(() => {
            const { world, playerId } = window.game ?? {};
            return world?.actors.find(({ id }) => id === playerId)?.action !== null;
        });
    await page.keyboard.press('KeyI');
    const explanations = page.locator('#keyword-stack .explanation');
    const screens = page.locator('#keyword-stack .screen');
    await expect(screens).toHaveCount(0);

    const word = page.locator('#character .keyword[data-keyword="Precision"]');
    await word.click();
    await expect(explanations).toHaveCount(1);
    await expect(screens).toBeVisible();
    // Beside the sheet, with its middle level with the word, unless the window is in the way.
    const [wordBox, firstBox] = await Promise.all([
        word.boundingBox(),
        explanations.first().boundingBox(),
    ]);
    if (!wordBox || !firstBox) throw new Error('Nothing to measure');
    expect(firstBox.y + firstBox.height / 2).toBeCloseTo(wordBox.y + wordBox.height / 2, 0);

    const deeper = explanations.first().locator('.keyword[data-keyword="Critical Hit"]');
    await deeper.click();
    await expect(explanations).toHaveCount(2);
    const [deeperBox, secondBox] = await Promise.all([
        deeper.boundingBox(),
        explanations.nth(1).boundingBox(),
    ]);
    if (!deeperBox || !secondBox) throw new Error('Nothing to measure');
    expect(secondBox.y + secondBox.height / 2).toBeCloseTo(deeperBox.y + deeperBox.height / 2, 0);
    expect(secondBox.x).toBeGreaterThan(firstBox.x + firstBox.width);

    // Each lays a screen of its own over everything before it.
    await explanations.nth(1).locator('.keyword[data-keyword="Ferocity"]').click();
    await expect(explanations).toHaveCount(3);
    await expect(screens).toHaveCount(3);
    await page.screenshot({ path: testInfo.outputPath('explanations.png') });
    const clickOn = async (element: Locator) => {
        const box = await element.boundingBox();
        if (!box) throw new Error('Nothing to click');
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    };

    // Far away, they stay.
    await page.mouse.move(5, 5, { steps: 5 });
    await page.waitForTimeout(200);
    await expect(explanations).toHaveCount(3);
    // The first is under the screens of those after it, and a click there closes only the last.
    await clickOn(explanations.first().locator('.name'));
    await expect(explanations).toHaveCount(2);
    await expect(screens).toHaveCount(2);
    // Its keywords still open explanations through the screens.
    await clickOn(explanations.nth(1).locator('.keyword[data-keyword="Ferocity"]'));
    await expect(explanations).toHaveCount(3);
    await clickOn(explanations.first().locator('.keyword[data-keyword="Critical Hit"]'));
    await expect(explanations).toHaveCount(2);
    await expect(explanations.nth(1)).toHaveAttribute('data-explains', 'Critical Hit');
    // A click elsewhere closes them one at a time, and doesn't attack.
    const size = page.viewportSize() ?? { width: 800, height: 600 };
    await page.mouse.click(size.width - 20, size.height / 2);
    await expect(explanations).toHaveCount(1);
    await page.mouse.click(size.width - 20, size.height / 2);
    await expect(explanations).toHaveCount(0);
    await expect(screens).toHaveCount(0);
    expect(await isBusy()).toBe(false);
    await expect(page.locator('#inventory')).toBeVisible();
});

test('a skill tooltip stays when its explanation closes, until a click elsewhere', async ({
    page,
}) => {
    await page.goto('/?renderer=flat');
    const slot = page.locator('#skill-bar .slot[data-skill]').first();
    const tooltip = slot.locator('.tooltip');
    await slot.hover();
    await page.keyboard.down('Alt');
    const word = tooltip.locator('.keyword').first();
    await expect(tooltip).toHaveAttribute('data-pinned');
    await word.click();
    await page.keyboard.up('Alt');
    const explanations = page.locator('#keyword-stack .explanation');
    await expect(explanations).toHaveCount(1);

    await page.mouse.click(5, 300);
    await expect(explanations).toHaveCount(0);
    await page.waitForTimeout(300);
    await expect(tooltip).toBeVisible();
    await page.mouse.click(5, 300);
    await expect(tooltip).toBeHidden();
});
