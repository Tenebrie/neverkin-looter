import type { Page } from '@playwright/test';
import { getRarity } from '../../src/sim/affixes.ts';
import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

const readPlayer = (page: Page) =>
    page.evaluate(() => {
        const { world, playerId } = window.game ?? {};
        const player = world?.actors.find(({ id }) => id === playerId);
        if (!player) throw new Error('No player');
        return player;
    });

test('a rare from the wardrobe shows its name and frame in yellow, and its affixes', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    const own = () => game.world.actors.find(({ kind }) => kind === 'player');
    await expect.poll(() => own()?.inventory).toBeDefined();
    const wardrobe = game.world.plainEntities.find(({ kind }) => kind === 'outfitWardrobe');
    if (!wardrobe) throw new Error('No wardrobe');
    const spot = { x: wardrobe.position.x, y: wardrobe.position.y + 1.6 };
    Object.assign(own() ?? {}, { position: spot });
    await expect
        .poll(async () => (await readPlayer(page)).position.y)
        .toBeGreaterThan(wardrobe.position.y);
    await page.keyboard.press('KeyF');
    await expect.poll(() => game.world.drops.length).toBeGreaterThan(3);

    // Rares are named from short word lists, so two can share a name: take one whose name is its own.
    const named = (name?: string) => game.world.drops.filter(({ item }) => item.name === name);
    const rare = game.world.drops.find(
        ({ item }) => getRarity(item) === 'rare' && named(item.name).length === 1,
    )?.item;
    if (!rare?.name || !rare.affixes) throw new Error('No rare');
    const label = page.locator('.drop-label', { hasText: rare.name });
    await expect(label).toHaveAttribute('data-rarity', 'rare');
    await expect(label).toHaveCSS('color', 'rgb(255, 224, 102)');
    await label.hover();
    const tooltip = page.locator('#ground-tooltip');
    await expect(tooltip).toHaveAttribute('data-rarity', 'rare');
    await expect(tooltip.locator('.name')).toHaveText(rare.name);
    await expect(tooltip.locator('.name')).toHaveCSS('color', 'rgb(255, 224, 102)');
    // Its frame is yellow too, a little see-through until it pins.
    const frame = await tooltip.evaluate((element) => getComputedStyle(element).borderTopColor);
    expect(frame).toMatch(/^(color\(srgb 1 0\.878431 0\.4 \/ 0\.7\)|rgb\(255, 224, 102\))$/);
    // A line for each affix at least, prefixes and suffixes each in their own colour.
    const lines = tooltip.locator('.affix');
    expect(await lines.count()).toBeGreaterThanOrEqual(rare.affixes.length);
    await expect(tooltip.locator('.affix.prefix').first()).toHaveCSS('color', 'rgb(169, 196, 255)');
    await expect(tooltip.locator('.affix.suffix').first()).toHaveCSS('color', 'rgb(182, 232, 168)');
    await page.screenshot({ path: testInfo.outputPath('rare.png') });
});
