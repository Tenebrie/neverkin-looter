import type { Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import { rollItem } from '../../src/sim/affixes.ts';
import { createRng } from '../../src/sim/rng.ts';
import { expect, layOut, test } from './fixtures.ts';

test.use({ spawns: false });

const readPlayer = (page: Page) =>
    page.evaluate(() => {
        const { world, playerId } = window.game ?? {};
        const player = world?.actors.find(({ id }) => id === playerId);
        if (!player) throw new Error('No player');
        return player;
    });

test('a rare on the ground shows its name and frame in yellow, and its affixes', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    const own = () => game.world.actors.find(({ kind }) => kind === 'player');
    await expect.poll(() => own()?.inventory).toBeDefined();
    const spot = { x: 6, y: 4 };
    layOut(
        game,
        own()?.id ?? 0,
        [
            rollItem(content, 'quiltedVest', 1, 'magic', createRng(1)),
            rollItem(content, 'firefightersCoat', 1, 'rare', createRng(2)),
            rollItem(content, 'workGloves', 1, 'legendary', createRng(3)),
        ],
        spot,
    );
    Object.assign(own() ?? {}, { position: { x: spot.x, y: spot.y + 1.6 } });
    await expect.poll(async () => (await readPlayer(page)).position.y).toBeGreaterThan(spot.y);
    const rare = game.world.drops[1]?.item;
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
