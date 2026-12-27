import { content } from '../../src/content/gameContent.ts';
import { BUILD_NAMES } from '../../src/numberWorkshop/expectedCurve.ts';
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

    // Every class, with every preference.
    await expect(page.locator('.heat tbody tr')).toHaveCount(
        Object.keys(content.classes).length * BUILD_NAMES.length,
    );
    const damage = page.getByRole('figure', { name: /^Damage per second/ });
    await expect(damage).toContainText('against one enemy');
    await page.getByRole('button', { name: 'Five enemies' }).click();
    await expect(damage).toContainText('against five enemies');
    for (const section of ['#types', '#weapons', '#items', '#affixes'])
        await expect(page.locator(`${section} .worth tbody`)).toContainText('%');
    // The best ten, the middle and the worst.
    await expect(page.locator('#builds .builds tbody tr')).toHaveCount(12);
    // Pointing anywhere at the chart reads the nearest level, for every line at once.
    await damage.locator('svg').hover();
    await expect(page.locator('.tip')).toContainText('Level');
    await expect(page.locator('.tip')).toContainText('Ideal curve');
    await page.getByRole('button', { name: 'Warden' }).click();
    await expect(page.locator('#gear h2')).toHaveText('Gear of a Warden');
    // It is all in the address, so a reload leads back there.
    await page.reload();
    await expect(damage).toContainText('against five enemies');
    await expect(page.locator('#gear h2')).toHaveText('Gear of a Warden');
});

test('names in the number workshop say what they are, and stay open after a click', async ({
    context,
}) => {
    // One of its own, as the game's waits for the game.
    const page = await context.newPage();
    await page.goto('/numbers');
    const tip = page.locator('.tip');
    const [affix, item] = [
        page.locator('#affixes .known').first(),
        page.locator('#builds .worn .known').first(),
    ];
    await affix.hover();
    await expect(tip.locator('.tooltip .affix').first()).toBeVisible();
    await item.hover();
    await expect(tip.locator('.tooltip .name')).toHaveText(/./);
    await page.locator('#builds h2').hover();
    await expect(tip).toBeHidden();

    // A click keeps it, whatever the pointer does next, so that what it says can be clicked too.
    await affix.click();
    const text = (await tip.textContent()) ?? '';
    await item.hover();
    await expect(tip).toHaveText(text);
    await expect(tip.getByRole('link', { name: 'Open in the item workshop' })).toHaveAttribute(
        'href',
        /^\/workshop#\/affixes\/\w+/,
    );
    await page.keyboard.press('Escape');
    await expect(tip).toBeHidden();
    // The bars of skills know them too.
    await page.locator('#damage [data-card]').first().hover();
    await expect(tip.locator('.tooltip .description').first()).toBeVisible();
});
