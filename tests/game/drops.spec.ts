import { dropTable } from '../../src/content/dropTable.ts';
import { getRarity } from '../../src/sim/affixes.ts';
import { content } from '../../src/content/gameContent.ts';
import { expect, killInRift, test } from './fixtures.ts';

// Every monster drops one rare, whatever its rank.
const always = { sure: 1 };
test.use({
    spawns: false,
    viewport: { width: 1280, height: 720 },
    changes: {
        loot: {
            ...dropTable,
            ordinary: always,
            ranks: { ...dropTable.ranks, elite: always, titled: always, boss: always },
            rarities: { common: 0, magic: 0, rare: 1, legendary: 0 },
        },
    },
});

test('a monster killed in the rift drops a rolled item that can be picked up', async ({
    page,
    game,
}, testInfo) => {
    const player = await killInRift(page, game);

    await expect.poll(() => game.world.drops.length).toBe(1);
    const [drop] = game.world.drops;
    if (!drop?.item.name) throw new Error('Nothing rolled');
    expect(getRarity(drop.item)).toBe('rare');
    expect(drop.item.level).toBe(content.rift.level);
    expect(drop.owner).toBe(player.id);
    const label = page.locator('.drop-label', { hasText: drop.item.name });
    await expect(label).toHaveAttribute('data-rarity', 'rare');
    await page.screenshot({ path: testInfo.outputPath('dropped.png') });

    await label.click();
    await expect.poll(() => game.world.drops.length).toBe(0);
    expect(player.inventory?.bag.some(({ item }) => item.id === drop.id)).toBe(true);
});

test('a chest in a side room opens once, with three items for the player', async ({
    page,
    game,
}, testInfo) => {
    const player = await killInRift(page, game);
    const chest = game.world.plainEntities.find(({ kind }) => kind === 'sideChest');
    if (!chest) throw new Error('No chest');
    // Only the chest matters here.
    game.world.actors = [player];
    game.world.drops = [];
    const { x, y } = chest.position;
    player.position = { x, y: y + 1.6 };
    await expect(page.getByText('Open the chest')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('shut.png') });
    await page.keyboard.press('KeyF');
    await expect.poll(() => game.world.drops.length).toBe(3);
    expect(game.world.drops.every(({ owner }) => owner === player.id)).toBe(true);
    await expect(page.locator('.drop-label')).toHaveCount(3);
    await expect(page.getByText('Open the chest')).toBeHidden();
    await page.screenshot({ path: testInfo.outputPath('open.png') });
});
