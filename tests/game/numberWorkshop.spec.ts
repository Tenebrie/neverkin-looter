import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

test('the number workshop opens from the terminal and shows what was measured', async ({
    page: game,
}) => {
    await game.goto('/?renderer=flat');
    await game.waitForFunction(() => window.game?.playerId !== undefined);
    await game.keyboard.press('Backquote');
    await expect(game.locator('#terminal input')).toBeFocused();
    await game.keyboard.type('numberworkshop');
    const opened = game.waitForEvent('popup');
    await game.keyboard.press('Enter');
    const page = await opened;

    // Every class that is ready, with every preference.
    await expect(page.locator('.heat tbody tr')).toHaveCount(6);
    const damage = page.getByRole('figure', { name: /^Damage per second/ });
    await expect(damage).toContainText('against one enemy');
    await page.getByRole('button', { name: 'Five enemies' }).click();
    await expect(damage).toContainText('against five enemies');
    for (const section of ['#types', '#items', '#affixes'])
        await expect(page.locator(`${section} .worth tbody`)).toContainText('%');
    // Pointing anywhere at the chart reads the nearest level, for every line at once.
    await damage.locator('svg').hover();
    await expect(page.locator('.tip')).toContainText('Level');
    await expect(page.locator('.tip')).toContainText('Ideal curve');
    await page.getByRole('button', { name: 'Sentinel' }).click();
    await expect(page.locator('#gear h2')).toHaveText('Gear of a Sentinel');
    // It is all in the address, so a reload leads back there.
    await page.reload();
    await expect(damage).toContainText('against five enemies');
    await expect(page.locator('#gear h2')).toHaveText('Gear of a Sentinel');
});
