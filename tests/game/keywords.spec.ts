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
    await explanations.first().locator('.keyword[data-keyword="Critical hit"]').click();
    await expect(explanations).toHaveCount(2);
    await expect(explanations.nth(1)).toContainText('Critical hit');
    await expect(explanations.nth(1)).toContainText('ferocity');
    // Clicking keywords does nothing in the game.
    expect(await isBusy()).toBe(false);

    await page.keyboard.press('Escape');
    await expect(explanations).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(explanations).toHaveCount(0);
    // Only the explanations close, and the inventory stays open.
    await expect(page.locator('#inventory')).toBeVisible();
});

test('explanations stay until a click elsewhere, which does nothing else, and open level with their word', async ({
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
    const screen = page.locator('#keyword-stack .screen');
    await expect(screen).toBeHidden();

    const word = page.locator('#character .keyword[data-keyword="Precision"]');
    await word.click();
    await expect(explanations).toHaveCount(1);
    await expect(screen).toBeVisible();
    // Beside the sheet, with its middle level with the word, unless the window is in the way.
    const [wordBox, firstBox] = await Promise.all([
        word.boundingBox(),
        explanations.first().boundingBox(),
    ]);
    if (!wordBox || !firstBox) throw new Error('Nothing to measure');
    expect(firstBox.y + firstBox.height / 2).toBeCloseTo(wordBox.y + wordBox.height / 2, 0);

    const deeper = explanations.first().locator('.keyword[data-keyword="Critical hit"]');
    await deeper.click();
    await expect(explanations).toHaveCount(2);
    const [deeperBox, secondBox] = await Promise.all([
        deeper.boundingBox(),
        explanations.nth(1).boundingBox(),
    ]);
    if (!deeperBox || !secondBox) throw new Error('Nothing to measure');
    expect(secondBox.y + secondBox.height / 2).toBeCloseTo(deeperBox.y + deeperBox.height / 2, 0);
    expect(secondBox.x).toBeGreaterThan(firstBox.x + firstBox.width);
    await page.screenshot({ path: testInfo.outputPath('explanations.png') });

    // Far away, they stay.
    await page.mouse.move(5, 5, { steps: 5 });
    await page.waitForTimeout(200);
    await expect(explanations).toHaveCount(2);
    // A click on the first closes the one after it.
    await explanations.first().locator('.name').click();
    await expect(explanations).toHaveCount(1);
    // A click elsewhere closes them all, and doesn't attack.
    const size = page.viewportSize() ?? { width: 800, height: 600 };
    await page.mouse.click(size.width - 20, size.height / 2);
    await expect(explanations).toHaveCount(0);
    await expect(screen).toBeHidden();
    expect(await isBusy()).toBe(false);
    await expect(page.locator('#inventory')).toBeVisible();
});
