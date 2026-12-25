import { dropTable } from '../../src/content/dropTable.ts';
import { content } from '../../src/content/gameContent.ts';
import type { LootRank } from '../../src/sim/monsterDrops.ts';
import { getItemDef } from '../../src/sim/items.ts';
import { expect, killInRift, listCarried, test } from './fixtures.ts';

// Every monster drops one unique and nothing else, whatever its rank.
const only: LootRank = { given: [{ affixes: { 1: 2 }, unique: 1 }] };
test.use({
    spawns: false,
    viewport: { width: 1280, height: 720 },
    changes: {
        loot: { ...dropTable, ordinary: only, ranks: { elite: only, titled: only, boss: only } },
    },
});

test('a unique nobody has found drops unidentified, and picking it up reveals it to all', async ({
    page,
    game,
}, testInfo) => {
    const player = await killInRift(page, game);

    await expect.poll(() => game.world.drops.length).toBe(1);
    const [drop] = game.world.drops;
    if (!drop?.unidentified) throw new Error('No unidentified unique');
    const { name } = getItemDef(content, drop.item.kind);
    const label = page.locator('.drop-label', { hasText: 'Unidentified unique' });
    await expect(label).toHaveClass(/unique/);
    // Nothing on the screen gives it away.
    const seen = await page.evaluate(() => window.game?.world.drops.map(({ item }) => item));
    expect(seen).toEqual([{ id: drop.id, kind: '' }]);
    await expect(page.getByText(name)).toHaveCount(0);

    await label.hover();
    const tooltip = page.locator('#ground-tooltip');
    await expect(tooltip.locator('.name')).toHaveText('Unidentified unique');
    await expect(tooltip).toContainText('Pick it up to learn what it is');
    await expect(tooltip.locator('.silhouette .cell')).toHaveCount(
        drop.unidentified.shape.join('').replaceAll('.', '').length,
    );
    await page.screenshot({ path: testInfo.outputPath('unidentified.png') });

    await label.click();
    await expect(page.locator('#discovery')).toHaveText(`Discovered: ${name}`);
    await page.screenshot({ path: testInfo.outputPath('discovered.png') });
    expect(game.world.drops).toEqual([]);
    expect(game.world.discovered).toEqual([drop.item.kind]);
    expect(listCarried(player)).toContain(drop.item);
    // Ours now, it is what it is on us or in the bag too. Of what its affixes remember, clients only get
    // what shows, and which ones it rolled is chance.
    const { id, kind, level, affixes } = drop.item;
    await expect
        .poll(() =>
            page.evaluate((own) => {
                const { inventory } =
                    window.game?.world.actors.find((actor) => actor.id === own) ?? {};
                const inBag = inventory?.bag.map(({ item }) => item) ?? [];
                return [...inBag, ...Object.values(inventory?.worn ?? {})];
            }, player.id),
        )
        .toContainEqual(expect.objectContaining({ id, kind, level, affixes }));
});
